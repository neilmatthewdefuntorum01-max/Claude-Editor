// Boses ng ElevenLabs. Sa claude.ai edition, ang connector ng naka-sign in; sa website at APK, ang Google sign-in (signin.js). Walang API key.
import { AccountError, HOME } from './account.js';
import { logApi } from './log.js';
import { renew, VOICE_SERVER } from './signin.js';

const SERVER = 'Elevenlabs MCP'; // eksaktong pangalan ng connector sa claude.ai
const MODEL = 'eleven_v4';
export const PIECE = 5925; // bytes: 7900 letra ng base64; hanggang 8000 ang ibinabalik ng bawat labasan
const connector = HOME && window.claude ? window.claude.use('mcp').catch(() => null) : Promise.resolve(null);
export class VoiceError extends AccountError {}

const ADD = "ElevenLabs isn't connected. In claude.ai, open Settings, Connectors, connect ElevenLabs (choose Google to sign in), then try again.";
const WHY = {
  needs_reauth: 'Your ElevenLabs sign-in expired. In claude.ai, open Settings, Connectors, and connect ElevenLabs again.',
  server_not_connected: ADD, server_not_found: ADD,
  selection_required: 'Choose which ElevenLabs connector to use, then try again.',
  not_in_manifest: "ElevenLabs isn't allowed on this page. Reload the page, then allow it.",
  consent_required: 'ElevenLabs needs your permission. Try again and tap Allow.',
  approval_required: 'ElevenLabs needs your permission. Try again and tap Allow.',
  blocked_by_policy: "This ElevenLabs tool isn't available for your account.",
  rate_limited: 'ElevenLabs is busy. Wait a moment and try again.',
  server_unavailable: "ElevenLabs didn't answer. Try again in a moment.",
};

/* ---------- Website at APK: direkta sa ElevenLabs gamit ang sign-in ng user ---------- */
let auth = null; let keep = () => {}; let ready = null;
/** `save` ang tumatanggap ng bagong sign-in, o null kapag tapos na ito. */
export function useSignIn(signedIn, save) { auth = signedIn; keep = save; ready = null; }
const ended = () => { auth = null; ready = null; keep(null); return Object.assign(new VoiceError('Your ElevenLabs sign-in ended. Tap Connect ElevenLabs to sign in again.'), { again: true }); };

async function token(force) {
  if (!auth) throw ended();
  if (!force && auth.until - 60e3 > Date.now()) return auth.access;
  if (!auth.refresh) throw ended();
  try { auth = await renew(auth); } catch (e) { if (e.status >= 400 && e.status < 500) throw ended(); throw new VoiceError(e.message); }
  keep(auth);
  return auth.access;
}
let n = 0; let session = '';
async function send(method, params, signal, note) {
  const go = async (force) => fetch(VOICE_SERVER, {
    method: 'POST', signal, body: JSON.stringify({ jsonrpc: '2.0', ...(!note && { id: ++n }), method, ...(params && { params }) }),
    headers: { authorization: `Bearer ${await token(force)}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(method !== 'initialize' && { 'mcp-protocol-version': '2025-06-18' }), ...(session && { 'mcp-session-id': session }) },
  });
  let r = await go(false);
  if (r.status === 401) { r = await go(true); if (r.status === 401) throw ended(); } // tinanggihan bago gawin, kaya ligtas ulitin
  session = r.headers.get('mcp-session-id') || session;
  if (note) return null;
  const text = await r.text();
  if (!r.ok) throw Object.assign(new Error(text.slice(0, 200)), { code: r.status === 429 ? 'rate_limited' : r.status === 403 ? 'blocked_by_policy' : 'server_unavailable' });
  const parts = r.headers.get('content-type')?.includes('event-stream') ? text.split(/\r?\n\r?\n/).map((e) => e.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n')).filter(Boolean) : [text];
  const d = parts.map((x) => { try { return JSON.parse(x); } catch { return null; } }).find((x) => x && (x.result || x.error));
  if (!d) throw Object.assign(new Error('no answer'), { code: 'server_unavailable' });
  if (d.error) throw Object.assign(new Error(d.error.message), { code: 'tool_error' });
  return d.result;
}
async function direct(tool, input, signal) {
  ready ||= (async () => {
    session = '';
    await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'AI Office', version: '1' } });
    await send('notifications/initialized', null, undefined, true);
  })().catch((e) => { ready = null; throw e; });
  await ready;
  const r = await send('tools/call', { name: tool, arguments: input }, signal);
  const text = (r.content || []).find((c) => c.type === 'text')?.text || '';
  if (r.isError) throw Object.assign(new Error(text), { code: 'tool_error' });
  if (r.structuredContent) return r.structuredContent;
  try { return JSON.parse(text); } catch { throw Object.assign(new Error(text), { code: 'tool_error' }); }
}

async function call(tool, input, signal) {
  const mcp = await connector;
  if (HOME && !mcp) throw new VoiceError("ElevenLabs isn't available here. Open this page in claude.ai while signed in.");
  signal?.throwIfAborted();
  const t0 = performance.now();
  const log = (status) => logApi({ service: 'elevenlabs', status, ms: Math.round(performance.now() - t0) });
  try {
    const d = HOME ? (await mcp.callTool(SERVER, tool, input, { cache: false })).payload : await direct(tool, input, signal);
    log(200);
    return d;
  } catch (e) {
    if (signal?.aborted || e instanceof VoiceError) throw e;
    log(e.code === 'rate_limited' ? 429 : e instanceof TypeError ? 0 : 500);
    throw new VoiceError(WHY[e.code] || (e.code === 'tool_error' && e.message ? `ElevenLabs: ${String(e.message).slice(0, 200)}` : e instanceof TypeError ? "Can't reach ElevenLabs. Check your internet." : "ElevenLabs couldn't finish that. Try again."));
  }
}
const wait = (ms, signal) => new Promise((ok, no) => {
  const stop = () => { clearTimeout(t); no(signal.reason); };
  const t = setTimeout(() => { signal?.removeEventListener('abort', stop); ok(); }, ms);
  signal?.addEventListener('abort', stop, { once: true });
});

const rows = (d, asked = {}) => (d?.voices || []).filter((v) => v.voice_id && v.name).map((v) => [String(v.voice_id), String(v.name), v.labels?.gender || asked.gender || '', String(v.labels?.age || asked.age || '').replace('-', '_'), v.labels?.language || '']);
/** Libre: mga boses na bagay sa isang uri ng tauhan. Hindi laging may label ang boses, kaya ang hinanap ang sinusunod. */
export async function findVoices(language, gender, age) {
  const asked = { gender, age }; const d = await call('creative_list_voices', { languages: [language], gender, age, page_size: 8 });
  return rows(d, asked).map((v) => [v[0], v[1], v[2], v[3], v[4] || language]);
}

/** Libre. Ang unang tawag ang nagpapalabas ng permission at sign-in ng ElevenLabs. */
export async function voices() {
  const d = await call('creative_list_voices', { languages: ['en'], use_cases: ['narrative_story'], page_size: 40 });
  const list = rows(d);
  if (!list.length) throw new VoiceError('ElevenLabs returned no voices. Try again.');
  return list;
}

/** Presyo lang; walang ginagawang boses at walang bawas. Hiwalay ang tanong sa bawat boses, dahil puwedeng magkaiba ang presyo. */
export async function quote(lines) {
  let credits = 0; let flow = '';
  for (const voice of new Set(lines.map((l) => l.voice))) {
    const d = await call('creative_generate_speech', { prompt: lines.filter((l) => l.voice === voice).map((l) => l.text).join('\n'), model_id: MODEL, voice_id: voice, generations_count: 1, estimate_only: true, ...(flow && { flow_id: flow }) });
    const part = d?.estimate?.credits;
    if (typeof part !== 'number') throw new VoiceError("ElevenLabs didn't return a price. Try again.");
    credits += part; flow ||= d.flow_id || '';
  }
  return { credits: Math.ceil(credits), flow };
}

/** Isang bayad na linya. Hindi inuulit nang kusa: may bawas ang bawat tawag. */
export async function speakLine(text, voice, flow, signal) {
  const d = await call('creative_generate_speech', { prompt: text, model_id: MODEL, voice_id: voice, generations_count: 1, ...(flow && { flow_id: flow }) }, signal);
  const run = d?.results?.[0];
  if (!run?.success || !run.session_id) throw new VoiceError("ElevenLabs couldn't make that line. Check your credits on elevenlabs.io.");
  return { flow: d.flow_id, session: run.session_id };
}

export async function lineReady({ flow, session }, signal) {
  for (let i = 0; i < 40; i++) {
    const d = await call('creative_get_flow_run_status', { flow_id: flow, session_ids: [session] }, signal);
    if (d?.has_failures) throw Object.assign(new VoiceError("ElevenLabs couldn't make one of the lines. Try again."), { failed: true });
    if (d?.all_completed && d.generations?.[0]?.id) return d.generations[0].id;
    await wait(2000, signal);
  }
  throw new VoiceError('ElevenLabs is taking too long. Tap the button again to continue; finished lines are not charged twice.');
}

/**
 * Bawal sa claude.ai page ang mag-download mula sa ibang site, kaya sa sandbox ng ElevenLabs pinaliliit ang audio
 * at pira-pirasong ibinabalik bilang base64: kalahati sa stdout, kalahati sa stderr.
 */
export async function fetchLines(flow, ids, signal, onProgress = () => {}) {
  const blobs = [];
  for (let at = 0; at < ids.length; at += 20) { // hanggang 20 file bawat utos
    const part = ids.slice(at, at + 20);
    const name = (i) => `${String(i).padStart(2, '0')}.mp3`;
    const shell = async (description, command, extra) => {
      const d = await call('creative_execute_sandbox', { flow_id: flow, description, command, wait_seconds: 60, ...extra }, signal);
      if (d?.status !== 'done' || d.exit_code !== 0) throw new VoiceError("ElevenLabs made the voice, but the audio didn't arrive. Tap the button again; you won't be charged for the voice twice.");
      return d;
    };
    const first = await shell('Prepare the narration for the video',
      'set -e; cd /workspace; rm -rf o; mkdir o; for f in in/[0-9][0-9].mp3; do ffmpeg -nostdin -v error -y -i "$f" -ac 1 -ar 24000 -b:a 32k -map_metadata -1 "o/$(basename "$f")"; done; cat o/*.mp3 > all.bin; stat -c %s o/*.mp3',
      { inputs: part.map((generation_id, i) => ({ generation_id, filename: name(i) })) });
    const sizes = String(first.stdout).trim().split(/\s+/).map(Number);
    const total = sizes.reduce((a, b) => a + b, 0);
    if (sizes.length !== part.length || !(total > 0) || total > 4e6) throw new VoiceError("The audio from ElevenLabs didn't arrive whole. Try again.");
    const all = new Uint8Array(total);
    for (let pos = 0; pos < total; pos += 2 * PIECE) {
      const cut = (from) => `tail -c +${from + 1} all.bin | head -c ${PIECE} | base64 -w0`;
      const d = await shell('Send the narration to the video', `cd /workspace; ${cut(pos)}; ${cut(pos + PIECE)} >&2`, { session_id: first.session_id });
      [d.stdout, d.stderr].forEach((b64, k) => {
        const start = pos + k * PIECE;
        const want = Math.max(0, Math.min(PIECE, total - start));
        let bytes = '';
        try { bytes = atob(String(b64 || '').trim()); } catch { /* mali ang haba sa ibaba */ }
        if (bytes.length !== want) throw new VoiceError("The audio from ElevenLabs didn't arrive whole. Try again.");
        for (let i = 0; i < want; i++) all[start + i] = bytes.charCodeAt(i);
      });
      onProgress((at + part.length * Math.min(1, (pos + 2 * PIECE) / total)) / ids.length);
    }
    let from = 0;
    for (const n of sizes) { blobs.push(new Blob([all.slice(from, from + n)], { type: 'audio/mpeg' })); from += n; }
  }
  return blobs;
}
