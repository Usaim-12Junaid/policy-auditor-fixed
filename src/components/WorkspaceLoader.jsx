import { ShieldCheck } from 'lucide-react';

export function Brand({ className = '' }) {
  return <div className={'brand ' + className}>
    <span className="brandmark"><ShieldCheck size={24}/></span>
    <span>Compliance<span className="brand-os">OS</span><small>GRC WORKSPACE</small></span>
  </div>;
}

const statusText = {
  session: 'Checking your session',
  signing: 'Signing in',
  preview: 'Loading sample workspace',
  data: 'Loading compliance data',
  refresh: 'Refreshing workspace',
};

export function WorkspaceLoader({ stage = 'data' }) {
  return <div className="workspace-loader" role="status">
    <span className="loader-mark" aria-hidden="true">
      <span className="loader-ring"/>
      <span className="loader-shield"><ShieldCheck size={49} strokeWidth={1.5}/></span>
    </span>
    <p>{statusText[stage]}</p>
  </div>;
}
