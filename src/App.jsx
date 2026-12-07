import { useCallback, useEffect, useRef, useState } from 'react';
import { accountIdentity } from './account.js';
import { Search, Bell, HelpCircle, RefreshCw, Menu, ChevronRight, ShieldCheck, ArrowUpRight, X } from 'lucide-react';
import { api } from './api.js';
import { makeDemo } from './demo.js';
import { totals } from './utils.js';
import Sidebar, { NAV } from './components/Sidebar.jsx';
import Login from './components/Login.jsx';
import { WorkspaceLoader } from './components/WorkspaceLoader.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Policies from './pages/Policies.jsx';
import Scans from './pages/Scans.jsx';
import Targets from './pages/Targets.jsx';
import Audits from './pages/Audits.jsx';
import Risk from './pages/Risk.jsx';
import Frameworks from './pages/Frameworks.jsx';
import Showcase from './pages/Showcase.jsx';
import Profile from './pages/Profile.jsx';
import { Button, Modal } from './components/UI.jsx';

const STARTUP_LOADER_MS = 700;
const prefersStartupMotion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const emptyData = { rules: [], policies: [], targets: [], runs: [] };
const pages = { showcase: Showcase, dashboard: Dashboard, policies: Policies, scans: Scans, targets: Targets, risk: Risk, frameworks: Frameworks, audits: Audits, profile: Profile };

function readRoute() {
  const [path, query] = window.location.hash.slice(2).split('?');
  return { page: Object.hasOwn(pages, path) ? path : 'dashboard', params: new URLSearchParams(query) };
}

function readMode() {
  const standalone = window.location.protocol === 'file:';
  try {
    return { standalone, preview: standalone || window.sessionStorage.getItem('policyos-preview') === 'true' };
  } catch {
    return { standalone, preview: standalone };
  }
}

function rememberPreview(active) {
  try {
    if (active) window.sessionStorage.setItem('policyos-preview', 'true');
    else window.sessionStorage.removeItem('policyos-preview');
  } catch {
    // The workspace still works when browser storage is restricted.
  }
}

export default function App() {
  const [mode] = useState(readMode);
  const [preview, setPreview] = useState(mode.preview);
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(!mode.preview);
  const [startupPending, setStartupPending] = useState(prefersStartupMotion);
  const [sessionError, setSessionError] = useState('');
  const [bootError, setBootError] = useState('');
  const [sessionAttempt, setSessionAttempt] = useState(0);
  const [verifiedAt, setVerifiedAt] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [data, setData] = useState(emptyData);
  const [route, setRoute] = useState(readRoute);
  const [initialLoad, setInitialLoad] = useState(true);
  const [errors, setErrors] = useState([]);
  const [updated, setUpdated] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshingWorkspace, setRefreshingWorkspace] = useState(false);
  const [menu, setMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [help, setHelp] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [notice, setNotice] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const demo = useRef(null);
  const generation = useRef(0);
  const accountRequest = useRef(null);
  const notificationAnchor = useRef(null);
  const { page, params } = route;
  const signedIn = Boolean(user);

  useEffect(() => {
    if (preview) return;
    let current = true;
    const controller = new AbortController();
    api.me(controller.signal)
      .then(account => {
        if (!current) return;
        setUser(account);
        setVerifiedAt(new Date());
      })
      .catch(error => { if (current && !error.auth) setBootError(error.message); })
      .finally(() => { if (current) setChecking(false); });
    return () => { current = false; controller.abort(); };
  }, [preview, sessionAttempt]);

  useEffect(() => {
    if (!startupPending) return;
    const timer = window.setTimeout(() => setStartupPending(false), STARTUP_LOADER_MS);
    return () => window.clearTimeout(timer);
  }, [startupPending]);

  useEffect(() => () => accountRequest.current?.abort(), []);

  const clearSession = useCallback(() => {
    ++generation.current;
    accountRequest.current?.abort();
    accountRequest.current = null;
    setVerifying(false);
    setVerifiedAt(null);
    setUser(null);
    setData(emptyData);
    setUpdated(null);
    setErrors([]);
    setLoading(false);
    setInitialLoad(true);
    setMenu(false);
    setNotifications(false);
    setNotice('');
  }, []);

  useEffect(() => {
    function changeRoute() {
      setRoute(readRoute());
      setMenu(false);
      setNotifications(false);
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', changeRoute);
    return () => window.removeEventListener('hashchange', changeRoute);
  }, []);

  const navigate = useCallback((destination, options = {}) => {
    const search = new URLSearchParams(typeof options === 'string' ? { q: options } : options);
    const hash = '/' + destination + (search.size ? '?' + search.toString() : '');
    if (location.hash.slice(1) !== hash) location.hash = hash;
    else {
      setMenu(false);
      setNotifications(false);
      window.scrollTo(0, 0);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (preview) {
      demo.current ||= makeDemo();
      setData(demo.current);
      setErrors([]);
      setUpdated(new Date());
      setInitialLoad(false);
      return;
    }
    if (!signedIn) return;
    const current = ++generation.current;
    setLoading(true);
    const sources = [['rules', 'Controls'], ['policies', 'Policies'], ['targets', 'Machine targets'], ['runs', 'Audit history']];
    const results = await Promise.allSettled(sources.map(([key]) => api[key]()));
    if (current !== generation.current) return;
    setLoading(false);
    if (results.some(result => result.status === 'rejected' && result.reason.auth)) {
      clearSession();
      setSessionError('Your session expired. Sign in again to continue.');
      return;
    }
    setData(previous => {
      const next = { ...previous };
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') next[sources[index][0]] = result.value;
      });
      return next;
    });
    const failures = results.flatMap((result, index) => result.status === 'rejected' ? [sources[index][1] + ': ' + result.reason.message] : []);
    setErrors(failures);
    if (!failures.length) setUpdated(new Date());
    setInitialLoad(false);
  }, [preview, signedIn, clearSession]);

  useEffect(() => {
    if (!signedIn && !preview) return;
    refresh();
    if (preview) return;
    const timer = setInterval(refresh, 30000);
    return () => { clearInterval(timer); ++generation.current; };
  }, [refresh, signedIn, preview]);

  useEffect(() => {
    if (!user && !preview) return;
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('[role="dialog"]')) {
        event.preventDefault();
        setQuery('');
        setSearchOpen(true);
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [user, preview]);

  useEffect(() => {
    if (!notifications) return;
    const outside = event => { if (!notificationAnchor.current?.contains(event.target)) setNotifications(false); };
    const escape = event => { if (event.key === 'Escape') setNotifications(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [notifications]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function refreshWorkspace() {
    if (loading || refreshingWorkspace) return;
    setRefreshingWorkspace(true);
    try {
      const minimum = prefersStartupMotion()
        ? new Promise(resolve => window.setTimeout(resolve, STARTUP_LOADER_MS))
        : Promise.resolve();
      await Promise.all([refresh(), minimum]);
    } finally {
      setRefreshingWorkspace(false);
    }
  }

  function retrySession() {
    setChecking(true);
    setBootError('');
    setSessionAttempt(attempt => attempt + 1);
  }

  async function login(credentials) {
    setSessionError('');
    setBootError('');
    await api.login(credentials);
    const account = await api.me().catch(error => {
      if (error.auth) {
        throw new Error('Credentials were accepted, but the session could not be restored. Allow cookies for this address and try again.');
      }
      throw error;
    });
    setInitialLoad(true);
    setUser(account);
    setVerifiedAt(new Date());
  }

  async function verifyAccount() {
    if (accountRequest.current || signingOut) return;
    const controller = new AbortController();
    accountRequest.current = controller;
    setVerifying(true);
    try {
      const account = await api.me(controller.signal);
      if (controller.signal.aborted) return;
      setUser(account);
      setVerifiedAt(new Date());
      setNotice('Session verified.');
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.auth) {
        clearSession();
        setSessionError('Your session expired. Sign in again to continue.');
      } else {
        setNotice('Could not verify the session. ' + error.message);
      }
    } finally {
      if (accountRequest.current === controller) {
        accountRequest.current = null;
        setVerifying(false);
      }
    }
  }

  function startPreview() {
    rememberPreview(true);
    setSessionError('');
    setBootError('');
    setInitialLoad(true);
    setPreview(true);
    setStartupPending(prefersStartupMotion());
    navigate('showcase');
  }

  async function logout() {
    if (signingOut || mode.standalone) return;
    setSigningOut(true);
    try {
      if (!preview) await api.logout();
      rememberPreview(false);
      setPreview(false);
      clearSession();
      setSessionError('');
      setBootError('');
    } catch (error) {
      setNotice('Could not sign out. ' + error.message);
    } finally {
      setSigningOut(false);
    }
  }

  const getAudit = useCallback(id => preview ? Promise.resolve(demo.current?.details[id]) : api.audit(id), [preview]);
  if (startupPending || checking || (initialLoad && (signedIn || preview))) {
    const stage = preview ? 'preview' : signedIn ? 'data' : 'session';
    return <WorkspaceLoader stage={stage}/>;
  }

  if (!user && !preview) return <Login onLogin={login} onPreview={startPreview}
    sessionError={sessionError || bootError} onRetry={bootError ? retrySession : undefined}/>;

  const Page = pages[page];
  const label = NAV.find(([id]) => id === page)?.[1];
  const account = accountIdentity(user, preview);
  const metrics = totals(data.runs);
  const searchTerm = query.trim().toLowerCase();
  const results = searchTerm ? [
    ...data.policies.map(item => ({ id: item.id, label: item.name, detail: item.framework + ' · Custom policy', page: 'policies', params: { q: item.name, tab: 'custom' } })),
    ...data.rules.map(item => ({ id: item.rule_tag, label: item.title, detail: item.framework + ' · Built-in control', page: 'policies', params: { q: item.rule_tag, tab: 'builtin' } })),
    ...data.targets.map(item => ({ id: item.id, label: item.hostname, detail: item.ip_address + ' · Machine', page: 'targets', params: { q: item.hostname } })),
    ...data.runs.map(item => ({ id: item.id, label: 'Audit ' + item.id, detail: item.status, page: 'audits', params: { audit: item.id } })),
  ].filter(item => (item.label + ' ' + item.detail + ' ' + item.id).toLowerCase().includes(searchTerm)).slice(0, 9) : [];

  return <>
    {refreshingWorkspace && <WorkspaceLoader stage="refresh"/>}
    <div className="app-shell" hidden={refreshingWorkspace}>
      <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus(); }}>Skip to main content</a>
      <Sidebar active={page} navigate={navigate} connected={!!updated && !errors.length} preview={preview}
        onLogout={mode.standalone ? undefined : logout} signingOut={signingOut}
        open={menu} onClose={() => setMenu(false)} counts={{ policies: data.policies.length, targets: data.targets.length }}/>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button type="button" className="icon-btn mobile-menu" aria-label="Open navigation" aria-controls="workspace-sidebar" aria-expanded={menu} onClick={() => setMenu(true)}><Menu size={21}/></button>
            <span>Workspace</span><ChevronRight size={14}/><b>{label}</b>
          </div>
          <div className="topbar-actions">
            <button className="global-search" aria-label="Search workspace" onClick={() => { setQuery(''); setSearchOpen(true); }}>
              <Search size={17}/><span>Search workspace</span><kbd>Ctrl K</kbd>
            </button>
            <button className="icon-btn" onClick={refreshWorkspace} disabled={loading || refreshingWorkspace} aria-label="Refresh workspace" title="Refresh workspace"><RefreshCw size={18} className={loading ? 'spin' : ''}/></button>
            <button className="icon-btn help-button" aria-label="Workspace guide" title="Workspace guide" onClick={() => setHelp(true)}><HelpCircle size={19}/></button>
            <div className="notification-anchor" ref={notificationAnchor}>
              <button className="icon-btn notification-button" aria-label="View notifications" aria-expanded={notifications} onClick={() => setNotifications(value => !value)}>
                <Bell size={18}/>{metrics.failed + metrics.errors > 0 && <i/>}
              </button>
              {notifications && <div className="notification-popover">
                <h3>Audit findings</h3><p>{metrics.failed} failed checks and {metrics.errors} unverified checks across loaded audits.</p>
                <Button variant="secondary" onClick={() => navigate('risk')}>Review findings <ArrowUpRight size={14}/></Button>
              </div>}
            </div>
            <span className="top-divider"/>
            <a className="topbar-profile" href="#/profile" aria-label="Open my profile" title="My profile"
              aria-current={page === 'profile' ? 'page' : undefined}>
              <span className="user-avatar" aria-hidden="true">{account.initials}</span>
              <span className="user-info"><b>{account.name}</b><small>{account.role}</small></span>
              <ChevronRight size={15} className="topbar-profile-arrow" aria-hidden="true"/>
            </a>
          </div>
        </header>
        {preview && <div className="preview-banner">
          <span><ShieldCheck size={15}/><b>Sample workspace</b><span>Historical charts use sample data. Proof lab runs locally.</span></span>
          {!mode.standalone && <button onClick={logout} disabled={signingOut}>Return to sign in <ArrowUpRight size={14}/></button>}
        </div>}
        <main id="main-content" tabIndex={-1} className="content">
          {errors.length > 0 && <div className="error-banner" role="alert">
            <div><b>Some workspace data could not be refreshed.</b><p>{errors.join(' · ')}</p></div>
            <Button variant="secondary" onClick={refreshWorkspace} busy={loading}>Retry</Button>
          </div>}
          <div className="page-enter" key={page + params.toString()}>
            <Page {...data} preview={preview} user={user} refresh={refresh} navigate={navigate} getAudit={getAudit}
              onVerify={!preview ? verifyAccount : undefined} verifying={verifying} verifiedAt={verifiedAt}
              onLogout={!mode.standalone ? logout : undefined} signingOut={signingOut}
              notify={setNotice} initialQuery={params.get('q') || ''} initialTab={params.get('tab')} initialFramework={params.get('framework')} initialAuditId={params.get('audit')}/>
          </div>
          <footer className="footer">
            <span><ShieldCheck size={15}/> ComplianceOS</span>
            <span>{preview ? 'Sample data' : updated ? 'Last synced ' + updated.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 'Awaiting API connection'}<i/>{data.runs.length} recent audits loaded</span>
          </footer>
        </main>
      </div>
      {notice && <div role="status" className="toast"><ShieldCheck size={18}/>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={15}/></button></div>}
      {searchOpen && <Modal title="Search your workspace" subtitle="Find policies, controls, machines, and audits." onClose={() => setSearchOpen(false)}>
        <label className="search-field large"><Search size={19}/><input data-autofocus aria-label="Search policies, controls, machines, and audits" placeholder="Search by name or ID" value={query} onChange={event => setQuery(event.target.value)}/><kbd>ESC</kbd></label>
        <div className="search-results">
          {results.map(item => <button key={item.detail + item.id} onClick={() => { navigate(item.page, item.params); setSearchOpen(false); }}>
            <span><b>{item.label}</b><small>{item.detail}</small></span><ArrowUpRight size={16}/>
          </button>)}
          {!results.length && <p>{searchTerm ? 'No matching records.' : 'Enter a policy name, rule tag, hostname, or audit ID.'}</p>}
        </div>
      </Modal>}
      {help && <Modal title="Workspace guide" onClose={() => setHelp(false)}>
        <div className="workflow-guide">
          {[
            ['01', 'Define controls', 'Review the built-in manifest and manage custom Rego-like policies.'],
            ['02', 'Collect evidence', 'Upload a YAML or JSON configuration, or select an authorized Linux target for a host audit.'],
            ['03', 'Review findings', 'Inspect failed and unverified checks. Update the configuration and rerun the evaluation.'],
          ].map(([number, title, copy]) => <div key={number}><span>{number}</span><section><h3>{title}</h3><p>{copy}</p></section></div>)}
        </div>
        <div className="info-callout">Uploads and host audits use the built-in manifest. The policy library stores and validates custom policies separately.</div>
      </Modal>}
    </div>
  </>;
}
