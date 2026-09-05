from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from app.api.deps import get_session, require_auditor_or_above
from app.models import ComplianceRule, User
from app.schemas import ComplianceRuleRead

router = APIRouter(prefix="/rules", tags=["Compliance Rules"])

@router.get("/", response_model=List[ComplianceRuleRead])
async def list_rules(framework: Optional[str] = None,
    _ = Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    query = select(ComplianceRule).where(ComplianceRule.is_active == True)
    if framework:
        query = query.where(ComplianceRule.framework == framework.upper())
    result = await db.execute(query)
    return result.scalars().all()

@router.get("/{rule_id}", response_model=ComplianceRuleRead)
async def get_rule(rule_id: str, _ = Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    rule = await db.get(ComplianceRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    return rule
