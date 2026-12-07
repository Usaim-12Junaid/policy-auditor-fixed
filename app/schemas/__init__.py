from __future__ import annotations
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, EmailStr, Field, field_validator

class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int

class UserRead(BaseModel):
    id: str
    email: EmailStr
    role: str
    is_active: bool
    created_at: datetime
    model_config = {"from_attributes": True}

class TargetMachineCreate(BaseModel):
    hostname: str = Field(min_length=1, max_length=253)
    ip_address: str = Field(min_length=7, max_length=45)
    ssh_port: int = Field(default=22, ge=1, le=65535)
    ssh_user: str = Field(default="root", min_length=1, max_length=64)
    ssh_private_key_pem: str
    description: Optional[str] = Field(default=None, max_length=500)

    @field_validator("ip_address")
    @classmethod
    def validate_ip(cls, v: str) -> str:
        import ipaddress
        try:
            ipaddress.ip_address(v)
        except ValueError:
            raise ValueError(f"'{v}' is not a valid IP address")
        return v

class TargetMachineRead(BaseModel):
    id: str
    hostname: str
    ip_address: str
    ssh_port: int
    ssh_user: str
    description: Optional[str]
    created_at: datetime
    model_config = {"from_attributes": True}

class ComplianceRuleRead(BaseModel):
    id: str
    framework: str
    clause_reference: str
    rule_tag: str
    title: str
    technical_description: str
    severity: str
    target_os: str
    is_active: bool
    model_config = {"from_attributes": True}

class PolicyValidateRequest(BaseModel):
    rego_source: str = Field(min_length=1, max_length=50000)

class PolicyValidateResponse(BaseModel):
    valid: bool
    package: Optional[str] = None
    rule_count: int = 0
    error: Optional[str] = None

class PolicyCreate(PolicyValidateRequest):
    name: str = Field(min_length=1, max_length=256)
    framework: str = Field(default="PECA", max_length=32)
    clause_reference: str = Field(default="", max_length=128)
    description: str = Field(default="", max_length=2000)
    severity: str = Field(default="High", max_length=16)

class PolicyUpdate(BaseModel):
    name: Optional[str] = Field(default=None, max_length=256)
    framework: Optional[str] = Field(default=None, max_length=32)
    clause_reference: Optional[str] = Field(default=None, max_length=128)
    description: Optional[str] = Field(default=None, max_length=2000)
    severity: Optional[str] = Field(default=None, max_length=16)
    rego_source: Optional[str] = Field(default=None, max_length=50000)
    is_active: Optional[bool] = None

class PolicyRead(BaseModel):
    id: str
    name: str
    package_name: str
    framework: str
    clause_reference: str
    description: str
    severity: str
    rego_source: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}

class AuditTriggerRequest(BaseModel):
    target_machine_ids: List[str] = Field(min_length=1)
    rule_tags: Optional[List[str]] = None

class AuditRunRead(BaseModel):
    id: str
    initiated_by: str
    celery_task_id: Optional[str]
    status: str
    total_rules: int
    passed_rules: int
    failed_rules: int
    error_rules: int
    started_at: Optional[datetime]
    completed_at: Optional[datetime]
    created_at: datetime
    model_config = {"from_attributes": True}

class AuditResultRead(BaseModel):
    id: str
    audit_run_id: str
    compliance_rule_id: str
    target_machine_id: str
    status: str
    execution_time_ms: Optional[int]
    stdout_snippet: Optional[str]
    stderr_snippet: Optional[str]
    evaluated_at: Optional[datetime]
    model_config = {"from_attributes": True}

class AuditRunDetail(AuditRunRead):
    results: List[AuditResultRead] = []
