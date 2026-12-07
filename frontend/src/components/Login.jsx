import { useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, CircleAlert, Eye, EyeOff, FileCheck2, Layers3, LockKeyhole, Mail, RefreshCw, ScanLine, ShieldCheck } from 'lucide-react';
import { Button } from './UI.jsx';
import { Brand, WorkspaceLoader } from './WorkspaceLoader.jsx';

const workflow = [
  { icon: Layers3, title: 'Select controls', description: 'PECA, FBR, ISO 27001 and NIST' },
  { icon: ScanLine, title: 'Evaluate configuration', description: 'JSON or YAML evidence' },
  { icon: FileCheck2, title: 'Review findings', description: 'Passed, failed and unverified checks' },
];

export default function Login({ onLogin, onPreview, sessionError, onRetry }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await onLogin({ email: form.get('email').trim(), password: form.get('password') });
    } catch (failure) {
      setError(failure.auth ? 'Email or password is incorrect.' : failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    {busy && <WorkspaceLoader stage="signing"/>}
    <main className="access-page" hidden={busy}>
      <section className="access-story" aria-labelledby="product-title">
        <Brand/>
        <div className="access-story-body">
          <p className="access-kicker"><ShieldCheck size={16}/> Policy-as-code platform</p>
          <h1 id="product-title">Governance, risk<br/> and <em>compliance</em></h1>
          <p className="access-intro">Evaluate infrastructure configurations against defined controls and trace each finding back to its evidence.</p>
          <div className="access-workflow" aria-label="Configuration evaluation workflow">
            {workflow.map(({ icon: Icon, title, description }, index) =>
              <div className="access-workflow-step" key={title}>
                <span className="workflow-symbol"><Icon size={20}/></span>
                <div><strong>{title}</strong><small>{description}</small></div>
                {index < workflow.length - 1 && <ArrowDown className="workflow-down" size={15}/>}
              </div>
            )}
          </div>
        </div>
        <div className="access-story-foot"><LockKeyhole size={15}/> Role-based access for administrators and auditors</div>
      </section>
      <section className="access-form-area" aria-label="Workspace sign-in">
        <form className="access-form" onSubmit={submit}>
          <span className="access-lock"><LockKeyhole size={24}/></span>
          <h2 id="sign-in-title">Sign in to ComplianceOS</h2>
          <p>Use your workspace credentials to continue.</p>
          <div className="access-fields">
            <label className="field" htmlFor="access-email">Email address</label>
            <div className="access-input">
              <Mail size={18} aria-hidden="true"/>
              <input id="access-email" type="email" name="email" placeholder="you@organization.com" required autoComplete="username" readOnly={busy}/>
            </div>
            <label className="field" htmlFor="access-password">Password</label>
            <div className="access-input">
              <LockKeyhole size={18} aria-hidden="true"/>
              <input id="access-password" type={showPassword ? 'text' : 'password'} name="password" placeholder="Enter your password" required autoComplete="current-password" readOnly={busy}/>
              <button type="button" className="icon-btn" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}>
                {showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}
              </button>
            </div>
          </div>
          {(error || sessionError) && <div className="access-error" role="alert"><CircleAlert size={17}/><span>{error || sessionError}</span></div>}
          <Button busy={busy} type="submit" className="full-width access-submit">
            {busy ? 'Signing in…' : <>Sign in to workspace <ArrowRight size={17}/></>}
          </Button>
          {onRetry && <Button variant="secondary" type="button" className="full-width access-retry" icon={RefreshCw} onClick={onRetry} disabled={busy}>Retry connection</Button>}
          <div className="access-divider"/>
          <button type="button" className="access-preview" onClick={onPreview} disabled={busy}>
            <span><strong>Explore sample workspace</strong><small>Try the dashboard and FYP demonstration</small></span><ArrowUpRight size={19}/>
          </button>
        </form>
      </section>
    </main>
  </>;
}
