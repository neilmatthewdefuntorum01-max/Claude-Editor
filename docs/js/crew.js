// One step of a video, done like a production company: Sachi assigns it, the agent does it, it is checked, a teammate reviews it, and it is fixed once if needed.
import { AGENTS, CARTOON, LANGS, peerReview, STEPS } from './agents.js';
import { canSearch, explain, forAgent, keyOf } from './ai.js';
import { styleNamed } from './finish.js';
import { modelsIn } from './models.js';
import { factText, fixNote, inspect, withReview } from './quality.js';
import { KINDS } from './studio.js';
import { STYLES } from './styles.js';

const FIXES = ['script', 'cover', 'pack']; // one more call each; the others go to the user as they are
/** Which outputs get an AI review. Smart: the script always, the captions when the brain isn't a small free tier. */
const wantsReview = (cfg, kind) => Boolean(keyOf(cfg)) && (cfg.reviews === 'full' || (cfg.reviews !== 'rules' && (kind === 'script' || (kind === 'pack' && canSearch(cfg)))));

const spoken = (scenes) => scenes.map((s, i) => `${i + 1}. ${s.narration}`).join('\n');
/** The part of the work a version keeps. No video or sound files, so it stays small. */
export function snapshot(kind, task, project) {
  const bare = (s) => ({ narration: s.narration, caption: s.caption, query: s.query, seconds: s.seconds, ...(s.pop && { pop: s.pop }), ...(s.by && { by: s.by }), ...(s.check && { check: { status: s.check.status, why: s.check.why } }) });
  if (kind === 'research' || kind === 'check') return task?.facts || project?.facts || null;
  if (kind === 'script') { const p = task && !task.built ? task.draft : project; return p?.scenes?.length ? { title: p.title, ...(p.lang && { lang: p.lang }), scenes: p.scenes.map(bare) } : null; }
  if (kind === 'sound') { const sound = task && !task.built ? task.sound : project?.sound && { ...project.sound, volume: project.musicVolume }; return sound || null; }
  if (kind === 'style') { const style = task && !task.built ? task.style : project?.style; return style ? { style } : null; }
  if (!project) return null;
  if (kind === 'video') return { scenes: project.scenes.map((s) => ({ shot: s.shot || null, media: s.media?.title || '' })) };
  if (kind === 'cover') return project.covers?.length ? { covers: [...project.covers], cover: project.cover || null } : null;
  if (kind === 'edit') return project.scenes.some((s) => s.fx || s.cut) ? { edits: project.scenes.map((s) => ({ fx: s.fx || 'none', ...(s.px && { px: s.px }), ...(s.cut && { cut: s.cut }) })) } : null;
  if (kind === 'facts') return project.proof || null;
  if (kind === 'report') return project.report || null;
  if (kind !== 'pack' || !project.pack) return null;
  const { at, ...pack } = project.pack; return pack; // the posting time is not part of the text
}
function material(kind, task, project) {
  const facts = task.facts || project?.facts;
  switch (kind) {
    case 'research': return { check: { facts, topic: task.topic }, output: factText(facts), brief: `Topic: ${task.topic}` };
    case 'check': return { check: { facts } };
    case 'script': return { check: { draft: task.draft, facts, topic: task.topic, story: task.story, own: Boolean(task.own) }, look: task.story ? 'story' : 'script', output: `${task.draft.title}\n${spoken(task.draft.scenes)}`, brief: `Topic: ${task.topic}${task.story ? `\n\nIt has to be a story with a hero, not an explainer. ${facts?.skip ? 'It is made up, so the research does not have to back it, and nothing in it is unsupported.' : 'It is a true story.'}` : ''}\n\nResearch:\n${facts ? factText(facts) : 'none'}` };
    case 'sound': return { check: { sound: task.built ? project.sound : task.sound, scenes: (task.built ? project : task.draft).scenes } };
    case 'edit': return { check: { project } };
    case 'facts': return { check: { proof: project.proof } };
    case 'report': return { check: { report: project.report } };
    case 'style': return { check: { style: task.style, asked: task.format === '2d' ? styleNamed(task.wish || '') : '', valid: task.format === '2d' ? CARTOON.includes(task.style) : STYLES.some(([id]) => id === task.style) }, output: `Style: ${task.style}`, brief: `The user asked: ${task.wish}\n\nScript:\n${spoken(task.draft.scenes)}` };
    case 'video': return { check: { project, vehicles: project.format === '2d' ? modelsIn(`${project.wish || ''}; ${project.title}`) : [] }, output: project.scenes.map((s, i) => `${i + 1}. ${s.narration} -> ${s.shot ? `${s.shot.set}, ${s.shot.sky}, ${s.shot.cast.map((c) => `${c.who} ${c.act}`).join(' and ')}, camera ${s.shot.camera}` : s.media?.title || 'no visual'}`).join('\n'), brief: `Title: ${project.title}` };
    case 'cover': return { check: { covers: project.covers, project, facts }, output: project.covers.map((c) => `Scene ${c.scene + 1}: “${c.headline}”`).join('\n'), brief: `Title: ${project.title}\n\nScript:\n${spoken(project.scenes)}` };
    default: return { check: { pack: project.pack, project, facts }, output: JSON.stringify(project.pack), brief: `Title: ${project.title}\n\nScript:\n${spoken(project.scenes)}` };
  }
}

/** Runs any piece of work under a task record: real start, end, failure and duration. */
export async function track(studio, t, signal, fn) {
  studio.start(t);
  try { const out = await fn(t); studio.end(t, 'done'); return out; } catch (e) {
    studio.end(t, signal?.aborted ? 'stopped' : 'failed', { error: signal?.aborted ? 'You stopped it.' : String(await explain(e)).slice(0, 300) });
    throw e;
  }
}
const REUSE = ['queued', 'revision', 'approval', 'stopped', 'failed'];
/** The record for this step: the one already open, or a new one. */
export function taskFor(studio, task, kind) {
  task.job ||= studio.id('job');
  const old = studio.last(task.job, kind);
  return old && REUSE.includes(old.status) ? old : studio.add(kind, { job: task.job, title: task.topic });
}
/** Sachi plans the whole video first, so every step has an ID, an owner and a deadline from the start. */
export function plan(studio, task) { task.job ||= studio.id('job'); let after = ''; for (const kind of [...Object.keys(STEPS), ...(task.shops ? ['tiktok', 'shopee'] : [])]) { const t = studio.last(task.job, kind) || studio.add(kind, { job: task.job, title: task.topic, after }); if (STEPS[kind]) after = t.id; } }

/** Does task.step, from the assignment to the saved version. Returns the task record. */
export async function perform(cfg, studio, task, project, say, onProject) {
  const kind = task.step; const t = taskFor(studio, task, kind);
  const asked = task.note; // the user already said what to change
  const own = kind === 'script' && Boolean(task.own); // the user's own words are not sent back
  let p = project; const got = (x) => { p = x; onProject(x); };
  await track(studio, t, cfg.signal, async () => {
    let fell = ''; t.note = '';
    const mine = { ...forAgent(cfg, t.agent), record: studio, kinds: KINDS, lang: ['script', 'cover', 'facts', 'pack'].includes(kind) ? (kind === 'script' ? task.lang : p?.lang) : '', fell: (why) => { fell = why; } };
    const run = (more) => STEPS[kind].run({ ...mine, ...more }, task, p, say, got);
    await run(); cfg.signal?.throwIfAborted();
    if (asked && kind === 'script' && !keyOf(cfg)) { t.note = 'No brain is connected, so I could not follow your note.'; say(t.agent, `${t.note} Connect one, or edit the lines yourself in the Video tab.`, 'done'); }
    if (fell) t.note = `Made with the free method: ${fell}`;
    let q = await judge(cfg, kind, task, p, t, studio, say, !asked && !fell && !own);
    if (!q.pass && !asked && !fell && !own && keyOf(cfg) && FIXES.includes(kind) && (kind !== 'cover' || canSearch(cfg))) {
      const from = q.reviewer || 'sachi';
      const note = fixNote(q); const first = snapshot(kind, task, p);
      studio.keep(kind, { job: task.job, by: t.agent, note: `Sent back: ${note}`, data: first, quality: q });
      say(from, `${AGENTS[t.agent].name}, please fix this: ${note}`, 'done');
      t.revisions += 1; task.note = note; task.from = AGENTS[from].name;
      try {
        await run({ strict: true }); cfg.signal?.throwIfAborted();
        q = { ...await judge(cfg, kind, task, p, t, studio, say, cfg.reviews === 'full'), fixed: note, sentBy: from };
      } catch (e) {
        if (cfg.signal?.aborted) throw e;
        t.note = `The fix didn't work, so the first draft stays: ${await explain(e)}`; say(t.agent, t.note, 'done');
      } finally { task.note = ''; task.from = ''; }
    }
    if (kind === 'script' && q.pass) say('sachi', 'The script is approved. Bruno, it is yours.', 'done');
    if (kind === 'edit' || (kind === 'facts' && p.proof.fixed)) studio.keep('script', { job: task.job, by: t.agent, note: kind === 'edit' ? 'Timing and captions from the edit.' : 'Corrected after the fact check.', data: snapshot('script', null, p) });
    const v = studio.keep(kind, { job: task.job, by: t.agent, note: asked ? `You asked: ${asked}` : q.fixed ? `Fixed: ${q.fixed}` : '', data: snapshot(kind, task, p), quality: q });
    Object.assign(t, { output: v.id, score: q.score });
  });
  return t;
}

/** The checks on the phone, then a teammate's opinion when it is worth a call. A review that fails never blocks the work. */
async function judge(cfg, kind, task, project, t, studio, say, review) {
  const author = t.agent;
  const m = material(kind, task, project); const lang = LANGS[kind === 'script' ? task.draft.lang : project?.lang]; if (lang && ['script', 'cover', 'pack'].includes(kind)) m.brief += `\n\nThe user chose this language: ${lang.name}. Reject the work if it is in another one.`; let q = inspect(kind, m.check);
  if (!review || !wantsReview(cfg, kind)) return q;
  const who = studio.reviewer(kind, author, t); if (!who) return q;
  say(who, `Reviewing ${AGENTS[author].name}'s work…`, 'work'); studio.reviewing(t, who);
  try {
    const r = await peerReview(forAgent(cfg, who), kind, m, author, who); q = withReview(q, r, who); (t.reviewers ||= []).push(who);
    if (kind === 'script' && !task.facts?.skip) for (const n of Array.isArray(r.unsupported) ? r.unsupported : []) { const s = task.draft.scenes[n - 1]; if (s && (!s.check || s.check.status === 'ok')) s.check = { status: 'unverified', why: `${AGENTS[who].name} couldn't find this in the research.`, line: s.narration }; }
    say(who, `I checked ${AGENTS[author].name}'s work: ${q.score}/100.`, 'done');
  } catch (e) {
    if (cfg.signal?.aborted) throw e;
    q.skipped = `No teammate review: ${await explain(e)}`; say(who, `I couldn't review it, so only the app's own checks count. ${await explain(e)}`, 'done');
  } finally { studio.reviewing(t, ''); }
  return q;
}
