// The user's own script: understanding “do you have one?”, and cutting a pasted script into scenes without changing its words.
import { sentencesOf } from './dialogue.js';

const words = (s) => s.split(/\s+/).filter(Boolean);
/** The longest script Cloudy takes, in letters: about eight minutes of talking. */
export const LONGEST = 8000;

/** An answer to “Do you already have a script?”: 'paste' (this is the script), 'write', 'have' or ''. */
export function scriptSaid(text) {
  const n = words(text).length;
  if (n > 20 || /\n/.test(text.trim())) return 'paste';
  if (/^\W*(?:no|none|not yet|nope|wala|hindi|write|ikaw|gawan|gumawa|gawa|sulat\w*|bahala)\b/i.test(text) && (n < 5 || /script|write|gawa|sulat|ikaw|\byou\b/i.test(text))) return 'write';
  if (/^\W*(?:yes|yeah|yep|oo|opo|meron|mayroon|may|i have|i do|i've got)\b/i.test(text) && (n < 5 || /script/i.test(text))) return 'have';
  return '';
}
/** The language a script is written in, from its small words. */
export function langOf(text) {
  const count = (re) => (text.match(re) || []).length;
  const tl = count(/\b(?:ang|ng|mga|sa|ako|ikaw|ko|mo|siya|niya|hindi|na|ay|si|po|yung|kasi|pero|naman|lang|ito|kung)\b/gi); const en = count(/\b(?:the|is|are|was|were|and|of|to|my|you|it|that|with|for|he|she|they|but|this)\b/gi);
  return tl > en * 4 ? 'tl' : en >= tl * 4 ? 'en' : 'taglish';
}

const HEAD = /^(?:#+\s*)?[*_[(]*\s*(?:scene|eksena|shot|part|int|ext)\b\.?\s*(?:#?\s*\d+)?\s*[*_\])]*\s*(?:[:.–—-]+\s*)?(.*)$/i;
const NOTE = /^(?:visuals?|camera|sfx|sound(?: effects?)?|music|caption|text on screen|setting|action|note)\s*:/i;
const LABEL = /^[*_]*(\p{Lu}[\p{L}\p{N}.'’-]*(?: [\p{L}\p{N}.'’-]+){0,2})[*_]*\s*(?:\([^)]*\))?\s*[*_]*:[*_]*\s*(?:\([^)]*\)\s*)?(.+)$/u;
const TELLER = /^(?:narrator|narration|voice ?over|vo|v\.o\.|tagapagsalaysay)$/i;

/** { title, scenes: [{ narration, by?, note? }] }. Headings, stage directions and names in front of lines are not spoken, so they are taken out; every spoken word stays. */
export function splitScript(text) {
  let title = ''; let gap = ''; let note = []; const said = [];
  const rows = text.replace(/\r/g, '').split('\n').map((l) => l.replace(/\*\*|__/g, '').trim());
  const named = rows.filter((l) => LABEL.test(l) && !NOTE.test(l) && !HEAD.test(l) && !/^(?:title|pamagat)\s*:/i.test(l)).length > 1; // one “Remember: …” is a line, not a speaker
  rows.forEach((row, i) => {
    if (!row) { gap ||= 'para'; return; }
    const t = row.match(/^[*_#\s]*(?:title|pamagat)\s*:[*_\s]*(.+)$/i); if (t && !title && !said.length) { title = t[1].replace(/[*_]+$/, ''); return; }
    if (NOTE.test(row) || /^[*_]*(?:\([^)]*\)|\[[^\]]*\])[*_]*$/.test(row) && !HEAD.test(row)) { note.push(row.replace(/^[*_([]+|[*_)\]]+$/g, '')); return; }
    const h = row.match(HEAD); const next = rows.slice(i + 1).find(Boolean);
    if (h && (/\d/.test(row.slice(0, 16)) || /^(?:int|ext)\b/i.test(row))) { // “Scene 2: at the market” is a heading when lines follow it, and the line itself when none do
      gap = 'scene'; if (!h[1]) return;
      if (next && !HEAD.test(next)) { note.push(h[1]); return; }
      row = h[1];
    }
    const who = named && row.match(LABEL); let line = (who ? who[2] : row).replace(/^(?:[-•]\s+|["“](?=[^"”]*$))/, '');
    if (!/[.!?…,;:]["”'’)]*$/.test(line)) line += '.'; // so the next line starts a sentence of its own
    sentencesOf(line).forEach((s, k) => { said.push({ s, who: who ? (TELLER.test(who[1]) ? 'Narrator' : who[1]) : named ? 'Narrator' : '', gap: k ? '' : gap, note: k ? [] : note }); if (!k) { gap = ''; note = []; } });
  });
  const scenes = []; let now = null; let size = 0;
  for (const x of said) {
    const n = words(x.s).length;
    if (!now || x.gap === 'scene' || (x.gap === 'para' && size >= 10) || size + n > 26 || now.by.length > 3) { now = { lines: [], by: [], note: [] }; scenes.push(now); size = 0; }
    now.lines.push(x.s); now.by.push(x.who); now.note.push(...x.note); size += n;
  }
  return { title: title.trim(), scenes: scenes.map((s) => ({ narration: s.lines.join(' '), ...(named && { by: s.by }), ...(s.note.length && { note: s.note.join('; ').slice(0, 300) }) })) };
}
