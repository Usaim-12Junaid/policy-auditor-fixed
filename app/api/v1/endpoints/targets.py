from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from app.api.deps import get_session, require_admin, require_auditor_or_above
from app.core.security import encrypt_secret
from app.models import TargetMachine, User
from app.schemas import TargetMachineCreate, TargetMachineRead

router = APIRouter(prefix="/targets", tags=["Target Machines"])

@router.post("/", response_model=TargetMachineRead, status_code=status.HTTP_201_CREATED)
async def create_target(payload: TargetMachineCreate,
    current_user: User = Depends(require_admin), db: AsyncSession = Depends(get_session)):
    result = await db.execute(select(TargetMachine).where(TargetMachine.hostname == payload.hostname))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=409, detail=f"Target '{payload.hostname}' already exists")
    target = TargetMachine(
        hostname=payload.hostname, ip_address=payload.ip_address,
        ssh_port=payload.ssh_port, ssh_user=payload.ssh_user,
        encrypted_ssh_key=encrypt_secret(payload.ssh_private_key_pem),
        description=payload.description, created_by=current_user.id)
    db.add(target)
    await db.flush()
    await db.refresh(target)
    return target

@router.get("/", response_model=List[TargetMachineRead])
async def list_targets(_ = Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    result = await db.execute(select(TargetMachine))
    return result.scalars().all()

@router.get("/{target_id}", response_model=TargetMachineRead)
async def get_target(target_id: str, _ = Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    target = await db.get(TargetMachine, target_id)
    if not target:
        raise HTTPException(status_code=404, detail="Target not found")
    return target

@router.delete("/{target_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_target(target_id: str, _ = Depends(require_admin), db: AsyncSession = Depends(get_session)):
    target = await db.get(TargetMachine, target_id)
    if not target:
        raise HTTPException(status_code=404, detail="Target not found")
    await db.delete(target)
