import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, ChevronRight, Inbox, X, LoaderCircle } from 'lucide-react';

export function Button({ children, icon: Icon, variant = 'primary', busy, type = 'button', className = '', ...props }) {
  return <button type={type} aria-busy={busy || undefined} className={`btn btn-${variant} ${className}`} {...props} disabled={busy || props.disabled}>{busy ? <LoaderCircle size={16} className="spin" /> : Icon && <Icon size={16} />}{children}</button>;
}
export function Badge({ children, tone }) {
  const v = String(tone || children).toLowerCase();
  const color = ['pass', 'completed', 'active', 'low', 'enabled'].includes(v) ? 'green' : ['fail', 'failed', 'critical'].includes(v) ? 'red' : ['high', 'error', 'pending', 'medium'].includes(v) ? 'amber' : 'blue';
  return <span className={`badge badge-${color}`}><i />{children}</span>;
}
export function Panel({ title, subtitle, action, children, className = '', id }) {
  return <section id={id} className={`panel ${className}`}><div className="panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>;
}
export function PageHeading({ eyebrow = 'YOUR COMPLIANCE WORKSPACE', title, description, children }) {
  return <div className="page-heading"><div><div className="eyebrow"><span />{eyebrow}</div><h1 className="reveal-title">{title}</h1><p>{description}</p></div><div className="heading-actions">{children}</div></div>;
}
export function Empty({ title = 'No records yet', description, action, icon: Icon = Inbox }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={25} /></span><h3>{title}</h3><p>{description}</p>{action}</div>;
}
export function TextLink({ children, onClick }) { return <button className="text-link" onClick={onClick}>{children}<ChevronRight size={15} /></button>; }
export function Metric({ label, value, icon: Icon, note, tone = 'green', children }) {
  return <article className={`metric metric-${tone}`}><div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={19} /></span></div><div className="metric-value">{value}{children}</div><div className="metric-note">{note}</div></article>;
}
export function Modal({ title, subtitle, onClose, children, footer, wide = false }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    const workspace = document.getElementById('root');
    const wasInert = workspace?.inert;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (workspace) workspace.inert = true;
    (dialog.querySelector('[data-autofocus]') || dialog).focus({ preventScroll: true });

    function handleKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const controls = [...dialog.querySelectorAll(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]'
      )].filter(node => node.tabIndex >= 0 && node.getClientRects().length);
      const first = controls[0];
      const last = controls.at(-1);
      const active = document.activeElement;
      if (!first) {
        event.preventDefault();
      } else if (event.shiftKey && (active === first || active === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = overflow;
      if (workspace) workspace.inert = wasInert;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  const content = (
    <div className="modal-backdrop" onMouseDown={event => {
      if (event.target === event.currentTarget) closeRef.current();
    }}>
      <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true"
        aria-labelledby={id + '-title'} aria-describedby={subtitle ? id + '-description' : undefined}
        className={wide ? 'modal modal-wide' : 'modal'}>
        <header className="modal-head">
          <div>
            <h2 id={id + '-title'}>{title}</h2>
            {subtitle && <p id={id + '-description'}>{subtitle}</p>}
          </div>
          <button type="button" aria-label="Close dialog" className="icon-btn" onClick={onClose}>
            <X size={20}/>
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </section>
    </div>
  );

  return typeof document === 'undefined' ? content : createPortal(content, document.body);
}
export function Guide({ icon: Icon, title, children }) {
  return <div className="guide"><div className="guide-icon"><Icon size={21} /></div><div><h3>{title}</h3><p>{children}</p></div><ArrowUpRight className="guide-arrow" size={17}/></div>;
}
