import catalogue from './demo-data.json';
export function makeDemo() {
  const rules = catalogue.rules.map(r => ({ ...r, id: r.rule_tag, is_active: true }));
  const targets = ['production-api', 'finance-db', 'edge-gateway', 'staging-app'].map((hostname, i) => ({ id: `sample-target-${i}`, hostname, ip_address: `192.0.2.${10 + i}`, ssh_port: 22, ssh_user: 'auditor', description: ['Application services · Production', 'Financial records · Production', 'Boundary protection · Production', 'Release validation · Staging'][i], created_at: new Date(Date.now() - 40 * 86400000).toISOString() }));
  const details = {};
  const runs = Array.from({ length: 20 }, (_, i) => {
    const created = new Date(Date.now() - i * 1.4 * 86400000).toISOString();
    const failed = Math.min(12, 2 + Math.floor(i / 2)), errors = i % 3;
    const run = { id: `sample-audit-${String(20 - i).padStart(4, '0')}`, status: 'Completed', passed_rules: rules.length - failed - errors, failed_rules: failed, error_rules: errors, total_rules: rules.length, created_at: created, started_at: created, completed_at: created };
    details[run.id] = { ...run, results: rules.map((rule, j) => ({ id: `${run.id}-${j}`, compliance_rule_id: rule.id, target_machine_id: targets[i % 4].id, status: j < failed ? 'Fail' : j < failed + errors ? 'Error' : 'Pass', execution_time_ms: 80 + j * 5, evaluated_at: created, stdout_snippet: j < failed ? `Sample finding: ${rule.technical_description}` : j < failed + errors ? '' : 'Sample evidence: control satisfied.', stderr_snippet: j >= failed && j < failed + errors ? 'Sample: required evidence unavailable.' : '' })) };
    return run;
  });
  const policies = catalogue.policies.map((p, i) => ({ ...p, id: `sample-policy-${i}`, package_name: p.rego_source.match(/package\s+(\S+)/)?.[1], is_active: i % 12 !== 11, created_at: new Date(Date.now() - (i + 2) * 86400000).toISOString(), updated_at: new Date(Date.now() - (i + 1) * 86400000).toISOString() }));
  return { rules, targets, runs, policies, details };
}
