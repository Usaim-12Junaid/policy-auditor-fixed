import { useEffect, useMemo, useState } from 'react';
import { BookOpenCheck, Plus, Search, SlidersHorizontal, Download, ChevronLeft, ChevronRight, Code2, Pencil, CheckCircle2, Copy, ShieldCheck } from 'lucide-react';
import { api } from '../api.js';
import { Badge, Button, Empty, Guide, Modal, PageHeading, Panel } from '../components/UI.jsx';
import { csv, date, download, FRAMEWORKS, SAMPLE_SOURCE } from '../utils.js';

function PolicyEditor({ policy, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', framework: 'PECA', severity: 'High', clause_reference: '', description: '', rego_source: SAMPLE_SOURCE, ...policy });
  const [busy, setBusy] = useState(false), [validation, setValidation] = useState(null), [error, setError] = useState('');
  function field(key, value) { setForm(f => ({ ...f, [key]: value })); if (key === 'rego_source') setValidation(null); }
  async function validate() { setBusy(true); setError(''); try { setValidation(await api.validatePolicy(form.rego_source)); } catch (e) { setError(e.message); } finally { setBusy(false); } }
  async function save(e) { e.preventDefault(); setBusy(true); setError(''); try { const check = await api.validatePolicy(form.rego_source); setValidation(check); if (!check.valid) return; const payload = Object.fromEntries(['name', 'framework', 'severity', 'clause_reference', 'description', 'rego_source'].map(k => [k, form[k]])); if (policy) await api.updatePolicy(policy.id, payload); else await api.createPolicy(payload); await onSaved(); } catch (e) { setError(e.message); } finally { setBusy(false); } }
  return <Modal title={policy ? 'Edit policy' : 'Create a policy'} subtitle="Define a versioned control in the custom policy catalogue." onClose={onClose} wide><form onSubmit={save}><div className="form-grid"><label className="field span-two">Policy name<input required maxLength={256} value={form.name} onChange={e => field('name', e.target.value)} placeholder="e.g. Enforce multi-factor authentication"/></label><label className="field">Framework<select value={form.framework} onChange={e => field('framework', e.target.value)}>{FRAMEWORKS.map(f => <option key={f}>{f}</option>)}</select></label><label className="field">Severity<select value={form.severity} onChange={e => field('severity', e.target.value)}>{['Critical', 'High', 'Medium', 'Low'].map(s => <option key={s}>{s}</option>)}</select></label><label className="field span-two">Clause reference<input maxLength={128} value={form.clause_reference} onChange={e => field('clause_reference', e.target.value)} placeholder="e.g. NIST-800-53-IA-2"/></label><label className="field span-two">Description<textarea rows={2} maxLength={2000} value={form.description} onChange={e => field('description', e.target.value)}/></label><label className="field span-two">Rego-like source<textarea spellCheck={false} className="code-editor" rows={9} required maxLength={50000} value={form.rego_source} onChange={e => field('rego_source', e.target.value)}/></label></div>{validation && <div className={validation.valid ? 'success-callout' : 'form-error'} role="status">{validation.valid ? `Valid syntax · ${validation.package || 'No package'} · ${validation.rule_count} rules` : validation.error}</div>}{error && <p className="form-error" role="alert">{error}</p>}<div className="info-callout">Custom policies are stored and syntax-validated here. Configuration and host scans currently evaluate the built-in manifest.</div><div className="modal-actions"><Button type="button" variant="secondary" busy={busy} onClick={validate} icon={CheckCircle2}>Validate syntax</Button><Button type="submit" busy={busy} icon={ShieldCheck}>Save policy</Button></div></form></Modal>;
}
export default function Policies({ policies, rules, preview, refresh, notify, initialQuery, initialTab, initialFramework }) {
  const [tab, setTab] = useState(initialTab === 'builtin' ? 'builtin' : 'custom'), [query, setQuery] = useState(initialQuery || ''), [framework, setFramework] = useState(FRAMEWORKS.includes(initialFramework) ? initialFramework : 'All'), [severity, setSeverity] = useState('All'), [status, setStatus] = useState('All'), [page, setPage] = useState(1), [selected, setSelected] = useState(null), [editor, setEditor] = useState(false), [edit, setEdit] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  
  useEffect(() => setPage(1), [query, framework, severity, status, tab]);
  const items = tab === 'custom' ? policies.map(p => ({ ...p, title: p.name })) : rules;
  const visible = useMemo(() => items.filter(p => `${p.title} ${p.package_name || p.rule_tag} ${p.clause_reference} ${p.framework}`.toLowerCase().includes(query.toLowerCase()) && (framework === 'All' || p.framework === framework) && (severity === 'All' || p.severity === severity) && (status === 'All' || p.is_active === (status === 'Active'))), [items, query, framework, severity, status]);
  const pages = Math.max(1, Math.ceil(visible.length / 10)), current = Math.min(page, pages), shown = visible.slice((current - 1) * 10, current * 10);
  async function toggle(p) { setBusy(true); setError(''); try { await api.updatePolicy(p.id, { is_active: !p.is_active }); setSelected(null); await refresh(); notify('Policy status updated.'); } catch (e) { setError(e.message); } finally { setBusy(false); } }
  function reset() { setQuery(''); setFramework('All'); setSeverity('All'); setStatus('All'); }
  return <><PageHeading eyebrow="GOVERNANCE / POLICY MANAGEMENT" title="Policy library" description="Your policies, organized. Your controls, clearly defined."><Button variant="secondary" icon={Download} onClick={() => csv(`${preview ? 'sample-' : ''}policy-catalogue.csv`, ['Name', 'Framework', 'Clause', 'Severity', 'Active', 'Source'], visible.map(p => [p.title, p.framework, p.clause_reference, p.severity, p.is_active, tab]))}>Export catalogue</Button><Button icon={Plus} disabled={preview} title={preview ? 'Sign in to create policies' : ''} onClick={() => { setEdit(null); setEditor(true); }}>Create policy</Button></PageHeading><div className="mini-stats"><div><span className="stat-icon green"><BookOpenCheck size={21}/></span><span><b>{policies.length}</b><small>Custom policies</small></span></div><div><span className="stat-icon blue"><ShieldCheck size={21}/></span><span><b>{rules.length}</b><small>Built-in controls</small></span></div><div><span className="stat-icon green"><CheckCircle2 size={21}/></span><span><b>{policies.filter(p => p.is_active).length}</b><small>Enabled custom policies</small></span></div><div><span className="stat-icon blue"><Code2 size={21}/></span><span><b>{new Set(rules.map(r => r.framework)).size}</b><small>Supported frameworks</small></span></div></div><Panel title="Control catalogue" subtitle="Inspect the policy source and its regulatory mapping." action={<span className="label-chip">POLICY-AS-CODE</span>}><div className="tabs"><button className={tab === 'custom' ? 'active' : ''} onClick={() => setTab('custom')}>Custom policies <span>{policies.length}</span></button><button className={tab === 'builtin' ? 'active' : ''} onClick={() => setTab('builtin')}>Built-in scan controls <span>{rules.length}</span></button></div><div className="table-filters"><label className="search-field"><Search size={16}/><input aria-label="Search policies" placeholder="Search policies, clauses, or tags…" value={query} onChange={e => setQuery(e.target.value)}/></label><select aria-label="Policy framework" value={framework} onChange={e => setFramework(e.target.value)}><option value="All">All frameworks</option>{FRAMEWORKS.map(f => <option key={f}>{f}</option>)}</select><select aria-label="Policy severity" value={severity} onChange={e => setSeverity(e.target.value)}><option value="All">All severities</option>{['Critical', 'High', 'Medium', 'Low'].map(s => <option key={s}>{s}</option>)}</select><select aria-label="Policy status" value={status} onChange={e => setStatus(e.target.value)}><option value="All">All statuses</option><option>Active</option><option>Inactive</option></select><button className="icon-btn" onClick={reset} aria-label="Reset policy filters" title="Reset filters"><SlidersHorizontal size={17}/></button></div><div className="table-wrap"><table><thead><tr><th>Policy / control</th><th>Framework</th><th>Severity</th><th>Status</th><th>{tab === 'custom' ? 'Updated' : 'Platform'}</th><th><span className="sr-only">Inspect</span></th></tr></thead><tbody>{shown.map(p => <tr key={p.id || p.rule_tag}><td><button className="table-title" onClick={() => { setSelected(p); setError(''); }}><span className="table-policy-icon"><Code2 size={17}/></span><span><b>{p.title}</b><small>{p.clause_reference || p.package_name || p.rule_tag}</small></span></button></td><td><span className="framework-tag">{p.framework}</span></td><td><Badge>{p.severity}</Badge></td><td><Badge tone={p.is_active ? 'active' : 'inactive'}>{p.is_active ? 'Active' : 'Inactive'}</Badge></td><td className="muted">{tab === 'custom' ? date(p.updated_at) : p.target_os === 'any' ? 'Any platform' : 'Linux'}</td><td><button className="icon-btn" aria-label={`Inspect ${p.title}`} onClick={() => setSelected(p)}><ChevronRight size={17}/></button></td></tr>)}</tbody></table></div>{!shown.length && <Empty title={items.length ? 'No matching policies' : 'Build your policy catalogue'} description={items.length ? 'Try a different search or clear your filters.' : 'Use the built-in scan controls to get started, then create custom policies for your organization.'} action={<Button variant="secondary" onClick={items.length ? reset : () => setTab('builtin')}>{items.length ? 'Clear filters' : 'Explore built-in controls'}</Button>}/>}<div className="pagination"><span>Showing {visible.length ? (current - 1) * 10 + 1 : 0}–{Math.min(current * 10, visible.length)} of {visible.length} {tab === 'custom' ? 'policies' : 'controls'}</span><div><button aria-label="Previous policy page" className="icon-btn" disabled={current === 1} onClick={() => setPage(current - 1)}><ChevronLeft size={16}/></button><span>Page {current} of {pages}</span><button aria-label="Next policy page" className="icon-btn" disabled={current === pages} onClick={() => setPage(current + 1)}><ChevronRight size={16}/></button></div></div></Panel><div className="guide-grid"><Guide icon={Code2} title="Transparent by design">Inspect control logic, severity, and clause references before evaluating your infrastructure.</Guide><Guide icon={ShieldCheck} title="Know what gets evaluated">Built-in controls power scans. Custom policies have their own managed, validated catalogue.</Guide></div>{selected && (
    <Modal title={selected.title} subtitle={selected.package_name || selected.rule_tag}
      onClose={() => setSelected(null)} wide
      footer={tab === 'custom' && <>
        <Button variant="secondary" disabled={preview || busy} onClick={() => toggle(selected)}>
          {selected.is_active ? 'Deactivate' : 'Activate'} policy
        </Button>
        <Button variant="secondary" icon={Download}
          onClick={() => download(`${selected.package_name}.rego`, selected.rego_source)}>
          Download source
        </Button>
        <Button icon={Pencil} disabled={preview} onClick={() => {
          setEdit(selected);
          setSelected(null);
          setEditor(true);
        }}>Edit policy</Button>
      </>}>
      <div className="detail-tags">
        <span className="framework-tag">{selected.framework}</span>
        <Badge>{selected.severity}</Badge>
        <Badge tone={selected.is_active ? 'active' : 'inactive'}>{selected.is_active ? 'Active' : 'Inactive'}</Badge>
      </div>
      <p className="detail-description">{selected.description || selected.technical_description}</p>
      <div className="detail-grid">
        <div><small>CLAUSE REFERENCE</small><b>{selected.clause_reference || 'Not specified'}</b></div>
        <div><small>CONTROL SOURCE</small><b>{tab === 'custom' ? 'Custom Rego-like policy' : 'Built-in manifest'}</b></div>
      </div>
      {selected.rego_source && <section className="policy-source" aria-label="Policy source">
        <div className="code-toolbar">
          <span><Code2 size={15}/> Policy source</span>
          <button type="button" onClick={async () => {
            try {
              await navigator.clipboard.writeText(selected.rego_source);
              notify('Policy source copied.');
            } catch {
              notify('Copy unavailable. Use Download source.');
            }
          }}><Copy size={14}/>Copy</button>
        </div>
        <pre className="code-block">{selected.rego_source}</pre>
      </section>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </Modal>
  )}{editor && <PolicyEditor policy={edit} onClose={() => setEditor(false)} onSaved={async () => { setEditor(false); await refresh(); notify(edit ? 'Policy updated.' : 'Policy created.'); }}/>}</>;
}
