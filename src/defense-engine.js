// Local, transparent demonstration of the checked-in configuration operators.
// This never sends evidence to an API or performs SSH operations.
const collections = new Set(['no_public_bucket', 'no_public_ip_critical', 'no_open_ssh', 'no_wildcard_iam']);
const pythonTruthy = value => value != null && value !== false && value !== 0 && value !== '' && !(Array.isArray(value) && value.length === 0) && !(typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0);
export function evaluateEvidence(input, rules) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Evidence must be a JSON object with named configuration fields.');
  const findings = rules.filter(r => r.yaml_check).map(rule => {
    const { field, op, value: expected, msg } = rule.yaml_check;
    let status = 'Pass', reason = 'Supplied evidence satisfies this manifest check.';
    const observed = input[field];
    if (!Object.hasOwn(input, field)) { status = 'Error'; reason = `Required field "${field}" is missing. Supply evidence before drawing a conclusion.`; }
    else {
      let failed = false;
      if (collections.has(op)) {
        if (!Array.isArray(observed) || observed.some(r => !r || typeof r !== 'object' || Array.isArray(r))) { status = 'Error'; reason = 'resources must be an array of resource objects.'; }
        else failed = observed.some(r => op === 'no_public_bucket' ? r.type === 'aws_s3_bucket' && r.acl === 'public-read' : op === 'no_public_ip_critical' ? r.type === 'aws_instance' && pythonTruthy(r.public_ip) && r.criticality === 'high' : op === 'no_open_ssh' ? r.type === 'aws_security_group_rule' && r.cidr === '0.0.0.0/0' && r.from_port === 22 : r.type === 'iam_policy' && pythonTruthy(r.wildcard_action));
      } else if (op === 'truthy') failed = !pythonTruthy(observed);
      else if (op === 'eq') failed = String(observed).toLowerCase() !== String(expected).toLowerCase();
      else if (op === 'not_eq') failed = String(observed).toLowerCase() === String(expected).toLowerCase();
      else if (op === 'not_in') failed = expected?.includes(observed);
      else if (op === 'gte' || op === 'lte') {
        if (typeof observed !== 'number' || !Number.isFinite(observed)) { status = 'Error'; reason = `"${field}" must contain a finite number.`; }
        else failed = op === 'gte' ? observed < expected : observed > expected;
      } else { status = 'Error'; reason = `Unsupported manifest operator: ${op}.`; }
      if (failed && status !== 'Error') { status = 'Fail'; reason = msg || 'This manifest condition was not satisfied.'; }
    }
    return { ...rule, status, observed, reason };
  });
  const passed = findings.filter(f => f.status === 'Pass').length, failed = findings.filter(f => f.status === 'Fail').length, errors = findings.filter(f => f.status === 'Error').length;
  return { mode: 'local-manifest-demonstration', created_at: new Date().toISOString(), passed, failed, errors, total: findings.length, rate: findings.length ? Math.round(passed / findings.length * 100) : null, findings };
}
