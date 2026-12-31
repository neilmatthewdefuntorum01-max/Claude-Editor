// Quality control. These checks read the real output on the phone and cost nothing. A teammate's AI review can be added on top.
export const CRITERIA = { accuracy: 'Accuracy', completeness: 'Completeness', creativity: 'Creativity', consistency: 'Consistency', requirements: 'Task requirements' };
export const PASS = 70;

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const words = (s) => plain(s).match(/[\p{L}\p{N}]+/gu) || [];
const STOP = new Set('about video short story make this that with from what your have they were their there which when into then than them will just more most some know follow learned something'.split(' '));
const keywords = (s) => [...new Set(words(s).filter((w) => w.length > 3 && !STOP.has(w)))];
const share = (part, all) => (all ? (part / all) * 100 : 0);
const unique = (list) => share(new Set(list).size, list.length);

/** Numbers and names a sentence claims. The first word is skipped: it is a capital letter anyway. */
export function claimsIn(text) {
  const numbers = (text.match(/\d[\d,.]*/g) || []).map((n) => n.replace(/[,.]+$/, '').replace(/,/g, ''));
  const names = [...text.matchAll(/(?<![.!?]\s|^|["“])\b\p{Lu}[\p{L}'’-]{2,}/gu)].map((m) => plain(m[0]).replace(/['’]s$/, ''));
  return { numbers, names };
}
/** Tagalog names for what English research calls something else, so a Tagalog script isn't marked as made up. */
const SAME = { pilipinas: 'philippines', pilipino: 'filipino', pilipina: 'filipina', bulkang: 'volcano', bulkan: 'volcano', bundok: 'mount', lungsod: 'city', lalawigan: 'province', ilog: 'river', kastila: 'spanish', espanyol: 'spanish', espanya: 'spain', amerikano: 'american', hapon: 'japan', hapones: 'japanese', enero: 'january', pebrero: 'february', marso: 'march', abril: 'april', mayo: 'may', hunyo: 'june', hulyo: 'july', agosto: 'august', setyembre: 'september', oktubre: 'october', nobyembre: 'november', disyembre: 'december' };
/** What a line says that the research doesn't. */
export function unsupported(line, research) {
  const known = plain(research).replace(/(\d),(?=\d)/g, '$1'); const has = new Set(words(known));
  const { numbers, names } = claimsIn(line);
  return [...numbers.filter((n) => !known.includes(n)), ...names.filter((n) => !has.has(n) && !has.has(n.replace(/s$/, '')) && !has.has(SAME[n]))];
}

/** Turns Nofie's lines into facts with a status. "Verified" needs a page the search really returned. */
export function readFacts(text, pages) {
  const host = (u) => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/$/, ''); } catch { return ''; } };
  const seen = new Map(pages.map((p) => [host(p.url), p]));
  return text.split('\n').map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter((l) => l.length > 12).map((l) => {
    const m = l.match(/\[\s*(verified|uncertain|unverified)\s*:?\s*([^\]]*)\]\s*\.?$/i);
    const clean = (m ? l.slice(0, m.index) : l).trim(); const page = m && seen.get(host((m[2].match(/https?:\/\/[^\s)\]]+/) || [''])[0]));
    const said = m?.[1].toLowerCase();
    if (said === 'uncertain') return { text: clean, status: 'uncertain', why: m[2].replace(/https?:\S+/, '').trim(), url: page?.url || '' };
    return page ? { text: clean, status: 'verified', url: page.url } : { text: clean, status: 'unverified', why: 'No source page was given for this.', url: '' };
  });
}
/** How the writer sees the research: anything shaky is marked. */
export const factText = (facts) => facts.claims?.length ? facts.claims.map((c) => `${c.text}${c.status === 'verified' ? '' : ` [${c.status.toUpperCase()}]`}`).join('\n') : facts.text;

/** Marks each scene of a script that says something the research doesn't back. */
export function checkFacts(scenes, facts, topic = '') {
  const shaky = (facts?.claims || []).filter((c) => c.status !== 'verified');
  return scenes.map((s) => {
    if (facts?.skip) return { status: 'ok', why: '' }; // a made-up story, or the user's own words
    if (!facts?.text) return { status: 'unverified', why: 'There is no research for this script.' };
    const extra = unsupported(s.narration, `${facts.text} ${facts.title || ''} ${topic}`);
    if (extra.length) return { status: 'unverified', why: `Not in the research: ${extra.slice(0, 3).join(', ')}` };
    const own = keywords(s.narration); const from = own.length > 3 && shaky.find((c) => share(own.filter((w) => plain(c.text).includes(w)).length, own.length) >= 70);
    return from ? { status: from.status, why: from.why || 'The research marks this as not certain.' } : { status: 'ok', why: '' };
  });
}

const RULES = {
  research({ facts, topic }) {
    const c = facts.claims || []; const ok = c.filter((x) => x.status === 'verified').length; const maybe = c.filter((x) => x.status === 'uncertain').length;
    const asked = keywords(topic); const all = plain(`${facts.title} ${facts.text}`);
    return { accuracy: [c.length ? share(ok + maybe * 0.5, c.length) : 0, c.length ? `${c.length - ok} of ${c.length} facts have no confirmed source` : 'No facts came back'], completeness: [share(Math.min(c.length, 5), 5), `Only ${c.length} facts were found`], consistency: [unique(c.map((x) => plain(x.text))), 'Some facts repeat'], requirements: [!asked.length || asked.some((w) => all.includes(w)) ? 100 : 40, `The research barely mentions “${topic}”`] };
  },
  check({ facts }) {
    const c = facts.claims || []; const ok = c.filter((x) => x.status === 'verified').length;
    return { accuracy: [c.length ? share(ok, c.length) * 0.6 + 40 : 40, `${c.length - ok} facts still have no confirmed source`], completeness: [share(Math.min(c.length, 4), 4), `Only ${c.length} facts are left for the script`] };
  },
  script({ draft, facts, topic, story, own }) {
    const s = draft.scenes; const n = s.length; const marks = checkFacts(s, facts, topic); const bad = marks.filter((m) => m.status !== 'ok').length;
    const total = s.reduce((t, x) => t + x.seconds, 0); const first = s[0]?.narration || ''; const asked = keywords(topic); const all = plain(`${draft.title} ${s.map((x) => x.narration).join(' ')}`);
    const hook = /[?!]|\d/.test(first) || words(first).length <= 10; const blank = s.filter((x) => !x.narration.trim() || !x.query?.trim() || (!story && !own && !x.caption?.trim())).length;
    const [few, many, low, high] = story ? [8, 13, 45, 110] : [6, 8, 25, 75]; const [aim, time] = story ? ['9 to 12', '60 to 90'] : ['6 to 8', '40 to 60'];
    const long = s.filter((x) => x.seconds > 14).length;
    return { accuracy: [100 - share(bad, n), `${bad} scene${bad === 1 ? ' says' : 's say'} something the research doesn't confirm`], completeness: [(own || (n >= few && n <= many) ? 100 : n >= 4 ? 80 : 60) - share(blank, n), blank ? `${blank} scenes miss a caption or a search word` : `${n} scenes; ${aim} work best`], creativity: [(hook ? 50 : 15) + unique(s.map((x) => words(x.narration)[0])) * 0.5, hook ? 'Several scenes start with the same word' : 'The first line is not a strong hook'], consistency: [100 - (own ? 0 : total < low || total > high ? 45 : total < low + 10 || total > high - 10 ? 15 : 0) - share(long, n) * 0.6, long ? `${long} scenes run longer than 14 seconds` : `The video would be ${Math.round(total)} seconds; aim for ${time}`], requirements: [own || !asked.length || asked.some((w) => all.includes(w)) ? 100 : 40, `The script doesn't mention “${topic}”`] };
  },
  style({ style, asked, valid }) { return { consistency: [valid ? 100 : 0, 'This style does not exist for the format'], requirements: [asked && asked !== style ? 40 : 100, 'You asked for a different style'] }; },
  video({ project, vehicles = [] }) {
    const s = project.scenes; const n = s.length; const flat = project.format === '2d'; const got = s.filter((x) => (flat ? x.shot : x.media)).length;
    const cast = new Map(); s.forEach((x) => x.shot?.cast?.forEach((c) => cast.set(c.who, (cast.get(c.who) || 0) + 1))); const lead = Math.max(0, ...cast.values());
    const lost = vehicles.filter((v) => !s.some((x) => x.shot?.vehicle === v));
    return { completeness: [share(got, n), `${n - got} of ${n} scenes have no visual`], creativity: [flat ? Math.min(100, 40 + new Set(s.map((x) => `${x.shot?.set}${x.shot?.sky}`)).size * 12 + new Set(s.map((x) => x.shot?.camera)).size * 10) : unique(s.map((x) => x.media?.id || '')), flat ? 'Many scenes share the same place and camera' : 'Some visuals repeat'], ...(flat && { consistency: [share(lead, n) >= 60 ? 100 : 50 + share(lead, n) / 2, 'The main character is missing from many scenes'] }), requirements: [lost.length ? 40 : 100, `Missing from the scenes: ${lost.join(', ')}`] };
  },
  sound({ sound, scenes }) {
    const n = scenes.length; const rushed = scenes.filter((s) => words(s.narration).length / s.seconds > 3.4).length;
    return { completeness: [(sound.music ? 60 : 20) + (sound.sfx ? 40 : 0), sound.music ? 'The sound effects are off' : 'There is no music'], consistency: [100 - share(rushed, n), `${rushed} line${rushed === 1 ? ' is' : 's are'} too long for the time ${rushed === 1 ? 'it has' : 'they have'}`] };
  },
  edit({ project }) {
    const s = project.scenes; const n = s.length; const rushed = s.filter((x) => words(x.narration).length / x.seconds > 3.4).length; const total = s.reduce((t, x) => t + x.seconds, 0); const bare = project.story ? 0 : s.filter((x) => !x.caption?.trim()).length; const most = project.facts?.skip === 'own' ? Infinity : project.story ? 120 : 75;
    return { completeness: [100 - share(bare, n), `${bare} scene${bare === 1 ? ' has' : 's have'} no caption`], creativity: [Math.min(100, 40 + new Set(s.map((x) => `${x.fx}${x.cut || ''}`)).size * 20), 'Every scene moves the same way'], consistency: [100 - share(rushed, n), `${rushed} scene${rushed === 1 ? ' is' : 's are'} too short for ${rushed === 1 ? 'its' : 'their'} line`], requirements: [total >= 25 && total <= most ? 100 : 60, `The video is ${Math.round(total)} seconds; aim for 40 to 60`] };
  },
  facts({ proof }) { return proof.why ? { completeness: [100, ''] } : { accuracy: [proof.researched ? 100 - share(proof.bad.length, proof.lines.length) : 40, proof.researched ? `The research doesn't confirm scene ${proof.bad.join(', ')}` : 'There is no research to check against'], completeness: [100, ''] }; },
  report() { return { completeness: [100, ''] }; },
  cover({ covers, project, facts }) {
    const heads = covers.map((c) => c.headline); const text = `${facts?.text || ''} ${project.title} ${project.scenes.map((s) => s.narration).join(' ')}`;
    const wrong = heads.filter((h) => (h.match(/\d[\d,.]*/g) || []).some((n) => !text.includes(n))).length; const long = heads.filter((h) => words(h).length > 6).length;
    return { accuracy: [100 - share(wrong, heads.length), 'A headline has a number the video never says'], completeness: [share(heads.filter(Boolean).length, 3), `Only ${heads.length} options`], creativity: [(unique(heads.map(plain)) + unique(covers.map((c) => c.scene))) / 2, 'The options look alike'], consistency: [100 - share(long, heads.length) * 0.6, 'A headline is too long to read on a phone'], requirements: [covers.every((c) => project.scenes[c.scene]) ? 100 : 30, 'An option points to a scene that is gone'] };
  },
  pack({ pack, project, facts }) {
    const text = `${facts?.text || ''} ${project.title} ${project.scenes.map((s) => s.narration).join(' ')}`; const t = pack.titles || []; const tags = pack.hashtags || [];
    const wrong = [...t, pack.description || ''].filter((x) => (x.match(/\d[\d,.]*/g) || []).some((n) => !text.includes(n.replace(/[,.]+$/, '')))).length; const long = t.filter((x) => x.length > 60).length; const badTag = tags.filter((x) => !/^#[\p{L}\p{N}_]+$/u.test(x)).length;
    const missing = [t.length < 3 && 'three titles', !pack.description?.trim() && 'a description', tags.length < 5 && 'five hashtags', !pack.tip?.trim() && 'a posting tip'].filter(Boolean); const asked = keywords(project.title); const all = plain(`${t.join(' ')} ${pack.description}`);
    return { accuracy: [100 - share(wrong, t.length + 1), 'A number in the captions is not in the video'], completeness: [100 - missing.length * 25, `Missing ${missing.join(', ')}`], creativity: [unique(t.map((x) => words(x)[0])), 'The titles start the same way'], consistency: [100 - share(long, t.length || 1) * 0.5 - share(badTag, tags.length || 1) * 0.5, long ? 'A title is longer than 60 characters' : 'A hashtag has a space or symbol'], requirements: [(!asked.length || asked.some((w) => all.includes(w)) ? 60 : 20) + (/\?/.test(pack.description || '') ? 40 : 0), 'The description should name the topic and end with a question'] };
  },
};

/** Scores one output. A criterion that can't be measured here stays null, never a made-up number. */
export function inspect(kind, data) {
  const got = RULES[kind](data); const scores = {}; const issues = [];
  for (const k of Object.keys(CRITERIA)) { scores[k] = got[k] ? clamp(got[k][0]) : null; if (got[k] && scores[k] < 85) issues.push({ criterion: k, text: got[k][1] }); }
  return grade({ scores, issues, by: 'rules', reviewer: '', note: '' });
}
export function grade(q) {
  const list = Object.values(q.scores).filter((n) => n !== null);
  q.score = list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null;
  q.pass = q.score !== null && q.score >= PASS && list.every((n) => n >= 40) && q.approved !== false;
  return q;
}
/** Puts a teammate's AI review together with the checks: the stricter accuracy wins, the reviewer judges the rest. */
export function withReview(q, r, reviewer) {
  if (typeof r?.approved !== 'boolean' && !Object.keys(CRITERIA).some((k) => Number.isFinite(r?.[k]))) throw new Error('The review came back empty.');
  const scores = Object.fromEntries(Object.keys(CRITERIA).map((k) => { const ai = Number.isFinite(r[k]) ? clamp(r[k]) : null; const own = q.scores[k]; return [k, ai === null ? own : k === 'accuracy' && own !== null ? Math.min(own, ai) : ai]; }));
  return grade({ ...q, scores, by: 'review', reviewer, note: String(r.note || '').slice(0, 400), approved: r.approved !== false || !r.note });
}
/** One short instruction for a fix. */
export const fixNote = (q) => (q.approved === false && q.note) || q.issues.map((i) => i.text).join('. ');
