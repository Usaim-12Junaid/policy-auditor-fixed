from __future__ import annotations
import uuid, yaml, json
import asyncio
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from app.api.deps import get_session, require_auditor_or_above
from app.models import User, AuditRun, AuditStatus

router = APIRouter(prefix='/scans', tags=['Scans'])


def _now():
    return datetime.now(timezone.utc)


def run_yaml_check(rule: dict, input_data: dict) -> list[str]:
    check = rule.get('yaml_check')
    if not check:
        return []
    field = check.get('field')
    op = check.get('op')
    expected = check.get('value')
    msg = check.get('msg', f"Rule {rule['rule_tag']} failed")
    violations = []

    if op == 'no_public_bucket':
        for r in input_data.get('resources', []):
            if r.get('type') == 'aws_s3_bucket' and r.get('acl') == 'public-read':
                violations.append(f"Failed: Bucket '{r.get('name')}' is public-read. {msg}")
        return violations

    if op == 'no_public_ip_critical':
        for r in input_data.get('resources', []):
            if r.get('type') == 'aws_instance' and r.get('public_ip') and r.get('criticality') == 'high':
                violations.append(f"Failed: Instance '{r.get('name')}' has public IP. {msg}")
        return violations

    if op == 'no_open_ssh':
        for r in input_data.get('resources', []):
            if r.get('type') == 'aws_security_group_rule' and r.get('cidr') == '0.0.0.0/0' and r.get('from_port') == 22:
                violations.append(f"Failed: Rule '{r.get('name')}' opens SSH to internet. {msg}")
        return violations

    if op == 'no_wildcard_iam':
        for r in input_data.get('resources', []):
            if r.get('type') == 'iam_policy' and r.get('wildcard_action'):
                violations.append(f"Failed: IAM policy '{r.get('name')}' has wildcard. {msg}")
        return violations

    val = input_data.get(field)

    if op == 'truthy':
        if not val:
            violations.append(f"Failed: '{field}' is {val!r}. {msg}")
    elif op == 'eq':
        if str(val).lower() != str(expected).lower():
            violations.append(f"Failed: '{field}' is '{val}', expected '{expected}'. {msg}")
    elif op == 'not_eq':
        if str(val).lower() == str(expected).lower():
            violations.append(f"Failed: '{field}' is '{val}' (forbidden). {msg}")
    elif op == 'gte':
        if val is None or val < expected:
            violations.append(f"Failed: '{field}' is {val}, must be >= {expected}. {msg}")
    elif op == 'lte':
        if val is None or val > expected:
            violations.append(f"Failed: '{field}' is {val}, must be <= {expected}. {msg}")
    elif op == 'not_in':
        if val in (expected or []):
            violations.append(f"Failed: '{field}' is '{val}' (forbidden). {msg}")

    return violations


@router.post('/upload')
async def upload_scan_file(
    file: UploadFile = File(...),
    current_user: User = Depends(require_auditor_or_above),
    db: AsyncSession = Depends(get_session),
):
    allowed = {'.yaml', '.yml', '.json'}
    ext = '.' + file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
    if ext not in allowed:
        raise HTTPException(status_code=400, detail='Only .yaml, .yml, or .json files are accepted')

    content = await file.read(2 * 1024 * 1024 + 1)
    await file.close()
    if len(content) > 2 * 1024 * 1024:
        raise HTTPException(status_code=400, detail='File too large - maximum 2MB')

    if len(content) > 2 * 1024 * 1024:
        raise HTTPException(status_code=400, detail='File too large - maximum 2MB')
    if not content:
        raise HTTPException(status_code=400, detail='File is empty')
    try:
        if ext == '.json':
            input_data = json.loads(content)
        else:
            docs = list(yaml.safe_load_all(content))
            docs = [d for d in docs if d is not None]
            if not docs:
                raise HTTPException(status_code=400, detail='File is empty')
            input_data = docs[0] if len(docs) == 1 else {'documents': docs}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f'Failed to parse file: {e}')
    if not isinstance(input_data, dict):
        raise HTTPException(status_code=400, detail='Scan document must contain a JSON/YAML object')

    from app.core.compliance_manifest import RULE_MANIFEST

    findings = []
    passed = failed = errors = 0

    for rule in RULE_MANIFEST:
        if not rule.get('yaml_check'):
            continue
        violations = run_yaml_check(rule, input_data)
        check = rule['yaml_check']
        # Missing required data is unknown, never a successful compliance result.
        collection_check = check['op'] in {
            'no_public_bucket', 'no_public_ip_critical', 'no_open_ssh', 'no_wildcard_iam'
        }
        missing = ('resources' not in input_data) if collection_check else (
            bool(check.get('field')) and check['field'] not in input_data
        )
        status = 'Error' if missing else ('Fail' if violations else 'Pass')
        if missing:
            violations = [f"Unable to evaluate: required field '{check['field']}' is missing."]
        if missing:
            errors += 1
        elif violations:
            failed += 1
        else:
            passed += 1
        findings.append({
            'rule_tag': rule.get('rule_tag'),
            'status': status,
            'messages': violations,
        })

    total = passed + failed
    now = _now()

    audit_run = AuditRun(
        initiated_by=current_user.id,
        status=AuditStatus.COMPLETED,
        total_rules=total,
        passed_rules=passed,
        failed_rules=failed,
        error_rules=errors,
        started_at=now,
        completed_at=now,
    )
    db.add(audit_run)
    await db.commit()
    await db.refresh(audit_run)

    return {
        'id': audit_run.id,
        'initiated_by': str(current_user.id),
        'filename': file.filename,
        'status': 'completed',
        'total_policies': total,
        'passed_policies': passed,
        'failed_policies': failed,
        'error_policies': errors,
        'started_at': now.isoformat(),
        'completed_at': now.isoformat(),
        'created_at': now.isoformat(),
        'findings': [
            {
                'id': str(uuid.uuid4()),
                'policy_id': f['rule_tag'],
                'status': f['status'],
                'messages': f['messages'],
                'error_detail': None,
                'evaluated_at': now.isoformat(),
            }
            for f in findings
        ],
    }


@router.get('/')
async def list_scan_runs(
    current_user: User = Depends(require_auditor_or_above),
    db: AsyncSession = Depends(get_session),
):
    result = await db.execute(
        select(AuditRun)
        .order_by(AuditRun.created_at.desc())
        .limit(50)
    )
    return result.scalars().all()
