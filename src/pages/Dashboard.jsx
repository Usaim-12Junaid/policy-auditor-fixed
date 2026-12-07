import { ArrowDownToLine, ArrowUpRight, ShieldCheck, ShieldAlert, Server, Activity, ScanLine, BookOpenCheck, CalendarDays, FileCode2, ClipboardCheck, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Metric, PageHeading, Panel, TextLink, Empty } from '../components/UI.jsx';
import { Donut, Sparkline, TrendChart } from '../components/Charts.jsx';
import { FRAMEWORKS, FRAMEWORK_NAMES, totals, date, time, number, csv, filterRunsByRange } from '../utils.js';

const shortcuts = [
  ['policies', FileCode2, 'Policy library'],
  ['scans', ScanLine, 'Configuration scans'],
  ['targets', Server, 'Machine targets'],
  ['audits', ClipboardCheck, 'Audit history'],
];

export default function Dashboard({ rules, policies, runs, targets, navigate, preview }) {
  const [range, setRange] = useState('30');
  const visible = filterRunsByRange(runs, range);
  const stats = totals(visible);
  const rate = stats.rate === null ? '—' : stats.rate + '%';

  function exportSummary() {
    csv((preview ? 'sample-' : '') + 'compliance-summary.csv',
      ['Audit ID', 'Date', 'Status', 'Passed', 'Failed', 'Unverified'],
      visible.map(run => [run.id, run.created_at, run.status, run.passed_rules, run.failed_rules, run.error_rules]));
  }

  return <div className="compliance-dashboard">
    <PageHeading eyebrow="GOVERNANCE, RISK & COMPLIANCE" title="Compliance overview" description="Monitor control outcomes, review evidence, and manage audit scope.">
      <Button variant="secondary" icon={ArrowDownToLine} onClick={exportSummary}>Export overview</Button>
      <Button icon={ScanLine} onClick={() => navigate('scans')}>Start a scan</Button>
    </PageHeading>

    <section className="posture-strip" aria-label="Audit scope">
      <span className="posture-icon"><ShieldCheck size={25}/></span>
      <div><h2>Control coverage</h2><p>{rules.length} built-in controls across {new Set(rules.map(rule => rule.framework)).size} frameworks</p></div>
      <div className="posture-frameworks">{FRAMEWORKS.map(id => <button key={id} onClick={() => navigate('policies', { framework: id, tab: 'builtin' })}>{FRAMEWORK_NAMES[id]}<ChevronRight size={13}/></button>)}</div>
    </section>

    <div className="section-toolbar">
      <div className="dashboard-section-label"><h2>Audit posture</h2><p>{preview ? 'Sample audit history' : 'Recorded audit history'}</p></div>
      <label className="range-select"><CalendarDays size={16}/><select aria-label="Dashboard date range" value={range} onChange={event => setRange(event.target.value)}>
        <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All loaded audits</option>
      </select></label>
    </div>

    <div className="metrics-grid">
      <Metric label="Compliance pass rate" value={rate} icon={ShieldCheck} note={number(stats.passed) + ' of ' + number(stats.total) + ' checks passed'}>
        <Sparkline values={visible.slice(0, 8).reverse().map(run => totals([run]).rate).filter(value => value !== null)}/>
      </Metric>
      <Metric label="Custom policies" value={number(policies.length)} icon={BookOpenCheck} tone="blue" note={policies.filter(policy => policy.is_active).length + ' active in the catalogue'}/>
      <Metric label="Registered machines" value={number(targets.length)} icon={Server} tone="blue" note="Linux hosts in the SSH inventory"/>
      <Metric label="Failed checks" value={number(stats.failed)} icon={ShieldAlert} tone="amber" note={number(stats.errors) + ' additional checks unverified'}/>
    </div>

    <div className="dashboard-charts">
      <Panel title="Compliance over time" subtitle="Pass rate includes unverified checks in the denominator"
        action={<span className="chart-key"><i/>Pass rate</span>}>
        <div className="chart-summary"><strong>{rate}</strong><span>overall pass rate<small>{visible.length} audits in this period</small></span></div>
        <TrendChart key={range} runs={visible} days={range}/>
      </Panel>
      <Panel title="Control outcomes" subtitle={number(stats.total) + ' recorded check outcomes'} className="outcomes-panel">
        <Donut {...stats}/>
        <div className="donut-legend">{[['Passed', stats.passed, 'green'], ['Failed', stats.failed, 'red'], ['Unverified', stats.errors, 'amber']].map(([label, total, color]) =>
          <div key={label}><span><i className={'legend-' + color}/>{label}</span><b>{number(total)}</b></div>
        )}</div>
      </Panel>
    </div>

    <div className="dashboard-bottom">
      <Panel title="Framework coverage" subtitle="Distribution of built-in controls" action={<TextLink onClick={() => navigate('frameworks')}>Explore</TextLink>}>
        <div className="framework-bars">
          {FRAMEWORKS.map((id, index) => {
            const count = rules.filter(rule => rule.framework === id).length;
            return <div className="framework-bar-row" key={id}>
              <span className={'framework-monogram f-' + index}>{id === 'ISO' ? 'ISO' : id.slice(0, 2)}</span>
              <div><div><b>{FRAMEWORK_NAMES[id]}</b><span>{count} controls</span></div>
                <div className="progress-track"><span style={{ width: (rules.length ? count / rules.length * 100 : 0) + '%', background: index % 2 ? 'var(--blue)' : 'var(--green)' }}/></div>
              </div>
            </div>;
          })}
        </div>
        <div className="panel-note">Coverage is measured by the checks in the current manifest.</div>
      </Panel>
      <Panel title="Recent audit activity" subtitle="Open a run to inspect its evidence" action={<TextLink onClick={() => navigate('audits')}>View all</TextLink>}>
        <div className="activity-list">
          {runs.slice(0, 4).map(run => <button key={run.id} onClick={() => navigate('audits', { audit: run.id })}>
            <span className="activity-icon"><Activity size={18}/></span>
            <span className="activity-text"><b>Audit {run.id.slice(-8)}</b><small>{date(run.created_at)} · {time(run.created_at)}</small></span>
            <span className="activity-result"><Badge>{run.status}</Badge><small>{run.passed_rules} passed / {run.failed_rules} failed</small></span>
            <ArrowUpRight size={16}/>
          </button>)}
          {!runs.length && <Empty title="No recorded audits" description="Run a configuration scan or queue a host audit to start collecting evidence."
            action={<Button variant="secondary" onClick={() => navigate('scans')}>Open configuration scans</Button>}/>}
        </div>
      </Panel>
    </div>

    <section className="dashboard-shortcuts" aria-label="Workspace shortcuts">
      {shortcuts.map(([id, Icon, title]) => <button key={id} onClick={() => navigate(id)}><Icon size={19}/><span>{title}</span><ArrowUpRight size={15}/></button>)}
    </section>
  </div>;
}
