from __future__ import annotations
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from app.api.deps import get_session, require_admin, require_auditor_or_above
from app.core.rego_engine import PolicySyntaxError, parse_policy
from app.models import Policy, User
from app.schemas import (
    PolicyCreate, PolicyRead, PolicyUpdate,
    PolicyValidateRequest, PolicyValidateResponse,
)

router = APIRouter(prefix="/policies", tags=["Policy Hub"])


@router.post("/validate", response_model=PolicyValidateResponse)
async def validate_policy(payload: PolicyValidateRequest, _=Depends(require_auditor_or_above)):
    """Dry-run parse of Rego-like source, no DB write. Used by the Policy Hub editor."""
    try:
        parsed = parse_policy(payload.rego_source)
    except PolicySyntaxError as exc:
        return PolicyValidateResponse(valid=False, error=str(exc))
    return PolicyValidateResponse(valid=True, package=parsed.package, rule_count=len(parsed.rules))


@router.post("/", response_model=PolicyRead, status_code=status.HTTP_201_CREATED)
async def create_policy(payload: PolicyCreate,
    current_user: User = Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    try:
        parsed = parse_policy(payload.rego_source)
    except PolicySyntaxError as exc:
        raise HTTPException(status_code=422, detail=f"Policy source is invalid: {exc}")

    if not parsed.package:
        raise HTTPException(status_code=422, detail="Policy source must declare a 'package <name>'")

    existing = await db.execute(select(Policy).where(Policy.package_name == parsed.package))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail=f"A policy with package '{parsed.package}' already exists")

    policy = Policy(
        name=payload.name,
        package_name=parsed.package,
        framework=payload.framework,
        clause_reference=payload.clause_reference,
        description=payload.description,
        severity=payload.severity,
        rego_source=payload.rego_source,
        created_by=current_user.id,
    )
    db.add(policy)
    await db.flush()
    await db.refresh(policy)
    return policy


@router.get("/", response_model=List[PolicyRead])
async def list_policies(framework: Optional[str] = None, is_active: Optional[bool] = None,
    _=Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    query = select(Policy)
    if framework:
        query = query.where(Policy.framework == framework)
    if is_active is not None:
        query = query.where(Policy.is_active == is_active)
    result = await db.execute(query.order_by(Policy.created_at.desc()))
    return result.scalars().all()


@router.get("/{policy_id}", response_model=PolicyRead)
async def get_policy(policy_id: str, _=Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    policy = await db.get(Policy, policy_id)
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    return policy


@router.patch("/{policy_id}", response_model=PolicyRead)
async def update_policy(policy_id: str, payload: PolicyUpdate,
    _=Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    policy = await db.get(Policy, policy_id)
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")

    data = payload.model_dump(exclude_unset=True)

    if "rego_source" in data:
        try:
            parsed = parse_policy(data["rego_source"])
        except PolicySyntaxError as exc:
            raise HTTPException(status_code=422, detail=f"Policy source is invalid: {exc}")
        if not parsed.package:
            raise HTTPException(status_code=422, detail="Policy source must declare a 'package <name>'")
        if parsed.package != policy.package_name:
            clash = await db.execute(select(Policy).where(Policy.package_name == parsed.package))
            if clash.scalar_one_or_none():
                raise HTTPException(status_code=409, detail=f"A policy with package '{parsed.package}' already exists")
            policy.package_name = parsed.package

    for field, value in data.items():
        setattr(policy, field, value)

    from datetime import datetime, timezone
    policy.updated_at = datetime.now(timezone.utc)
    db.add(policy)
    await db.flush()
    await db.refresh(policy)
    return policy


@router.delete("/{policy_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_policy(policy_id: str, _=Depends(require_admin), db: AsyncSession = Depends(get_session)):
    policy = await db.get(Policy, policy_id)
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    await db.delete(policy)
    return None