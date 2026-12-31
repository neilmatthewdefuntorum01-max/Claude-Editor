// Claude API gamit ang sariling key ng user. Sa phone lang nakatago ang key at sa Anthropic lang ipinapadala.
import { logApi, usdFor } from './log.js';

let sdk;
const load = () => (sdk ||= import('../vendor/anthropic.js'));

export const MODELS = [
  ['claude-opus-5-5', 'Claude Opus 5.5 (gamit ng buong Office)'],
  ['claude-opus-5-6', 'Claude Opus 5.6 (pinakamagaling)'],
  ['claude-sonnet-5-6', 'Claude Sonnet 5.6 (mas mura)'],
  ['claude-haiku-5-5', 'Claude Haiku 5.5 (pinakamura)'],
];

/** @returns {Promise<{text: string, data?: any, sources: {title:string,url:string}[]}>} */
export async function ask({ key, model, agent, system, messages, schema, webSearch = false, effort = 'medium', signal }) {
  const { default: Anthropic } = await load();
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
  const history = [...messages];
  const params = {
    model, system, max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort, ...(schema && { format: { type: 'json_schema', schema } }) },
    ...(webSearch && { tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 4 }] }),
    // Kapag tinanggihan ng safety classifier, susubok ang ibang modelo. Wala nito ang Haiku.
    ...(!model.includes('haiku') && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
  };
  const blocks = [];
  let container;
  let msg;
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    const ms = () => Math.round(performance.now() - t0);
    try {
      msg = await client.beta.messages.stream({ ...params, messages: history, ...(container && { container }) }, { signal }).finalMessage();
    } catch (e) {
      if (!signal?.aborted) logApi({ service: 'claude', status: e.status || 0, ms: ms(), model, agent });
      throw e;
    }
    const { input_tokens: tin = 0, output_tokens: tout = 0 } = msg.usage;
    logApi({ service: 'claude', status: 200, ms: ms(), model: msg.model, agent, tokens_in: tin, tokens_out: tout, usd: usdFor(msg.model, tin, tout) });
    blocks.push(...msg.content);
    container = msg.container?.id || container;
    if (msg.stop_reason !== 'pause_turn') break;
    history.push({ role: 'assistant', content: msg.content });
  }
  if (msg.stop_reason === 'refusal') throw new Error('Claude declined this topic. Try a different one.');
  if (msg.stop_reason !== 'end_turn') throw new Error(`The answer was cut short (${msg.stop_reason}). Try again.`);

  const sources = new Map();
  for (const b of blocks) {
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
      for (const r of b.content) if (/^https?:/.test(r.url)) sources.set(r.url, { title: r.title, url: r.url });
    }
  }
  const text = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  return { text, data: schema ? JSON.parse(text) : undefined, sources: [...sources.values()].slice(0, 6), pages: [...sources.values()] };
}

/** Libre: listahan lang ng modelo ang hinihingi. */
export async function testKey(key) {
  const { default: Anthropic } = await load();
  const t0 = performance.now();
  const log = (status) => logApi({ service: 'claude', status, ms: Math.round(performance.now() - t0) });
  try { await new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true }).models.list({ limit: 1 }); log(200); } catch (e) { log(e.status || 0); throw e; }
}

export async function explain(err) {
  const { default: A } = await load().catch(() => ({}));
  if (!A) return err.message;
  if (err instanceof A.AuthenticationError) return 'The Claude API key is wrong or expired. Fix it in Settings.';
  if (err instanceof A.PermissionDeniedError) return "This API key isn't allowed to use the selected model.";
  if (err instanceof A.RateLimitError) return 'Claude API limit reached. Wait a moment.';
  if (err instanceof A.APIConnectionError) return "Can't reach Claude. Check your internet.";
  if (err instanceof A.APIError) return `Claude API: ${err.message}`;
  return err.message;
}
