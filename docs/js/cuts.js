// Casper's edit: how scenes change, how the camera moves, how long lines stay, and the subtitle file.
import { shortCaption } from './brain.js';
import { heard, sentencesOf, spokenIn, turnsOf } from './dialogue.js';
import { pxFor, pxNamed } from './fx.js';
import { shownAt } from './heard.js';

export const CUTS = { fade: 'Fade', cut: 'Straight cut', slide: 'Slide', flash: 'Flash' };
export const FX = { none: 'None', push: 'Zoom in', pull: 'Zoom out', shake: 'Impact' };
export const FADE = 0.35;
const count = (s) => s.split(/\s+/).filter(Boolean).length;
/** The fastest a line can still be followed, in seconds. */
export const least = (s) => Math.ceil((count(s.narration) / 3.2 + 0.4) * 2) / 2;

/** The first edit of a video: a strong opening, an impact on numbers and surprises, and never the same change twice in a row. */
export function planEdit(project) {
  const flat = project.format === '2d'; const last = project.scenes.length - 1; let turn = 0; let lit = -2; // the last scene with a pixel effect
  return project.scenes.map((s, i) => {
    const loud = i > 0 && i < last && /\d|!/.test(s.narration); const fx = loud && turn !== 'shake' ? 'shake' : i % 2 ? 'pull' : 'push'; turn = fx;
    const px = i - lit > 1 && (s.shot?.effect || 'none') === 'none' ? pxFor(s.narration) : ''; if (px) lit = i;
    return { fx, ...(px && { px }), ...(!flat && { cut: !i ? 'cut' : i === last ? 'fade' : fx === 'shake' ? 'flash' : ['slide', 'fade'][i % 2] }) };
  });
}
/** Puts the edit in the scenes. Scenes with a recorded voice keep their length. Returns what changed. */
export function applyEdit(project, plan) {
  const done = { paced: 0, captions: 0 };
  project.scenes.forEach((s, i) => {
    Object.assign(s, plan[i]);
    if (!s.voice && s.narration && s.seconds < least(s)) { s.seconds = least(s); done.paced += 1; }
    if (count(s.caption || '') > 9) { s.caption = shortCaption(s.caption); done.captions += 1; }
  });
  return done;
}
const NAMES = [['slide', /slide|dulas/i], ['flash', /flash/i], ['fade', /fade|dissolve/i], ['cut', /(?:straight|hard|no|walang) (?:cuts?|transitions?)/i]];
/** Changes the edit as asked. Returns false when the request names nothing Casper can change. */
export function editFrom(note, project) {
  const { scenes } = project; const n = Number(note.match(/(?:scene|eksena)\s*#?\s*(\d+)/i)?.[1]); const list = scenes[n - 1] ? [scenes[n - 1]] : scenes; let hit = false;
  const set = (key, v) => { for (const s of list) s[key] = v; hit = true; };
  const px = pxNamed(note); const off = /\b(?:no|remove|without|walang|tanggal\w*|alis\w*)\b/i.test(note);
  if (px || /pixel/i.test(note)) { if (off) set('px', ''); else if (px) for (const s of scenes[n - 1] ? list : [scenes.find((x) => pxFor(x.narration) === px) || scenes[0]]) { s.px = px; hit = true; } return hit; }
  if (/\b(?:no|remove|without|walang|tanggal\w*)\b[^,.]*\b(?:effects?|zooms?|shake|impact)/i.test(note)) set('fx', 'none');
  else if (/zoom out/i.test(note)) set('fx', 'pull'); else if (/zoom/i.test(note)) set('fx', 'push'); else if (/shake|impact/i.test(note)) set('fx', 'shake');
  const cut = project.format !== '2d' && NAMES.find(([, re]) => re.test(note)); if (cut) set('cut', cut[0]);
  const k = /fast|bilis|shorter|quick/i.test(note) ? 0.85 : /slow|bagal|longer/i.test(note) ? 1.15 : 0;
  if (k) for (const s of list) if (!s.voice) { s.seconds = Math.max(s.narration ? least(s) : 1, Math.round(s.seconds * k * 2) / 2); hit = true; }
  return hit;
}

/** How the picture moves at a moment: { k: size, x, y: shift as a part of the width }. */
export function motion(fx, local, seconds) {
  const p = Math.min(1, Math.max(0, local / seconds));
  if (fx === 'push') return { k: 1 + 0.09 * p, x: 0, y: 0 };
  if (fx === 'pull') return { k: 1.09 - 0.09 * p, x: 0, y: 0 };
  if (fx === 'shake') { const f = Math.exp(-local * 6); return { k: 1.02 + 0.1 * f, x: Math.sin(local * 62) * 0.012 * f, y: Math.cos(local * 49) * 0.012 * f }; }
  return null;
}

const stamp = (t) => { const ms = Math.round(t * 1000); const two = (n) => String(n).padStart(2, '0'); return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)},${String(ms % 1000).padStart(3, '0')}`; };
/** Subtitles as an .srt file, timed like the words in the video. YouTube and Facebook accept it. */
export function subtitles(project) {
  const out = []; let start = 0;
  if (project.own && project.said?.length) { // the user's own voice
    for (const w of shownAt(project, project.said)) { const now = out.at(-1); if (now && now[2].split(' ').length < 8 && w[1] - now[1] < 0.6 && !/[.!?]$/.test(now[2])) { now[1] = w[2]; now[2] += ` ${w[0]}`; } else out.push([w[1], w[2], w[0]]); }
    return srt(out);
  }
  for (const scene of project.scenes) {
    const real = spokenIn(project, scene);
    if (real) { // the moment each word is heard
      for (const t of real) {
        let k = 0;
        for (const line of sentencesOf(t.text)) {
          const words = line.split(/\s+/); const size = Math.ceil(words.length / Math.ceil(words.length / 8));
          for (let i = 0; i < words.length; i += size) { const end = Math.min(words.length, i + size); out.push([start + t.at[k + i][0], start + t.at[k + end - 1][1], words.slice(i, end).join(' ')]); }
          k += words.length;
        }
      }
      start += scene.seconds; continue;
    }
    const turns = turnsOf(project, scene); const marks = heard(project, scene, turns); // the real timing once Bitong's voices are in
    const parts = marks ? turns.map((t, i) => [t.text, marks[i][0], marks[i][1]]) : [[scene.narration, 0, scene.seconds]];
    for (const [said, at, end] of parts) {
    const from = start + at; const s = { seconds: end - at }; const words = said.trim().split(/\s+/).filter(Boolean); const size = Math.max(1, Math.ceil(words.length / Math.ceil(words.length / 8)));
    for (let i = 0; i < words.length; i += size) out.push([from + (s.seconds * i) / words.length, from + (s.seconds * Math.min(words.length, i + size)) / words.length, words.slice(i, i + size).join(' ')]);
    }
    start += scene.seconds;
  }
  return srt(out);
}
const srt = (rows) => rows.map(([a, b, text], i) => `${i + 1}\n${stamp(a)} --> ${stamp(b)}\n${text}\n`).join('\n');
