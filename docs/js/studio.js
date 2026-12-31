// The production record: every task, every saved version, what the user taught the team, and how each agent is doing.
// Everything here comes from work that really happened. Kept on the phone (IndexedDB), never sent anywhere except the guidance the brain needs.
export const KINDS = {
  research: { label: 'Research', skill: { nofie: 10, cooper: 5 }, review: ['cloud', 'sachi'], minutes: 5 },
  check: { label: 'Source check', skill: { cooper: 10, sachi: 5 }, minutes: 3 },
  script: { label: 'Script', skill: { cloud: 10, tofu: 5 }, review: ['cooper', 'nofie', 'sachi'], minutes: 5 },
  sound: { label: 'Voice, music and effects', skill: { bitong: 10 }, minutes: 3 },
  style: { label: 'Animation style', skill: { bruno: 10, oreo: 6 }, review: ['cloud', 'oreo', 'bruno'], minutes: 3 },
  video: { label: 'Storyboard and visuals', skill: { bruno: 10 }, review: ['cloud', 'oreo'], minutes: 10 },
  cover: { label: 'Thumbnail', skill: { oreo: 10, bruno: 6 }, review: ['tofu', 'cloud'], minutes: 5 },
  edit: { label: 'Edit', skill: { casper: 10 }, minutes: 3 },
  facts: { label: 'Fact check', skill: { cooper: 10, sachi: 5 }, minutes: 5 },
  pack: { label: 'Captions and hashtags', skill: { tofu: 10, cloud: 6 }, review: ['cooper', 'nofie', 'oreo'], minutes: 5 },
  report: { label: 'Report', skill: { fluppy: 10 }, minutes: 3 },
  tiktok: { label: 'TikTok Shop product', skill: { mijo: 10 }, minutes: 5 },
  shopee: { label: 'Shopee product and link', skill: { bob: 10 }, minutes: 5 },
  media: { label: 'Media', skill: { bruno: 10 }, minutes: 10 },
  voice: { label: 'Narrator voice', skill: { bitong: 10 }, minutes: 10 },
  export: { label: 'Export', skill: { casper: 10 }, minutes: 15 },
};
export const STATUS = { queued: 'Queued', working: 'Working', approval: 'Needs approval', approved: 'Approved', done: 'Done', revision: 'Revising', rejected: 'Rejected', failed: 'Failed', stopped: 'Stopped', cancelled: 'Cancelled' };
/** The columns of the task manager. Each one is worked out from the record, never set by hand. */
export const STAGES = { pending: 'Pending', assigned: 'Assigned', progress: 'In progress', review: 'Under review', approval: 'Waiting for approval', done: 'Completed', failed: 'Failed', closed: 'Stopped' };
const OPEN = ['queued', 'working', 'approval', 'revision'];
const FINISHED = ['approved', 'done'];
export const TYPES = { rule: 'Approved instruction', brand: 'Brand guideline', feedback: 'Your feedback', project: 'Past project' };
const MAX = { tasks: 300, know: 200, perKind: 15, jobs: 12 };
const blank = () => ({ seq: {}, tasks: [], versions: [], know: [] });
const PREFIX = { task: 'T', version: 'V', know: 'K', job: 'P' };

export class Studio {
  constructor({ save = () => {}, onChange = () => {}, now = () => Date.now(), ready = true } = {}) { Object.assign(this, blank(), { store: save, onChange, now, ready }); }

  /** Reads the saved record. Work that was running when the app closed did not finish, so it says so. */
  load(data) {
    if (data && Array.isArray(data.tasks)) for (const k of Object.keys(blank())) if (data[k]) this[k] = data[k];
    for (const t of this.tasks) if (t.status === 'working') { t.status = 'stopped'; t.reviewing = ''; t.error = 'The app closed before this finished.'; }
    this.ready = true; this.onChange();
  }
  save() {
    if (this.tasks.length > MAX.tasks) this.tasks = this.tasks.slice(-MAX.tasks);
    const feedback = this.know.filter((k) => k.type === 'feedback' || k.type === 'project');
    if (feedback.length > MAX.know) { const old = new Set(feedback.slice(0, feedback.length - MAX.know)); this.know = this.know.filter((k) => !old.has(k)); }
    if (this.ready) this.store({ seq: this.seq, tasks: this.tasks, versions: this.versions, know: this.know }); // not before the old record is read
    this.onChange();
  }
  id(kind) { this.seq[kind] = (this.seq[kind] || 0) + 1; return `${PREFIX[kind]}-${String(this.seq[kind]).padStart(4, '0')}`; }

  /* ---------- Tasks and who gets them ---------- */
  open(agent, except) { return this.tasks.filter((t) => t.agent === agent && t !== except && OPEN.includes(t.status) && !(except?.job && t.job === except.job && t.status === 'queued')); }
  /** Failures in a row, newest first. */
  streak(agent, kind) { let n = 0; for (const t of [...this.tasks].reverse()) { if (t.agent !== agent || t.kind !== kind || OPEN.includes(t.status)) continue; if (t.status !== 'failed') break; n += 1; } return n; }

  /** Sachi's choice: skill first, then who is free. The reason is kept with the task. */
  assign(kind, task = null) {
    const list = Object.entries(KINDS[kind].skill).map(([agent, skill]) => {
      const load = this.open(agent, task).length; const failed = this.streak(agent, kind);
      return { agent, skill, load, failed, score: skill - load * 1.5 - failed * 2 };
    }).sort((a, b) => b.score - a.score);
    const [best] = list; const main = Object.entries(KINDS[kind].skill).sort((a, b) => b[1] - a[1])[0][0];
    const why = [best.agent === main ? 'Best skills for this' : 'Covering for a teammate who is busy or had trouble', `${best.load} other open task${best.load === 1 ? '' : 's'}`, list.length > 1 ? `${list.length} agents can do this` : 'the only agent with this skill'].join(', ');
    return { agent: best.agent, why };
  }
  /** Who checks it: never the author, and the least busy of those who can. */
  reviewer(kind, author, task) {
    const list = (KINDS[kind].review || []).filter((a) => a !== author);
    return list.map((a, i) => ({ a, n: this.open(a, task).length * 2 + i })).sort((x, y) => x.n - y.n)[0]?.a || '';
  }
  add(kind, { job = '', title = '', agent, why, after = '' } = {}) {
    const pick = agent ? { agent, why: why || 'You asked this agent directly' } : this.assign(kind);
    const at = this.now();
    const t = { id: this.id('task'), job, kind, title, ...pick, status: 'queued', deadline: at + KINDS[kind].minutes * 60000, created: at, started: 0, ended: 0, ms: 0, revisions: 0, output: '', score: null, error: '', note: '', after };
    this.tasks.push(t); this.save(); return t;
  }
  /** The newest task of a kind in one video. */
  last(job, kind) { return this.tasks.findLast((t) => t.job === job && t.kind === kind); }
  get(id) { return this.tasks.find((t) => t.id === id); }
  start(t) {
    if (t.status === 'queued' && !t.pinned) { Object.assign(t, t.why.startsWith('You asked') ? {} : this.assign(t.kind, t)); t.deadline = this.now() + KINDS[t.kind].minutes * 60000; }
    if (['stopped', 'failed', 'cancelled', 'rejected'].includes(t.status)) t.deadline = Math.max(t.deadline, this.now() + KINDS[t.kind].minutes * 60000);
    Object.assign(t, { status: 'working', started: this.now(), ended: 0, error: '' }); this.save(); return t;
  }
  end(t, status, more = {}) { const at = this.now(); if (t.started && !t.ended) t.ms += at - t.started; Object.assign(t, { status, ended: at }, more); this.save(); return t; }
  /** Where a task stands: it waits for the one before it, then for its owner, and so on. */
  stage(t) {
    if (t.status === 'working') return t.reviewing ? 'review' : 'progress';
    if (t.status === 'queued') return OPEN.includes(this.get(t.after)?.status) ? 'pending' : 'assigned';
    return { approval: 'approval', revision: 'assigned', approved: 'done', done: 'done', failed: 'failed' }[t.status] || 'closed';
  }
  reviewing(t, who) { t.reviewing = who; this.save(); }
  /** The user gives a task to another agent who has the skill. It stays with them. */
  reassign(t, agent) { if (t.status === 'working' || !KINDS[t.kind].skill[agent]) return false; Object.assign(t, { agent, why: 'You asked this agent to take it' }); this.save(); return true; }
  /** How far a video is: { done, all, now }. Cancelled steps don't count. */
  progress(job) { const list = this.tasks.filter((t) => t.job === job && t.status !== 'cancelled'); return { done: list.filter((t) => FINISHED.includes(t.status)).length, all: list.length, now: list.find((t) => t.status === 'working') || list.find((t) => OPEN.includes(t.status) || t.status === 'failed' || t.status === 'stopped') }; }
  set(t, status) { if (t) { t.status = status; this.save(); } }
  due(t, at) { if (at) Object.assign(t, { deadline: at, pinned: true }); this.save(); }
  late(t) { return t.ended && t.status !== 'revision' ? t.ended > t.deadline : OPEN.includes(t.status) && this.now() > t.deadline; }
  /** The rest of a dropped video will not be made. */
  drop(job, except) { for (const t of this.tasks) if (t.job === job && t !== except && ['queued', 'approval', 'revision'].includes(t.status)) t.status = 'cancelled'; this.save(); }

  /* ---------- Versions ---------- */
  keep(kind, { job, by, note = '', data, quality = null }) {
    const mine = this.versions.filter((v) => v.job === job && v.kind === kind);
    const last = mine.at(-1);
    if (last && JSON.stringify(last.data) === JSON.stringify(data)) { if (quality) last.quality = quality; this.save(); return last; }
    const v = { id: this.id('version'), job, kind, n: (last?.n || 0) + 1, at: this.now(), by, note: note.slice(0, 300), data: structuredClone(data), quality };
    this.versions.push(v);
    if (mine.length >= MAX.perKind) this.versions.splice(this.versions.indexOf(mine[0]), 1);
    const jobs = [...new Set(this.versions.map((x) => x.job))]; if (jobs.length > MAX.jobs) this.versions = this.versions.filter((x) => x.job !== jobs[0]);
    this.save(); return v;
  }
  history(job, kind) { return this.versions.filter((v) => v.job === job && (!kind || v.kind === kind)).reverse(); }
  version(id) { return this.versions.find((v) => v.id === id); }

  /* ---------- Knowledge ---------- */
  learn(type, text, more = {}) {
    text = String(text).trim().slice(0, 500); if (!text) return null;
    const same = this.know.find((k) => k.type === type && k.text === text && k.agent === (more.agent || 'all')); if (same) { Object.assign(same, { at: this.now() }); this.save(); return same; }
    const k = { id: this.id('know'), type, text, agent: 'all', at: this.now(), ...more }; this.know.push(k); this.save(); return k;
  }
  forget(id) { this.know = this.know.filter((k) => k.id !== id); this.save(); }
  /** Feedback becomes a standing instruction only when the user says so. */
  promote(id) { const k = this.know.find((x) => x.id === id); if (k) { k.type = 'rule'; k.at = this.now(); this.save(); } }
  /** What the user decided about an output, in their own words when they gave any. */
  verdict(t, verdict, note = '', about = '') {
    const text = note.trim() || (verdict === 'approved' ? `Approved ${about}` : verdict === 'rejected' ? `Rejected ${about}` : '');
    if (text) this.learn('feedback', text, { agent: t.agent, verdict, kind: t.kind, task: t.id, ...(!note.trim() && { plain: true }) });
  }
  /** Added to an agent's prompt: rules first, then what the user asked for lately. Short, to save tokens. */
  guide(agent) {
    const mine = this.know.filter((k) => k.agent === 'all' || k.agent === agent);
    const rules = mine.filter((k) => k.type === 'rule' || k.type === 'brand').slice(-12).map((k) => `- ${k.text}`);
    const said = mine.filter((k) => k.type === 'feedback' && !k.plain && k.verdict !== 'approved').slice(-5).map((k) => `- ${k.verdict === 'rejected' ? 'Rejected: ' : 'Asked for a change: '}${k.text}`);
    const liked = mine.filter((k) => k.type === 'feedback' && !k.plain && k.verdict === 'approved').slice(-2).map((k) => `- ${k.text}`);
    const out = [rules.length && `Approved instructions and brand guidelines from the user. Follow them:\n${rules.join('\n')}`, (said.length || liked.length) && `The user's feedback on earlier work. Use it as guidance where it fits this task:\n${[...said, ...liked].join('\n')}`].filter(Boolean).join('\n');
    return out ? `\n${out.slice(0, 2400)}\n` : '';
  }

  /* ---------- Performance, counted from the tasks above ---------- */
  stats(agent) {
    const mine = this.tasks.filter((t) => t.agent === agent);
    const done = mine.filter((t) => FINISHED.includes(t.status)); const timed = mine.filter((t) => t.ms > 0 && [...FINISHED, 'approval'].includes(t.status)); const scored = mine.filter((t) => t.score !== null);
    const avg = (l, f) => (l.length ? Math.round(l.reduce((n, x) => n + f(x), 0) / l.length) : null);
    return { done: done.length, failed: mine.filter((t) => t.status === 'failed').length, rejected: mine.filter((t) => t.status === 'rejected').length, open: mine.filter((t) => OPEN.includes(t.status)).length, revisions: mine.reduce((n, t) => n + t.revisions, 0), score: avg(scored, (t) => t.score), ms: avg(timed, (t) => t.ms), late: mine.filter((t) => t.ended && this.late(t)).length, reviews: this.tasks.reduce((n, t) => n + (t.reviewers || []).filter((a) => a === agent).length, 0) };
  }
}
