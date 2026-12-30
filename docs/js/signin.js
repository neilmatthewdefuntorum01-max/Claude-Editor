// Google sign-in na bumabalik sa app: OpenRouter (utak) at ElevenLabs (boses). OAuth na may PKCE, walang secret at walang password na dumadaan dito.
import { logApi } from './log.js';

export class SignInError extends Error {}
const KEY = 'ai-office-signin'; // ang sinimulang sign-in; ang verifier ay hindi lumalabas sa phone
const LIFE = 15 * 60e3;
const VOICE = { issuer: 'https://api.us.elevenlabs.io', token: 'https://api.us.elevenlabs.io/v1/oauth/token', revoke: 'https://api.us.elevenlabs.io/v1/oauth/revoke', resource: 'https://api.elevenlabs.io/v1/mcp-creative', scope: 'text_to_speech flows speech_history_read user_read' };

const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const secret = () => b64(crypto.getRandomValues(new Uint8Array(32)));
/** Ang website na binabalikan. Sa APK, ang sariling site ng may-ari ang nagbubukas ulit ng app. */
const site = () => (window.AndroidOffice ? window.AndroidOffice.site?.() || '' : new URL('.', location.href).href.replace(/\/$/, ''));

/** Ang page ng Google sign-in para sa 'brain' o 'voice'. */
export async function signInURL(kind) {
  const base = site();
  if (!base) throw new SignInError("This copy of the app doesn't know its website, so it can't sign in.");
  const verifier = secret(); const state = `${window.AndroidOffice ? 'app' : 'web'}.${secret()}`; const back = `${base}/signin`;
  const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const client = `${base}/api/signin/client.json`;
  try { localStorage.setItem(KEY, JSON.stringify({ kind, state, verifier, back, client, at: Date.now() })); } catch { throw new SignInError("This browser can't remember your sign-in. Turn off private browsing, then try again."); }
  const pkce = { state, code_challenge: challenge, code_challenge_method: 'S256' };
  return kind === 'brain'
    ? `https://openrouter.ai/auth?${new URLSearchParams({ callback_url: back, key_label: 'AI Office', ...pkce })}`
    : `https://elevenlabs.io/app/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id: client, redirect_uri: back, scope: VOICE.scope, resource: VOICE.resource, ...pkce })}`;
}

async function post(url, body, service) {
  const t0 = performance.now(); let r;
  const log = (status) => logApi({ service, status, ms: Math.round(performance.now() - t0) });
  try { r = await fetch(url, { method: 'POST', ...body }); } catch { log(0); throw new SignInError('No internet. Check your connection, then try again.'); }
  log(r.status);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new SignInError("The sign-in didn't finish. Please try again."), { status: r.status });
  return d;
}
const form = (o) => ({ body: new URLSearchParams(o) });
const pass = (d, client, old = '') => {
  if (!d.access_token) throw new SignInError("The sign-in didn't finish. Please try again.");
  return { access: d.access_token, refresh: d.refresh_token || old, until: Date.now() + (Number(d.expires_in) || 3600) * 1000, client };
};

/** Pagbalik mula sa sign-in. null kung hindi ito ang sinimulan sa phone na ito. */
export async function finishSignIn(query) {
  const q = new URLSearchParams(query); let mine = null;
  try { mine = JSON.parse(localStorage.getItem(KEY)); } catch { /* wala */ }
  if (!mine) return null;
  // Hindi ibinabalik ng OpenRouter ang state kapag tinanggihan ng user.
  const refused = q.has('error') || !q.get('code');
  if (q.get('state') !== mine.state && !(refused && !q.has('state'))) return null;
  localStorage.removeItem(KEY); // isang gamit lang
  if (refused) throw new SignInError('You cancelled the sign-in. Nothing was connected.');
  if (Date.now() - mine.at > LIFE) throw new SignInError('That sign-in took too long. Please try again.');
  if (mine.kind === 'brain') {
    const d = await post('https://openrouter.ai/api/v1/auth/keys', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: q.get('code'), code_verifier: mine.verifier, code_challenge_method: 'S256' }) }, 'openrouter');
    if (!d.key) throw new SignInError("The sign-in didn't finish. Please try again.");
    return { kind: 'brain', key: d.key };
  }
  if (q.has('iss') && q.get('iss') !== VOICE.issuer) throw new SignInError("That sign-in didn't come from ElevenLabs.");
  const d = await post(VOICE.token, form({ grant_type: 'authorization_code', code: q.get('code'), code_verifier: mine.verifier, client_id: mine.client, redirect_uri: mine.back, resource: VOICE.resource }), 'elevenlabs');
  return { kind: 'voice', auth: pass(d, mine.client) };
}

let renewing = null; // isang gamit lang ang refresh token: huwag sabayan
export function renew(auth) {
  renewing ||= post(VOICE.token, form({ grant_type: 'refresh_token', refresh_token: auth.refresh, client_id: auth.client, resource: VOICE.resource }), 'elevenlabs').then((d) => pass(d, auth.client, auth.refresh)).finally(() => { renewing = null; });
  return renewing;
}
export const forget = (auth) => post(VOICE.revoke, form({ token: auth.refresh || auth.access, client_id: auth.client }), 'elevenlabs').catch(() => {});
export const VOICE_SERVER = VOICE.resource;
