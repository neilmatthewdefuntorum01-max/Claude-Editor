// Talaan ng mga tawag sa API. Mga nakalistang field lang ang itinatala: walang key, topic, script o sinabi ng user.
const KEY = 'ai-office-log';
const MAX = 200;
const FIELDS = ['service', 'status', 'ms', 'model', 'tokens_in', 'tokens_out', 'usd', 'agent'];
// USD bawat milyong token [input, output]
const PRICE = { 'claude-opus-5-5': [4, 20], 'claude-opus-5-6': [4, 20], 'claude-sonnet-5-6': [2, 10], 'claude-haiku-5-5': [0.1, 0.5] };

let sendToGrafana = false;
export const setGrafana = (on) => { sendToGrafana = on; };

export const usdFor = (model, tin, tout) => (PRICE[model] ? +((tin * PRICE[model][0] + tout * PRICE[model][1]) / 1e6).toFixed(6) : undefined);

export function readLog() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
/** Calls, tokens and cost of each worker since the start. The log above keeps only the last calls. */
const USED = 'ai-office-usage';
export function readUsage() { try { return JSON.parse(localStorage.getItem(USED) || '{}'); } catch { return {}; } }
function count({ agent, tokens_in = 0, tokens_out = 0, usd = 0 }) {
  const all = readUsage(); const u = (all[agent] ||= { calls: 0, tokens: 0, usd: 0 }); u.calls += 1; u.tokens += tokens_in + tokens_out; u.usd += usd;
  try { localStorage.setItem(USED, JSON.stringify(all)); } catch { /* huwag guluhin ang trabaho */ }
}
/** One line of the log, for people. */
export const logLine = (e) => `${new Date(e.t).toLocaleTimeString()} · ${e.service} · ${e.status || 'no connection'} · ${e.ms} ms${e.tokens_out ? ` · ${e.tokens_in + e.tokens_out} tokens` : ''}${e.usd ? ` · ~$${e.usd.toFixed(4)}` : ''}`;
export const clearLog = () => { try { localStorage.removeItem(KEY); } catch { /* walang storage */ } };

export function lokiPayload({ t, level, ...line }) {
  return { streams: [{ stream: { app: 'ai-office', service: line.service, level }, values: [[`${t}000000`, JSON.stringify(line)]] }] };
}

/** status 0 = walang koneksyon */
export function logApi(data) {
  const e = { t: Date.now(), level: data.status >= 200 && data.status < 300 ? 'info' : 'error' };
  for (const f of FIELDS) if (data[f] !== undefined) e[f] = data[f];
  try { localStorage.setItem(KEY, JSON.stringify([...readLog(), e].slice(-MAX))); } catch { /* huwag guluhin ang trabaho */ }
  if (data.agent && e.level === 'info') count(data);
  if (sendToGrafana) {
    // Gumagana lang kapag binuksan ang app mula sa tools/grafana.
    fetch('/loki/api/v1/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(lokiPayload(e)), keepalive: true }).catch(() => {});
  }
}

const SERVICES = [[/(^|\.)wikipedia\.org$/, 'wikipedia'], [/(^|\.)wikimedia\.org$/, 'wikimedia'], [/(^|\.)openverse\.org$/, 'openverse'], [/(^|\.)(pexels|vimeo)\.com$/, 'pexels']];
export const serviceOf = (url) => SERVICES.find(([re]) => re.test(new URL(url).hostname))?.[1] || 'other';

/** fetch na nagtatala ng resulta; hindi itinatala ang sariling pagtigil ng user. */
export async function loggedFetch(url, opts = {}) {
  const t0 = performance.now();
  const done = (status) => logApi({ service: serviceOf(url), status, ms: Math.round(performance.now() - t0) });
  try { const r = await fetch(url, opts); done(r.status); return r; } catch (e) { if (!opts.signal?.aborted) done(0); throw e; }
}
