// When each word is said. The recording itself is measured on the phone, so subtitles follow the voice, not a guess.

export const STEP = 0.04; // seconds in one loudness reading

/** How silent every moment of a recording is: 0 while somebody talks, 1 in a pause. Soft noise behind the voice is fine. */
export function hush(samples, rate) {
  const n = Math.round(rate * STEP); const loud = [];
  for (let i = 0; i + n <= samples.length; i += n) { let e = 0; for (let k = i; k < i + n; k++) e += samples[k] * samples[k]; loud.push(20 * Math.log10(Math.sqrt(e / n) + 1e-6)); }
  const rank = [...loud].sort((a, b) => a - b); const at = (p) => rank[Math.floor(rank.length * p)]; if (!loud.length || at(0.95) < -60) return loud.map(() => 1);
  const line = Math.max(at(0.05) + (at(0.95) - at(0.05)) * 0.4, at(0.95) - 30);
  return loud.map((v) => Math.round(100 * Math.min(1, Math.max(0, 0.5 + (line - v) / 12))) / 100);
}
/** Where the talking starts and ends, or null when nobody talks. */
export function talkIn(quiet) { const a = quiet.findIndex((q) => q < 0.5); return a < 0 ? null : [a * STEP, (quiet.findLastIndex((q) => q < 0.5) + 1) * STEP]; }

/** How long a word takes to say, roughly: its syllables, a little for its letters, and more for numbers. */
const weight = (w) => { const t = w.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); return Math.max(1, (t.match(/[aeiouy]+/g) || []).length) + 0.12 * t.replace(/[^\p{L}]/gu, '').length + 1.6 * (t.match(/\d/g) || []).length; };
const pauseAfter = (w) => (/[.!?…:]["”'’)]*$/.test(w) ? 1 : /[,;—–-]["”'’)]*$/.test(w) ? 0.6 : 0);
// Set by comparing with the word times of real Tagalog and English recordings.
const WORD = 0.35; const PAUSE = 0.3; const LENGTH = 1.5; const OPEN = 2.5; const MISS = 2;

/** Lays the words over the recording between `from` and `to` seconds: every word gets a likely length, and pauses go where it is quiet and where the writing has them. Returns [[from, to]], one per word. */
export function timeWords(words, quiet, from, to) {
  const N = words.length; const first = Math.round(from / STEP); const q = quiet.slice(first, Math.round(to / STEP)); const T = q.length;
  const w = words.map(weight); const all = w.reduce((a, b) => a + b, 0);
  if (!N) return [];
  if (T < N) { let at = from; return w.map((x) => { const a = at; at += ((to - from) * x) / all; return [a, at]; }); } // too short to measure
  const still = [0]; for (const x of q) still.push(still.at(-1) + x);
  const pace = (T - still[T]) / all;
  let start = [0]; for (let t = 1; t <= T; t++) start.push(start[t - 1] + PAUSE * (1 - q[t - 1])); // the silence before the first word
  const from1 = []; const rest = []; let end;
  for (let i = 0; i < N; i++) {
    const want = Math.max(2, w[i] * pace); end = new Array(T + 1).fill(Infinity); from1.push([]); rest.push([]);
    for (let t = 1; t <= T; t++) for (let d = 1; d <= Math.min(t, Math.ceil(want * 3) + 4); d++) {
      const c = start[t - d] + LENGTH * Math.log(d / want) ** 2 + WORD * (still[t] - still[t - d]); if (c < end[t]) { end[t] = c; from1[i][t] = d; }
    }
    const p = pauseAfter(words[i]); let wait = Infinity; let since = 0; start = new Array(T + 1).fill(Infinity);
    for (let t = 1; t <= T; t++) { // either the next word follows at once, or after a pause
      wait += PAUSE * (1 - q[t - 1]); if (end[t - 1] + OPEN * (1 - p) + PAUSE * (1 - q[t - 1]) < wait) { wait = end[t - 1] + OPEN * (1 - p) + PAUSE * (1 - q[t - 1]); since = t - 1; }
      const on = end[t] + MISS * p; start[t] = Math.min(on, wait); rest[i][t] = on <= wait ? t : since;
    }
  }
  let t = T; for (let k = T, c = Infinity, tail = 0; k > 0; k--) { if (end[k] + tail < c) { c = end[k] + tail; t = k; } tail += PAUSE * (1 - q[k - 1]); }
  const out = []; for (let i = N - 1; i >= 0; i--) { const a = t - from1[i][t]; out.unshift([(first + a) * STEP, (first + t) * STEP]); if (i) t = rest[i - 1][a]; }
  return out;
}
/** Cuts a long recording into pieces of about `most` seconds, each time in the longest quiet moment, so one wrong word can't push the rest. Returns [[from, to]]. */
export function pieces(quiet, from, to, most = 12) {
  const out = []; let a = from;
  while (to - a > most * 1.25) {
    let best = -1; let cut = a + most;
    for (let t = a + most * 0.5; t < a + most; t += STEP) { const k = Math.round(t / STEP); let s = 0; for (let d = -5; d <= 5; d++) s += quiet[k + d] || 0; if (s >= best) { best = s; cut = k * STEP; } }
    out.push([a, cut]); a = cut;
  }
  return [...out, [a, to]];
}
