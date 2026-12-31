// claude.ai edition (tools/claude/build.mjs): ang plan ng naka-sign in sa claude.ai ang sumasagot, walang API key.
// Hindi pinapayagan ng Anthropic ang claude.ai login sa loob ng ibang app, kaya doon mismo tumatakbo ang edition na ito.
import { logApi } from './log.js';

export const HOME = globalThis.document?.documentElement.dataset.home === 'claude';
const use = (name) => (HOME && window.claude ? window.claude.use(name).catch(() => null) : Promise.resolve(null));
const sampler = use('sample');
const saver = use('downloads');
export const ready = () => sampler.then(Boolean);

const WHY = {
  not_granted: 'Claude needs your permission. Tap Allow Claude, or reload this page and allow it.',
  sampling_disabled: "Claude isn't available for this account. Sign in to claude.ai with another one.",
  session_expired: 'Your Claude sign-in expired. Sign in to claude.ai again.',
  refused: 'Claude declined this topic. Try a different one.',
};
export class AccountError extends Error {}

export async function askAccount({ system, messages, webSearch = false, signal, tier, images, agent }) {
  const sample = await sampler;
  if (!sample) throw new AccountError("Claude isn't available here. Open this page in claude.ai while signed in.");
  const search = webSearch && Boolean((await sample.limits().catch(() => null))?.webSearch);
  if (images && !(await sample.limits().catch(() => null))?.images) throw new AccountError("Claude can't look at pictures in this view.");
  const t0 = performance.now();
  const log = (status) => logApi({ service: 'claude-plan', agent, status, ms: Math.round(performance.now() - t0) });
  try {
    const r = await sample([{ role: 'user', content: system }, ...messages], { cache: false, signal, ...(images && { images }), ...(tier && { modelTier: tier }), ...(search && { webSearch: true }) });
    log(200);
    if (r.truncated) throw new AccountError('The answer was cut short. Try again.');
    const pages = (r.sources || []).filter((s) => /^https?:/.test(s.url)).map((s) => ({ url: s.url, title: s.title || s.url }));
    return { text: r.text.trim(), sources: pages.slice(0, 6), pages };
  } catch (e) {
    if (signal?.aborted || e instanceof AccountError) throw e;
    log(e.code === 'rate_limited' ? 429 : 500);
    throw new AccountError(e.reason === 'usage_limit' ? "You've reached your Claude plan's limit. Try again later." : e.code === 'rate_limited' ? 'Claude is busy. Wait a moment and try again.' : WHY[e.code] || "Claude didn't answer. Try again.");
  }
}

/** Ang unang tanong ang nagpapalabas ng permission ng claude.ai. Maikli lang para halos walang bawas sa plan. */
export async function allowClaude() {
  await askAccount({ system: 'Reply with the single word OK.', messages: [], tier: 'quick' });
}

export async function saveAccountFile(blob, filename) {
  const d = await saver;
  if (!d) throw new Error("This view can't save files. Open the page in Chrome.");
  try { await d.save({ filename, data: blob }); return true; } catch (e) {
    if (e.code === 'declined') return false;
    throw new Error(e.code === 'host_unavailable' ? "The Claude app can't save files. Open the page in Chrome." : "Couldn't save the file. Try again.");
  }
}
