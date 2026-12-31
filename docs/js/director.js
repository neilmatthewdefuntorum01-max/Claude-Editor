// Storyboard ni Bruno para sa 2D animation: purong datos at logic, walang DOM o Three.js.

import { sceneNumber } from './brain.js';
import { MODELS, modelsIn } from './models.js';

export const SETS = {
  road: 'Street corner', school: 'School', barrio: 'Village', shop: 'Sari-sari store', garage: 'Repair shop', highway: 'Expressway',
  home: 'Living room', hut: 'Inside a nipa hut', volcano: 'Volcano and fields', beach: 'Beach', space: 'The Moon',
};
export const SKIES = { day: 'Sunny', sunset: 'Sunset', night: 'Night', rain: 'Rain' };
export const CAST = {
  tatay: 'Father with a cap', nanay: 'Mother', student: 'Student', girl: 'Girl', youngman2: 'Young mechanic', ate: 'Young woman', lola: 'Grandmother', lolo: 'Grandfather',
  bata: 'Small child', guro: 'Teacher', fe: 'Doctor', nurse: 'Nurse', boss: 'Boss in a suit', worker: 'Office worker', mang: 'Farmer', aling: 'Vendor', cop: 'Police officer', magee: 'Reporter',
};
export const ACTS = {
  talk: 'Talking', present: 'Presenting', point: 'Pointing', think: 'Thinking', eureka: 'Has an idea', laugh: 'Laughing', cheer: 'Cheering', wave: 'Waving', proud: 'Proud',
  tired: 'Tired', slump: 'Heartbroken', shrug: 'Shrugging', cross: 'Arms crossed', flex: 'Showing strength', reach: 'Working', bounce: 'Jumping', idle: 'Standing',
};
export const MOODS = {
  happy: 'Happy', neutral: 'Calm', surprised: 'Surprised', shock: 'Shocked', worried: 'Worried', sad: 'Sad', angry: 'Angry', smirk: 'Smirk', proud: 'Proud', tired: 'Exhausted', grin: 'Big grin',
};
export const EFFECTS = { none: 'None', confetti: 'Confetti', sparkles: 'Sparkles', hearts: 'Hearts', questions: 'Question marks' };
export const CAMERAS = { push: 'Push in', pull: 'Pull back', arc: 'Circle around', travel: 'Face to face' };

const pick = (map, v, or) => (Object.hasOwn(map, v ?? '') ? v : or);

/** Tinatanggap ang storyboard mula sa AI o lumang project at ginagawang ligtas; ang kulang ay galing sa `base`. */
export function cleanShot(raw, base) {
  const cast = (Array.isArray(raw?.cast) ? raw.cast : []).filter((c, i, all) => pick(CAST, c?.who) && all.findIndex((o) => o?.who === c.who) === i)
    .slice(0, 3).map((c) => ({ who: c.who, act: pick(ACTS, c.act, 'talk'), mood: pick(MOODS, c.mood, 'neutral') }));
  return {
    set: pick(SETS, raw?.set, base.set), sky: pick(SKIES, raw?.sky, base.sky), cast: cast.length ? cast : base.cast, vehicle: raw?.vehicle === 'none' ? 'none' : pick(MODELS, raw?.vehicle, pick(MODELS, base.vehicle, 'none')),
    effect: pick(EFFECTS, raw?.effect, base.effect), camera: pick(CAMERAS, raw?.camera, base.camera), board: typeof raw?.board === 'boolean' ? raw.board : base.board,
    ...(Array.isArray(raw?.says) && { says: raw.says.slice(0, 40).map((w) => (w === 'narrator' || pick(CAST, w) ? w : '')) }), // who says each sentence
  };
}

// Ingles at Tagalog, dahil parehong puwedeng maging wika ng script.
const PLACES = [
  ['space', /\b(space|planets?|moon|mars|galaxy|astronauts?|rockets?|kalawakan|planeta|buwan|satellites?)\b/i],
  ['volcano', /\b(volcan\w*|bulkan\w*|erupt\w*|lava|mountains?|bundok|mayon|taal|pinatubo|terraces|banaue|earthquakes?|lindol|pagputok)\b/i],
  ['beach', /\b(beach\w*|sea|ocean|islands?|isla|dagat|ships?|boats?|bangka|barko|waves?|coral|boracay|palawan|fisher\w*|coast\w*)\b/i],
  ['garage', /\b(garage|talyer|mechanics?|mekaniko|engines?|makina|motorcycles?|motor|machines?|inventor\w*|repair\w*)\b/i],
  ['school', /\b(schools?|students?|teach\w*|universit\w*|college|educat\w*|scientists?|math\w*|stud(?:y|ied|ies)|books?|novels?|wrote|paaralan|eskwela|guro|estudyante|nag-aral|graduat\w*)\b/i],
  ['shop', /\b(markets?|palengke|tindahan|stores?|food|coffee|kape|pagkain|cook\w*|sell\w*|sold|vendors?|restaurants?|adobo|trade\w*|merchants?|negosyo|money|pera)\b/i],
  ['highway', /\b(highways?|expressway|race\w*|karera|fastest|speed|travel\w*|biyahe|roads?|bridges?|tulay)\b/i],
  ['road', /\b(cit(?:y|ies)|streets?|kanto|jeepneys?|dyip|cars?|kotse|bus|traffic|manila|maynila|town|capital|buildings?|driver)\b/i],
  ['home', /\b(homes?|house\w*|famil\w*|pamilya|bab(?:y|ies)|bahay|phones?|cellphone|computers?|television|internet)\b/i],
  ['barrio', /\b(village|province|probinsya|barrio|farm\w*|bukid|rice|bigas|born|ipinanganak)\b/i],
];
const WEATHER = [
  ['rain', /\b(rain\w*|storm\w*|typhoons?|bagyo\w*|ulan|umuulan|floods?|baha)\b/i],
  ['night', /\b(nights?|midnight|gabi|dark\w*|ghosts?|multo|aswang|horror|secret\w*|lihim|died|death|killed|namatay|patay)\b/i],
  ['sunset', /\b(sunset|finally|sa wakas|remember\w*|alaala|old|years later|ended?|legacy|love|mahal)\b/i],
];
// [salita, kilos ng bida, mood ng bida, kilos ng kasama, mood ng kasama, effect]
const FEELINGS = [
  [/\b(won|win|winner|success\w*|famous|celebrat\w*|award\w*|nanalo|panalo|tagumpay|graduat\w*)\b/i, 'cheer', 'happy', 'bounce', 'grin', 'confetti'],
  [/\b(love\w*|mahal|heart|puso|family|pamilya|thank\w*|salamat)\b/i, 'proud', 'happy', 'idle', 'happy', 'hearts'],
  [/\b(died|death|killed|lost|sad\w*|war|disaster\w*|damage\w*|deadl\w*|destructive|poor|fail\w*|namatay|nawala|mahirap|mapinsala\w*|pinakamapinsalang)\b/i, 'slump', 'sad', 'slump', 'worried', 'none'],
  [/\b(erupt\w*|explo\w*|destroy\w*|shock\w*|sudden\w*|bigla\w*|largest|biggest|record|pumutok|pagputok|sumabog)\b/i, 'present', 'shock', 'bounce', 'shock', 'none'],
  [/\b(laugh\w*|funny|mock\w*|stupid|crazy|tumawa|pinagtawanan|nakakatawa)\b/i, 'cross', 'angry', 'laugh', 'grin', 'none'],
  [/\b(discover\w*|invent\w*|idea\w*|realiz\w*|created|natuklasan|naisip|inimbento)\b/i, 'eureka', 'surprised', 'think', 'surprised', 'sparkles'],
  [/\b(why|how|myster\w*|unknown|perhaps|secret\w*|bakit|paano|lihim|misteryo)\b|\?/i, 'think', 'worried', 'shrug', 'neutral', 'questions'],
  [/\b(best|perfect\w*|proud|beautiful|maganda\w*|perpekto\w*|first|unang)\b/i, 'proud', 'proud', 'point', 'surprised', 'sparkles'],
  [/\b(work\w*|farm\w*|build\w*|built|cook\w*|made|nagtrabaho|gumawa)\b/i, 'reach', 'neutral', 'talk', 'neutral', 'none'],
];
const PEOPLE = [
  ['fe', /\b(doctors?|medical|medicine|hospitals?|doktor\w*)\b/i], ['guro', /\b(teach\w*|guro|professors?)\b/i], ['student', /\b(students?|school|estudyante|paaralan)\b/i],
  ['tatay', /\b(fathers?|dad|tatay|driver|jeepneys?|dyip)\b/i], ['nanay', /\b(mothers?|mom|nanay)\b/i], ['lola', /\b(grandmother|lola)\b/i], ['lolo', /\b(grandfather|lolo)\b/i],
  ['boss', /\b(business\w*|rich|bank\w*|president\w*|company|mayaman)\b/i], ['mang', /\b(farm\w*|fish\w*|rice|coffee|crops?|magsasaka)\b/i], ['cop', /\b(police|soldiers?|army|war|crime|pulis|sundalo)\b/i],
  ['youngman2', /\b(engines?|machines?|motorcycles?|cars?|mekaniko|inventor)\b/i], ['aling', /\b(vendors?|market|food|tindera|palengke)\b/i], ['bata', /\b(child\w*|kids?|bab(?:y|ies)|anak|bata)\b/i],
];
const ORDINARY = ['tatay', 'ate', 'student', 'nanay', 'girl', 'lola', 'worker'];
const MOVES = ['push', 'travel', 'pull', 'arc'];
const NEAR = { volcano: 'barrio', beach: 'barrio', space: 'school', garage: 'road', school: 'road', shop: 'road', highway: 'road', road: 'home', home: 'road', barrio: 'hut' };
const seed = (s) => [...s].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7);
const find = (list, text) => list.find(([, re]) => re.test(text))?.[0];

const NOT = /\b(no|not|without|remove|delete|tanggal\w*|alis\w*|wala\w*|huwag)\b/i;
const ADD = /\b(add|put|include|use|with|lagyan|maglagay|ilagay|dagdagan|magdagdag|isama|gamitin)\b/i;
const SWAP = /\b(replace|change|swap|i?palit\w*)\b/i;
/** One character for each name in a script, by what the name says (“Lola Ising”, “Doktor”), else by its ending; names ending in -a are usually women here. */
export function castBy(names) {
  const out = {}; const used = () => Object.values(out);
  for (const name of new Set(names)) {
    if (!name || name === 'Narrator') continue;
    const hint = /^aling\b/i.test(name) ? 'aling' : /^mang\b/i.test(name) ? 'mang' : find(PEOPLE, name); const pool = /a$/i.test(name) ? ['ate', 'girl', 'nanay', 'nurse'] : ['tatay', 'student', 'youngman2', 'worker'];
    out[name] = [hint, ...pool, ...Object.keys(CAST)].find((w) => w && !used().includes(w)) || 'narrator';
  }
  return out;
}
/** Libreng director: parehong paksa, parehong storyboard. Iisa ang bida sa buong kuwento. */
export function direct(title, scenes, wish = '', plain = false) {
  const n = seed(title);
  const asked = modelsIn(`${NOT.test(wish) ? '' : wish}; ${title}`);
  const story = `${title} ${scenes.map((s) => s.narration).join(' ')}`;
  const home = find(PLACES, title) || find(PLACES, story) || 'barrio';
  const hero = find(PEOPLE, title) || ORDINARY[n % 4];
  const others = ORDINARY.filter((w) => w !== hero);
  let last = ''; const parts = castBy(scenes.flatMap((s) => s.by || []));
  return scenes.map((s, i) => {
    const end = i === scenes.length - 1 && i > 0;
    const text = `${s.narration} ${s.caption || ''}`;
    let set = i === 0 || end ? home : find(PLACES, text) || home;
    if (set === last && !end) set = NEAR[set] || home; // para hindi paulit-ulit ang lugar
    last = set;
    const feel = FEELINGS.find(([re]) => re.test(s.narration));
    const [, act, mood, act2, mood2, effect] = end ? [0, 'wave', 'happy', 'cheer', 'happy', 'confetti'] : i === 0 ? [0, 'talk', 'surprised', '', '', feel?.[5] === 'questions' ? 'questions' : 'none']
      : feel || [0, ['talk', 'present', 'point'][i % 3], ['neutral', 'happy'][i % 2], ['think', 'idle', 'cross'][i % 3], ['surprised', 'happy', 'neutral'][i % 3], 'none'];
    const second = [find(PEOPLE, text), others[(n + i) % others.length]].find((w) => w && w !== hero) || others[0];
    const cast = [{ who: hero, act, mood }];
    if (i > 0) cast.push({ who: second, act: act2, mood: mood2 });
    if (end) cast.push({ who: others.find((w) => w !== second), act: 'bounce', mood: 'grin' });
    const ride = modelsIn(text)[0] || asked[i % asked.length];
    const says = s.by && s.by.map((name) => parts[name] || 'narrator'); // the user's own script names its speakers
    const speak = [...new Set(says || [])].filter((w) => w !== 'narrator').slice(0, 3);
    if (speak.length) cast.splice(0, cast.length, ...speak.map((who, k) => ({ who, act: k ? act2 || 'talk' : act, mood: k ? mood2 || 'neutral' : mood })));
    return {
      ...(says && { says }), set, sky: end ? 'sunset' : find(WEATHER, text) || (set === 'highway' ? 'night' : 'day'), cast, vehicle: ride || 'none',
      effect, camera: MOVES[i % MOVES.length], board: !plain && i % 2 === 1 && !end,
    };
  });
}

/** Isa hanggang tatlong salita sa bawat sandali, tinatantiya mula sa haba ng scene. */
export function groupsOf(words) {
  const groups = [];
  let g = [];
  for (const w of words) {
    g.push(w);
    if (g.length === 3 || /[.,!?;:…]["”']?$/.test(w) || g.join(' ').length > 13) { groups.push(g.join(' ')); g = []; }
  }
  if (g.length) groups.push(g.join(' '));
  return groups;
}
export function wordsAt(narration, local, seconds) {
  const groups = groupsOf(narration.split(/\s+/).filter(Boolean));
  const size = (t) => t.length + 3 + (/[.!?]["”']?$/.test(t) ? 4 : 0);
  const total = groups.reduce((n, t) => n + size(t), 0);
  let left = (local / Math.max(0.5, seconds - 0.4)) * total;
  if (left >= total) return '';
  for (const t of groups) { left -= size(t); if (left < 0) return t; }
  return '';
}
/** Dilaw ang mga salitang may bigat: numero, pangalan sa gitna, at mahahabang salita. */
export const isKeyWord = (w, i) => /\d/.test(w) || /!["”']?$/.test(w) || (i > 0 && /^\p{Lu}/u.test(w)) || w.replace(/[^\p{L}]/gu, '').length >= 9;

/** Maikling caption lang ang nagiging label sa itaas; ang mahaba ay inuulit lang ang narration. */
export const labelOf = (caption) => (caption && !caption.includes('…') && caption.split(/\s+/).length <= 5 ? caption : '');

export const castText = (cast) => cast.map((c) => `${CAST[c.who]} (${ACTS[c.act].toLowerCase()}, ${MOODS[c.mood].toLowerCase()})`).join(' + ');
export const shotText = (s) => [`${SETS[s.set]}, ${SKIES[s.sky].toLowerCase()}`, castText(s.cast), MODELS[s.vehicle]?.name.toLowerCase(), s.effect !== 'none' && EFFECTS[s.effect].toLowerCase(), `camera: ${CAMERAS[s.camera].toLowerCase()}`].filter(Boolean).join('; ');

/** Tinitiyak na may shot ang bawat scene; ang may shot na ay hindi ginagalaw maliban kung sira. */
export function ensureShots(project) {
  const plan = direct(project.title, project.scenes, project.wish, project.story);
  project.scenes.forEach((s, i) => { s.shot = cleanShot(s.shot, plan[i]); });
}

/** Utos tungkol sa 3D model ("add a jeepney to scene 2", "tanggalin ang kotse"). Ibinabalik kung may nabago. */
export function dress(project, text) {
  const ids = modelsIn(text);
  const one = sceneNumber(text.toLowerCase());
  const shots = project.scenes.filter((_, i) => !one || i === one - 1).map((s) => s.shot).filter(Boolean);
  if (!ids.length || !shots.length) return false;
  const old = shots.map((s) => s.vehicle).join();
  if (SWAP.test(text)) {
    const [from, to = from] = ids;
    const hit = shots.filter((s) => (ids.length > 1 ? s.vehicle === from : one || s.vehicle !== 'none'));
    for (const s of hit.length || ids.length > 1 ? hit : shots) s.vehicle = to;
  } else if (NOT.test(text)) for (const s of shots) { if (ids.includes(s.vehicle)) s.vehicle = 'none'; }
  else if (ADD.test(text)) shots.forEach((s, i) => { if (one || s.vehicle === 'none') s.vehicle = ids[i % ids.length]; });
  return old !== shots.map((s) => s.vehicle).join();
}
