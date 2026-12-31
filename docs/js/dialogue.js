// Who says what, and in which voice. Bitong gives every character in an animation a voice of their own from ElevenLabs.
import { CAST, groupsOf, wordsAt } from './director.js';
import { STEP, talkIn, timeWords } from './timing.js';

export const NARRATOR = 'narrator';
/** What each character should sound like. */
export const TRAITS = {
  tatay: ['male', 'middle_aged'], nanay: ['female', 'middle_aged'], student: ['male', 'young'], girl: ['female', 'young'], youngman2: ['male', 'young'], ate: ['female', 'young'], lola: ['female', 'old'], lolo: ['male', 'old'],
  bata: ['male', 'young'], guro: ['female', 'middle_aged'], fe: ['female', 'middle_aged'], nurse: ['female', 'young'], boss: ['male', 'middle_aged'], worker: ['male', 'young'], mang: ['male', 'middle_aged'], aling: ['female', 'middle_aged'], cop: ['male', 'middle_aged'], magee: ['male', 'old'],
};
export const nameOf = (who) => (who === NARRATOR ? 'Narrator' : CAST[who]);
/** The language of the voices: Filipino ones for Tagalog and Taglish. */
export const tongue = (project) => (project.lang && project.lang !== 'en' ? 'fil' : 'en');

const SHORT = /(?:^|\s)(?:\p{Lu}|Dr|Mr|Mrs|Ms|St|Sta|Sto|Gen|Sen|Gov|Engr|Atty|Prof|No|vs|Jr|Sr|Gng|Bb)\.$/u; // a dot that doesn't end a sentence
export function sentencesOf(text) {
  const out = []; let now = '';
  for (const w of text.trim().split(/\s+/).filter(Boolean)) { now += (now ? ' ' : '') + w; if (/[.!?…]["”'’)]*$/.test(w) && !SHORT.test(now)) { out.push(now); now = ''; } }
  if (now) out.push(now);
  return out;
}

/** Characters talk in animations, unless the user wants one narrator. A video that already has a narrator keeps it. */
export const talking = (p) => p.format === '2d' && (p.voiceMode || (p.scenes.some((s) => s.eleven && !s.eleven.lines) ? 'one' : 'cast')) === 'cast';

/** Gives every sentence without a speaker to the character in that scene who has said the least, so everybody gets a line. */
export function giveLines(p) {
  if (p.format !== '2d') return;
  const said = {}; const seen = {};
  for (const s of p.scenes) for (const c of s.shot?.cast || []) seen[c.who] = (seen[c.who] || 0) + 1;
  for (const s of p.scenes) {
    if (!s.shot) continue;
    const here = s.shot.cast.map((c) => c.who); let last = '';
    s.shot.says = sentencesOf(s.narration || '').map((_, k) => {
      let who = s.shot.says?.[k];
      if (who !== NARRATOR && !here.includes(who)) [who] = [...here].sort((a, b) => (said[a] || 0) - (said[b] || 0) || (a === last) - (b === last) || seen[a] - seen[b]);
      said[who] = (said[who] || 0) + 1; last = who; return who;
    });
  }
}
/** The turns of one scene: [{ who, text }]. Sentences in a row by the same person are one turn. */
export function turnsOf(p, s) {
  const text = (s.narration || '').trim(); if (!text) return [];
  if (!talking(p) || !s.shot) return [{ who: NARRATOR, text }];
  const out = [];
  sentencesOf(text).forEach((line, k) => { const who = s.shot.says?.[k] || s.shot.cast[0].who; if (out.at(-1)?.who === who) out.at(-1).text += ` ${line}`; else out.push({ who, text: line }); });
  return out;
}
/** Everyone who speaks in the video, in order of appearance. */
export const speakers = (p) => [...new Set(p.scenes.flatMap((s) => turnsOf(p, s).map((t) => t.who)))];
/** Characters who are seen but have no line. */
export const quiet = (p) => { const said = speakers(p); return talking(p) ? [...new Set(p.scenes.flatMap((s) => (s.shot?.cast || []).map((c) => c.who)))].filter((w) => !said.includes(w)) : []; };

/** When each turn starts and ends in the recorded voice, or null while there is none. */
export const heard = (p, s, list = turnsOf(p, s)) => (s.voice && s.eleven?.marks?.length === list.length ? s.eleven.marks : null);
/** The silence at the start of a recording that the video skips. */
export const leadOf = (s) => (s.quiet ? Math.max(0, (talkIn(s.quiet)?.[0] || 0) - 0.08) : 0);
const timed = new WeakMap(); // the silence of a recording -> its words, already timed
/** Every turn with the moment each of its words is heard in the scene, measured from the recording. Null while there is none. */
export function spokenIn(p, s) {
  if (!s.voice || !s.quiet?.length) return null;
  const list = turnsOf(p, s); if (!list.length) return null;
  const marks = heard(p, s, list); const key = JSON.stringify([list, marks]); const old = timed.get(s.quiet); if (old?.key === key) return old.turns;
  const lead = leadOf(s); const all = [0, s.quiet.length * STEP]; const split = list.map((t) => t.text.split(/\s+/).filter(Boolean));
  const at = (marks ? split.flatMap((w, i) => timeWords(w, s.quiet, ...marks[i])) : timeWords(split.flat(), s.quiet, ...all)).map(([a, b]) => [Math.max(0, a - lead), Math.max(0, b - lead)]);
  let k = 0; const turns = list.map((t, i) => { const mine = at.slice(k, k += split[i].length); return { ...t, words: split[i], at: mine, from: mine[0][0], to: mine.at(-1)[1] }; });
  timed.set(s.quiet, { key, turns }); return turns;
}
/** Who talks at a moment in the scene, and from when to when. Follows the recorded turns once they exist. */
export function turnAt(p, s, local) {
  const list = turnsOf(p, s); if (!list.length) return null;
  const real = spokenIn(p, s); if (real) return real.findLast((t) => t.from <= local) || real[0];
  const marks = heard(p, s, list); const all = list.reduce((n, t) => n + t.text.length + 4, 0); const room = Math.max(0.1, s.seconds - 0.4); let at = 0; let found = null;
  for (const [i, t] of list.entries()) {
    const [from, to] = marks ? marks[i] : [at, at + (room * (t.text.length + 4)) / all]; at = to;
    if (!found || from <= local) found = { ...t, from, to };
  }
  return found;
}
/** The words on screen at a moment, and for how long they have been there. `char` is the letter the phone's own voice has reached, if it is the one talking. */
export function saidNow(p, s, local, char = null) {
  const real = char === null ? spokenIn(p, s) : null; if (!real) return { text: char === null ? saidAt(p, s, local) : groupAt(s.narration, char), age: 1 };
  const t = real.findLast((x) => x.from - 0.06 <= local); if (!t) return { text: '', age: 0 };
  let k = 0; let found = null; for (const text of groupsOf(t.words)) { const from = t.at[k][0]; k += text.split(' ').length; if (from - 0.06 <= local) found = { text, age: local - from + 0.06, to: t.at[k - 1][1] + 0.35 }; }
  return found && local < found.to ? found : { text: '', age: 0 };
}
const groupAt = (text, char) => { const words = text.split(/\s+/).filter(Boolean); const n = text.slice(0, char).split(/\s+/).filter(Boolean).length; let k = 0; for (const g of groupsOf(words)) { k += g.split(' ').length; if (n < k) return g; } return ''; };
export function saidAt(p, s, local) { const t = turnAt(p, s, local); return t ? wordsAt(t.text, local - t.from, t.to - t.from + 0.4) : ''; }

/* ---------- Casting ---------- */
const CHILD = /\b(kid|child|children|bata|toddler|little (?:boy|girl))/i;
const fit = ([, name, gender, age, lang], who, want) => {
  const [g, a] = TRAITS[who];
  return (gender === g ? 20 : gender ? -20 : 0) + (lang === want ? 8 : 0) + (age === a ? 5 : age ? -(age === 'old' || a === 'old' ? 4 : 1) : 0) + ((who === 'bata') === CHILD.test(name) ? 0 : who === 'bata' ? -1 : -8);
};
/** The kinds of voices this video still needs: [gender, age]. */
export const wanted = (p, voices) => { const want = tongue(p); const need = {}; for (const w of speakers(p)) if (TRAITS[w]) (need[TRAITS[w].join()] ||= []).push(w); return Object.entries(need).filter(([k, l]) => voices.filter((v) => v[4] === want && `${v[2]},${v[3]}` === k).length < l.length + 1).map(([k]) => k.split(',')); };
/** Every speaking character gets a different voice. A voice that was already chosen stays. Returns how many had to share. */
export function castVoices(p, voices, narrator) {
  const who = speakers(p); const has = new Set(voices.map(([id]) => id)); const old = p.voices || {}; const used = new Set(who.includes(NARRATOR) ? [narrator] : []); p.voices = { ...old }; let shared = 0;
  for (const w of who) if (w !== NARRATOR && has.has(old[w])) used.add(old[w]); else delete p.voices[w];
  for (const w of who) {
    if (w === NARRATOR || p.voices[w]) continue;
    const free = voices.filter(([id]) => !used.has(id)); if (!free.length) shared += 1;
    p.voices[w] = [...(free.length ? free : voices)].sort((a, b) => fit(b, w, tongue(p)) - fit(a, w, tongue(p)))[0]?.[0]; used.add(p.voices[w]);
  }
  return shared;
}
/** The turns with their voices, and a short key that changes when any of them does. */
export const linesOf = (p, s, narrator) => turnsOf(p, s).map((t) => ({ ...t, voice: t.who === NARRATOR ? narrator : p.voices?.[t.who] || '' }));
export const keyOfLines = (lines) => JSON.stringify(lines.map((l) => [l.voice, l.text]));
/** Lines already paid for, in this scene. Older videos kept one per scene. */
export const paidLines = (s) => (s.eleven ? s.eleven.lines || [s.eleven] : []);
export const madeOf = (s) => (s.eleven ? s.eleven.made || (s.eleven.lines ? '' : keyOfLines([s.eleven])) : '');
