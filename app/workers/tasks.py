"""
tasks.py
--------
Celery task definitions for the Policy Auditor worker.

Architecture
~~~~~~~~~~~~
A Celery *chord* is used so that per-target sub-tasks can run in parallel,
with a single *finalize* callback that aggregates results once all sub-tasks
are done:

    run_audit_chord          (entry-point, fires the chord)
        └─ execute_audit_on_target  × N   (one per target machine, parallel)
        └─ finalize_audit_run            (chord callback, runs after all N finish)

DB access inside Celery tasks uses a **synchronous** SQLAlchemy session
(psycopg2, not asyncpg) because Celery workers run in a regular sync context.
The async engine used by FastAPI is deliberately kept separate.

Ansible execution
~~~~~~~~~~~~~~~~~
ansible-runner is used so we can capture stdout/stderr cleanly and avoid
shell-injection.  Each check launches a one-play playbook generated in-memory.
"""

from __future__ import annotations

import json
import os
import tempfile
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from celery import chord, shared_task
from celery.utils.log import get_task_logger
from sqlalchemy import create_engine, update
from sqlalchemy.orm import Session, sessionmaker

from app.core.compliance_manifest import RULE_MANIFEST, get_rule
from app.core.config import settings
from app.core.security import decrypt_secret
from app.models import AuditResult, AuditRun, AuditStatus, ComplianceRule, RuleResultStatus, TargetMachine
from app.services.redis_manager import publish_event_sync
from app.workers.celery_app import celery_app

logger = get_task_logger(__name__)

# ---------------------------------------------------------------------------
# Synchronous DB engine for worker tasks
# ---------------------------------------------------------------------------
# Convert asyncpg URL → psycopg2 URL so we can use a sync session inside
# Celery workers without running an event loop.

def _sync_db_url() -> str:
    url = settings.DATABASE_URL
    if url.startswith("sqlite+aiosqlite://"):
        return url.replace("sqlite+aiosqlite://", "sqlite+pysqlite://", 1)
    # Replace asyncpg driver with psycopg2
    return url.replace("postgresql+asyncpg://", "postgresql+psycopg2://")


_worker_db_url = _sync_db_url()
_sync_engine = (
    create_engine(_worker_db_url)
    if _worker_db_url.startswith("sqlite")
    else create_engine(_worker_db_url, pool_size=5, max_overflow=10, pool_pre_ping=True)
)
SyncSession = sessionmaker(bind=_sync_engine, expire_on_commit=False)


def _get_db() -> Session:
    return SyncSession()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _publish(audit_run_id: str, event_type: str, **extra) -> None:
    """Fire-and-forget Redis publish; swallow errors so they never kill a task."""
    try:
        publish_event_sync(audit_run_id, {"event_type": event_type, "audit_run_id": audit_run_id, **extra})
    except Exception as exc:  # noqa: BLE001
        logger.warning("Redis publish failed (%s): %s", event_type, exc)


def _build_ansible_playbook(
    target_ip: str,
    ssh_user: str,
    ssh_port: int,
    ssh_key_path: str,
    rule: Dict[str, Any],
) -> str:
    """Return a minimal single-play Ansible playbook as a YAML string."""
    module = rule.get("ansible_module", "ansible.builtin.command")
    args = rule.get("ansible_args", {})

    # Render module args as YAML key: value pairs
    args_lines = "\n".join(f"          {k}: {json.dumps(v)}" for k, v in args.items())

    return f"""---
- name: "Policy check: {rule['rule_tag']}"
  hosts: target
  gather_facts: false
  tasks:
    - name: "{rule['title']}"
      {module}:
{args_lines}
      register: check_result
      ignore_errors: true
    - name: Fail if check returned non-zero
      ansible.builtin.fail:
        msg: "Check failed: {{{{ check_result.stderr | default('non-zero exit') }}}}"
      when: check_result.rc is defined and check_result.rc != 0
"""


def _run_ansible_check(
    target: TargetMachine,
    rule: Dict[str, Any],
    decrypted_key: str,
) -> Dict[str, Any]:
    """
    Execute a single Ansible check against *target* for *rule*.
    Returns a dict with keys: status, stdout_snippet, stderr_snippet, raw_output, execution_time_ms.
    """
    import ansible_runner  # imported lazily – not available in tests without install

    with tempfile.TemporaryDirectory(prefix="auditor_") as tmpdir:
        # Write SSH private key
        key_path = os.path.join(tmpdir, "id_rsa")
        with open(key_path, "w") as fh:
            fh.write(decrypted_key)
        os.chmod(key_path, 0o600)

        # Write inventory
        inventory_dir = os.path.join(tmpdir, "inventory")
        os.makedirs(inventory_dir, exist_ok=True)
        inventory_content = (
            f"[target]\n"
            f"{target.ip_address} "
            f"ansible_port={target.ssh_port} "
            f"ansible_user={target.ssh_user} "
            f"ansible_ssh_private_key_file={key_path} "
            f"ansible_ssh_common_args='-o StrictHostKeyChecking=no'\n"
        )
        with open(os.path.join(inventory_dir, "hosts"), "w") as fh:
            fh.write(inventory_content)

        # Write playbook
        playbook_path = os.path.join(tmpdir, "playbook.yml")
        with open(playbook_path, "w") as fh:
            fh.write(_build_ansible_playbook(
                target_ip=target.ip_address,
                ssh_user=target.ssh_user,
                ssh_port=target.ssh_port,
                ssh_key_path=key_path,
                rule=rule,
            ))

        t0 = time.monotonic()
        try:
            result = ansible_runner.run(
                private_data_dir=tmpdir,
                playbook="playbook.yml",
                inventory=os.path.join(inventory_dir, "hosts"),
                quiet=True,
                cancel_callback=None,
            )
            elapsed_ms = int((time.monotonic() - t0) * 1000)

            stdout = result.stdout.read() if result.stdout else ""
            stderr = result.stderr.read() if result.stderr else ""

            if result.rc == 0:
                status = RuleResultStatus.PASS
            else:
                status = RuleResultStatus.FAIL

            return {
                "status": status,
                "stdout_snippet": stdout[:2000],
                "stderr_snippet": stderr[:2000],
                "raw_ansible_output": stdout[:8000],
                "execution_time_ms": elapsed_ms,
            }

        except Exception as exc:  # noqa: BLE001
            elapsed_ms = int((time.monotonic() - t0) * 1000)
            return {
                "status": RuleResultStatus.ERROR,
                "stdout_snippet": None,
                "stderr_snippet": str(exc)[:2000],
                "raw_ansible_output": None,
                "execution_time_ms": elapsed_ms,
            }


# ---------------------------------------------------------------------------
# Celery tasks
# ---------------------------------------------------------------------------

@celery_app.task(
    bind=True,
    name="app.workers.tasks.run_audit_chord",
    max_retries=0,
    queue="audit_queue",
)
def run_audit_chord(
    self,
    audit_run_id: str,
    target_machine_ids: List[str],
    rule_tags: Optional[List[str]] = None,
) -> str:
    """
    Entry-point task.  Resolves targets + rules, marks the AuditRun as Running,
    then dispatches a chord of per-target sub-tasks with a finalize callback.
    """
    logger.info("Starting audit run %s", audit_run_id)

    with _get_db() as db:
        audit_run: Optional[AuditRun] = db.get(AuditRun, audit_run_id)
        if not audit_run:
            logger.error("AuditRun %s not found – aborting", audit_run_id)
            return audit_run_id

        # Resolve active rules
        if rule_tags:
            active_rules = [r for r in RULE_MANIFEST if r["rule_tag"] in rule_tags]
        else:
            active_rules = list(RULE_MANIFEST)

        # Persist rule objects to DB (idempotent upsert by rule_tag)
        for rule_def in active_rules:
            existing = (
                db.query(ComplianceRule)
                .filter_by(rule_tag=rule_def["rule_tag"])
                .one_or_none()
            )
            if not existing:
                db.add(ComplianceRule(
                    framework=rule_def["framework"],
                    clause_reference=rule_def["clause_reference"],
                    rule_tag=rule_def["rule_tag"],
                    title=rule_def["title"],
                    technical_description=rule_def["technical_description"],
                    target_os=rule_def["target_os"],
                    severity=rule_def["severity"],
                ))
        db.commit()

        total = len(target_machine_ids) * len(active_rules)
        audit_run.status = AuditStatus.RUNNING
        audit_run.total_rules = total
        audit_run.started_at = _utcnow()
        db.commit()

    _publish(audit_run_id, "audit_started", total_checks=total)

    rule_tag_list = [r["rule_tag"] for r in active_rules]

    # Build chord header: one sub-task per (target × rule) combination
    sub_tasks = [
        execute_audit_on_target.s(
            audit_run_id=audit_run_id,
            target_machine_id=target_id,
            rule_tags=rule_tag_list,
        )
        for target_id in target_machine_ids
    ]

    callback = finalize_audit_run.s(audit_run_id=audit_run_id)
    chord(sub_tasks)(callback)

    return audit_run_id


@celery_app.task(
    bind=True,
    name="app.workers.tasks.execute_audit_on_target",
    max_retries=2,
    default_retry_delay=30,
    queue="audit_queue",
)
def execute_audit_on_target(
    self,
    audit_run_id: str,
    target_machine_id: str,
    rule_tags: List[str],
) -> Dict[str, Any]:
    """
    Run every rule in *rule_tags* against a single target machine.
    Returns a summary dict consumed by the chord callback.
    """
    summary = {"passed": 0, "failed": 0, "errors": 0, "target_machine_id": target_machine_id}

    with _get_db() as db:
        target: Optional[TargetMachine] = db.get(TargetMachine, target_machine_id)
        if not target:
            logger.error("TargetMachine %s not found", target_machine_id)
            return summary

        try:
            decrypted_key = decrypt_secret(target.encrypted_ssh_key)
        except Exception as exc:  # noqa: BLE001
            logger.error("Cannot decrypt SSH key for target %s: %s", target_machine_id, exc)
            return summary

        for tag in rule_tags:
            rule_def = get_rule(tag)
            if not rule_def:
                logger.warning("Unknown rule tag %s – skipping", tag)
                continue

            # Fetch or create the ComplianceRule DB row
            compliance_rule: Optional[ComplianceRule] = (
                db.query(ComplianceRule).filter_by(rule_tag=tag).one_or_none()
            )
            if not compliance_rule:
                logger.warning("ComplianceRule row missing for tag %s – skipping", tag)
                continue

            check = _run_ansible_check(target, rule_def, decrypted_key)
            status: RuleResultStatus = check["status"]

            result_row = AuditResult(
                audit_run_id=audit_run_id,
                compliance_rule_id=compliance_rule.id,
                target_machine_id=target_machine_id,
                status=status,
                execution_time_ms=check["execution_time_ms"],
                stdout_snippet=check["stdout_snippet"],
                stderr_snippet=check["stderr_snippet"],
                raw_ansible_output=check["raw_ansible_output"],
                evaluated_at=_utcnow(),
            )
            db.add(result_row)
            db.commit()
            db.refresh(result_row)

            if status == RuleResultStatus.PASS:
                summary["passed"] += 1
            elif status == RuleResultStatus.FAIL:
                summary["failed"] += 1
            else:
                summary["errors"] += 1

            _publish(
                audit_run_id,
                "rule_result",
                target_machine_id=target_machine_id,
                rule_tag=tag,
                status=status.value,
                execution_time_ms=check["execution_time_ms"],
            )

    return summary


@celery_app.task(
    bind=True,
    name="app.workers.tasks.finalize_audit_run",
    max_retries=3,
    default_retry_delay=10,
    queue="audit_queue",
)
def finalize_audit_run(
    self,
    sub_task_results: List[Dict[str, Any]],
    audit_run_id: str,
) -> None:
    """
    Chord callback.  Aggregates per-target summaries into the AuditRun record
    and publishes a final event.
    """
    logger.info("Finalizing audit run %s", audit_run_id)

    total_passed = sum(r.get("passed", 0) for r in sub_task_results if r)
    total_failed = sum(r.get("failed", 0) for r in sub_task_results if r)
    total_errors = sum(r.get("errors", 0) for r in sub_task_results if r)

    try:
        with _get_db() as db:
            db.execute(
                update(AuditRun)
                .where(AuditRun.id == audit_run_id)
                .values(
                    status=AuditStatus.COMPLETED,
                    passed_rules=total_passed,
                    failed_rules=total_failed,
                    error_rules=total_errors,
                    completed_at=_utcnow(),
                )
            )
            db.commit()

        _publish(
            audit_run_id,
            "audit_completed",
            passed=total_passed,
            failed=total_failed,
            errors=total_errors,
        )
        logger.info(
            "Audit run %s completed: passed=%d failed=%d errors=%d",
            audit_run_id, total_passed, total_failed, total_errors,
        )

    except Exception as exc:  # noqa: BLE001
        logger.exception("Failed to finalize audit run %s: %s", audit_run_id, exc)
        try:
            with _get_db() as db:
                db.execute(
                    update(AuditRun)
                    .where(AuditRun.id == audit_run_id)
                    .values(status=AuditStatus.FAILED, completed_at=_utcnow())
                )
                db.commit()
        except Exception:  # noqa: BLE001
            pass

        _publish(audit_run_id, "audit_fatal_error", message=str(exc))
        raise self.retry(exc=exc)
