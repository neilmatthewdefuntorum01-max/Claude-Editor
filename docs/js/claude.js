// Claude API gamit ang sariling key ng user. Sa phone lang nakatago ang key at sa Anthropic lang ipinapadala.
let sdk;
const load = () => (sdk ||= import('../vendor/anthropic.js'));

export const MODELS = [
  ['claude-opus-5-6', 'Claude Opus 5.6 (pinakamagaling)'],
  ['claude-sonnet-5-6', 'Claude Sonnet 5.6 (mas mura)'],
  ['claude-haiku-5-5', 'Claude Haiku 5.5 (pinakamura)'],
];

/** @returns {Promise<{text: string, data?: any, sources: {title:string,url:string}[]}>} */
export async function ask({ key, model, system, messages, schema, webSearch = false, effort = 'medium', signal }) {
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
    msg = await client.beta.messages.stream({ ...params, messages: history, ...(container && { container }) }, { signal }).finalMessage();
    blocks.push(...msg.content);
    container = msg.container?.id || container;
    if (msg.stop_reason !== 'pause_turn') break;
    history.push({ role: 'assistant', content: msg.content });
  }
  if (msg.stop_reason === 'refusal') throw new Error('Tinanggihan ni Claude ang paksang ito. Subukan ang ibang paksa.');
  if (msg.stop_reason !== 'end_turn') throw new Error(`Hindi natapos ang sagot (${msg.stop_reason}). Subukan ulit.`);

  const sources = new Map();
  for (const b of blocks) {
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
      for (const r of b.content) if (/^https?:/.test(r.url)) sources.set(r.url, { title: r.title, url: r.url });
    }
  }
  const text = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  return { text, data: schema ? JSON.parse(text) : undefined, sources: [...sources.values()].slice(0, 6) };
}

export async function explain(err) {
  const { default: A } = await load().catch(() => ({}));
  if (!A) return err.message;
  if (err instanceof A.AuthenticationError) return 'Mali o expired ang Claude API key. Ayusin sa Settings.';
  if (err instanceof A.PermissionDeniedError) return 'Walang pahintulot ang API key na ito para sa napiling modelo.';
  if (err instanceof A.RateLimitError) return 'Naabot ang limit ng Claude API. Maghintay sandali.';
  if (err instanceof A.APIConnectionError) return 'Hindi maabot si Claude. Tingnan ang internet.';
  if (err instanceof A.APIError) return `Claude API: ${err.message}`;
  return err.message;
}
