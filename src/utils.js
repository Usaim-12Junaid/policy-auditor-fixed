export const FRAMEWORKS = ['PECA', 'FBR', 'ISO', 'NIST'];
export const FRAMEWORK_NAMES = { PECA: 'PECA 2016', FBR: 'FBR IT Security', ISO: 'ISO 27001', NIST: 'NIST 800-53' };
export const date = value => value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not recorded';
export const time = value => value ? new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—';
export const number = value => Number(value || 0).toLocaleString('en-US');
export function filterRunsByRange(runs, range, now = new Date()) {
  if (range === 'all') return runs;
  const start = new Date(now); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - Number(range) + 1);
  return runs.filter(r => new Date(r.created_at) >= start && new Date(r.created_at) <= now);
}
export function trendBuckets(runs, range, now = new Date()) {
  const end = new Date(now); end.setHours(0, 0, 0, 0); end.setDate(end.getDate() + 1);
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const validDates = runs.map(r => new Date(r.created_at)).filter(d => Number.isFinite(d.getTime()) && d <= now);
  if (range === 'all' && validDates.length) start.setTime(Math.min(start.getTime(), ...validDates.map(d => { d.setHours(0, 0, 0, 0); return d.getTime(); })));
  else start.setDate(start.getDate() - (range === 'all' ? 7 : Number(range)) + 1);
  const span = Math.max(1, Math.round((end - start) / 86400000));
  const step = Math.max(1, Math.ceil(span / 90));
  return Array.from({ length: Math.ceil(span / step) }, (_, i) => {
    const day = new Date(start); day.setDate(day.getDate() + i * step);
    const next = new Date(day); next.setDate(next.getDate() + step);
    return { ...totals(runs.filter(r => { const d = new Date(r.created_at); return d >= day && d < next && d <= now; })), day };
  });
}
export function totals(runs) {
  const passed = runs.reduce((s, r) => s + (r.passed_rules || 0), 0);
  const failed = runs.reduce((s, r) => s + (r.failed_rules || 0), 0);
  const errors = runs.reduce((s, r) => s + (r.error_rules || 0), 0);
  const total = passed + failed + errors;
  return { passed, failed, errors, total, rate: total ? Math.round(passed / total * 100) : null };
}
export function download(name, content, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csv(name, headings, rows) {
  const cell = value => { let text = String(value ?? ''); if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`; return `"${text.replaceAll('"', '""')}"`; };
  download(name, '\uFEFF' + [headings, ...rows].map(row => row.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
}
export const SAMPLE_SOURCE = `package organization.mfa\n\ndeny[msg] {\n    input.mfa_enabled == false\n    msg := "Multi-factor authentication must be enabled"\n}`;
