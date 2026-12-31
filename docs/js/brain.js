// Purong logic na walang DOM: pag-intindi ng utos at libreng (walang API key) script writer.
import { styleAsked } from './finish.js';
import { pxNamed } from './fx.js';
import { modelsIn } from './models.js';

const norm = (s) => s.toLowerCase().normalize('NFKC').replace(/\s+/g, ' ').trim();

const NUMBER_WORDS = {
  isa: 1, one: 1, una: 1, dalawa: 2, two: 2, tatlo: 3, three: 3, apat: 4, four: 4,
  lima: 5, five: 5, anim: 6, six: 6, pito: 7, seven: 7, walo: 8, eight: 8,
};

export function sceneNumber(text) {
  const m = norm(text).match(/(?:scene|eksena|eksenang)\s*(?:number|no\.?|#)?\s*(\d+|[a-z]+)/);
  if (!m) return 0;
  return /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]] || 0;
}

const LEAD = new RegExp('^(?:' + [
  'hey', 'hi', 'hello', 'ok', 'okay', 'sige', 'please', 'paki', 'pwede(?: ba| bang)?', 'puwede(?: ba| bang)?',
  'sachi', 'nofie', 'bruno', '(?:cloudy?|oreo|tofu|bitong|casper|cooper|fluppy)(?=,)', 'can you', 'could you',
].join('|') + ')[\\s,.!]+', 'i');

// Tinatanggal ang utos para paksa na lang ang matira.
export function extractTopic(text) {
  let t = text.trim().replace(/[.!?]+$/, '');
  for (let i = 0; i < 5 && LEAD.test(t); i++) t = t.replace(LEAD, '');
  const about = t.match(/(?:tungkol(?:\s+(?:sa|kay|kina|dito sa))?|patungkol\s+(?:sa|kay)|hinggil\s+sa|about|na ang (?:title|pamagat|topic|paksa)(?: ay)?|(?:ang )?(?:title|pamagat|topic|paksa)(?: ay|:| is)|titled)\s+(.+)$/i);
  if (about) t = about[1];
  else {
    t = t
      .replace(/^(?:i-?)?(?:gawa|gumawa|gawan|gawin|make|create|hanap|hanapan|hanapin|maghanap|humanap|kuha|kumuha|kunan|find|look for|show|search|get|write|palitan|change|research|i-research|mag-research)\s+/i, '')
      .replace(/^(?:(?:ka|mo|mong|tayo|ako|akong|me|natin|kayo|nyo|ninyo|ang|ng|nang|na|a|an|the|some|for|mga)\s+)+/i, '')
      .replace(/^(?:(?:maikling|short|bagong|new|2d|animated|animation|cartoon)\s+)*(?:animation|cartoon|video|videos|vid|bidyo|reel|reels|short|shorts|tiktok|image|images|larawan|litrato|picture|pictures|photo|photos|clip|clips|footage)\b\s*/i, '')
      .replace(/^(?:(?:at|or|o|and)\s+(?:videos?|images?|larawan|litrato|clips?|pictures?|photos?)\b\s*)/i, '')
      .replace(/^(?:(?:ng|nang|ni|sa|of|for|mga|na|a|an|the|some)\s+)+/i, '');
  }
  return t.replace(/^["'“”]+|["'“”]+$/g, '').trim();
}

const has = (t, re) => re.test(t);

// Ginagamit kapag walang Claude API key. Kapag may key, si Claude ang umiintindi.
export function parseCommand(text) {
  const t = norm(text);
  const scene = sceneNumber(t);
  const style = !scene && styleAsked(text);
  if (style) return { action: 'style', topic: style, scene: 0 };
  if (has(t, /^(?:tigil|itigil(?: mo)?(?: na)?|stop|cancel|tama na|hinto|ihinto(?: mo)?)[.! ]*$/)) return { action: 'stop', topic: '', scene: 0 };
  if (scene && has(t, /palit|change|replace|ibahin|baguhin/)) {
    const m = text.match(/(?:scene|eksena\w*)\s*(?:number|no\.?|#)?\s*\S+\s+(?:ng|sa|to|with|gamit ang|into|by)\s+(.+)$/i);
    return { action: 'scene_media', topic: (m ? m[1] : '').replace(/[.!?]+$/, '').trim(), scene };
  }
  if (modelsIn(t).length && has(t, /^(?:please |paki)?(?:add|put|remove|delete|replace|lagyan|maglagay|ilagay|dagdagan|magdagdag|isama|tanggal\w*|alis\w*|i?palit\w*)\b/)) return { action: 'edit_script', topic: text, scene };
  if (has(t, /^(?:i-?|pa)?(?:play|preview)\b|panoorin|ipakita mo ang video/)) return { action: 'preview', topic: '', scene: 0 };
  if (has(t, /\bi?-?(?:export|download|save)\b/)) return { action: 'export', topic: '', scene: 0 };
  if (has(t, /blender|opuscar|three\.?js/) || (has(t, /animated shorts|\b3d\b/) && !has(t, /\babout\b|tungkol/))) return { action: 'studio', topic: '', scene: 0 };
  const plain2 = !has(t, /\babout\b|tungkol/);
  if (plain2 && !has(t, /\bvideo\b/) && has(t, /^(?:please |paki)?(?:make|add|give|create|use|change|gawa\w*|gawan|lagyan|ilagay|palitan)\b.*\b(?:voices?|boses|voice ?overs?|elevenlabs)\b/)) return { action: 'voices', topic: text, scene: 0 };
  if (plain2 && has(t, /^(?:please |paki)?(?:check|verify|suriin|i-?check)\b.*\bfacts?\b|fact.?check/)) return { action: 'facts', topic: '', scene: 0 };
  if (plain2 && has(t, /^(?:please |paki)?(?:add|put|remove|change|make|use|turn|no|walang|lagyan|palitan|tanggal\w*|alis\w*|lakasan|hinaan)\b.*\b(?:music|musika|sound ?effects?|sfx|volume)\b/)) return { action: 'sound', topic: text, scene: 0 };
  if (plain2 && has(t, /^(?:please |paki)?(?:add|put|remove|change|use|make|no|walang|lagyan|palitan|tanggal\w*|alis\w*)\b.*\b(?:transitions?|zoom|video effects?)\b/)) return { action: 'edit', topic: text, scene: 0 };
  if (plain2 && !has(t, /\bvideo\b/) && has(t, /^(?:please |paki)?(?:add|put|remove|no|walang|lagyan|maglagay|tanggal\w*|alis\w*)\b/) && (pxNamed(t) || has(t, /pixel effects?/))) return { action: 'edit', topic: text, scene: 0 };
  if (plain2 && has(t, /^(?:please |paki)?(?:make|show|give|create|gawa\w*|gawan)\b.*\b(?:report|analytics)\b/)) return { action: 'report', topic: '', scene: 0 };
  if (has(t, /thumbnail/) && !has(t, /\babout\b|tungkol/)) return { action: 'thumbnail', topic: '', scene: 0 };
  if (has(t, /hashtag|caption para|captions? for|i-?publish|i-?post|description|marketing/)) return { action: 'publish', topic: '', scene: 0 };
  if (has(t, /^(?:may|meron|mayroon|i have|i've got)\b.*\bscript\b/)) return { action: 'make_video', topic: 'My script', scene: 0 };
  const media = has(t, /hanap|kuha|kunan|kumuha|\bfind\b|\blook for\b|\bsearch\b|\bget\b/) && has(t, /video|image|larawan|litrato|picture|photo|clip|footage|bidyo/);
  if (media) return { action: 'find_media', topic: extractTopic(text), scene: 0 };
  if (has(t, /research|saliksik/)) return { action: 'research', topic: extractTopic(text), scene: 0 };
  if (has(t, /gawa|gawin|\bmake\b|\bcreate\b|tungkol|\babout\b|video|reel|title|pamagat|topic|paksa/)) return { action: 'make_video', topic: extractTopic(text), scene: 0 };
  if (has(t, /^(?:hi|hello|hey|kumusta|kamusta|musta|good (?:morning|afternoon|evening)|magandang|salamat|thank)/) || t.length < 3) return { action: 'chat', topic: '', scene: 0 };
  if (has(t, /\?$|^(?:ano|paano|bakit|sino|kailan|saan|kaya mo|what|how|why|who|when|where)\b/)) return { action: 'chat', topic: '', scene: 0 };
  return { action: 'make_video', topic: extractTopic(text), scene: 0 };
}

/** What Sachi can start. An answer from an AI is checked against this list before anything runs. */
export const ACTIONS = ['make_video', 'research', 'find_media', 'edit_script', 'scene_media', 'publish', 'thumbnail', 'preview', 'export', 'studio', 'style', 'voices', 'sound', 'edit', 'facts', 'report', 'stop'];
/** Sachi's plan, made safe: { reply, question, options, steps, tips }. A question means nothing runs yet; a new video is always the last step, because it stops to ask. */
export function cleanPlan(d) {
  const line = (x, most) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, most);
  const step = (s) => { const action = ACTIONS.includes(s?.action) && s.action; const said = line(s?.topic, 400); const topic = action === 'style' ? styleAsked(`use ${said.split(' ').slice(0, 6).join(' ')} style`) : said; return action && (topic || action !== 'style') && { action, topic, scene: Math.max(0, Math.trunc(s.scene) || 0), label: line(s.label, 90) || action.replace('_', ' ') }; };
  const question = line(d.question, 240); let steps = question ? [] : (d.steps || []).map(step).filter(Boolean).slice(0, 5);
  const video = steps.findIndex((s) => s.action === 'make_video'); if (video >= 0) steps = steps.slice(0, video + 1);
  return { reply: line(d.reply, 600), question, options: question ? (d.options || []).map((x) => line(x, 60)).filter(Boolean).slice(0, 3) : [], steps, tips: (d.suggestions || []).map((s) => { const t = step(s); return t && line(s.label, 90) && { ...t, why: line(s.why, 160) }; }).filter(Boolean).slice(0, 2) };
}

const LANG_WORDS = [['taglish', /\btag-?lish\b/i], ['tl', /\b(?:tagalog|filipino|pilipino)\b/i], ['en', /\b(?:english|ingles)\b/i]];
/** The one language named in a short answer: “Tagalog po”, “Taglish na lang”. */
export function langSaid(text) {
  const hits = LANG_WORDS.filter(([, re]) => re.test(text));
  return hits.length === 1 && text.trim().split(/\s+/).length <= 6 ? hits[0][0] : '';
}
/** A language asked for inside a longer request: “… in Tagalog”. “Filipino heroes” is not one. */
export function langAsked(text) {
  const m = text.match(/(?:\b(?:in|to|into|sa|gawing|gamit ang|wikang)\s+|^\W*)(tag-?lish|tagalog|filipino|pilipino|english|ingles)(?=\W*$|\s*[.,;!?]|\s+(?:po|please|lang|na|naman|version|script|only|language)\b)/i);
  return m ? langSaid(m[1]) : '';
}

export function sentences(text) {
  return text
    .replace(/^=+.*=+$/gm, ' ')
    .replace(/\([^()]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-Þ0-9"“])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 30 && /[.!?]["”]?$/.test(s));
}

const words = (s) => s.split(/\s+/).filter(Boolean);
export const readSeconds = (s) => Math.min(20, Math.max(3, Math.round((words(s).length / 2.4 + 0.6) * 2) / 2));

export function shortCaption(s, max = 9) {
  const w = words(s);
  return w.length <= max ? s : w.slice(0, max).join(' ').replace(/[,;:.]+$/, '') + '…';
}

function clip(s, max = 32) {
  const w = words(s);
  if (w.length <= max) return s;
  const head = w.slice(0, max).join(' ');
  const cut = Math.max(head.lastIndexOf(','), head.lastIndexOf(';'));
  return (cut > 40 ? head.slice(0, cut) : head).replace(/[,;:.]+$/, '') + '.';
}

export function offlineScript(title, facts) {
  const body = sentences(facts).slice(0, 5).map((s) => clip(s));
  if (!body.length) throw new Error('Not enough information to write a script.');
  const lines = [`Do you know the story of ${title}?`, ...body, 'Learned something new? Follow us for the next one!'];
  return lines.map((narration, i) => ({
    narration,
    caption: i === 0 ? title : i === lines.length - 1 ? 'Follow for more!' : shortCaption(narration),
    query: title,
    seconds: readSeconds(narration),
  }));
}

const REACT = ['Wait, really?', 'And then what happened?', 'No way!', 'I never knew that!'];
/** The same facts, told between people instead of read out. Without a brain this is as close to a story as honest facts get. */
export function offlineTale(title, facts) {
  const list = offlineScript(title, facts); const last = list.length - 1;
  return list.map((s, i) => { const narration = !i ? `Wait. Is it true what they say about ${title}?` : i === last ? `So that is the story of ${title}. Now I have to tell everyone!` : `${s.narration} ${REACT[(i - 1) % 4]}`; return { ...s, narration, caption: i === last ? 'The end' : s.caption, seconds: readSeconds(narration) }; });
}
/** Asked for facts or lessons in so many words; any other animation is told as a story. */
export const wantsFacts = (text) => /\b(?:explain\w*|i?paliwanag\w*|facts?|trivia|tutorial|how to|documentary|dokumentaryo|lesson|aralin)\b/i.test(text);

const PLAIN = new Set('about after also because before could from have here into just like more most much only over really some than that their them then there these they this those very video videos what when where which will with would your para lang yung dito ito iyan mga kasi pero ang hindi natin namin akin ating kung paano gamit tungkol'.split(' '));
/** Hashtags made only from the words the user used. */
export const tagsOf = (text, most = 5) => [...new Set((text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []).filter((w) => !PLAIN.has(w)))].slice(0, most).map((w) => `#${w[0].toUpperCase()}${w.slice(1)}`);

export function offlinePack(title) {
  const tag = '#' + title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
  return {
    titles: [`${title}: The Story You Should Know`, `Did You Know This About ${title}?`, `${title} in One Minute`],
    description: `The story of ${title}, made short for you. What surprised you most? Tell us in the comments!`,
    hashtags: [tag, '#DidYouKnow', '#Storytime', '#Shorts', '#LearnOnTikTok'],
    tip: 'Post it vertically (9:16) and reply to the first comments.',
    when: 'Start with 7 PM on a weekday, when many people are off work. Then follow what your own analytics show.',
  };
}

const STYLE_HINTS = [
  [/bulkan|volcano|lindol|earthquake|bagyo|typhoon|mapa|bansa|island|isla|giyera|war/i, 'satellite-briefing'],
  [/kape|coffee|probinsya|farm|bukid|kalikasan|nature|bulaklak|dagat|beach/i, 'watercolor'],
  [/robot|\bai\b|computer|cellphone|phone|tech|internet|gadget/i, 'circuit-board'],
  [/makina|machine|engine|kotse|car|tren|barko|eroplano/i, 'teardown'],
  [/space|planeta|kalawakan|araw|buwan|mars|science|siyensya/i, 'flat-space-explainer'],
  [/negosyo|business|pera|money|ekonomiya|presyo/i, 'dataviz'],
  [/multo|horror|aswang|misteryo|mystery|krimen/i, 'dark-documentary'],
  [/rizal|bonifacio|kasaysayan|history|bayani|hero/i, 'vintage-collage'],
];
export const suggestStyle = (title) => STYLE_HINTS.find(([re]) => re.test(title))?.[1] || 'caption-news';

/** Sa 2D, ang mga nakikita lang: larawan sa board at ang mga 3D model. */
export function creditsText({ scenes, format }, models = {}) {
  const seen = new Set();
  const out = [];
  const flat = format === '2d';
  const used = scenes.flatMap((s) => (flat ? [s.shot?.board && s.media, models[s.shot?.vehicle]?.credit] : [s.media]));
  for (const m of used) {
    if (!m || m.source === 'Phone' || seen.has(m.link)) continue;
    seen.add(m.link);
    out.push(`“${m.title}” by ${m.author || 'not stated'} (${m.license}, ${m.source}) ${m.link}`);
  }
  return out.join('\n');
}

export const totalSeconds = (scenes) => scenes.reduce((n, s) => n + s.seconds, 0);
