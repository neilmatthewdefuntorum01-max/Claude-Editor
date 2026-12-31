// Connect tab: ang server (server/worker.js) ang kausap, hindi direkta ang Composio.
import { logApi } from './log.js';
import { md5 } from './md5.js';

export const ACCOUNTS = {
  tiktok: { label: 'TikTok', color: '#010101', note: '', icon: 'M16 2h-3.300v13.300a2.700 2.700 0 1 1-2.700-2.700l.8.1V9.300l-.8-.1a6 6 0 1 0 6 6.100V8.600A7.300 7.300 0 0 0 20.300 10V6.700A4.300 4.300 0 0 1 16 2z' },
  facebook: { label: 'Facebook', color: '#1877f2', note: 'For Facebook Pages, not personal profiles', icon: 'M14 21v-8h2.700l.4-3.200H14V7.800c0-.9.3-1.500 1.600-1.500h1.700V3.400C17 3.400 16 3.300 14.900 3.300c-2.500 0-4.100 1.500-4.100 4.200v2.300H8V13h2.800v8z' },
  youtube: { label: 'YouTube', color: '#f00', note: '', icon: 'M22 8s-.2-1.6-.9-2.2c-.8-.9-1.7-.9-2.1-.9C16 4.700 12 4.700 12 4.700s-4 0-7 .2c-.4 0-1.300 0-2.100.9C2.200 6.400 2 8 2 8s-.2 1.800-.2 3.700v1.700C1.800 15.200 2 17 2 17s.2 1.600.9 2.200c.8.9 1.900.8 2.400.9 1.700.2 6.700.2 6.700.2s4 0 7-.2c.4 0 1.300 0 2.100-.9.700-.6.9-2.200.9-2.200s.2-1.800.2-3.600v-1.700C22.200 9.800 22 8 22 8zM10 15.500v-6l5.500 3z' },
  instagram: { label: 'Instagram', color: 'linear-gradient(45deg,#fdc13a,#e1306c 55%,#833ab4)', note: 'For Business or Creator accounts', icon: 'M8 2h8a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H8a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6zm0 2a4 4 0 0 0-4 4v8a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4V8a4 4 0 0 0-4-4zm4 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm5.200-3.400a1.200 1.200 0 1 1 0 2.400 1.200 1.200 0 0 1 0-2.400z' },
};

export class ConnectError extends Error {}

export const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');

export async function api(key, path = '', method = 'GET', body = null) {
  const t0 = performance.now();
  const log = (status) => logApi({ service: 'composio', status, ms: Math.round(performance.now() - t0) });
  let r;
  const headers = { 'x-office-key': key };
  if (body) headers['content-type'] = body.type;
  try {
    // Hindi nababasa ng Android WebView ang laman ng request, kaya ipinapasa muna ito sa app.
    if (body && globalThis.officeBody) { headers['x-body'] = await globalThis.officeBody(body); body = null; }
    r = await fetch(`/api/accounts${path}`, { method, headers, body: body || undefined });
  } catch { log(0); throw new ConnectError('No internet, or the server is down.'); }
  const d = r.headers.get('content-type')?.includes('json') ? await r.json() : null;
  // Walang server sa GitHub Pages o sa npm start: HTML ang isinasagot.
  if (!d) throw Object.assign(new ConnectError('Connecting needs the server. Open the app from your Cloudflare link (see the README).'), { status: 404 });
  log(r.status);
  if (!r.ok) throw Object.assign(new ConnectError(d.error || `HTTP ${r.status}`), { status: r.status });
  return d;
}

const uploaded = async (key, app, blob) => api(key, `/${app}/file?md5=${md5(new Uint8Array(await blob.arrayBuffer()))}`, 'POST', new Blob([blob], { type: blob.type.split(';')[0] }));
const asJson = (d) => new Blob([JSON.stringify(d)], { type: 'application/json' });
/** Iniiwan sa server ang video at ang gagawin; ang server ang magpo-post sa oras, kahit sarado ang app. */
export async function postLater(key, blob, plan) {
  const { id } = await uploaded(key, 'later', blob);
  await api(key, `/later/${id}`, 'POST', asJson(plan)); return { id };
}
/** Ina-upload at ipinopost ang video sa isang account. Ibinabalik ang mensahe para sa user. */
export async function postVideo(key, app, blob, details) {
  const file = await uploaded(key, app, blob);
  return (await api(key, `/${app}/post`, 'POST', asJson({ ...details, file }))).note;
}
