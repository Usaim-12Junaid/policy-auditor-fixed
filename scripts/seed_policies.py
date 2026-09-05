#!/usr/bin/env python3
import asyncio
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlmodel import select
from app.core.rego_engine import parse_policy
from app.db.engine import AsyncSessionLocal, init_db
from app.models import Policy

logging.basicConfig(level=logging.INFO, format="%(levelname)s | %(message)s")
logger = logging.getLogger("seed_policies")

SEED_POLICIES = [

    # ------------------------------------------------------------------
    # PECA — Prevention of Electronic Crimes Act, 2016
    # ------------------------------------------------------------------
    {
        "name": "Database Encryption at Rest",
        "framework": "PECA", "clause_reference": "PECA-2016 Sec. 5", "severity": "Critical",
        "description": "Database resources must have storage encryption enabled.",
        "rego_source": """package peca.database_encryption

deny[msg] {
    input.resource_type == "aws_db_instance"
    input.storage_encrypted == false
    msg := "Failed: Database encryption is missing according to PECA regulations"
}""",
    },
    {
        "name": "Root SSH Login Permitted",
        "framework": "PECA", "clause_reference": "PECA-2016 Sec. 5", "severity": "High",
        "description": "sshd configuration must not permit root login.",
        "rego_source": """package peca.ssh_root_login

deny[msg] {
    input.PermitRootLogin == "yes"
    msg := "Failed: SSH PermitRootLogin is enabled, violating PECA hardening baseline"
}""",
    },
    {
        "name": "Volume Encryption at Rest",
        "framework": "PECA", "clause_reference": "PECA-2016 Sec. 5", "severity": "Critical",
        "description": "Every storage volume in the file must be encrypted.",
        "rego_source": """package peca.volume_encryption

deny[msg] {
    v := input.resources[_]
    v.type == "aws_ebs_volume"
    v.encrypted == false
    msg := sprintf("Failed: Volume %v is not encrypted at rest, violating PECA Sec. 5", [v.name])
}""",
    },
    {
        "name": "TLS Not Enforced in Transit",
        "framework": "PECA", "clause_reference": "PECA-2016 Sec. 5", "severity": "High",
        "description": "Data in transit must be protected with TLS.",
        "rego_source": """package peca.data_in_transit_tls

deny[msg] {
    input.enforce_tls == false
    msg := "Failed: TLS enforcement is disabled, violating PECA data-in-transit requirement"
}""",
    },
    {
        "name": "Audit Logging Disabled",
        "framework": "PECA", "clause_reference": "PECA-2016 Sec. 29", "severity": "High",
        "description": "Systems must keep audit logs for investigation purposes.",
        "rego_source": """package peca.audit_logging_disabled

deny[msg] {
    input.logging_enabled == false
    msg := "Failed: Audit logging is disabled, violating PECA Sec. 29 evidentiary requirements"
}""",
    },
    {
        "name": "Multi-Factor Authentication Not Enforced",
        "framework": "PECA", "clause_reference": "PECA-2016 Sec. 5", "severity": "High",
        "description": "Administrative access must require multi-factor authentication.",
        "rego_source": """package peca.mfa_not_enforced

deny[msg] {
    input.mfa_enabled == false
    msg := "Failed: Multi-factor authentication is not enforced, violating PECA access-control baseline"
}""",
    },
    {
        "name": "Critical Infrastructure Exposed with Public IP",
        "framework": "PECA", "clause_reference": "PECA-2016 Sec. 6", "severity": "Critical",
        "description": "Resources tagged as critical infrastructure must not have a public IP.",
        "rego_source": """package peca.public_ip_critical_infra

deny[msg] {
    r := input.resources[_]
    r.type == "aws_instance"
    r.public_ip == true
    r.criticality == "high"
    msg := sprintf("Failed: Critical resource %v is exposed with a public IP, violating PECA Sec. 6", [r.name])
}""",
    },
    {
        "name": "Weak Password Policy",
        "framework": "PECA", "clause_reference": "PECA-2016 Sec. 5", "severity": "Medium",
        "description": "Minimum password length must be at least 8 characters.",
        "rego_source": """package peca.weak_password_policy

deny[msg] {
    input.min_password_length < 8
    msg := "Failed: Minimum password length is below 8 characters, violating PECA baseline"
}""",
    },
    {
        "name": "Unrestricted Firewall Ingress on SSH",
        "framework": "PECA", "clause_reference": "PECA-2016 Sec. 6", "severity": "Critical",
        "description": "SSH port 22 must not be open to the entire internet (0.0.0.0/0).",
        "rego_source": """package peca.unrestricted_firewall_ingress

deny[msg] {
    rule := input.resources[_]
    rule.type == "aws_security_group_rule"
    rule.cidr == "0.0.0.0/0"
    rule.from_port == 22
    msg := sprintf("Failed: Security group rule %v opens SSH to 0.0.0.0/0, violating PECA Sec. 6", [rule.name])
}""",
    },
    {
        "name": "Data Retention Policy Missing",
        "framework": "PECA", "clause_reference": "PECA-2016 Sec. 29", "severity": "Medium",
        "description": "A data retention policy must be declared for evidentiary preservation.",
        "rego_source": """package peca.data_retention_missing

deny[msg] {
    not input.retention_policy
    msg := "Failed: No data retention policy declared, violating PECA Sec. 29"
}""",
    },
    {
        "name": "Unencrypted Backup",
        "framework": "PECA", "clause_reference": "PECA-2016 Sec. 5", "severity": "High",
        "description": "Backups must be encrypted, not just live data.",
        "rego_source": """package peca.unencrypted_backup

deny[msg] {
    input.backup_encrypted == false
    msg := "Failed: Backups are not encrypted, violating PECA data protection baseline"
}""",
    },

    # ------------------------------------------------------------------
    # FBR — Federal Board of Revenue data security guidelines
    # ------------------------------------------------------------------
    {
        "name": "Hardcoded Secret in Config",
        "framework": "FBR", "clause_reference": "FBR Data Security Guideline 3.2", "severity": "Critical",
        "description": "Plaintext password/secret fields must not appear in configuration.",
        "rego_source": """package fbr.hardcoded_secret

deny[msg] {
    input.password
    msg := "Failed: Hardcoded plaintext password field found in configuration"
}

deny[msg] {
    count(input.secrets) > 0
    msg := "Failed: Plaintext 'secrets' block found in configuration"
}""",
    },
    {
        "name": "Taxpayer Data Not Encrypted",
        "framework": "FBR", "clause_reference": "FBR Data Security Guideline 2.1", "severity": "Critical",
        "description": "Any dataset containing PII/taxpayer data must be encrypted.",
        "rego_source": """package fbr.pii_data_encryption

deny[msg] {
    input.contains_pii == true
    input.encrypted == false
    msg := "Failed: Dataset contains PII but is not encrypted, violating FBR Guideline 2.1"
}""",
    },
    {
        "name": "Role-Based Access Control Missing",
        "framework": "FBR", "clause_reference": "FBR Data Security Guideline 4.1", "severity": "High",
        "description": "Systems handling tax data must enforce role-based access control.",
        "rego_source": """package fbr.access_control_missing

deny[msg] {
    input.rbac_enabled == false
    msg := "Failed: Role-based access control is disabled, violating FBR Guideline 4.1"
}""",
    },
    {
        "name": "Transaction Logging Disabled",
        "framework": "FBR", "clause_reference": "FBR Data Security Guideline 5.3", "severity": "High",
        "description": "All financial transactions must be logged for audit purposes.",
        "rego_source": """package fbr.transaction_logging_disabled

deny[msg] {
    input.transaction_logging == false
    msg := "Failed: Transaction logging is disabled, violating FBR Guideline 5.3"
}""",
    },
    {
        "name": "Backup Frequency Too Low",
        "framework": "FBR", "clause_reference": "FBR Data Security Guideline 6.1", "severity": "Medium",
        "description": "Financial data must be backed up at least once every 24 hours.",
        "rego_source": """package fbr.backup_frequency_low

deny[msg] {
    input.backup_frequency_hours > 24
    msg := "Failed: Backup frequency exceeds 24 hours, violating FBR Guideline 6.1"
}""",
    },
    {
        "name": "Unencrypted API Endpoint",
        "framework": "FBR", "clause_reference": "FBR Data Security Guideline 2.4", "severity": "High",
        "description": "API endpoints exposing tax data must require TLS.",
        "rego_source": """package fbr.unencrypted_api_endpoint

deny[msg] {
    ep := input.resources[_]
    ep.type == "api_endpoint"
    ep.tls_enabled == false
    msg := sprintf("Failed: API endpoint %v does not enforce TLS, violating FBR Guideline 2.4", [ep.name])
}""",
    },
    {
        "name": "Excessive Data Retention",
        "framework": "FBR", "clause_reference": "FBR Data Security Guideline 7.2", "severity": "Low",
        "description": "Taxpayer records should not be retained beyond 7 years without justification.",
        "rego_source": """package fbr.excessive_data_retention

deny[msg] {
    input.retention_years > 7
    msg := "Failed: Data retention period exceeds 7 years, violating FBR Guideline 7.2"
}""",
    },
    {
        "name": "Unconsented Third-Party Data Sharing",
        "framework": "FBR", "clause_reference": "FBR Data Security Guideline 8.1", "severity": "Critical",
        "description": "Sharing taxpayer data with third parties requires documented consent.",
        "rego_source": """package fbr.third_party_sharing_unconsented

deny[msg] {
    input.third_party_sharing == true
    not input.consent_obtained
    msg := "Failed: Third-party data sharing is enabled without documented consent, violating FBR Guideline 8.1"
}""",
    },
    {
        "name": "Weak Encryption Algorithm",
        "framework": "FBR", "clause_reference": "FBR Data Security Guideline 2.2", "severity": "High",
        "description": "Deprecated algorithms such as DES must not be used.",
        "rego_source": """package fbr.weak_encryption_algorithm

deny[msg] {
    input.encryption_algorithm == "DES"
    msg := "Failed: Deprecated encryption algorithm DES in use, violating FBR Guideline 2.2"
}""",
    },
    {
        "name": "PII Fields Not Masked",
        "framework": "FBR", "clause_reference": "FBR Data Security Guideline 2.5", "severity": "Medium",
        "description": "PII fields shown in reports/UI must be masked.",
        "rego_source": """package fbr.missing_data_masking

deny[msg] {
    input.pii_fields_masked == false
    msg := "Failed: PII fields are not masked, violating FBR Guideline 2.5"
}""",
    },
    {
        "name": "Session Timeout Too Long",
        "framework": "FBR", "clause_reference": "FBR Data Security Guideline 4.3", "severity": "Low",
        "description": "Idle sessions must time out within 60 minutes.",
        "rego_source": """package fbr.session_timeout_excessive

deny[msg] {
    input.session_timeout_minutes > 60
    msg := "Failed: Session timeout exceeds 60 minutes, violating FBR Guideline 4.3"
}""",
    },# ------------------------------------------------------------------
    # ISO/IEC 27001:2013 — Annex A controls
    # ------------------------------------------------------------------
    {
        "name": "Publicly Readable Storage Bucket",
        "framework": "ISO", "clause_reference": "ISO 27001 A.9.4.1", "severity": "High",
        "description": "Storage buckets must not have a public-read ACL.",
        "rego_source": """package iso.public_bucket

deny[msg] {
    r := input.resources[_]
    r.type == "aws_s3_bucket"
    r.acl == "public-read"
    msg := sprintf("Failed: Bucket %v is publicly readable, violating ISO 27001 A.9.4.1", [r.name])
}""",
    },
    {
        "name": "Missing Resource Tags",
        "framework": "ISO", "clause_reference": "ISO 27001 A.8.1.1", "severity": "Low",
        "description": "Every resource must carry an 'environment' tag for asset inventory.",
        "rego_source": """package iso.missing_tags

deny[msg] {
    r := input.resources[_]
    not r.tags.environment
    msg := sprintf("Failed: Resource %v is missing an 'environment' tag, violating ISO 27001 A.8.1.1", [r.name])
}""",
    },
    {
        "name": "Access Rights Review Missing",
        "framework": "ISO", "clause_reference": "ISO 27001 A.9.2.5", "severity": "Medium",
        "description": "Periodic access rights reviews must be enabled.",
        "rego_source": """package iso.access_review_missing

deny[msg] {
    input.access_review_enabled == false
    msg := "Failed: Periodic access rights review is disabled, violating ISO 27001 A.9.2.5"
}""",
    },
    {
        "name": "Change Management Process Missing",
        "framework": "ISO", "clause_reference": "ISO 27001 A.12.1.2", "severity": "Medium",
        "description": "A documented change management process must be in place.",
        "rego_source": """package iso.change_management_missing

deny[msg] {
    input.change_management_process == false
    msg := "Failed: No change management process defined, violating ISO 27001 A.12.1.2"
}""",
    },
    {
        "name": "Vulnerability Scanning Disabled",
        "framework": "ISO", "clause_reference": "ISO 27001 A.12.6.1", "severity": "High",
        "description": "Systems must be regularly scanned for known vulnerabilities.",
        "rego_source": """package iso.vulnerability_scanning_disabled

deny[msg] {
    input.vulnerability_scanning == false
    msg := "Failed: Vulnerability scanning is disabled, violating ISO 27001 A.12.6.1"
}""",
    },
    {
        "name": "Incident Response Plan Missing",
        "framework": "ISO", "clause_reference": "ISO 27001 A.16.1.1", "severity": "High",
        "description": "A documented incident response plan must exist.",
        "rego_source": """package iso.incident_response_plan_missing

deny[msg] {
    not input.incident_response_plan
    msg := "Failed: No incident response plan defined, violating ISO 27001 A.16.1.1"
}""",
    },
    {
        "name": "Asset Owner Not Documented",
        "framework": "ISO", "clause_reference": "ISO 27001 A.8.1.2", "severity": "Low",
        "description": "Every resource must have a documented asset owner.",
        "rego_source": """package iso.asset_owner_missing

deny[msg] {
    r := input.resources[_]
    not r.owner
    msg := sprintf("Failed: Resource %v has no documented asset owner, violating ISO 27001 A.8.1.2", [r.name])
}""",
    },
    {
        "name": "Encryption Key Rotation Disabled",
        "framework": "ISO", "clause_reference": "ISO 27001 A.10.1.1", "severity": "Medium",
        "description": "Encryption keys must be rotated automatically.",
        "rego_source": """package iso.key_rotation_disabled

deny[msg] {
    input.key_rotation_enabled == false
    msg := "Failed: Automatic encryption key rotation is disabled, violating ISO 27001 A.10.1.1"
}""",
    },
    {
        "name": "Physical Security Controls Undocumented",
        "framework": "ISO", "clause_reference": "ISO 27001 A.11.1.1", "severity": "Low",
        "description": "Physical security controls for hosting facilities must be documented.",
        "rego_source": """package iso.physical_security_undocumented

deny[msg] {
    not input.physical_security_controls
    msg := "Failed: Physical security controls are not documented, violating ISO 27001 A.11.1.1"
}""",
    },
    {
        "name": "Supplier Security Review Missing",
        "framework": "ISO", "clause_reference": "ISO 27001 A.15.2.1", "severity": "Medium",
        "description": "Third-party suppliers must undergo a security review.",
        "rego_source": """package iso.supplier_security_review_missing

deny[msg] {
    input.third_party_review == false
    msg := "Failed: Supplier security review is not performed, violating ISO 27001 A.15.2.1"
}""",
    },
    {
        "name": "Clock Synchronization Disabled",
        "framework": "ISO", "clause_reference": "ISO 27001 A.12.4.4", "severity": "Low",
        "description": "System clocks must be synchronised (e.g. via NTP) for reliable log correlation.",
        "rego_source": """package iso.clock_sync_disabled

deny[msg] {
    input.ntp_enabled == false
    msg := "Failed: Clock synchronization (NTP) is disabled, violating ISO 27001 A.12.4.4"
}""",
    },

    # ------------------------------------------------------------------
    # NIST SP 800-53 / Cybersecurity Framework
    # ------------------------------------------------------------------
    {
        "name": "Least Privilege Violation (Wildcard IAM Action)",
        "framework": "NIST", "clause_reference": "NIST 800-53 AC-6", "severity": "Critical",
        "description": "IAM policies must not grant wildcard ('*') actions.",
        "rego_source": """package nist.least_privilege_violation

deny[msg] {
    p := input.resources[_]
    p.type == "iam_policy"
    p.wildcard_action == true
    msg := sprintf("Failed: IAM policy %v grants wildcard actions, violating NIST 800-53 AC-6", [p.name])
}""",
    },
    {
        "name": "Boundary Protection Missing",
        "framework": "NIST", "clause_reference": "NIST 800-53 SC-7", "severity": "High",
        "description": "A firewall/boundary protection mechanism must be enabled.",
        "rego_source": """package nist.boundary_protection_missing

deny[msg] {
    input.firewall_enabled == false
    msg := "Failed: Boundary protection (firewall) is disabled, violating NIST 800-53 SC-7"
}""",
    },
    {
        "name": "Continuous Monitoring Disabled",
        "framework": "NIST", "clause_reference": "NIST 800-53 CA-7", "severity": "Medium",
        "description": "Continuous security monitoring must be enabled.",
        "rego_source": """package nist.continuous_monitoring_disabled

deny[msg] {
    input.continuous_monitoring == false
    msg := "Failed: Continuous monitoring is disabled, violating NIST 800-53 CA-7"
}""",
    },
    {
        "name": "Multi-Factor Authentication Missing (NIST)",
        "framework": "NIST", "clause_reference": "NIST 800-53 IA-2", "severity": "High",
        "description": "Identification and authentication must include multi-factor authentication.",
        "rego_source": """package nist.multi_factor_auth_missing

deny[msg] {
    input.mfa_enabled == false
    msg := "Failed: Multi-factor authentication is not enabled, violating NIST 800-53 IA-2"
}""",
    },
    {
        "name": "System Patching Overdue",
        "framework": "NIST", "clause_reference": "NIST 800-53 SI-2", "severity": "High",
        "description": "Systems must not go more than 30 days without a security patch.",
        "rego_source": """package nist.system_patching_overdue

deny[msg] {
    input.days_since_last_patch > 30
    msg := "Failed: System has not been patched in over 30 days, violating NIST 800-53 SI-2"
}""",
    },
    {
        "name": "Contingency Plan Missing",
        "framework": "NIST", "clause_reference": "NIST 800-53 CP-2", "severity": "Medium",
        "description": "A documented contingency / disaster recovery plan must exist.",
        "rego_source": """package nist.contingency_plan_missing

deny[msg] {
    not input.contingency_plan
    msg := "Failed: No contingency plan defined, violating NIST 800-53 CP-2"
}""",
    },
    {
        "name": "Audit Log Retention Too Short",
        "framework": "NIST", "clause_reference": "NIST 800-53 AU-11", "severity": "Medium",
        "description": "Audit logs must be retained for at least 90 days.",
        "rego_source": """package nist.audit_log_retention_short

deny[msg] {
    input.log_retention_days < 90
    msg := "Failed: Audit log retention is under 90 days, violating NIST 800-53 AU-11"
}""",
    },
    {
        "name": "Privileged Account Activity Unmonitored",
        "framework": "NIST", "clause_reference": "NIST 800-53 AC-2", "severity": "High",
        "description": "Privileged account activity must be actively monitored.",
        "rego_source": """package nist.privileged_account_unmonitored

deny[msg] {
    input.privileged_account_monitoring == false
    msg := "Failed: Privileged account monitoring is disabled, violating NIST 800-53 AC-2"
}""",
    },
    {
        "name": "Deprecated TLS Version in Use",
        "framework": "NIST", "clause_reference": "NIST 800-53 SC-8", "severity": "Critical",
        "description": "TLS 1.0 must not be used for data in transit.",
        "rego_source": """package nist.deprecated_tls_version

deny[msg] {
    input.tls_version == "TLSv1.0"
    msg := "Failed: Deprecated TLS 1.0 is in use, violating NIST 800-53 SC-8"
}""",
    },
    {
        "name": "Baseline Configuration Undocumented",
        "framework": "NIST", "clause_reference": "NIST 800-53 CM-2", "severity": "Low",
        "description": "A documented baseline configuration must exist for the system.",
        "rego_source": """package nist.baseline_config_missing

deny[msg] {
    not input.baseline_configuration
    msg := "Failed: No baseline configuration documented, violating NIST 800-53 CM-2"
}""",
    },
    {
        "name": "Remote Access Not Encrypted",
        "framework": "NIST", "clause_reference": "NIST 800-53 AC-17", "severity": "Critical",
        "description": "Remote access (e.g. VPN) sessions must be encrypted.",
        "rego_source": """package nist.remote_access_unencrypted

deny[msg] {
    input.vpn_encrypted == false
    msg := "Failed: Remote access session is not encrypted, violating NIST 800-53 AC-17"
}""",
    },
]


async def seed():
    await init_db()
    async with AsyncSessionLocal() as db:
        for p in SEED_POLICIES:
            parsed = parse_policy(p["rego_source"])  # fail fast if a seed policy itself is malformed
            result = await db.execute(select(Policy).where(Policy.package_name == parsed.package))
            if result.scalar_one_or_none():
                logger.info(f"SKIP: package '{parsed.package}' already exists")
                continue
            db.add(Policy(
                name=p["name"], package_name=parsed.package, framework=p["framework"],
                clause_reference=p["clause_reference"], description=p["description"],
                severity=p["severity"], rego_source=p["rego_source"],
            ))
            logger.info(f"CREATE: {p['framework']} -> {parsed.package}")
        await db.commit()
    logger.info("Seeding complete.")


if __name__ == "__main__":
    asyncio.run(seed())