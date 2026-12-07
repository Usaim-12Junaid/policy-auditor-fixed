const API = (import.meta.env?.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

export async function request(path, { signal, ...options } = {}) {
  const timeout = AbortSignal.timeout(path === '/scans/upload' ? 60000 : 15000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let response;
  try {
    response = await fetch(API + path, { credentials: 'include', ...options, signal: requestSignal });
  } catch (error) {
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw new Error('The API took too long to respond. Please check its status and try again.');
    throw new Error('Cannot reach the API. Check that the backend is running and try again.');
  }
  if (response.status === 401) throw Object.assign(new Error('Sign in required'), { auth: true });
  if ([502, 503, 504].includes(response.status)) {
    throw new Error('The live API is unavailable. Check the backend connection or open the sample workspace.');
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = Array.isArray(body.detail) ? body.detail.map(item => item.msg).join(' · ') : body.detail;
    throw new Error(typeof detail === 'string' && detail ? detail : 'Request failed (' + response.status + ')');
  }
  return response.status === 204 ? null : response.json();
}

const json = (method, data) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
export const api = {
  me: signal => request('/auth/me', { signal }),
  login: data => request('/auth/login', json('POST', data)),
  logout: () => request('/auth/logout', { method: 'POST' }),
  rules: () => request('/rules/'),
  policies: () => request('/policies/'),
  targets: () => request('/targets/'),
  runs: () => request('/audits/?limit=50'),
  createPolicy: data => request('/policies/', json('POST', data)),
  updatePolicy: (id, data) => request('/policies/' + encodeURIComponent(id), json('PATCH', data)),
  validatePolicy: source => request('/policies/validate', json('POST', { rego_source: source })),
  createTarget: data => request('/targets/', json('POST', data)),
  deleteTarget: id => request('/targets/' + encodeURIComponent(id), { method: 'DELETE' }),
  trigger: data => request('/audits/trigger', json('POST', data)),
  audit: id => request('/audits/' + encodeURIComponent(id)),
  scan: file => {
    const body = new FormData();
    body.append('file', file);
    return request('/scans/upload', { method: 'POST', body });
  },
};
