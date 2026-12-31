// Finds the beat in the sound of the user's own video, on the phone. The method (mel onset strength, tempo from the tempogram,
// beats by dynamic programming) is ported from librosa: ISC License, Copyright (c) 2013--2026, librosa development team.
export const BEAT_RATE = 22050; const HOP = 512; const SIZE = 2048; const BANDS = 128;
const FPS = BEAT_RATE / HOP;

function fft(re, im) { // in place, length is a power of two
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len / 2; const a = (-2 * Math.PI) / len; const cr = Math.cos(a); const ci = Math.sin(a);
    for (let i = 0; i < n; i += len) for (let k = 0, wr = 1, wi = 0; k < half; k++) {
      const p = i + k; const q = p + half; const xr = re[q] * wr - im[q] * wi; const xi = re[q] * wi + im[q] * wr;
      re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; [wr, wi] = [wr * cr - wi * ci, wr * ci + wi * cr];
    }
  }
}
const toMel = (f) => (f < 1000 ? (f * 3) / 200 : 15 + (Math.log(f / 1000) * 27) / Math.log(6.4)); const toHz = (m) => (m < 15 ? (m * 200) / 3 : 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)));
function bands() {
  const edge = Array.from({ length: BANDS + 2 }, (_, i) => toHz((i * toMel(BEAT_RATE / 2)) / (BANDS + 1))); const out = [];
  for (let b = 0; b < BANDS; b++) { const [lo, mid, hi] = [edge[b], edge[b + 1], edge[b + 2]]; const row = []; for (let k = Math.ceil((lo * SIZE) / BEAT_RATE); k <= SIZE / 2 && (k * BEAT_RATE) / SIZE < hi; k++) { const f = (k * BEAT_RATE) / SIZE; row.push([k, (Math.min((f - lo) / (mid - lo), (hi - f) / (hi - mid)) * 2) / (hi - lo)]); } out.push(row); }
  return out;
}
/** How much new sound starts in every 23 ms. */
export function onsets(samples) {
  const T = Math.floor(samples.length / HOP) + 1; const mel = bands(); const win = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const db = new Float32Array(T * BANDS); let top = -Infinity; const re = new Float64Array(SIZE); const im = new Float64Array(SIZE);
  for (let t = 0; t < T; t++) {
    for (let i = 0, at = t * HOP - SIZE / 2; i < SIZE; i++, at++) { re[i] = (samples[at] || 0) * win[i]; im[i] = 0; }
    fft(re, im);
    mel.forEach((row, b) => { let e = 0; for (const [k, w] of row) e += w * (re[k] * re[k] + im[k] * im[k]); const v = 10 * Math.log10(Math.max(1e-10, e)); db[t * BANDS + b] = v; if (v > top) top = v; });
  }
  const out = new Float64Array(T); const floor = top - 80; const late = SIZE / 2 / HOP;
  for (let t = 1; t + late < T; t++) { let up = 0; for (let b = 0; b < BANDS; b++) up += Math.max(0, Math.max(floor, db[t * BANDS + b]) - Math.max(floor, db[(t - 1) * BANDS + b])); out[t + late] = up / BANDS; }
  return out;
}
/** The likely tempo, in beats a minute: the strongest repeat in any eight seconds, with a liking for 120. */
export function tempoOf(on) {
  const W = Math.floor((8 * BEAT_RATE) / HOP); const sum = new Float64Array(W); const part = new Float64Array(W);
  for (let c = 0; c < on.length; c += 8) {
    for (let i = 0; i < W; i++) part[i] = (on[c + i - (W >> 1)] || 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / W));
    let zero = 0; for (const x of part) zero += x * x; if (!zero) continue;
    for (let lag = 0; lag < W; lag++) { let s = 0; for (let i = lag; i < W; i++) s += part[i] * part[i - lag]; sum[lag] += s / zero; }
  }
  let best = 0; let bpm = 120; const n = Math.ceil(on.length / 8);
  for (let lag = 1; lag < W; lag++) { const b = (60 * FPS) / lag; if (b > 320) continue; const score = Math.log1p((1e6 * sum[lag]) / n) - 0.5 * Math.log2(b / 120) ** 2; if (score > best) { best = score; bpm = b; } }
  return bpm;
}
/** { bpm, at: the beats in seconds, steady: is there really a beat, or only talking }. */
export function beatsOf(samples) {
  const on = onsets(samples); const N = on.length; const mean = on.reduce((a, b) => a + b, 0) / N; const dev = Math.sqrt(on.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, N - 1)); if (!(dev > 1e-6)) return { bpm: 0, at: [], steady: false };
  const bpm = tempoOf(on); const gap = Math.round((FPS * 60) / bpm);
  const score = new Float64Array(N); const bell = []; for (let k = -gap; k <= gap; k++) bell.push(Math.exp(-0.5 * ((k * 32) / gap) ** 2)); let high = 0;
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -gap; k <= gap; k++) s += ((on[i - k] || 0) / dev) * bell[k + gap]; score[i] = s; if (s > high) high = s; }
  const back = new Int32Array(N).fill(-1); const all = new Float64Array(N); let first = true;
  for (let i = 0; i < N; i++) {
    let best = -Infinity; let from = -1; for (let p = i - Math.round(gap / 2); p > i - 2 * gap - 1 && p >= 0; p--) { const s = all[p] - 100 * Math.log((i - p) / gap) ** 2; if (s > best) { best = s; from = p; } }
    all[i] = score[i] + (from >= 0 ? best : 0); if (!(first && score[i] < 0.01 * high)) { back[i] = from; first = false; }
  }
  const tops = []; for (let i = 1; i < N; i++) if (all[i] > all[i - 1] && all[i] >= (all[i + 1] ?? -Infinity)) tops.push(i); const mid = tops.map((i) => all[i]).sort((a, b) => a - b)[tops.length >> 1] || 0;
  let at = []; for (let i = tops.findLast((k) => all[k] >= mid / 2) ?? N - 1; i >= 0; i = back[i]) at.unshift(i);
  const line = 0.5 * Math.sqrt(at.reduce((a, i) => a + score[i] ** 2, 0) / Math.max(1, at.length)); while (at.length && score[at[0]] <= line) at.shift(); while (at.length && score[at.at(-1)] <= line) at.pop();
  const hit = at.reduce((a, i) => a + Math.max(on[i - 1] || 0, on[i], on[i + 1] || 0), 0) / Math.max(1, at.length);
  const sec = (i) => Math.round(((i * HOP) / BEAT_RATE) * 100) / 100;
  if (hit > 5 * mean) return { bpm: Math.round(bpm), at: at.map(sec), steady: true }; // music scores 7 to 12, talking 2 to 4
  const wide = Math.round(FPS * 0.4); at = []; for (let i = 1; i < N; i++) { let peak = on[i] > 2 * mean; for (let k = i - wide; peak && k <= i + wide; k++) if (on[k] > on[i]) peak = false; if (peak) at.push(i); } // no beat: the moments a word or a sound clearly starts
  return { bpm: 0, at: at.map(sec), steady: false };
}
