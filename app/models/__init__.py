from __future__ import annotations
import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Optional
from sqlmodel import Field, SQLModel

class UserRole(str, Enum):
    ADMIN = "Admin"
    AUDITOR = "Auditor"

class ComplianceFramework(str, Enum):
    PECA = "PECA"
    FBR = "FBR"
    ISO = "ISO"

class AuditStatus(str, Enum):
    PENDING = "Pending"
    RUNNING = "Running"
    COMPLETED = "Completed"
    FAILED = "Failed"

class RuleResultStatus(str, Enum):
    PASS = "Pass"
    FAIL = "Fail"
    ERROR = "Error"
    SKIPPED = "Skipped"

def _utcnow() -> datetime:
    return datetime.now(timezone.utc)

def _new_uuid() -> str:
    return str(uuid.uuid4())

class User(SQLModel, table=True):
    __tablename__ = "users"
    id: str = Field(default_factory=_new_uuid, primary_key=True)
    email: str = Field(unique=True, index=True, max_length=320)
    hashed_password: str
    role: UserRole = Field(default=UserRole.AUDITOR)
    is_active: bool = Field(default=True)
    created_at: datetime = Field(default_factory=_utcnow)
    updated_at: datetime = Field(default_factory=_utcnow)

class TargetMachine(SQLModel, table=True):
    __tablename__ = "target_machines"
    id: str = Field(default_factory=_new_uuid, primary_key=True)
    hostname: str = Field(index=True, max_length=253)
    ip_address: str = Field(max_length=45)
    ssh_port: int = Field(default=22)
    ssh_user: str = Field(default="root", max_length=64)
    encrypted_ssh_key: str
    description: Optional[str] = Field(default=None, max_length=500)
    created_by: Optional[str] = Field(default=None, foreign_key="users.id")
    created_at: datetime = Field(default_factory=_utcnow)

class ComplianceRule(SQLModel, table=True):
    __tablename__ = "compliance_rules"
    id: str = Field(default_factory=_new_uuid, primary_key=True)
    framework: ComplianceFramework
    clause_reference: str = Field(max_length=128)
    rule_tag: str = Field(unique=True, max_length=64, index=True)
    title: str = Field(max_length=256)
    technical_description: str
    target_os: str = Field(default="linux", max_length=32)
    severity: str = Field(default="High", max_length=16)
    is_active: bool = Field(default=True)
    created_at: datetime = Field(default_factory=_utcnow)

class Policy(SQLModel, table=True):
    __tablename__ = "policies"
    id: str = Field(default_factory=_new_uuid, primary_key=True)
    name: str = Field(max_length=256)
    package_name: str = Field(unique=True, index=True, max_length=256)
    framework: str = Field(default="PECA", max_length=32)
    clause_reference: str = Field(default="", max_length=128)
    description: str = Field(default="", max_length=2000)
    severity: str = Field(default="High", max_length=16)
    rego_source: str
    is_active: bool = Field(default=True)
    created_by: Optional[str] = Field(default=None, foreign_key="users.id")
    created_at: datetime = Field(default_factory=_utcnow)
    updated_at: datetime = Field(default_factory=_utcnow)

class AuditRun(SQLModel, table=True):
    __tablename__ = "audit_runs"
    id: str = Field(default_factory=_new_uuid, primary_key=True)
    initiated_by: str = Field(foreign_key="users.id")
    celery_task_id: Optional[str] = Field(default=None, index=True)
    status: AuditStatus = Field(default=AuditStatus.PENDING)
    total_rules: int = Field(default=0)
    passed_rules: int = Field(default=0)
    failed_rules: int = Field(default=0)
    error_rules: int = Field(default=0)
    started_at: Optional[datetime] = Field(default=None)
    completed_at: Optional[datetime] = Field(default=None)
    created_at: datetime = Field(default_factory=_utcnow)

class AuditResult(SQLModel, table=True):
    __tablename__ = "audit_results"
    id: str = Field(default_factory=_new_uuid, primary_key=True)
    audit_run_id: str = Field(foreign_key="audit_runs.id", index=True)
    compliance_rule_id: str = Field(foreign_key="compliance_rules.id", index=True)
    target_machine_id: str = Field(foreign_key="target_machines.id", index=True)
    status: RuleResultStatus = Field(default=RuleResultStatus.SKIPPED)
    execution_time_ms: Optional[int] = Field(default=None)
    stdout_snippet: Optional[str] = Field(default=None)
    stderr_snippet: Optional[str] = Field(default=None)
    raw_ansible_output: Optional[str] = Field(default=None)
    evaluated_at: Optional[datetime] = Field(default=None)
    created_at: datetime = Field(default_factory=_utcnow)
