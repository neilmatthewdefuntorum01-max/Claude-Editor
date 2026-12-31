// Pumipili ng utak ng team: Claude, o isa sa mga may libreng tier (pinili mula sa github.com/mnfst/awesome-free-llm-apis).
import * as claude from './claude.js';
import { AccountError, askAccount } from './account.js';
import { logApi } from './log.js';

const newest = (ids, re) => ids.filter((id) => re.test(id)).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0];

/** Mga Claude sa OpenRouter: may bayad sa credits doon, hiwalay sa Claude plan. */
export const CLAUDES = ['anthropic/claude-opus-5.6', 'anthropic/claude-sonnet-5.6', 'anthropic/claude-haiku-5.5'];

export const PROVIDERS = {
  claude: { label: 'Claude (paid, best quality)', keys: 'https://platform.claude.com/settings/keys', hint: 'sk-ant-…', note: 'Includes web research. Billed to your Anthropic account.' },
  gemini: {
    label: 'Google Gemini (free tier)', keys: 'https://aistudio.google.com/apikey', hint: 'Gemini API key', model: 'gemini-flash-latest', max: 8000,
    note: 'No credit card. On the free tier, Google may use what you send to improve its products.',
    base: 'https://generativelanguage.googleapis.com/v1beta/openai', check: '/models',
    keep: (id) => /^(gemini-[\w.-]*flash|gemma)/.test(id) && !/image|tts|live|audio|embed/.test(id), best: (ids) => newest(ids, /^gemini-[\d.]+-flash$/),
  },
  groq: {
    label: 'Groq (free tier, fast)', keys: 'https://console.groq.com/keys', hint: 'gsk_…', model: 'openai/gpt-oss-120b', max: 3500,
    note: 'No credit card. About 100 free calls a day; one video uses about 4 to 6.',
    base: 'https://api.groq.com/openai/v1', check: '/models', keep: (id) => !/whisper|guard|safeguard|tts|orpheus|compound/.test(id), best: (ids) => ids.find((i) => i === 'openai/gpt-oss-120b'),
  },
  openrouter: {
    label: 'OpenRouter (free models and Claude)', keys: 'https://openrouter.ai/settings/keys', hint: 'sk-or-…', model: 'google/gemma-4-31b-it:free', max: 8000,
    note: 'About 50 free calls a day. Claude models use your OpenRouter credits.',
    base: 'https://openrouter.ai/api/v1', check: '/key', keep: (id) => (id.endsWith(':free') && !/toolcall|nano|1\.7b/.test(id)) || CLAUDES.includes(id), best: (ids) => ids.find((i) => /gemma-4-31b/.test(i)),
  },
};

export const keyOf = (s) => (s.ai === 'account' ? 'plan' : s.ai === 'claude' ? s.claudeKey : s.freeKeys[s.ai]) || '';
export const modelOf = (s) => (s.ai === 'claude' ? s.model : s.freeModels[s.ai] || PROVIDERS[s.ai].model);
export const canSearch = (s) => s.ai === 'claude' || s.ai === 'account';

class FreeError extends Error {}

async function call(id, path, key, { body, signal } = {}) {
  const p = PROVIDERS[id];
  const t0 = performance.now();
  const log = (status, extra) => logApi({ service: id, status, ms: Math.round(performance.now() - t0), model: body?.model, ...extra });
  let r;
  try {
    r = await fetch(p.base + path, {
      method: body ? 'POST' : 'GET', signal,
      headers: { authorization: `Bearer ${key}`, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body),
    });
  } catch (e) {
    if (!signal?.aborted) { log(0); throw new FreeError(`Can't reach ${p.label.split(' (')[0]}. Check your internet.`); }
    throw e;
  }
  const d = await r.json().catch(() => ({}));
  if (r.ok) { log(r.status, { tokens_in: d.usage?.prompt_tokens, tokens_out: d.usage?.completion_tokens }); return d; }
  const why = String((Array.isArray(d) ? d[0] : d)?.error?.message || '');
  // 400 ang sagot ng Gemini sa maling key; itinatala bilang 401 para iisa ang bilang sa dashboard.
  const badKey = r.status === 401 || /api.?key/i.test(why) && r.status < 404;
  log(badKey ? 401 : r.status);
  throw Object.assign(new FreeError(
    badKey ? (id === 'openrouter' ? 'Your OpenRouter sign-in ended. Connect it again in the Connect tab.' : `The ${p.label.split(' (')[0]} API key is wrong or expired. Fix it in Settings.`)
      : r.status === 402 ? 'Your OpenRouter credits ran out. Pick a free model in the Connect tab, or add credits on openrouter.ai.'
      : r.status === 429 ? `${p.label.split(' (')[0]}'s free limit is used up. Try again later.`
        : `${p.label.split(' (')[0]}: HTTP ${r.status}${why ? ` (${why.slice(0, 140)})` : ''}`), { status: r.status, retry: Number(r.headers.get('retry-after')) || 12 });
}

export function matches(v, s) {
  if (s.type === 'object') return Boolean(v) && typeof v === 'object' && !Array.isArray(v) && s.required.every((k) => matches(v[k], s.properties[k]));
  if (s.type === 'array') return Array.isArray(v) && v.every((x) => matches(x, s.items));
  if (s.type === 'integer') return Number.isInteger(v);
  if (s.type === 'boolean') return typeof v === 'boolean';
  return typeof v === 'string' && (!s.enum || s.enum.includes(v));
}
/** `loose`: ang tumatawag ang maglilinis ng laman, kaya hindi itinatapon ang buong sagot sa isang mali. */
export function readJSON(text, schema, loose) {
  const clean = text.replace(/<think>[\s\S]*?<\/think>/g, '');
  try {
    const v = JSON.parse(clean.slice(clean.indexOf('{'), clean.lastIndexOf('}') + 1));
    if (loose || matches(v, schema)) return v;
  } catch { /* sa ibaba ang error */ }
  throw new FreeError("The answer wasn't usable. Try again.");
}

const pause = (s, signal) => new Promise((ok, no) => {
  const t = setTimeout(ok, s * 1000);
  signal?.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true });
});

export async function ask(cfg, { system, messages, schema, loose, ...rest }) {
  const asJSON = schema ? `${system}\n\nReply only with JSON that follows this schema, no other text:\n${JSON.stringify(schema)}` : system;
  if (cfg.ai === 'account') {
    const r = await askAccount({ ...rest, system: asJSON, messages });
    return { ...r, data: schema ? readJSON(r.text, schema, loose) : undefined };
  }
  const key = keyOf(cfg);
  const model = modelOf(cfg);
  if (cfg.ai === 'claude') return claude.ask({ key, model, system, messages, schema, ...rest });
  const body = {
    model, max_tokens: PROVIDERS[cfg.ai].max,
    ...(/gpt-oss|^gemini/.test(model) && { reasoning_effort: 'low' }),
    messages: [{ role: 'system', content: asJSON }, ...messages],
  };
  const go = () => call(cfg.ai, '/chat/completions', key, { body, signal: rest.signal });
  const d = await go().catch(async (e) => {
    if (e.status !== 429 || e.retry > 30) throw e;
    await pause(e.retry, rest.signal);
    return go();
  });
  const c = d.choices?.[0];
  const text = c?.message?.content?.trim();
  if (!text) throw new FreeError('The free model gave no answer.');
  if (c.finish_reason === 'length') throw new FreeError("The free model's answer was cut off.");
  return { text, data: schema ? readJSON(text, schema, loose) : undefined, sources: [] };
}

/** Isinusulat ang sinasabi sa isang WAV (base64), gamit ang OpenRouter sign-in. Libreng model, maliban kung pinili ng user ang Whisper. */
export async function transcribe(key, data, { paid, signal } = {}) {
  const model = paid ? 'openai/whisper-large-v3-turbo' : (await call('openrouter', '/models?output_modalities=transcription', key, { signal })).data?.find((m) => m.id.endsWith(':free'))?.id;
  if (!model) throw new FreeError('OpenRouter has no free listening model right now.');
  const text = String((await call('openrouter', '/audio/transcriptions', key, { signal, body: { model, input_audio: { data, format: 'wav' } } })).text || '').replace(/\s+/g, ' ').trim();
  return text.split(' ').length < 3 ? '' : text.slice(0, 6000); // musika o ingay lang
}

export const explain = (err) => (err instanceof FreeError || err instanceof AccountError ? err.message : claude.explain(err));

/** Tinitingnan kung tinatanggap ang key; walang ginagastos na token. */
export async function testKey(id, key) {
  if (id === 'claude') { await claude.testKey(key); return { models: claude.MODELS, best: '' }; }
  const p = PROVIDERS[id];
  let d = await call(id, p.check, key);
  if (p.check !== '/models') d = await call(id, '/models', key);
  const ids = (d.data || []).map((m) => m.id.replace(/^models\//, '')).filter(p.keep);
  return { models: ids.map((i) => [i, i]), best: p.best(ids) || ids[0] || '' };
}
