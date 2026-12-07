import { Activity, BookOpenCheck, LayoutDashboard, LogOut, Server, ScanLine, ShieldAlert, Layers3, ArrowUpRight, X, GraduationCap, UserRound } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Brand } from './WorkspaceLoader.jsx';

export const NAV = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['policies', 'Policy library', BookOpenCheck],
  ['scans', 'Configuration scans', ScanLine],
  ['targets', 'Machine targets', Server],
  ['risk', 'Risk & findings', ShieldAlert],
  ['frameworks', 'Frameworks', Layers3],
  ['audits', 'Audit history', Activity],
  ['showcase', 'FYP-I presentation', GraduationCap],
  ['profile', 'My profile', UserRound],
];

export default function Sidebar({ active, navigate, connected, preview, onLogout, signingOut, open, onClose, counts }) {
  const navRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia('(width > 900px)');
    if (desktop.matches) {
      closeRef.current();
      return;
    }
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    navRef.current.querySelector('.sidebar-close')?.focus();
    const handler = event => {
      if (event.key === 'Escape') closeRef.current();
      if (event.key !== 'Tab') return;
      const items = [...navRef.current.querySelectorAll('a,button:not(:disabled)')].filter(item => item.getClientRects().length);
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1).focus();
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0].focus();
      }
    };
    const resize = event => { if (event.matches) closeRef.current(); };
    desktop.addEventListener('change', resize);
    document.addEventListener('keydown', handler);
    return () => {
      desktop.removeEventListener('change', resize);
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [open]);

  function link([id, label, Icon]) {
    return <a key={id} href={'#/' + id} aria-current={active === id ? 'page' : undefined}
      className={'nav-item' + (active === id ? ' active' : '')}
      onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigate(id);
      }}>
      <Icon size={18}/><span>{label}</span>{counts[id] !== undefined && <small>{counts[id]}</small>}
    </a>;
  }

  return <>
    <div className={'nav-scrim' + (open ? ' visible' : '')} onClick={onClose}/>
    <aside id="workspace-sidebar" ref={navRef} className={'sidebar' + (open ? ' is-open' : '')} aria-label="Main navigation">
      <div className="sidebar-header">
        <a href="#/dashboard" aria-label="ComplianceOS dashboard" onClick={onClose}><Brand/></a>
        {open && (
          <button type="button" className="icon-btn sidebar-close" aria-label="Close navigation" onClick={onClose}>
            <X size={20} aria-hidden="true"/>
          </button>
        )}
      </div>
      <nav aria-label="Workspace">
        <div className="nav-label">Workspace</div>{NAV.slice(0, 7).map(link)}
        <div className="nav-label nav-label-secondary">Presentation</div>{link(NAV[7])}
        <div className="nav-label nav-label-secondary">Account</div>{link(NAV[8])}
      </nav>
      <div className="sidebar-footer">
        <div className="connection"><i className={connected ? 'connected' : ''}/><span>{preview ? 'Sample workspace' : connected ? 'API connected' : 'Awaiting API connection'}</span></div>
        {onLogout && <button onClick={onLogout} disabled={signingOut}><LogOut size={16}/>{signingOut ? 'Signing out…' : preview ? 'Exit preview' : 'Sign out'}</button>}
        {!onLogout && <a href="#/showcase"><ArrowUpRight size={15}/> Offline presentation</a>}
      </div>
    </aside>
  </>;
}
