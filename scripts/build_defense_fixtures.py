"""Refresh the defense demonstrator from the checked-in manifest; no services required."""
import ast
import copy
import hashlib
import json
import runpy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
source = ROOT / "app/core/compliance_manifest.py"
manifest = runpy.run_path(str(source))["RULE_MANIFEST"]
rules = [{k: r[k] for k in ("rule_tag", "framework", "title", "severity", "clause_reference", "technical_description", "yaml_check")} for r in manifest if r.get("yaml_check")]
secure = {}
for rule in rules:
    c = rule["yaml_check"]
    field, op = c["field"], c["op"]
    if field == "resources":
        continue
    if op == "truthy":
        secure[field] = True
    elif op in ("eq", "gte", "lte"):
        secure[field] = c["value"]
    elif field == "tls_version":
        secure[field] = "TLSv1.3"
    elif field == "encryption_algorithm":
        secure[field] = "AES-256"
secure["resources"] = [
    {"type": "aws_instance", "name": "demo-api", "public_ip": False, "criticality": "high"},
    {"type": "aws_s3_bucket", "name": "demo-evidence", "acl": "private"},
    {"type": "aws_security_group_rule", "name": "demo-ssh", "cidr": "10.0.0.0/24", "from_port": 22},
    {"type": "iam_policy", "name": "demo-reader", "wildcard_action": False},
]
insecure = copy.deepcopy(secure)
insecure.update({"mfa_enabled": False, "firewall_enabled": False, "log_retention_days": 7, "tls_version": "TLSv1.0"})
insecure["resources"][1]["acl"] = "public-read"
cases = {"insecure": insecure, "corrected": secure, "incomplete": {"mfa_enabled": False}}

# Execute only the existing pure check function, without importing FastAPI or DB dependencies.
tree = ast.parse((ROOT / "app/api/v1/endpoints/scans.py").read_text(encoding="utf-8"))
function = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "run_yaml_check")
namespace = {}
exec(compile(ast.Module(body=[function], type_ignores=[]), "backend_check", "exec"), namespace)
expected = {}
for name, data in cases.items():
    outcomes = {}
    for r in rules:
        field = r["yaml_check"]["field"]
        outcomes[r["rule_tag"]] = "Error" if field not in data else "Fail" if namespace["run_yaml_check"](r, data) else "Pass"
    expected[name] = outcomes
payload = {"manifest_sha256": hashlib.sha256(source.read_bytes()).hexdigest(), "rules": rules, "cases": cases, "expected": expected}
(ROOT / "frontend/src/defense-data.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
for name, outcomes in expected.items():
    print(name, {status: list(outcomes.values()).count(status) for status in ("Pass", "Fail", "Error")})
