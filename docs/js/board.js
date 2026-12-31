// The production board: approvals, tasks, team numbers, knowledge and versions. It only shows what is in the record.
import { AGENTS } from './agents.js';
import { CRITERIA, PASS } from './quality.js';
import { CUTS, FX } from './cuts.js';
import { PX } from './fx.js';
import { reportText } from './report.js';
import { soundText } from './sound.js';
import { KINDS, STATUS, TYPES } from './studio.js';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const when = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const long = (ms) => (ms < 1000 ? 'under 1 s' : ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`);
const local = (t) => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const TONE = { approval: 'yellow', revision: 'yellow', working: 'yellow', approved: 'green', done: 'green', failed: 'red', rejected: 'red' };
const FACT = { verified: ['Source found', 'green'], uncertain: ['Uncertain', 'yellow'], unverified: ['Not verified', 'red'] };
const flag = (text, tone = '') => el('span', { className: `flag ${tone}`, textContent: text });
const TABS = [['approve', 'Approvals'], ['tasks', 'Tasks'], ['team', 'Team'], ['know', 'Knowledge'], ['past', 'Versions']];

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
  if (kind === 'research') return (d.claims?.length ? d.claims.map((c) => `${c.text}${c.status === 'verified' ? '' : ` [${FACT[c.status][0]}]`}`) : [d.text]).join('\n');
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
  constructor(host, studio, { cards, project, restore, copy, busy, crew }) {
    Object.assign(this, { host, studio, cards, project, restore, copy, busy, crew, tab: 'approve', job: '', shown: 20 });
    const seg = el('div', { className: 'seg board-tabs', role: 'group', ariaLabel: 'Board sections' }, ...TABS.map(([id, label]) => { const b = el('button', { type: 'button', textContent: label, onclick: () => this.go(id) }); b.dataset.tab = id; return b; }));
    this.body = el('div', { className: 'board-body' }); host.append(seg, this.body);
  }
  go(tab, open = '') { this.tab = tab; this.openId = open; this.render(); if (open) this.body.querySelector(`[data-id="${open}"]`)?.scrollIntoView({ block: 'start' }); else this.host.scrollTop = 0; }
  clear() { this.body.replaceChildren(); }

  render() {
    if (this.host.hidden) return;
    const typed = new Map([...this.body.querySelectorAll('[data-key]')].map((t) => [t.dataset.key, t.value]));
    const active = this.body.contains(document.activeElement) ? document.activeElement.dataset.key : ''; const top = this.host.scrollTop;
    const open = new Set([...this.body.querySelectorAll('details[open][data-id]')].map((d) => d.dataset.id)); if (this.openId) { open.add(this.openId); this.openId = ''; }
    for (const b of this.host.querySelectorAll('.board-tabs button')) b.setAttribute('aria-pressed', b.dataset.tab === this.tab);
    this.body.replaceChildren(...this[this.tab]().filter(Boolean));
    for (const t of this.body.querySelectorAll('[data-key]')) { if (typed.has(t.dataset.key)) t.value = typed.get(t.dataset.key); if (active && t.dataset.key === active) t.focus({ preventScroll: true }); }
    for (const d of this.body.querySelectorAll('details[data-id]')) d.open = open.has(d.dataset.id);
    if (this.busy()) this.body.querySelectorAll('.acts button').forEach((b) => { b.disabled = true; });
    this.host.scrollTop = top;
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
    return [...all.slice(0, this.shown).map((t) => {
      const late = this.studio.late(t); const openTask = ['queued', 'working', 'approval', 'revision'].includes(t.status);
      const box = el('details', { className: 'job' }, el('summary', {}, el('span', {}, el('b', { textContent: KINDS[t.kind].label }), el('small', { textContent: `${t.id} · ${AGENTS[t.agent].name} · ${t.title}` })), flag(STATUS[t.status], TONE[t.status])),
        this.facts([['Assigned to', `${AGENTS[t.agent].name}. ${t.why}.`], ['Deadline', `${when(t.deadline)}${late ? ' (late)' : ''}`], ['Work time', t.ms ? long(t.ms) : t.status === 'working' ? 'Working now' : 'Not started'], ['Revisions', t.revisions], ['Quality', t.score === null ? 'Not checked' : `${t.score}/100`], t.error && ['Problem', t.error], t.note && ['Note', t.note]]),
        openTask && el('label', {}, 'Change the deadline', el('input', { type: 'datetime-local', value: local(t.deadline), onchange: (e) => { const at = new Date(e.target.value).getTime(); if (at) this.studio.due(t, at); } })),
        t.output && this.studio.version(t.output) && el('button', { type: 'button', className: 'btn alt', textContent: `Open output ${t.output}`, onclick: () => { this.job = t.job; this.go('past', t.output); } }));
      box.dataset.id = t.id; return box;
    }), all.length > this.shown && el('button', { type: 'button', className: 'btn alt wide', textContent: 'Show more', onclick: () => { this.shown += 30; this.render(); } })];
  }
  facts(rows) { return el('dl', { className: 'pairs' }, ...rows.filter(Boolean).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: String(v) })])); }

  team() {
    return [el('p', { className: 'hint', textContent: 'Counted from the real tasks on this phone. A dash means there is no data yet.' }), ...this.crew().map((id) => {
      const a = AGENTS[id]; const s = this.studio.stats(id); const n = (v) => v ?? '–';
      return el('section', { className: 'mate' }, el('h3', { textContent: a.name }), el('small', { textContent: a.role }), el('div', { className: 'stats' }, ...(id === 'sachi' ? [['Tasks assigned', this.studio.tasks.filter((t) => !t.why.startsWith('You asked')).length], ['Videos finished', this.studio.know.filter((k) => k.type === 'project').length], ['Reviews given', s.reviews]] : [['Completed', s.done], ['Failed', s.failed], ['Revisions', s.revisions], ['Quality', n(s.score)], ['Average time', s.ms === null ? '–' : long(s.ms)], ['Open now', s.open], ['Late', s.late], ['Rejected', s.rejected], ['Reviews given', s.reviews]]).map(([k, v]) => el('div', {}, el('b', { textContent: v }), el('span', { textContent: k })))));
    })];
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
