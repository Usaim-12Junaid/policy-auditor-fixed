import { ArrowLeft, ArrowUpRight, BadgeCheck, BookOpenCheck, CalendarDays, Fingerprint, History, LockKeyhole, LogOut, Mail, RefreshCw, ShieldCheck, UserRound } from 'lucide-react';
import { accountIdentity } from '../account.js';
import { date } from '../utils.js';
import { Badge, Button, PageHeading, Panel } from '../components/UI.jsx';

const shortcuts = [
  ['policies', 'Policy library', BookOpenCheck],
  ['audits', 'Audit history', History],
];

function Field({ icon: Icon, label, value }) {
  return <div className="profile-field">
    <span className="profile-field-icon"><Icon size={18} aria-hidden="true"/></span>
    <div><dt>{label}</dt><dd>{value}</dd></div>
  </div>;
}

export default function Profile({ user, preview, navigate, onVerify, verifying, verifiedAt, onLogout, signingOut }) {
  const account = accountIdentity(user, preview);
  const active = user?.is_active;
  const sessionTitle = preview ? 'Local preview' : active === false ? 'Account disabled' : 'Signed in';
  const createdAt = user?.created_at;
  const memberSince = createdAt && Number.isFinite(Date.parse(createdAt)) ? date(createdAt) : 'Not provided';
  const lastVerified = verifiedAt ? verifiedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;

  return <div className="profile-page">
    <PageHeading eyebrow="WORKSPACE ACCOUNT" title="My profile" description="Review your identity, role and current workspace session.">
      <Button variant="secondary" icon={ArrowLeft} onClick={() => navigate('dashboard')}>Back to dashboard</Button>
    </PageHeading>

    <section className="profile-hero" aria-label="Account overview">
      <div className="profile-hero-body">
        <span className="profile-avatar" aria-hidden="true">{account.initials}</span>
        <div className="profile-identity">
          <Badge tone={preview ? 'blue' : active === false ? 'error' : active ? 'active' : 'blue'}>{preview ? 'Sample account' : active === false ? 'Disabled' : active ? 'Active account' : 'Workspace account'}</Badge>
          <h2>{account.name}</h2>
          <p>{preview ? 'Explore the account view with sample access.' : account.email}</p>
        </div>
      </div>
      <div className="profile-role">
        <span className="profile-role-icon"><ShieldCheck size={24} aria-hidden="true"/></span>
        <span><small>Workspace role</small><strong>{account.role}</strong></span>
      </div>
    </section>

    <div className="profile-grid">
      <Panel title="Account details" subtitle={preview ? 'Identity fields for the sample workspace' : 'Identity provided by the workspace server'}>
        <dl className="profile-fields">
          <Field icon={Mail} label="Email address" value={account.email || (preview ? 'Not used in preview' : 'Not provided')}/>
          <Field icon={UserRound} label="Assigned role" value={account.role}/>
          {!preview && <>
            <Field icon={CalendarDays} label="Member since" value={memberSince}/>
            <Field icon={Fingerprint} label="Account ID" value={user?.id || 'Not provided'}/>
          </>}
        </dl>
        {preview && <p className="profile-panel-note">Sign in with a workspace account to see your own email and membership details.</p>}
      </Panel>

      <Panel title="Session and access" subtitle="Review how this workspace is connected">
        <div className="profile-session">
          <span className="profile-session-icon"><LockKeyhole size={21} aria-hidden="true"/></span>
          <div><h3>{sessionTitle}</h3><p>{preview ? 'Sample data and local evaluations are available in this session.' : lastVerified ? 'Last verified at ' + lastVerified : 'This session uses your workspace credentials.'}</p></div>
        </div>
        <div className="profile-access-note">
          <BadgeCheck size={17} aria-hidden="true"/>
          <p>{preview ? 'Sign in to access live workspace records.' : user?.role === 'Admin' ? 'Administrators can register and remove machine targets.' : user?.role === 'Auditor' ? 'Auditors can work with policies, scans and audit results. Machine registration requires an administrator.' : 'Workspace access is assigned by your organization.'}</p>
        </div>
        {(onVerify || onLogout) && <div className="profile-actions">
          {onVerify && <Button icon={RefreshCw} busy={verifying} disabled={signingOut} onClick={onVerify}>Verify session</Button>}
          {onLogout && <Button variant="secondary" icon={LogOut} busy={signingOut} onClick={onLogout}>{preview ? 'Return to sign in' : 'Sign out'}</Button>}
        </div>}
      </Panel>
    </div>

    <nav className="profile-shortcuts" aria-label="Profile workspace shortcuts">
      {shortcuts.map(([id, label, Icon]) => <a key={id} href={'#/' + id}>
        <Icon size={19} aria-hidden="true"/><span>{label}</span><ArrowUpRight size={16} aria-hidden="true"/>
      </a>)}
    </nav>
  </div>;
}
