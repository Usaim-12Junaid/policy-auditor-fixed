import { useRef, useState } from 'react';
import { UploadCloud, FileJson, ScanLine, ShieldCheck, Download, CheckCircle2, CircleAlert, FileCheck2, X, ArrowRight, Search, BookOpenCheck } from 'lucide-react';
import { api } from '../api.js';
import proof from '../defense-data.json';
import { evaluateEvidence } from '../defense-engine.js';
import { Badge, Button, Guide, PageHeading, Panel } from '../components/UI.jsx';
import { download, csv, FRAMEWORKS, FRAMEWORK_NAMES } from '../utils.js';

const maxSize = 2 * 1024 * 1024;

function evaluateLocal(source, filename) {
  let configuration;
  try {
    configuration = JSON.parse(source);
  } catch {
    throw new Error('This file contains invalid JSON. Check the syntax and choose the file again.');
  }
  const result = evaluateEvidence(configuration, proof.rules);
  return {
    filename,
    passed_policies: result.passed,
    failed_policies: result.failed,
    error_policies: result.errors,
    findings: result.findings.map(finding => ({
      policy_id: finding.rule_tag,
      status: finding.status,
      messages: finding.status === 'Pass' ? [] : [finding.reason],
    })),
  };
}

export default function Scans({ rules, preview, refresh, notify, navigate }) {
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const input = useRef(null);
  const resultRef = useRef(null);
  const catalogue = preview ? proof.rules : rules;
  const ruleMap = Object.fromEntries(catalogue.map(rule => [rule.rule_tag, rule]));
  const fileTypes = preview ? ['JSON'] : ['JSON', 'YAML', 'YML'];

  function select(next) {
    setError('');
    setResult(null);
    setFile(null);
    if (!next) return;
    if (!(preview ? /\.json$/i : /\.(json|ya?ml)$/i).test(next.name)) {
      setError(preview ? 'Choose a JSON file for local evaluation.' : 'Choose a JSON or YAML file.');
      return;
    }
    if (next.size > maxSize || next.size === 0) {
      setError(next.size ? 'Choose a file under 2 MB.' : 'The selected file is empty.');
      return;
    }
    setFile(next);
  }

  function showResult(next) {
    setResult(next);
    setFilter('All');
    setQuery('');
    requestAnimationFrame(() => {
      const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultRef.current?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' });
    });
  }

  async function scan() {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const next = preview ? evaluateLocal(await file.text(), file.name) : await api.scan(file);
      showResult(next);
      notify(preview ? 'Local evaluation complete.' : 'Configuration scan completed.');
      if (!preview) await refresh();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function sampleResult() {
    setError('');
    setFile(null);
    showResult(evaluateLocal(JSON.stringify(proof.cases.insecure), 'sample-evidence.json'));
  }

  const findings = result?.findings.filter(finding => {
    const title = ruleMap[finding.policy_id]?.title || '';
    return (filter === 'All' || finding.status === filter)
      && (finding.policy_id + ' ' + title).toLowerCase().includes(query.trim().toLowerCase());
  }) || [];

  return <>
    <PageHeading eyebrow="COMPLIANCE / CONFIGURATION EVIDENCE" title="Configuration scans"
      description={preview ? 'Evaluate JSON in your browser using the bundled control manifest.' : 'Upload configuration evidence and inspect the result of each control.'}>
      <Button variant="secondary" icon={Download} onClick={() => download('sample-evidence.json', JSON.stringify(proof.cases.insecure, null, 2), 'application/json')}>
        Download sample JSON
      </Button>
    </PageHeading>
    <div className="workflow-steps" aria-label="Scan workflow">
      <div className={file || result ? 'complete' : 'active'}><span>{file || result ? <CheckCircle2 size={17}/> : '01'}</span><section><b>Select evidence</b><small>{preview ? 'Local JSON file' : 'JSON or YAML file'}</small></section></div>
      <i/>
      <div className={busy ? 'active' : result ? 'complete' : ''}><span>{result ? <CheckCircle2 size={17}/> : '02'}</span><section><b>Evaluate controls</b><small>Built-in manifest</small></section></div>
      <i/>
      <div className={result ? 'active' : ''}><span>03</span><section><b>Review findings</b><small>Filter and export</small></section></div>
    </div>

    <div className="scan-layout">
      <Panel title={preview ? 'Evaluate local evidence' : 'Upload configuration evidence'}
        subtitle={preview ? 'Choose a JSON object or run the built-in example.' : 'Evaluate one configuration document against the built-in manifest.'}
        action={<span className="label-chip">MAX 2 MB</span>}>
        <input className="sr-only" tabIndex={-1} aria-label="Choose evidence file" ref={input} type="file"
          accept={preview ? '.json' : '.yaml,.yml,.json'} disabled={busy}
          onChange={event => { if (event.target.files?.[0]) select(event.target.files[0]); event.target.value = ''; }}/>
        <button type="button" className={['upload-zone', dragging && 'dragging', file && 'has-file'].filter(Boolean).join(' ')}
          disabled={busy} onClick={() => input.current?.click()}
          onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={event => { event.preventDefault(); setDragging(false); if (!busy) select(event.dataTransfer.files?.[0]); }}>
          <span className="upload-icon">{file ? <FileJson size={29}/> : <UploadCloud size={31}/>}</span>
          <h3>{file ? file.name : 'Drop your evidence file here'}</h3>
          <p>{file ? (file.size / 1024).toFixed(1) + ' KB · Ready for evaluation' : 'Or browse files on your computer'}</p>
          <span className="file-types">{fileTypes.map(type => <span key={type}>{type}</span>)}</span>
        </button>
        {file && !busy && <button className="clear-file" onClick={() => select(null)}><X size={14}/>Remove file</button>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="scan-action">
          <div><ShieldCheck size={17}/><span>{catalogue.length} built-in controls</span></div>
          <Button icon={ScanLine} busy={busy} disabled={!file} onClick={scan}>{busy ? 'Evaluating evidence…' : 'Run configuration scan'}</Button>
        </div>
        {preview && <div className="info-callout">Local scans run in this browser. Results are available for export.
          <Button variant="text" onClick={sampleResult} disabled={busy}>Run sample evaluation <ArrowRight size={15}/></Button>
        </div>}
      </Panel>
      <div className="scan-aside">
        <Panel title="Control frameworks">
          <div className="scan-framework-list">{FRAMEWORKS.map((id, index) => <div key={id}>
            <span className={'framework-monogram f-' + index}>{id === 'ISO' ? 'ISO' : id.slice(0, 2)}</span>
            <span><b>{FRAMEWORK_NAMES[id]}</b><small>{catalogue.filter(rule => rule.framework === id).length} controls</small></span><ShieldCheck size={16}/>
          </div>)}</div>
          <button className="text-link" onClick={() => navigate('policies', { tab: 'builtin' })}>Explore built-in controls <ArrowRight size={15}/></button>
        </Panel>
        <div className="blue-note"><FileCheck2 size={23}/><h3>Sample evidence</h3><p>The example includes disabled MFA, a disabled firewall, short retention, deprecated TLS, and a public bucket. Missing required fields appear as unverified.</p></div>
      </div>
    </div>

    {result && <div ref={resultRef} className="scan-results">
      <Panel title={preview ? 'Local scan results' : 'Configuration scan results'} subtitle={result.filename}
        action={<Button variant="secondary" icon={Download} onClick={() => csv((preview ? 'local-' : '') + 'scan-findings.csv',
          ['Rule', 'Title', 'Framework', 'Status', 'Evidence'],
          result.findings.map(finding => [finding.policy_id, ruleMap[finding.policy_id]?.title, ruleMap[finding.policy_id]?.framework, finding.status, finding.messages?.join(' ')]))}>Export findings</Button>}>
        <div className="result-summary">
          {[['Passed', result.passed_policies, CheckCircle2, 'green'], ['Failed', result.failed_policies, CircleAlert, 'red'], ['Unverified', result.error_policies, FileCheck2, 'amber']].map(([label, count, Icon, tone]) =>
            <div key={label} className={tone}><Icon size={23}/><span><b>{count}</b><small>{label}</small></span></div>
          )}
        </div>
        <div className="table-filters">
          <label className="search-field"><Search size={16}/><input placeholder="Search scan findings" aria-label="Search scan findings" value={query} onChange={event => setQuery(event.target.value)}/></label>
          <select aria-label="Scan result status" value={filter} onChange={event => setFilter(event.target.value)}><option value="All">All outcomes</option><option value="Pass">Passed</option><option value="Fail">Failed</option><option value="Error">Unverified</option></select>
        </div>
        <div className="findings-list">{findings.map(finding => <div key={finding.id || finding.policy_id} className="scan-finding">
          <span className={'finding-status status-' + finding.status.toLowerCase()}>{finding.status === 'Pass' ? <CheckCircle2 size={19}/> : <CircleAlert size={19}/>}</span>
          <div><b>{ruleMap[finding.policy_id]?.title || finding.policy_id}</b>
            <small>{ruleMap[finding.policy_id]?.framework} · {finding.policy_id}</small>
            {finding.messages?.map((message, index) => <p key={index}>{message}</p>)}
          </div>
          <Badge tone={finding.status}>{finding.status === 'Error' ? 'Unverified' : finding.status}</Badge>
        </div>)}
        {!findings.length && <p className="no-results">No findings match these filters.</p>}</div>
        <div className="info-callout">{preview ? 'Export before leaving this page to keep the local findings.' : 'Audit history stores scan counts. Export to keep the individual findings.'}</div>
      </Panel>
    </div>}
    <div className="guide-grid">
      <Guide icon={BookOpenCheck} title="Which policies run?">Configuration scanning uses built-in controls. Custom policy sources are managed in the Policy Library.</Guide>
      <Guide icon={ScanLine} title="Auditing a Linux machine?">Open Machine Targets to select an authorized host and define the audit scope.</Guide>
    </div>
  </>;
}
