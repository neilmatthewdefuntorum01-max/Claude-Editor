// The production board: approvals, tasks, team numbers, knowledge and versions. It only shows what is in the record.
import { AGENTS } from './agents.js';
import { CRITERIA, PASS } from './quality.js';
import { CUTS, FX } from './cuts.js';
import { PX } from './fx.js';
import { reportText } from './report.js';
import { soundText } from './sound.js';
import { logLine, readLog, readUsage } from './log.js';
import { FOLDERS } from './files.js';
import { KINDS, STAGES, STATUS, TYPES } from './studio.js';
import { tubeTips } from './tube.js';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const when = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const long = (ms) => (ms < 1000 ? 'under 1 s' : ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`);
const local = (t) => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const TONE = { approval: 'yellow', revision: 'yellow', working: 'yellow', approved: 'green', done: 'green', failed: 'red', rejected: 'red' };
const FACT = { verified: ['Source found', 'green'], uncertain: ['Uncertain', 'yellow'], unverified: ['Not verified', 'red'] };
const flag = (text, tone = '') => el('span', { className: `flag ${tone}`, textContent: text });
const TABS = [['home', 'Overview'], ['approve', 'Approvals'], ['tasks', 'Tasks'], ['team', 'Team'], ['know', 'Knowledge'], ['past', 'Versions']];

/** Scores with the reason and who checked. Folded, so a question stays short on a phone. */
export function qualityBox(q) {
  if (!q) return '';
  const who = q.reviewer ? `the app and ${AGENTS[q.reviewer].name}` : 'the app';
  return el('details', { className: 'quality' },
    el('summary', {}, el('span', { textContent: `Quality ${q.score ?? '–'}/100` }), flag(q.pass ? 'Passed' : 'Needs a look', q.pass ? 'green' : 'red')),
    el('p', { className: 'hint', textContent: `Checked by ${who}. ${PASS} or more passes.` }),
    ...Object.entries(CRITERIA).map(([k, label]) => el('div', { className: 'score' }, el('span', { textContent: label }), el('meter', { min: 0, max: 100, value: q.scores[k] ?? 0, ariaLabel: `${label}: ${q.scores[k] ?? 'not measured'}` }), el('b', { textContent: q.scores[k] ?? '–' }))),
    q.note && el('p', { textContent: `${q.reviewer ? AGENTS[q.reviewer].name : 'Sachi'}: ${q.note}` }),
    q.fixed && el('p', { textContent: `Fixed after ${AGENTS[q.sentBy]?.name || 'Sachi'}'s review: ${q.fixed}` }),
    q.issues?.length ? el('ul', {}, ...q.issues.map((i) => el('li', { textContent: i.text }))) : '',
    q.skipped && el('p', { textContent: q.skipped }));
}
/** Nofie's facts, each with its source or a clear warning. */
export function factBox(facts) {
  const claims = facts.claims || []; if (!claims.length) return '';
  const count = (s) => claims.filter((c) => c.status === s).length;
  return el('details', { className: 'quality facts' }, el('summary', {}, el('span', { textContent: `Facts: ${claims.length}` }), count('verified') < claims.length ? flag(`${claims.length - count('verified')} to check`, 'yellow') : flag('All have a source', 'green')),
    ...claims.map((c) => el('div', { className: 'fact' }, el('p', { textContent: c.text }), flag(...FACT[c.status]), c.url && el('a', { href: c.url, target: '_blank', rel: 'noopener', textContent: 'Open source' }), c.why && el('small', { textContent: c.why }))));
}
/** What a saved version holds, as text. */
export function versionText(kind, d) {
  if (!d) return '';
  if (kind === 'research' || kind === 'check') return (d.claims?.length ? d.claims.map((c) => `${c.text}${c.status === 'verified' ? '' : ` [${FACT[c.status][0]}]`}`) : [d.text]).join('\n');
  if (kind === 'script') return `${d.title}\n${d.scenes.map((s, i) => `${i + 1}. ${s.narration} (${s.seconds}s)`).join('\n')}`;
  if (kind === 'style') return `Style: ${d.style}`;
  if (kind === 'video') return d.scenes.map((s, i) => `${i + 1}. ${s.shot ? `${s.shot.set}, ${s.shot.sky}, ${s.shot.cast.map((c) => `${c.who} ${c.act}`).join(' and ')}` : s.media || 'no visual'}`).join('\n');
  if (kind === 'sound') return soundText(d);
  if (kind === 'edit') return d.edits.map((e, i) => `${i + 1}. ${FX[e.fx]}${e.px ? `, pixel ${PX[e.px].name.toLowerCase()}` : ''}${e.cut ? `, ${CUTS[e.cut].toLowerCase()}` : ''}`).join('\n');
  if (kind === 'facts') return d.researched ? d.lines.map((l, i) => `${i + 1}. ${l.status === 'ok' ? 'Matches the research' : l.why}`).join('\n') : d.why || 'This video has no research to check against.';
  if (kind === 'report') return reportText(d);
  if (kind === 'cover') return d.covers.map((c) => `Scene ${c.scene + 1}: ${c.headline}${d.cover?.headline === c.headline && d.cover.scene === c.scene ? ' (chosen)' : ''}`).join('\n');
  return `${d.titles.join('\n')}\n\n${d.description}\n${d.hashtags.join(' ')}\n\nTip: ${d.tip}`;
}

export class Board {
  /** cards(): what waits for the user; project(): the open video's job; restore(version), copy(text): actions. */
  constructor(host, studio, { cards, project, restore, copy, busy, crew, office }) {
    Object.assign(this, { host, studio, cards, project, restore, copy, busy, crew, office, tab: 'home', job: '', shown: 20, stage: '' });
    const seg = el('div', { className: 'seg board-tabs', role: 'group', ariaLabel: 'Board sections' }, ...TABS.map(([id, label]) => { const b = el('button', { type: 'button', textContent: label, onclick: () => this.go(id) }); b.dataset.tab = id; return b; }));
    this.body = el('div', { className: 'board-body' }); host.append(seg, this.body);
  }
  go(tab, open = '') { this.tab = tab; this.picked = true; this.openId = open; this.render(); if (open) this.body.querySelector(`[data-id="${open}"]`)?.scrollIntoView({ block: 'start' }); else this.host.scrollTop = 0; }
  clear() { this.body.replaceChildren(); }

  render() {
    if (this.host.hidden) return;
    if (!this.picked) { const c = this.cards(); this.tab = c.waiting.length || c.review.length ? 'approve' : 'home'; }
    const typed = new Map([...this.body.querySelectorAll('[data-key]')].map((t) => [t.dataset.key, t.value]));
    const active = this.body.contains(document.activeElement) ? document.activeElement.dataset.key : ''; const top = this.host.scrollTop;
    const open = new Set([...this.body.querySelectorAll('details[open][data-id]')].map((d) => d.dataset.id)); if (this.openId) { open.add(this.openId); this.openId = ''; }
    for (const b of this.host.querySelectorAll('.board-tabs button')) b.setAttribute('aria-pressed', b.dataset.tab === this.tab);
    this.body.replaceChildren(...this[this.tab]().filter(Boolean));
    for (const t of this.body.querySelectorAll('[data-key]')) { if (typed.has(t.dataset.key)) t.value = typed.get(t.dataset.key); if (active && t.dataset.key === active) t.focus({ preventScroll: true }); }
    for (const d of this.body.querySelectorAll('details[data-id]')) d.open = open.has(d.dataset.id);
    if (this.busy()) this.body.querySelectorAll('.acts button').forEach((b) => { b.disabled = true; });
    this.host.scrollTop = top; this.office.shown?.();
  }

  approve() {
    const { waiting, review } = this.cards();
    return [
      this.busy() && el('p', { className: 'hint', textContent: 'The team is working. The buttons come back when they finish.' }),
      waiting.length ? el('h3', { textContent: 'Waiting for you' }) : el('p', { className: 'hint', textContent: 'Nothing is waiting for you.' }), ...waiting,
      review.length && el('h3', { textContent: 'Finished, not approved yet' }), ...review,
    ];
  }

  tasks() {
    const all = [...this.studio.tasks].reverse(); if (!all.length) return [el('p', { className: 'hint', textContent: 'No tasks yet. Give Sachi a topic and every step appears here.' })];
    const count = (s) => all.filter((t) => this.studio.stage(t) === s).length; const chip = (id, label, n) => el('button', { type: 'button', textContent: `${label} ${n}`, ariaPressed: String(this.stage === id), onclick: () => { this.stage = id; this.shown = 20; this.render(); } });
    const mine = this.stage ? all.filter((t) => this.studio.stage(t) === this.stage) : all;
    return [el('div', { className: 'stages', role: 'group', ariaLabel: 'Show tasks' }, chip('', 'All', all.length), ...Object.entries(STAGES).map(([id, label]) => chip(id, label, count(id)))), !mine.length && el('p', { className: 'hint', textContent: 'No task is here right now.' }), ...this.columns(mine.slice(0, this.shown), (t) => {
      const stage = this.studio.stage(t); const before = this.studio.get(t.after); const others = Object.keys(KINDS[t.kind].skill);
      const late = this.studio.late(t); const openTask = ['queued', 'working', 'approval', 'revision'].includes(t.status);
      const box = el('details', { className: 'job' }, el('summary', {}, el('span', {}, el('b', { textContent: KINDS[t.kind].label }), el('small', { textContent: `${t.id} · ${AGENTS[t.agent].name} · ${t.title}` })), flag(stage === 'closed' ? STATUS[t.status] : STAGES[stage], TONE[t.status])),
        this.facts([['Assigned to', `${AGENTS[t.agent].name}. ${t.why}.`], ['Deadline', `${when(t.deadline)}${late ? ' (late)' : ''}`], ['Work time', t.ms ? long(t.ms) : t.status === 'working' ? 'Working now' : 'Not started'], ['Revisions', t.revisions], ['Quality', t.score === null ? 'Not checked' : `${t.score}/100`], t.started && ['Started', when(t.started)], t.ended && !openTask && ['Finished', when(t.ended)], before && ['Comes after', `${KINDS[before.kind].label} (${before.id}, ${STAGES[this.studio.stage(before)].toLowerCase()})`], t.reviewing && ['Reviewed by', AGENTS[t.reviewing].name], t.error && ['Problem', t.error], t.note && ['Note', t.note]]),
        openTask && el('label', {}, 'Change the deadline', el('input', { type: 'datetime-local', value: local(t.deadline), onchange: (e) => { const at = new Date(e.target.value).getTime(); if (at) this.studio.due(t, at); } })),
        others.length > 1 && ['queued', 'failed', 'stopped'].includes(t.status) && el('label', {}, 'Give it to', el('select', { onchange: (e) => this.studio.reassign(t, e.target.value) }, ...others.map((id) => el('option', { value: id, textContent: AGENTS[id].name, selected: id === t.agent })))),
        t.output && this.studio.version(t.output) && el('button', { type: 'button', className: 'btn alt', textContent: `Open output ${t.output}`, onclick: () => { this.job = t.job; this.go('past', t.output); } }));
      box.dataset.id = t.id; return box;
    }), mine.length > this.shown && el('button', { type: 'button', className: 'btn alt wide', textContent: 'Show more', onclick: () => { this.shown += 30; this.render(); } })];
  }
  /** On a PC the tasks stand in columns, one for each stage. */
  columns(list, card) {
    if (this.stage || !this.office.wide?.()) return list.map(card);
    return [el('div', { className: 'kanban' }, ...Object.entries(STAGES).map(([id, label]) => { const own = list.filter((t) => this.studio.stage(t) === id).reverse(); return el('section', { ariaLabel: label }, el('h3', {}, label, flag(String(own.length))), ...own.map(card)); }))];
  }
  facts(rows) { return el('dl', { className: 'pairs' }, ...rows.filter(Boolean).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: String(v) })])); }

  team() {
    return [el('p', { className: 'hint', textContent: 'Counted from the real tasks on this device. A dash means there is no data yet.' }), ...this.crew().map((id) => {
      const a = AGENTS[id]; const s = this.studio.stats(id); const n = (v) => v ?? '–';
      return el('section', { className: 'mate' }, el('h3', { textContent: a.name }), el('small', { textContent: a.role }), el('div', { className: 'stats' }, ...(id === 'sachi' ? [['Tasks assigned', this.studio.tasks.filter((t) => !t.why.startsWith('You asked')).length], ['Videos finished', this.studio.know.filter((k) => k.type === 'project').length], ['Reviews given', s.reviews]] : [['Completed', s.done], ['Failed', s.failed], ['Revisions', s.revisions], ['Quality', n(s.score)], ['Average time', s.ms === null ? '–' : long(s.ms)], ['Open now', s.open], ['Late', s.late], ['Rejected', s.rejected], ['Reviews given', s.reviews]]).map(([k, v]) => el('div', {}, el('b', { textContent: v }), el('span', { textContent: k })))), ...this.extras(id));
    }), !this.office.affiliate() && el('section', { className: 'mate' }, el('h3', { textContent: 'Mijo and Bob' }), el('small', { textContent: 'TikTok Shop and Shopee. They join the plan of every new video when Affiliate Mode is on.' }), el('button', { type: 'button', className: 'btn alt', textContent: 'Turn on Affiliate Mode', onclick: () => { this.office.setAffiliate(true); this.render(); } }))];
  }
  /** What a worker is doing now, what they used, and the model they think with. */
  extras(id) {
    const now = this.studio.tasks.findLast((t) => t.agent === id && t.status === 'working'); const u = readUsage()[id]; const models = this.office.models(id);
    const pick = models && el('select', { onchange: (e) => this.office.setModel(id, e.target.value) }, el('option', { value: '', textContent: 'Same as the team' }), ...models.list); if (pick) pick.value = models.now;
    return [el('p', { className: 'hint', textContent: `${now ? `Working on: ${KINDS[now.kind].label}` : 'Free right now'}. ${u ? `${u.calls} AI call${u.calls === 1 ? '' : 's'}, ${u.tokens.toLocaleString('en-US')} tokens${u.usd ? `, about $${u.usd.toFixed(3)}` : ''}.` : 'No AI calls yet.'}` }), pick && el('label', {}, 'Model', pick)].filter(Boolean);
  }

  /* ---------- The owner's dashboard ---------- */
  back(title) { return el('div', { className: 'back-row' }, el('button', { type: 'button', className: 'btn alt', textContent: '‹ Overview', onclick: () => this.go('home') }), el('h3', { textContent: title })); }
  bar(job) { const { done, all, now } = this.studio.progress(job); return el('div', { className: 'far' }, el('progress', { max: all || 1, value: done, ariaLabel: 'Progress' }), el('small', { textContent: `${done} of ${all} steps${now ? ` · ${STAGES[this.studio.stage(now)]}: ${KINDS[now.kind].label}, ${AGENTS[now.agent].name}` : ''}` })); }
  home() {
    const { waiting, review } = this.cards(); const o = this.office; const n = waiting.length + review.length; const live = o.job(); const tasks = this.studio.tasks; const at = (s) => tasks.filter((t) => this.studio.stage(t) === s).length;
    const tile = (label, note, run, tone = '') => el('button', { type: 'button', className: `tile ${tone}`, onclick: run }, el('b', { textContent: label }), el('small', { textContent: note }));
    const calls = readLog(); const bad = calls.filter((e) => e.level === 'error').length;
    return [
      n ? el('button', { type: 'button', className: 'btn wide', textContent: `${n} waiting for your decision`, onclick: () => this.go('approve') }) : el('p', { className: 'hint', textContent: 'Nothing is waiting for you.' }),
      live && el('section', { className: 'mate' }, el('h3', { textContent: live.title }), el('small', { textContent: 'Active project' }), this.bar(live.id)),
      el('div', { className: 'tiles' },
        tile('Start new project', 'Give Sachi a topic', () => o.start(), 'main'),
        tile('Active projects', `${o.videos().length} on this device`, () => o.show('video')),
        tile('Employees', `${this.crew().length} at work, with their models`, () => this.go('team')),
        tile('Task manager', `${at('progress') + at('review')} running, ${at('failed')} failed`, () => this.go('tasks')),
        tile('Production history', `${this.studio.versions.length} saved versions`, () => this.go('past')),
        tile('File manager', 'Scripts, voices, pictures, exports', () => this.go('files')),
        tile('Publishing queue', o.queue(), () => o.show('publish')),
        tile('Analytics', 'Reports and YouTube numbers', () => this.go('stats')),
        tile('AI provider', o.brain(), () => o.provider()),
        tile('System logs', bad ? `${bad} failed call${bad === 1 ? '' : 's'}` : 'No errors', () => this.go('logs'), bad ? 'red' : ''),
        tile('Affiliate Mode', o.affiliate() ? 'On: Mijo and Bob are in the plan' : 'Off: tap to add Mijo and Bob', () => { o.setAffiliate(!o.affiliate()); this.render(); })),
    ];
  }

  files() {
    const videos = this.office.videos(); if (!videos.length) return [this.back('File manager'), el('p', { className: 'hint', textContent: 'No videos yet. The files of every video appear here in folders.' })];
    if (!videos.some((v) => v.shelf === this.shelf)) { this.shelf = videos[0].shelf; this.list = null; }
    const load = () => { const id = this.shelf; this.list = null; this.office.files(id).then((l) => { if (id === this.shelf) { this.list = l; if (this.tab === 'files') this.render(); } }); };
    if (!this.list && this.loading !== this.shelf) { this.loading = this.shelf; load(); }
    const pick = el('select', { ariaLabel: 'Video', onchange: () => { this.shelf = pick.value; this.loading = ''; this.list = null; this.render(); } }, ...videos.map((v) => el('option', { value: v.shelf, textContent: v.title, selected: v.shelf === this.shelf }))); const list = this.list || [];
    const size = (b) => (b.size < 1e6 ? `${Math.max(1, Math.round(b.size / 1000))} KB` : `${(b.size / 1e6).toFixed(1)} MB`);
    return [this.back('File manager'), el('label', {}, 'Video', pick), !this.list ? el('p', { className: 'hint', textContent: 'Reading the files…' }) : el('button', { type: 'button', className: 'btn wide', textContent: 'Save everything as one ZIP', onclick: () => this.office.saveAll(this.shelf, list) }), this.list && this.office.toFolder && el('button', { type: 'button', className: 'btn alt wide', textContent: 'Save to a folder on this PC', onclick: () => this.office.toFolder(this.shelf, list) }), this.list && this.office.toFolder && el('p', { className: 'hint', textContent: 'You choose the folder once. Each video gets its own, and saving again replaces the copies made before.' }),
      ...(this.list ? FOLDERS.map((name) => { const inside = list.filter((f) => f.folder === name); const box = el('details', { className: 'job' }, el('summary', {}, el('b', { textContent: name }), flag(String(inside.length))), ...(inside.length ? inside.map((f) => el('div', { className: 'file' }, el('span', {}, f.name, el('small', { textContent: size(f.blob) })), el('button', { type: 'button', className: 'btn alt', textContent: 'Save', ariaLabel: `Save ${f.name}`, onclick: () => this.office.save(f.blob, f.name) }))) : [el('p', { className: 'hint', textContent: name === 'Final exports' ? 'Export the video and it is kept here.' : 'Empty.' })])); box.dataset.id = name; return box; }) : [])];
  }

  stats() {
    const done = this.studio.tasks.filter((t) => ['done', 'approved'].includes(t.status)); const scored = this.studio.tasks.filter((t) => t.score !== null); const rep = this.office.report(); const tube = this.office.tube();
    const num = (rows) => el('div', { className: 'stats' }, ...rows.map(([k, v]) => el('div', {}, el('b', { textContent: v ?? '–' }), el('span', { textContent: k }))));
    return [this.back('Analytics'), el('section', { className: 'mate' }, el('h3', { textContent: 'Production' }), num([['Tasks done', done.length], ['Failed', this.studio.tasks.filter((t) => t.status === 'failed').length], ['Average quality', scored.length ? Math.round(scored.reduce((n, t) => n + t.score, 0) / scored.length) : null]])),
      rep && el('section', { className: 'mate' }, el('h3', { textContent: "Fluppy's report on the open video" }), el('p', { className: 'saved', textContent: rep })),
      el('section', { className: 'mate' }, el('h3', { textContent: 'YouTube' }), ...(tube ? [el('small', { textContent: `From YouTube, ${when(tube.at)}` }), num([['Videos', tube.videos.length], ['Views', tube.videos.reduce((n, v) => n + v.views, 0).toLocaleString('en-US')], ['Likes', tube.videos.reduce((n, v) => n + v.likes, 0).toLocaleString('en-US')]]),
        ...tube.videos.map((v) => el('div', { className: 'file' }, el('span', {}, v.title, el('small', { textContent: `${['views', 'likes', 'comments'].map((k) => (v[k] === null ? `${k} not shared` : `${v[k]} ${k}`)).join(' · ')} · ${v.kept === null ? 'watch time not shared' : `${Math.round(v.kept)}% watched`}` })))), el('ul', {}, ...tubeTips(tube.videos).map((t) => el('li', { textContent: t })))] : [el('p', { className: 'hint', textContent: this.office.canTube ? 'Connect YouTube in the Connect tab, then tap the button. Nothing is shown until YouTube sends real numbers.' : 'YouTube numbers need the website or the Android app.' })]),
        this.office.canTube && el('button', { type: 'button', className: 'btn', textContent: tube ? 'Get the latest numbers' : 'Get my YouTube numbers', onclick: () => this.office.loadTube() })),
      el('p', { className: 'hint', textContent: "Facebook, Instagram and TikTok numbers aren't connected, so they are not shown." })];
  }

  logs() {
    const calls = readLog().reverse(); const failed = this.studio.tasks.filter((t) => t.error).slice(-20).reverse();
    return [this.back('System logs'), el('h3', { textContent: 'Tasks with a problem' }), ...(failed.length ? failed.map((t) => el('div', { className: 'known' }, el('small', { textContent: `${t.id} · ${AGENTS[t.agent].name} · ${when(t.ended || t.created)}` }), el('p', { textContent: `${KINDS[t.kind].label}: ${t.error}` }))) : [el('p', { className: 'hint', textContent: 'None.' })]),
      el('h3', { textContent: 'Calls to other services' }), el('ul', { className: 'loglist' }, ...(calls.length ? calls.slice(0, 80).map((e) => el('li', { className: e.level === 'error' ? 'bad' : '', textContent: `${e.agent ? `${AGENTS[e.agent]?.name}: ` : ''}${logLine(e)}` })) : [el('li', { textContent: 'No calls yet.' })])), el('p', { className: 'hint', textContent: 'The last 200 calls. No keys, topics or scripts are written here.' })];
  }

  know() {
    const type = el('select', { ariaLabel: 'Kind' }, ...['rule', 'brand'].map((v) => el('option', { value: v, textContent: TYPES[v] }))); type.dataset.key = 'k-type';
    const who = el('select', { ariaLabel: 'For' }, el('option', { value: 'all', textContent: 'Everyone' }), ...Object.entries(AGENTS).map(([v, a]) => el('option', { value: v, textContent: a.name }))); who.dataset.key = 'k-who';
    const text = el('textarea', { rows: 2, maxLength: 500, placeholder: 'e.g. Always end with “Follow for more”', ariaLabel: 'Instruction' }); text.dataset.key = 'k-text';
    const add = el('form', { className: 'card stack' }, el('h3', { textContent: 'Teach the team' }), el('p', { textContent: 'The team follows these in every new task.' }), el('div', { className: 'who2' }, type, who), text, el('button', { className: 'btn', textContent: 'Save' }));
    add.onsubmit = (e) => { e.preventDefault(); if (!text.value.trim()) { text.focus(); return; } const v = text.value; text.value = ''; this.studio.learn(type.value, v, { agent: who.value }); };
    const list = (types, title, empty) => { const items = this.studio.know.filter((k) => types.includes(k.type)).reverse(); return [el('h3', { textContent: title }), ...(items.length ? items.slice(0, 40).map((k) => this.note(k)) : [el('p', { className: 'hint', textContent: empty })])]; };
    return [add, ...list(['rule', 'brand'], 'Approved instructions', 'None yet.'), ...list(['feedback'], 'Your feedback', 'When you approve, reject or revise something, it is saved here and guides the next tasks.'), ...list(['project'], 'Past projects', 'Finished videos appear here.')];
  }
  note(k) {
    const about = k.type === 'feedback' ? `${{ approved: 'Approved', rejected: 'Rejected', revision: 'Revise' }[k.verdict]} · ${AGENTS[k.agent]?.name || 'Everyone'}${k.task ? ` · ${k.task}` : ''}` : k.type === 'project' ? 'Finished video' : `${TYPES[k.type]} · ${AGENTS[k.agent]?.name || 'Everyone'}`;
    return el('div', { className: 'known' }, el('small', { textContent: `${about} · ${when(k.at)}` }), el('p', { textContent: k.text }), el('div', { className: 'acts2' },
      k.type === 'feedback' && !k.plain && el('button', { type: 'button', className: 'btn alt', textContent: 'Make it a rule', onclick: () => this.studio.promote(k.id) }),
      el('button', { type: 'button', className: 'btn alt', textContent: 'Delete', onclick: (e) => { if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to delete'; return; } this.studio.forget(k.id); } })));
  }

  past() {
    const names = new Map(); for (const v of this.studio.versions) names.set(v.job, this.studio.tasks.findLast((t) => t.job === v.job)?.title || v.job);
    if (!names.size) return [el('p', { className: 'hint', textContent: 'No versions yet. Every script, style, storyboard, thumbnail and caption is saved here as it is made or edited.' })];
    const open = this.project(); if (!names.has(this.job)) this.job = names.has(open) ? open : [...names.keys()].at(-1);
    const pick = el('select', { ariaLabel: 'Video', onchange: () => { this.job = pick.value; this.render(); } }, ...[...names].reverse().map(([id, name]) => el('option', { value: id, textContent: `${name}${id === open ? ' (open now)' : ''}`, selected: id === this.job })));
    return [el('label', {}, 'Video', pick), this.job !== open && el('p', { className: 'hint', textContent: 'This video is no longer open, so its versions can be read and copied.' }),
      ...Object.keys(KINDS).flatMap((kind) => { const list = this.studio.history(this.job, kind); return list.length ? [el('h3', { textContent: KINDS[kind].label }), ...list.map((v, i) => this.old(v, i === 0, this.job === open))] : []; })];
  }
  old(v, latest, open) {
    const text = versionText(v.kind, v.data); const can = open && !latest && !['facts', 'report'].includes(v.kind) && (v.kind !== 'video' || v.data.scenes.some((s) => s.shot));
    const box = el('details', { className: 'job' }, el('summary', {}, el('span', {}, el('b', { textContent: `Version ${v.n}${latest ? ' (latest)' : ''}` }), el('small', { textContent: `${v.id} · ${v.by === 'me' ? 'You' : AGENTS[v.by]?.name || 'Saved copy'} · ${when(v.at)}` })), v.quality && flag(`${v.quality.score}/100`, v.quality.pass ? 'green' : 'red')),
      v.note && el('p', { className: 'hint', textContent: v.note }), el('p', { className: 'saved', textContent: text }), v.quality && qualityBox(v.quality),
      el('div', { className: 'acts' }, can && el('button', { type: 'button', className: 'btn', textContent: 'Restore this version', onclick: () => this.restore(v) }), el('button', { type: 'button', className: 'btn alt', textContent: 'Copy', onclick: () => this.copy(text) })));
    box.dataset.id = v.id; return box;
  }
}
