import { useId } from 'react';
import { totals, date, trendBuckets } from '../utils.js';

export function Sparkline({ values, color = 'var(--green)' }) {
  if (!values?.length) return null;
  const max = Math.max(1, ...values);
  return <svg className="sparkline" width="90" height="32" viewBox="0 0 90 32" aria-hidden="true"><polyline points={values.map((v, i) => `${i * 90 / Math.max(1, values.length - 1)},${29 - v / max * 25}`).join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
export function TrendChart({ runs, days = 30 }) {
  const id = useId().replaceAll(':', '');
  const buckets = trendBuckets(runs, days), count = buckets.length;
  const points = buckets.map((b, i) => b.rate === null ? null : { x: 45 + i / Math.max(1, count - 1) * 655, y: 190 - b.rate * 1.55, ...b }).filter(Boolean);
  const line = points.map(p => `${p.x},${p.y}`).join(' ');
  return <div className="trend-chart"><svg viewBox="0 0 730 230" role="img" aria-label="Compliance pass rate over time. Days without recorded checks are excluded from the line."><defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#159b73" stopOpacity=".18"/><stop offset="100%" stopColor="#159b73" stopOpacity="0"/></linearGradient></defs>{[0, 25, 50, 75, 100].map(v => <g key={v}><line x1="45" y1={190 - v * 1.55} x2="700" y2={190 - v * 1.55} stroke="#eaf0f2" strokeDasharray="4 5"/><text x="28" y={194 - v * 1.55} textAnchor="end">{v}%</text></g>)}{points.length > 0 && <><polygon className="trend-fill" points={`${points[0].x},190 ${line} ${points.at(-1).x},190`} fill={`url(#${id})`}/><polyline pathLength="1" className="chart-draw" points={line} fill="none" stroke="#159b73" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>{points.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="4" fill="white" stroke="#159b73" strokeWidth="2"><title>{`${date(p.day)}: ${p.rate}% passed · ${p.total} checks`}</title></circle>)}</>}{[0, .25, .5, .75, 1].map((v, i) => <text key={i} x={45 + v * 655} y="220" textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}>{buckets[Math.round(v * (count - 1))].day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</text>)}</svg>{!points.length && <div className="chart-no-data">Your first scan starts the trend.<small>Upload configuration evidence to measure compliance.</small></div>}</div>;
}
export function Donut({ passed, failed, errors, rate }) {
  const total = passed + failed + errors, segments = [[passed, '#159b73'], [failed, '#c25563'], [errors, '#eeb96a']];
  let offset = 0;
  return <div className="donut-wrap"><svg viewBox="0 0 180 180" role="img" aria-label={`${passed} passed, ${failed} failed, ${errors} unverified checks`}><circle cx="90" cy="90" r="72" fill="none" stroke="#edf2f4" strokeWidth="15"/>{segments.map(([n, color], i) => { const length = total ? n / total * 452.39 : 0; const start = offset; offset += length; return <circle key={i} cx="90" cy="90" r="72" fill="none" stroke={color} strokeWidth="15" strokeDasharray={`${length} ${452.39 - length}`} strokeDashoffset={-start} transform="rotate(-90 90 90)"/>; })}<text x="90" y="89" className="donut-value" textAnchor="middle">{rate === null ? '—' : `${rate}%`}</text><text x="90" y="111" textAnchor="middle" className="donut-label">checks passed</text></svg></div>;
}
export function OutcomeBars({ runs }) {
  const items = runs.slice(0, 8).reverse(), max = Math.max(1, ...items.map(r => totals([r]).total));
  return <div className="outcome-chart" role="img" aria-label="Passed, failed, and unverified checks in the last eight audits"><div className="bar-grid">{items.map((r, i) => <div className="bar-item" key={r.id}><div className="bar-column" title={`${r.id}: ${r.passed_rules} passed, ${r.failed_rules} failed, ${r.error_rules} unverified`}>{[['passed_rules', 'green'], ['failed_rules', 'blue'], ['error_rules', 'amber']].map(([key, color]) => <div key={key} className={`bar-${color}`} style={{ height: `${(r[key] || 0) / max * 100}%` }}/>)}</div><span>{String(i + 1).padStart(2, '0')}</span></div>)}</div>{!items.length && <p className="muted">Run an audit to compare outcomes here.</p>}</div>;
}
