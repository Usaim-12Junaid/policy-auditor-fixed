import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { renderToString } from 'react-dom/server';
import React from 'react';
import { readFile } from 'node:fs/promises';
import { evaluateEvidence } from './src/defense-engine.js';
import { api, request } from './src/api.js';
import { totals, filterRunsByRange, trendBuckets } from './src/utils.js';

const checks = [];
function check(name, fn) { fn(); checks.push(name); }
const proof = JSON.parse(await readFile(new URL('./src/defense-data.json', import.meta.url), 'utf8'));
check('The bundled control catalogue has unique rule tags and complete fixture cases', () => {
  const tags = proof.rules.map(rule => rule.rule_tag);
  assert.equal(tags.length, 43);
  assert.equal(new Set(tags).size, tags.length);
  for (const name of ['insecure', 'corrected', 'incomplete']) {
    assert.ok(proof.cases[name]);
    assert.deepEqual(Object.keys(proof.expected[name]).sort(), [...tags].sort());
  }
});
for (const [name, input] of Object.entries(proof.cases)) {
  check(`Defense ${name}: all per-rule statuses match the bundled reference fixture`, () => {
    const out = evaluateEvidence(input, proof.rules);
    assert.deepEqual(Object.fromEntries(out.findings.map(f => [f.rule_tag, f.status])), proof.expected[name]);
    assert.equal(out.total, 43); assert.equal(out.total, out.passed + out.failed + out.errors);
  });
}
check('A single MFA edit affects only the three mapped MFA checks', () => {
  const out = evaluateEvidence({ ...proof.cases.corrected, mfa_enabled: false }, proof.rules);
  assert.equal(out.failed, 3); assert.deepEqual(out.findings.filter(f => f.status === 'Fail').map(f => f.yaml_check.field), ['mfa_enabled', 'mfa_enabled', 'mfa_enabled']);
});
check('Malformed numeric evidence and resource collections remain unverified', () => {
  const out = evaluateEvidence({ ...proof.cases.corrected, log_retention_days: 'unknown', resources: null }, proof.rules);
  assert.equal(out.errors, 6); assert.equal(out.failed, 0);
});
check('Boundary values behave consistently in the local proof', () => {
  assert.equal(evaluateEvidence({ ...proof.cases.corrected, min_password_length: 8 }, proof.rules).failed, 0);
  assert.equal(evaluateEvidence({ ...proof.cases.corrected, min_password_length: 7 }, proof.rules).failed, 1);
});
check('Invalid top-level JSON structures cannot produce a successful evaluation', () => {
  for (const input of [null, [], 'text', 3]) assert.throws(() => evaluateEvidence(input, proof.rules), /JSON object/);
});
check('Unverified results count in pass-rate denominator even when backend total_rules omits them', () => assert.deepEqual(totals([{ passed_rules: 8, failed_rules: 1, error_rules: 1, total_rules: 9 }]), { passed: 8, failed: 1, errors: 1, total: 10, rate: 80 }));
check('No evidence never becomes a 0% or 100% assurance claim', () => assert.equal(totals([]).rate, null));
check('Calendar-date ranges include the first day and exclude previous days and future runs', () => {
  const now = new Date('2026-12-02T15:00:00');
  const runs = ['2026-11-25T23:59:59', '2026-11-26T00:00:00', '2026-12-02T10:00:00', '2026-12-03T00:00:00'].map(created_at => ({ created_at }));
  assert.deepEqual(filterRunsByRange(runs, '7', now), runs.slice(1, 3));
});
check('Trend retains missing-evidence days as unknown and includes all historical runs', () => {
  const runs = [{ created_at: '2025-01-01T12:00:00', passed_rules: 5, failed_rules: 2, error_rules: 1 }, { created_at: '2026-12-02T10:00:00', passed_rules: 8, failed_rules: 0, error_rules: 0 }];
  const buckets = trendBuckets(runs, 'all', new Date('2026-12-02T15:00:00'));
  assert.ok(buckets.length <= 90); assert.equal(buckets.reduce((s, b) => s + b.total, 0), 16); assert.ok(buckets.some(b => b.rate === null));
});

const calls = [];
const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => { calls.push({ url, options }); return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }); };
await api.createPolicy({ name: 'MFA', rego_source: 'package test' });
await api.updatePolicy('policy/id', { is_active: false });
await api.validatePolicy('source');
await api.createTarget({ hostname: 'host', ssh_port: 22 });
await api.deleteTarget('host/id');
await api.trigger({ target_machine_ids: ['host'], rule_tags: ['rule'] });
await api.audit('audit/id');
await api.scan(new File(['{}'], 'evidence.json', { type: 'application/json' }));
check('Policy create/update/validate contract matches backend routes', () => {
  assert.equal(calls[0].url, '/api/v1/policies/'); assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[1].url, '/api/v1/policies/policy%2Fid'); assert.equal(calls[1].options.method, 'PATCH'); assert.deepEqual(JSON.parse(calls[1].options.body), { is_active: false });
  assert.equal(calls[2].url, '/api/v1/policies/validate'); assert.deepEqual(JSON.parse(calls[2].options.body), { rego_source: 'source' });
});
check('Target and audit launch payloads preserve API field names and safely encode IDs', () => {
  assert.equal(calls[3].url, '/api/v1/targets/'); assert.equal(calls[4].url, '/api/v1/targets/host%2Fid'); assert.equal(calls[4].options.method, 'DELETE');
  assert.deepEqual(JSON.parse(calls[5].options.body), { target_machine_ids: ['host'], rule_tags: ['rule'] }); assert.equal(calls[6].url, '/api/v1/audits/audit%2Fid');
});
check('Scan uses multipart file upload and all requests include session cookies', () => { assert.ok(calls[7].options.body instanceof FormData); assert.equal(calls[7].options.body.get('file').name, 'evidence.json'); assert.ok(calls.every(c => c.options.credentials === 'include')); });
globalThis.fetch = async () => new Response('{}', { status: 401 });
await assert.rejects(request('/rules/'), e => e.auth === true); checks.push('Expired API sessions are identified as authentication failures');
globalThis.fetch = async () => new Response(JSON.stringify({ detail: [{ msg: 'Invalid address' }] }), { status: 422 });
await assert.rejects(request('/targets/'), /Invalid address/); checks.push('Backend validation errors remain visible to users');
globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
await assert.rejects(request('/rules/'), /Cannot reach the API/); checks.push('Offline API requests produce actionable errors');
globalThis.fetch = originalFetch;

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
const reactWarnings = [], originalError = console.error;
console.error = (...args) => { reactWarnings.push(args.join(' ')); originalError(...args); };
try {
  const { makeDemo } = await server.ssrLoadModule('/src/demo.js');
  const data = makeDemo();
  check('Sample audit summaries match every individual result', () => {
    for (const run of data.runs) { const results = data.details[run.id].results; assert.equal(results.length, run.passed_rules + run.failed_rules + run.error_rules); for (const [status, field] of [['Pass', 'passed_rules'], ['Fail', 'failed_rules'], ['Error', 'error_rules']]) assert.equal(results.filter(r => r.status === status).length, run[field]); }
  });
  const props = { ...data, preview: true, navigate() {}, notify() {}, refresh: async () => {}, getAudit: async id => data.details[id] };
  for (const name of ['Showcase', 'Dashboard', 'Policies', 'Scans', 'Targets', 'Risk', 'Frameworks', 'Audits']) {
    const { default: Page } = await server.ssrLoadModule(`/src/pages/${name}.jsx`);
    for (const [state, content] of [['populated', props], ['empty', { ...props, rules: [], targets: [], policies: [], runs: [] }]]) {
      const html = renderToString(React.createElement(Page, content));
      check(`${name} ${state}: renders without exceptions with meaningful content`, () => { assert.ok(html.includes('<h1')); assert.ok(html.length > 2000); assert.ok(!html.includes('NaN')); assert.ok(!html.includes('Invalid Date')); });
    }
  }
  const { default: Login } = await server.ssrLoadModule('/src/components/Login.jsx');
  check('Sign-in form renders independently of the backend', () => { const html = renderToString(React.createElement(Login, { onLogin() {}, onPreview() {} })); assert.ok(html.includes('name="email"')); assert.ok(html.includes('Explore sample workspace')); });
  const entryHtml = await readFile(new URL('./index.html', import.meta.url), 'utf8');
  const { default: App } = await server.ssrLoadModule('/src/App.jsx');
  check('A page refresh mounts the full-screen loader before any workspace chrome', () => {
    const savedWindow = globalThis.window;
    try {
      for (const preview of [false, true]) {
        globalThis.window = {
          location: { protocol: 'http:', hash: '#/scans' },
          matchMedia: () => ({ matches: false }),
          sessionStorage: { getItem: () => preview ? 'true' : null },
        };
        const html = renderToString(React.createElement(App));
        assert.ok(html.includes('workspace-loader') && html.includes('loader-shield'));
        assert.ok(html.includes(preview ? 'Loading sample workspace' : 'Checking your session'));
        for (const chrome of ['app-shell', 'class="sidebar', 'class="topbar', 'access-form']) {
          assert.ok(!html.includes(chrome), chrome);
        }
      }
    } finally {
      if (savedWindow === undefined) delete globalThis.window;
      else globalThis.window = savedWindow;
    }
  });
  check('The page HTML shows the same full-screen loader before React starts', () => {
    assert.match(entryHtml, /\.workspace-loader\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0;/s);
    assert.match(entryHtml, /id="root"[^]*class="workspace-loader" role="status"/);
    assert.ok(entryHtml.includes('Loading ComplianceOS'));
  });
  const { Modal } = await server.ssrLoadModule('/src/components/UI.jsx');
  check('Dialogs keep their header, scrolling content and actions in separate regions', () => {
    const html = renderToString(React.createElement(Modal, {
      title: 'Inspect sample policy',
      subtitle: 'Policy identifier',
      onClose() {},
      footer: 'Download source',
      wide: true,
    }, 'Policy content'));
    const heading = html.match(/<h2 id="([^"]+)">Inspect sample policy<\/h2>/)?.[1];
    assert.ok(heading && html.includes(`aria-labelledby="${heading}"`));
    assert.ok(html.includes('aria-modal="true"'));
    assert.ok(html.includes('class="modal-body">Policy content</div><footer class="modal-footer">Download source</footer>'));
  });
  const { WorkspaceLoader } = await server.ssrLoadModule('/src/components/WorkspaceLoader.jsx');
  check('Boot and data loading expose distinct accessible status messages', () => {
    for (const [stage, label] of [['session', 'Checking your session'], ['data', 'Loading compliance data'], ['preview', 'Loading sample workspace'], ['signing', 'Signing in'], ['refresh', 'Refreshing workspace']]) {
      const html = renderToString(React.createElement(WorkspaceLoader, { stage }));
      assert.ok(html.includes('role="status"'));
      assert.ok(html.includes(label));
      assert.ok(html.includes('loader-shield') && html.includes('loader-ring'));
      assert.ok(!html.includes('Skip intro') && !html.includes('<h1'));
    }
  });
  const { default: Profile } = await server.ssrLoadModule('/src/pages/Profile.jsx');
  check('Profile shows live account fields and keeps sample mode separate', () => {
    const user = { id: 'account-1', email: 'test.audit@example.com', role: 'Auditor', is_active: true, created_at: '2025-01-01T00:00:00Z' };
    const handlers = { onVerify() {}, onLogout() {} };
    const live = renderToString(React.createElement(Profile, { user, ...handlers }));
    assert.ok(live.includes(user.email) && live.includes(user.id) && live.includes('Auditor'));
    assert.ok(live.includes('Verify session') && live.includes('Sign out') && live.includes('Member since'));
    const sample = renderToString(React.createElement(Profile, { user, preview: true }));
    assert.ok(sample.includes('Demo viewer') && sample.includes('Local preview'));
    assert.ok(!sample.includes(user.email) && !sample.includes('Verify session'));
  });
  const { default: Sidebar, NAV } = await server.ssrLoadModule('/src/components/Sidebar.jsx');
  check('All nine workspace pages have unique direct links', () => {
    const html = renderToString(React.createElement(Sidebar, { active: 'dashboard', counts: {} }));
    assert.equal(new Set(NAV.map(([id]) => id)).size, 9);
    for (const [id] of NAV) assert.ok(html.includes('href="#/' + id + '"'));
    assert.equal((html.match(/aria-current="page"/g) || []).length, 1);
  });
  check('Sidebar renders its close button only while the drawer is open', () => {
    const props = { active: 'dashboard', counts: {} };
    const closed = renderToString(React.createElement(Sidebar, props));
    const open = renderToString(React.createElement(Sidebar, { ...props, open: true }));
    assert.ok(!closed.includes('aria-label="Close navigation"'));
    assert.ok(open.includes('aria-label="Close navigation"'));
    assert.ok(open.includes('aria-label="ComplianceOS dashboard"'));
  });
  const { default: Policies } = await server.ssrLoadModule('/src/pages/Policies.jsx');
  check('A built-in control deep link selects the built-in tab and filters by rule tag', () => {
    const control = data.rules[0];
    const html = renderToString(React.createElement(Policies, { ...props, initialTab: 'builtin', initialQuery: control.rule_tag }));
    assert.ok(html.includes('class="active">Built-in scan controls'));
    assert.equal((html.match(/aria-label="Inspect /g) || []).length, 1);
  });
  const { default: Audits } = await server.ssrLoadModule('/src/pages/Audits.jsx');
  check('A recent-audit deep link renders a dialog for that specific run', () => {
    const run = data.runs[2];
    const html = renderToString(React.createElement(Audits, { ...props, initialAuditId: run.id }));
    assert.ok(html.includes('role="dialog"'));
    const heading = html.match(/<h2 id="([^"]+)">Audit ([^<]+)<\/h2>/);
    assert.ok(heading && html.includes(`aria-labelledby="${heading[1]}"`));
    assert.equal(heading[2], run.id.slice(-8));
  });
  check('Rendered components emit no React warnings', () => assert.deepEqual(reactWarnings, []));
} finally { console.error = originalError; await server.close(); }
console.log(JSON.stringify({ passed: checks.length, checks }, null, 2));
