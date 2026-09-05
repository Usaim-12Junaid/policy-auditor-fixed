from __future__ import annotations
from typing import List, Optional
from fastapi import APIRouter, Cookie, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from app.api.deps import get_session, require_auditor_or_above
from app.core.security import decode_token
from app.models import AuditResult, AuditRun, User
from app.schemas import AuditRunDetail, AuditRunRead, AuditTriggerRequest
from app.services.redis_manager import RedisAuditSubscriber
from app.workers.tasks import run_audit_chord

router = APIRouter(prefix="/audits", tags=["Audits"])

@router.post("/trigger", response_model=AuditRunRead, status_code=status.HTTP_202_ACCEPTED)
async def trigger_audit(payload: AuditTriggerRequest,
    current_user: User = Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    if payload.rule_tags:
        from app.core.compliance_manifest import all_rule_tags
        invalid = set(payload.rule_tags) - set(all_rule_tags())
        if invalid:
            raise HTTPException(status_code=422, detail=f"Unknown rule tags: {sorted(invalid)}")
    audit_run = AuditRun(initiated_by=current_user.id)
    db.add(audit_run)
    await db.flush()
    await db.refresh(audit_run)
    task = run_audit_chord.apply_async(
        kwargs={"audit_run_id": audit_run.id,
                "target_machine_ids": payload.target_machine_ids,
                "rule_tags": payload.rule_tags},
        queue="audit_queue")
    audit_run.celery_task_id = task.id
    db.add(audit_run)
    return audit_run

@router.get("/", response_model=List[AuditRunRead])
async def list_audit_runs(_ = Depends(require_auditor_or_above),
    db: AsyncSession = Depends(get_session), limit: int = 50, offset: int = 0):
    result = await db.execute(
        select(AuditRun).order_by(AuditRun.created_at.desc()).limit(limit).offset(offset))
    return result.scalars().all()

@router.get("/{run_id}", response_model=AuditRunDetail)
async def get_audit_run(run_id: str, _ = Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    run = await db.get(AuditRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Audit run not found")
    results_q = await db.execute(select(AuditResult).where(AuditResult.audit_run_id == run_id))
    detail = AuditRunDetail.model_validate(run)
    detail.results = list(results_q.scalars().all())
    return detail

@router.websocket("/stream/{run_id}")
async def audit_stream(websocket: WebSocket, run_id: str,
    access_token: Optional[str] = Cookie(default=None)):
    token = access_token or websocket.query_params.get("token")
    if not token:
        await websocket.close(code=4001, reason="Unauthorized")
        return
    payload = decode_token(token)
    if not payload or payload.get("type") != "access":
        await websocket.close(code=4001, reason="Invalid token")
        return
    await websocket.accept()
    await websocket.send_json({"event_type": "stream_connected", "audit_run_id": run_id})
    try:
        async with RedisAuditSubscriber(run_id) as subscriber:
            async for event in subscriber.listen():
                try:
                    await websocket.send_json(event)
                except WebSocketDisconnect:
                    break
                if event.get("event_type") in ("audit_completed", "audit_fatal_error"):
                    await websocket.close(code=1000)
                    break
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        try:
            await websocket.send_json({"event_type": "stream_error", "message": str(exc)})
            await websocket.close(code=1011)
        except Exception:
            pass
