from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from app.api.deps import get_session, require_auditor_or_above
from app.models import ComplianceRule, User
from app.schemas import ComplianceRuleRead
from app.core.compliance_manifest import RULE_MANIFEST

router = APIRouter(prefix="/rules", tags=["Compliance Rules"])

@router.get("/", response_model=List[ComplianceRuleRead])
async def list_rules(framework: Optional[str] = None,
    _ = Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    # The checked-in manifest is the source of truth and keeps the UI useful on a
    # fresh deployment before optional database seeding has run.
    if framework:
        return [
            {"id": r["rule_tag"], "framework": r["framework"],
             "clause_reference": r["clause_reference"], "rule_tag": r["rule_tag"],
             "title": r["title"], "technical_description": r["technical_description"],
             "severity": r["severity"], "target_os": r["target_os"], "is_active": True}
            for r in RULE_MANIFEST if r["framework"].upper() == framework.upper()
        ]
    query = select(ComplianceRule).where(ComplianceRule.is_active == True)
    result = await db.execute(query)
    rows = result.scalars().all()
    if rows:
        return rows
    return [
        {"id": r["rule_tag"], "framework": r["framework"],
         "clause_reference": r["clause_reference"], "rule_tag": r["rule_tag"],
         "title": r["title"], "technical_description": r["technical_description"],
         "severity": r["severity"], "target_os": r["target_os"], "is_active": True}
        for r in RULE_MANIFEST
    ]

@router.get("/{rule_id}", response_model=ComplianceRuleRead)
async def get_rule(rule_id: str, _ = Depends(require_auditor_or_above), db: AsyncSession = Depends(get_session)):
    rule = await db.get(ComplianceRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    return rule
