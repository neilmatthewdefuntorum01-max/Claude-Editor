// The words said in the user's own video, each with its moment. project.said = [[word, from, to]] in seconds of the video file.
import { timeWords } from './timing.js';

const wordsOf = (text) => text.split(/\s+/).filter(Boolean);
/** Words with their moments, from what was heard in each piece. */
export const timed = (parts, quiet) => parts.flatMap(({ text, from, to }) => { const words = wordsOf(text); return timeWords(words, quiet, from, to).map(([a, b], i) => [words[i], Math.round(a * 100) / 100, Math.round(b * 100) / 100]); });
/** After the user corrects the text: the words that stayed keep their moments, the changed ones share the time between them. */
export function retime(said, text) {
  const words = wordsOf(text); const n = said.length; const m = words.length; const same = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)); // the longest run of words that stayed
  for (let i = n - 1; i >= 0; i--) for (let k = m - 1; k >= 0; k--) same[i][k] = said[i][0] === words[k] ? same[i + 1][k + 1] + 1 : Math.max(same[i + 1][k], same[i][k + 1]);
  const out = []; let i = 0; let k = 0;
  while (k < m) {
    if (i < n && said[i][0] === words[k]) { out.push(said[i++]); k++; continue; }
    const a = i; const b = k; while (i < n && k < m && said[i][0] !== words[k]) { if (same[i + 1][k] >= same[i][k + 1]) i++; else k++; } if (i === n) k = m;
    const old = said.slice(a, i); const fresh = words.slice(b, k); const from = old[0]?.[1] ?? out.at(-1)?.[2] ?? 0; const to = Math.max(from, old.at(-1)?.[2] ?? said[i]?.[1] ?? from + 0.3 * fresh.length);
    fresh.forEach((w, x) => { const step = (to - from) / fresh.length; out.push(old.length === fresh.length ? [w, old[x][1], old[x][2]] : [w, from + step * x, from + step * (x + 1)]); });
  }
  return out;
}
/** Moments of the video file [word, from, to] as moments of the finished video: a scene can be cut or start later. */
export function shownAt({ scenes }, said) {
  let at = 0; return scenes.flatMap((s) => { const a = s.trim || 0; const shift = at - a; at += s.seconds; return said.filter((w) => w[1] >= a - 0.01 && w[1] < a + s.seconds).map(([w, from, to]) => [w, from + shift, Math.min(to, a + s.seconds) + shift]); });
}
let last = {};
/** The phrase on screen at a moment of the video file: { words, now: which one is being said, age } or null. The phrases are made by @remotion/captions. */
export function phraseAt(kit, said, t) {
  if (last.said !== said) last = { said, pages: kit.createTikTokStyleCaptions({ captions: said.map(([w, a, b]) => ({ text: ` ${w}`, startMs: a * 1000, endMs: b * 1000, timestampMs: null, confidence: null })), combineTokensWithinMilliseconds: 700, breakOnSilenceAfterMilliseconds: 400 }).pages };
  const ms = t * 1000 + 60; const p = last.pages.findLast((x) => x.startMs <= ms); if (!p || ms > p.tokens.at(-1).toMs + 400) return null;
  return { words: p.tokens.map((x) => x.text.trim()), now: p.tokens.findLastIndex((x) => x.fromMs <= ms), age: (ms - p.startMs) / 1000 };
}
/** A part of a WAV made by joinTurns, as its own WAV. */
export function cutWav(wav, from, to, rate) {
  const all = new Uint8Array(wav); const a = 44 + 2 * Math.round(from * rate); const b = Math.min(all.length, 44 + 2 * Math.round(to * rate)); const out = new Uint8Array(44 + b - a);
  out.set(all.subarray(0, 44)); out.set(all.subarray(a, b), 44); const v = new DataView(out.buffer); v.setUint32(4, 36 + b - a, true); v.setUint32(40, b - a, true); return new Blob([out], { type: 'audio/wav' });
}
