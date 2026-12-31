// Bitong's studio: music and sound effects made on the phone from plain maths. No downloads, no credits, no licence to worry about.
export const RATE = 22050;
const TAU = Math.PI * 2;
/** root = midi note of the bass; each chord is steps above it; beat = pattern of kick (k), snare (s) and hat (h) over eight half beats. */
export const TRACKS = {
  bright: { name: 'Bright', bpm: 104, root: 48, chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], lead: 0.2, pad: 0.13, beat: 'k h s h k k s h' },
  calm: { name: 'Calm', bpm: 76, root: 45, chords: [[0, 7, 16], [5, 9, 16], [9, 12, 19], [7, 11, 14]], lead: 0.13, pad: 0.22, beat: '- - - - - - - -' },
  epic: { name: 'Epic', bpm: 88, root: 38, chords: [[0, 7, 15], [8, 12, 15], [3, 10, 15], [10, 14, 17]], lead: 0.1, pad: 0.24, beat: 'k - k k s - k -' },
  mystery: { name: 'Mystery', bpm: 70, root: 40, chords: [[0, 7, 15], [1, 8, 13], [0, 7, 15], [6, 10, 15]], lead: 0.12, pad: 0.2, beat: 'k - - - - - h -' },
  playful: { name: 'Playful', bpm: 120, root: 50, chords: [[0, 4, 9], [5, 9, 12], [7, 11, 14], [0, 4, 7]], lead: 0.24, pad: 0.07, beat: 'k h h h s h h h' },
  tech: { name: 'Tech', bpm: 112, root: 43, chords: [[0, 3, 10], [8, 12, 15], [3, 7, 14], [10, 14, 17]], lead: 0.17, pad: 0.12, beat: 'k h k h s h k h' },
};
const HINTS = [
  ['mystery', /multo|horror|aswang|myster|misteryo|krimen|crime|ghost|dark|haunt/i],
  ['epic', /\bwar\b|giyera|digmaan|bayani|hero|histor|kasaysayan|volcano|bulkan|typhoon|bagyo|earthquake|lindol|rizal|bonifacio|empire|battle/i],
  ['tech', /robot|\bai\b|computer|phone|tech|internet|gadget|space|planet|science|kotse|\bcar\b|engine|machine/i],
  ['playful', /funny|nakakatawa|kids|bata|cartoon|game|laro|dog|\baso\b|cat|pusa|food|pagkain|jollibee|jeepney/i],
  ['calm', /coffee|kape|nature|kalikasan|beach|dagat|bulaklak|flower|farm|bukid|sleep|rain|ulan|health/i],
];
/** The track that fits the story. */
export const trackFor = (text) => HINTS.find(([, re]) => re.test(text))?.[0] || 'bright';

const noise = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 1073741824 - 1; }; // the same sound every time
const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);
const level = (out, top) => { let most = 0; for (const x of out) most = Math.max(most, Math.abs(x)); const k = most ? top / most : 1; for (let i = 0; i < out.length; i++) out[i] *= k; return out; };

const made = new Map();
/** One seamless loop: four chords, two bars each. Notes that ring past the end carry on at the start. */
export function music(id) {
  if (made.has(id)) return made.get(id);
  const { bpm, root, chords, lead, pad, beat } = TRACKS[id]; const half = 30 / bpm; const bar = half * 8; const size = Math.round(bar * 2 * chords.length * RATE); const out = new Float32Array(size); const rnd = noise(7);
  const put = (at, length, fn) => { const start = Math.round(at * RATE); const n = Math.round(length * RATE); for (let i = 0; i < n; i++) out[(start + i) % size] += fn(i / RATE, i / n); };
  const tone = (at, length, midi, gain, soft) => { const w = TAU * freq(midi); put(at, length, soft
    ? (t, k) => gain * Math.min(1, t / 0.5) * Math.min(1, (1 - k) * 5) * (Math.sin(w * t) + Math.sin(w * 1.004 * t) * 0.7 + Math.sin(w * 2 * t) * 0.15)
    : (t, k) => gain * Math.min(1, t / 0.006) * Math.exp(-t * 5) * (1 - k) * (Math.sin(w * t) + Math.sin(w * 2 * t) * 0.3 + Math.sin(w * 3 * t) * 0.12)); };
  const drums = beat.split(' '); const order = [0, 1, 2, 1, 0, 2, 1, 2];
  chords.forEach((chord, c) => {
    const from = c * bar * 2;
    for (const n of chord) tone(from, bar * 2 + 0.4, root + 12 + n, pad, true);
    for (let b = 0; b < 2; b++) for (let k = 0; k < 8; k++) {
      const at = from + b * bar + k * half;
      if (k % 4 === 0) tone(at, half * 3, root + chord[0] - (chord[0] > 7 ? 12 : 0), 0.4, false);
      tone(at, half * 3, root + 24 + chord[order[(k + b * 3) % 8]], lead, false);
      if (drums[k] === 'k') put(at, 0.22, (t) => 0.55 * Math.exp(-t * 20) * Math.sin(TAU * (46 * t + 6 * (1 - Math.exp(-t * 32)) / 3)));
      if (drums[k] === 's') put(at, 0.16, (t) => 0.2 * Math.exp(-t * 26) * rnd());
      if (drums[k] === 'h') put(at, 0.05, (t) => 0.07 * Math.exp(-t * 80) * rnd());
    }
  });
  made.set(id, level(out, 0.85)); return out;
}

const EFFECTS = {
  whoosh(t, rnd, s) { s.v += (rnd() - s.v) * (0.04 + 0.4 * Math.sin((Math.PI * t) / 0.5) ** 2); return s.v * Math.sin((Math.PI * t) / 0.5) ** 2; },
  pop: (t) => Math.sin(TAU * (420 * t + 260 * t * Math.exp(-t * 40))) * Math.exp(-t * 34) * Math.min(1, t / 0.002),
  hit: (t, rnd) => (Math.sin(TAU * (52 * t + 3 * (1 - Math.exp(-t * 20)))) * Math.exp(-t * 7) + rnd() * 0.35 * Math.exp(-t * 30)) * Math.min(1, t / 0.003),
  chime: (t) => [[1047, 0], [1319, 0.09], [1568, 0.18]].reduce((n, [f, at]) => n + (t < at ? 0 : Math.sin(TAU * f * (t - at)) * Math.exp(-(t - at) * 4)), 0),
};
const LONG = { whoosh: 0.5, pop: 0.16, hit: 0.7, chime: 1.4 };
export function effect(id) {
  if (made.has(id)) return made.get(id);
  const out = new Float32Array(Math.round(LONG[id] * RATE)); const rnd = noise(id.length * 97 + 5); const s = { v: 0 };
  for (let i = 0; i < out.length; i++) out[i] = EFFECTS[id](i / RATE, rnd, s) * Math.min(1, (out.length - i) / 300);
  made.set(id, level(out, 0.8)); return out;
}

/** Where the effects go: they follow the cuts and effects of the edit. [{ at, id, gain }] */
export function cues({ scenes, sound }) {
  if (!sound?.sfx) return [];
  let at = 0;
  return scenes.flatMap((s, i) => {
    const here = at; at += s.seconds;
    const id = s.fx === 'shake' || (s.pop && scenes[i].shot) ? 'hit' : i && i === scenes.length - 1 ? 'chime' : !i ? 'pop' : s.cut === 'cut' || s.fx === 'none' ? 'pop' : 'whoosh';
    return [{ at: Math.max(0, here + (id === 'whoosh' ? -0.2 : s.pop && s.shot ? 0.3 : 0)), id, gain: { whoosh: 0.4, pop: 0.3, hit: 0.5, chime: 0.22 }[id] }];
  });
}

const WORDS = { bright: /bright|happy|masaya|upbeat|pop\b/i, calm: /calm|soft|relax|kalma|mahinahon|chill|lo-?fi/i, epic: /epic|cinematic|dramatic|heroic/i, mystery: /myster|misteryo|scary|horror|nakakatakot|suspense/i, playful: /playful|funny|cute|kids|nakakatawa/i, tech: /tech|electronic|techno|robot/i };
const NO = /\b(?:no|without|remove|stop|mute|walang|tanggal\w*|alis\w*|turn off|patay\w*)\b/i;
const SFX = /\b(?:sfx|sound ?effects?|effects?|epekto)\b/i;
/** Turns a request into new settings, or null when it names nothing Bitong can change. */
export function soundFrom(note, now) {
  const next = { ...now }; let hit = false;
  for (const part of note.split(/[,.;]|\b(?:and|but|at|pero)\b/i)) {
    const off = NO.test(part); const track = Object.keys(WORDS).find((k) => WORDS[k].test(part));
    if (SFX.test(part)) { next.sfx = !off; hit = true; }
    if (/music|musika|tugtog|track/i.test(part) && off) { next.music = ''; hit = true; } else if (track && !off) { next.music = track; hit = true; }
    if (/loud|lakas|malakas/i.test(part)) { next.volume = Math.min(1, next.volume + 0.15); hit = true; }
    if (/quiet|softer|hina|lower/i.test(part)) { next.volume = Math.max(0.05, next.volume - 0.1); hit = true; }
  }
  return hit ? next : null;
}
export const soundText = (s) => `Music: ${s.music ? TRACKS[s.music].name : 'none'}\nSound effects: ${s.sfx ? 'on' : 'off'}\nMusic volume: ${Math.round(s.volume * 100)}%`;
