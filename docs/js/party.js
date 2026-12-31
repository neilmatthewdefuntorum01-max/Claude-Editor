// The New Year show: one robot lights the fireworks, the others watch and jump. When, where, and what they say.
export const BOX = [15.1, 29.75]; // the rockets stand on the avenue, in front of the gym door
const at = (i) => [13.0 - i * 1.12, 28.5 + (i % 2 ? 0.42 : -0.42)];
export const PARTY = {
  ny0: { at: [14.35, 28.95], look: BOX, act: 'light', doing: 'Lighting the fireworks', tag: 'Fireworks' },
  ...Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`ny${i + 1}`, { at: at(i), look: BOX, act: 'cheer', doing: 'Watching the fireworks', tag: 'Watching' }])),
};
/** Each spot hangs on the nearest walkway node. */
export const PARTY_EDGES = Object.entries(PARTY).map(([id, s]) => [id, s.at[0] > 10.2 ? 'sideR' : 'cross']);
export const CHEERS = ['Happy New Year!', 'Wow!', 'Look at that one!', 'Manigong Bagong Taon!', 'Jump! So we grow taller!', 'One more!', 'So pretty!'];
/** The New Year being welcomed, from December 26 to January 6; 0 in the rest of the year. */
export function newYear(d = new Date()) { const [m, day] = [d.getMonth(), d.getDate()]; return m === 11 && day >= 26 ? d.getFullYear() + 1 : m === 0 && day <= 6 ? d.getFullYear() : 0; }
/** “Fireworks!”, “New Year show”: 'on', “stop the fireworks”: 'off', else ''. Video topics never match. */
export function partyAsked(text) {
  const t = text.toLowerCase().replace(/^(?:(?:hey|hi|ok|okay|sige|please|paki|sachi|everyone|team)[\s,]+)+/, '').replace(/[.!,?\s]+$/, '').trim();
  if (/^(?:stop|end|itigil|tigil|tama na)(?: na)?(?: the| ang)? (?:fireworks|paputok|new year(?: show| party)?)$/.test(t)) return 'off';
  return /^(?:(?:light|start|show|watch|sindihan|magsindi)(?: na)?(?: the| ang| ng| tayo ng| kayo ng)? )?(?:fireworks|paputok|new year(?:'s)? (?:show|party|fireworks))(?: na)?(?: tayo| kayo)?$|^happy new year(?: \d{4})?$|^manigong bagong taon$/.test(t) ? 'on' : '';
}
