// Connect tab: ang server (server/worker.js) ang kausap, hindi direkta ang Composio.
import { logApi } from './log.js';
import { md5 } from './md5.js';

// YouTube lang ang ipinapakita. Kaya pa rin ng server ang Facebook, Instagram at TikTok (APPS sa server/worker.js).
export const ACCOUNTS = {
  youtube: { label: 'YouTube', note: 'Your channel', icon: 'M22 8s-.2-1.6-.9-2.2c-.8-.9-1.7-.9-2.1-.9C16 4.700 12 4.700 12 4.700s-4 0-7 .2c-.4 0-1.300 0-2.100.9C2.200 6.400 2 8 2 8s-.2 1.800-.2 3.700v1.700C1.800 15.200 2 17 2 17s.2 1.600.9 2.200c.8.9 1.900.8 2.400.9 1.700.2 6.700.2 6.700.2s4 0 7-.2c.4 0 1.300 0 2.100-.9.700-.6.9-2.200.9-2.200s.2-1.800.2-3.600v-1.700C22.200 9.800 22 8 22 8zM10 15.500v-6l5.500 3z' },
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

/** Ina-upload at ipinopost ang video sa isang account. Ibinabalik ang mensahe para sa user. */
export async function postVideo(key, app, blob, details) {
  const type = blob.type.split(';')[0];
  const sum = md5(new Uint8Array(await blob.arrayBuffer()));
  const file = await api(key, `/${app}/file?md5=${sum}`, 'POST', new Blob([blob], { type }));
  return (await api(key, `/${app}/post`, 'POST', new Blob([JSON.stringify({ ...details, file })], { type: 'application/json' }))).note;
}
