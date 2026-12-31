// The team that works on this PC (backend/). Loaded only when the page comes from the local server, never on the website or the phone.
import { VIDEO, local, pages, planned } from './auto.js';
import { avatar } from './characters.js';
import { ACCOUNTS } from './connect.js';
import { el } from './panel.js';

const FRONT = { cloudy: 'cloud' }; // the 3D office's own id
const front = (id) => FRONT[id] || id;
const WORD = { IDLE: 'Idle', THINKING: 'Thinking', RESEARCHING: 'Researching', WRITING: 'Writing', DESIGNING: 'Designing', PRODUCING: 'Producing', EDITING: 'Editing', REVIEWING: 'Reviewing', WAITING_APPROVAL: 'Waiting for you', COMPLETED: 'Completed', ERROR: 'Error' };
const WORKING = ['THINKING', 'RESEARCHING', 'WRITING', 'DESIGNING', 'PRODUCING', 'EDITING', 'REVIEWING'];
const STATE = { pending: 'Waiting its turn', assigned: 'Assigned', in_progress: 'In progress', waiting_approval: 'Waiting for you', completed: 'Completed', failed: 'Failed', cancelled: 'Cancelled', active: 'Active', draft: 'Draft', approved: 'Approved', scheduled: 'Scheduled', published: 'Posted' };
const TONE = { waiting_approval: 'yellow', scheduled: 'yellow', completed: 'green', published: 'green', failed: 'red' };
const TABS = [['projects', 'Projects'], ['automation', 'Automation'], ['workflow', 'Workflow'], ['tasks', 'Task board'], ['approvals', 'Approvals'], ['captions', 'Captions'], ['thumbnails', 'Thumbnails'], ['calendar', 'Calendar'], ['publishing', 'Publishing'], ['team', 'Employees'], ['assets', 'Assets'], ['analytics', 'Analytics'], ['ai', 'AI settings'], ['logs', 'Logs']];
const LANG = [['taglish', 'Taglish'], ['tl', 'Tagalog'], ['en', 'English']];

const txt = (tag, textContent, className = '') => el(tag, { textContent, className });
const btn = (textContent, onclick, className = 'btn alt') => el('button', { type: 'button', textContent, className, onclick });
const flag = (s) => txt('span', STATE[s] || s, `flag ${TONE[s] || ''}`);
const card = (...kids) => el('section', { className: 'mate' }, ...kids);
const when = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const usd = (n) => (n === null || n === undefined ? 'price unknown' : `$${n.toFixed(n < 1 ? 3 : 2)}`);
const link = (url, textContent) => (/^https?:\/\//.test(url) ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent }) : txt('span', textContent));
const pick = (label, list, value) => { const s = el('select', { ariaLabel: label }, ...list.map(([v, textContent]) => el('option', { value: v, textContent }))); s.value = value; return [el('label', {}, label, s), s]; };
const field = (label, props, tag = 'input') => { const i = el(tag, props); return [el('label', {}, label, i), i]; };

async function call(path, method = 'GET', body, headers = {}) {
  let r;
  try { r = await fetch(`/api${path}`, { method, headers: { ...(body && !(body instanceof Blob) && { 'content-type': 'application/json' }), ...headers }, body: body instanceof Blob ? body : body && JSON.stringify(body) }); } catch { throw new Error("The office on this PC isn't answering. Is the start.bat window still open?"); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(typeof d.detail === 'string' ? d.detail : d.error || 'Please check what you typed.'), { twin: d.twin });
  return d;
}

export class Local {
  /** office: the 3D office. ask/answered: the "!" above a bot. bring: opens a project in the studio. hear: writes down a video's words in this browser, or null. key: the link to the connected accounts. */
  constructor({ office, toast, show, ask, answered, bring, key, changed, hear }) {
    Object.assign(this, { office, toast, show, ask, answered, bring, key, changed, hear, tab: 'projects', open: 0, state: {}, now: {} });
    this.host = el('section', { id: 'v-local', className: 'view', hidden: true });
    this.tabs = el('div', { className: 'seg board-tabs', role: 'group', ariaLabel: 'PC team sections' }, ...TABS.map(([id, label]) => { const b = btn(label, () => this.go(id), ''); b.dataset.tab = id; return b; }));
    this.body = el('div', { className: 'board-body' });
    this.host.append(txt('h1', 'PC team'), this.tabs, this.body);
    document.querySelector('main').append(this.host);
    this.badge = el('em', { className: 'badge', hidden: true });
    const b = el('button', { type: 'button' }); b.dataset.v = 'local';
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 4h18v12H3zm2 2v8h14V6zm3 12h8v2H8z"/></svg>PC team'; b.append(this.badge);
    document.querySelector('.tabs [data-v=board]').after(b);
  }

  async start() {
    await this.sync();
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone; const c = await call('/calendar').catch(() => null); if (c && timezone && c.timezone !== timezone) await call('/calendar', 'PUT', { ...c, timezone }).catch(() => {});
    setInterval(async () => { const key = this.key(); if (key && !this.lost) try { if ((await call('/publishing')).some((q) => q.status === 'scheduled')) { await call('/publishing/refresh', 'POST', undefined, { 'x-office-key': key }); this.sync(); } } catch { /* the next round looks again */ } }, 300000);
    const es = new EventSource('/api/events');
    es.onopen = () => { if (this.lost) { this.lost = false; this.sync(); } };
    es.onerror = () => { if (!this.lost) { this.lost = true; this.toast("The PC team isn't connected. Check the start.bat window."); } };
    es.onmessage = (e) => this.event(JSON.parse(e.data));
  }

  event(e) {
    if (e.kind === 'employee') { this.be(e.id, e.status, e.task); this.changed(); }
    if (e.kind === 'activity' && e.action === 'working') { this.now[e.employee_id] = { ...this.now[e.employee_id], task: e.details }; this.office.speak(front(e.employee_id), e.details, 4); this.changed(); }
    if (e.kind === 'activity' && ['needs you', 'failed', 'finished', 'reassigned', 'not posted', 'received', 'skipped', 'published'].includes(e.action)) this.toast(e.action === 'needs you' ? `Your decision is needed: ${e.details}` : e.details);
    clearTimeout(this.soon); this.soon = setTimeout(() => this.sync(), 250); // many events, one look
  }

  /** The 3D office shows what the backend says, and nothing else. */
  be(id, status, task = '') {
    const was = this.now[id]?.status; this.now[id] = { status, task }; if (was === status) return;
    if (WORKING.includes(status)) this.office.set(front(id), 'work'); else if (was) this.office.set(front(id), status === 'ERROR' ? 'warn' : 'done');
  }
  /** For the activity list beside the office. */
  doing(id) { const n = this.now[Object.keys(FRONT).find((k) => FRONT[k] === id) || id]; return n && n.status !== 'IDLE' ? { dot: WORKING.includes(n.status) ? 'work' : n.status === 'ERROR' ? 'bad' : n.status === 'WAITING_APPROVAL' ? 'wait' : '', text: `${WORD[n.status]}${n.task && n.status !== 'COMPLETED' ? `: ${n.task}` : ''}` } : null; }

  async sync() {
    try {
      const [team, approvals, projects] = await Promise.all([call('/employees'), call('/approvals'), call('/projects')]);
      Object.assign(this.state, { team, approvals, projects });
      for (const e of team) if (this.now[e.id]?.status !== e.status) this.be(e.id, e.status, e.task || '');
      const open = approvals.filter((a) => a.status === 'waiting'); this.badge.hidden = !open.length; this.badge.textContent = open.length;
      this.answered(open.map((a) => a.id));
      for (const a of open) { const t = team.find((e) => e.status === 'WAITING_APPROVAL' && e.task === a.title); this.ask({ agent: front(t?.id || 'sachi'), pc: a.id, text: `“${a.project}”: ${a.approval_type === 'script' ? 'the script is ready for you' : a.approval_type === 'final' ? (this.drop(a.project_id) ? 'the posts are ready for you' : 'the finished video is ready for you') : a.detail}` }); }
      this.changed();
      if (!this.host.hidden && !this.typing()) await this.render();
    } catch (e) { if (!this.lost) this.toast(e.message); }
  }
  /** Nothing is redrawn while the owner types or plays something. */
  typing() { const a = document.activeElement; return (this.body.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) || [...this.body.querySelectorAll('textarea,input')].some((x) => x.dataset.touched) || [...this.body.querySelectorAll('video,audio')].some((v) => !v.paused); }

  drop(id) { return this.state.projects.find((p) => p.id === id)?.project_type === 'repurpose'; }
  go(tab, open = this.open) { this.tab = tab; this.open = open; this.host.scrollTop = 0; return this.render(); }
  async render() {
    for (const b of this.tabs.children) b.setAttribute('aria-pressed', b.dataset.tab === this.tab);
    const turn = (this.turn = (this.turn || 0) + 1);
    let kids; try { kids = await this[this.tab](); } catch (e) { kids = [txt('p', e.message, 'hint')]; }
    if (turn !== this.turn) return;
    const opened = [...this.body.querySelectorAll('details[open][data-id]')].map((d) => d.dataset.id);
    this.body.replaceChildren(...kids.flat().filter(Boolean));
    for (const d of this.body.querySelectorAll('details[data-id]')) if (opened.includes(d.dataset.id)) d.open = true;
    for (const x of this.body.querySelectorAll('textarea,input')) x.addEventListener('input', () => { x.dataset.touched = 1; });
  }
  /** One press, one request; the reason is shown when it is refused. */
  act(fn, done = '') {
    return async (e) => {
      const b = e?.currentTarget; if (b) b.disabled = true;
      try { await fn(); if (done) this.toast(done); for (const x of this.body.querySelectorAll('[data-touched]')) delete x.dataset.touched; document.activeElement?.blur(); await this.sync(); } catch (err) { this.toast(err.message); } finally { if (b) b.disabled = false; }
    };
  }

  /* ---------- Pages ---------- */
  async projects() {
    const o = await call('/office');
    const [a, topic] = field('What is the video about?', { rows: 3, maxLength: 2000, placeholder: 'The story of the Mayon Volcano eruption of 1814' }, 'textarea');
    const [b, lang] = pick('Language', [['', 'Choose a language'], ...LANG], ''); const [c, ratio] = pick('Shape', [['9:16', 'Vertical'], ['16:9', 'Wide'], ['1:1', 'Square']], '9:16'); const [d, seconds] = pick('Length', [[30, '30 seconds'], [60, '1 minute'], [120, '2 minutes'], [180, '3 minutes'], [300, '5 minutes']], 60);
    const boxes = Object.keys(ACCOUNTS).map((id) => { const i = el('input', { type: 'checkbox', value: id, checked: id === 'youtube' }); return [el('label', { className: 'check' }, i, ACCOUNTS[id].label), i]; });
    const form = el('form', { className: 'pc-form' }, a, el('div', { className: 'pc-row' }, b, c, d), el('fieldset', { className: 'pc-row' }, txt('legend', 'Prepare posts for'), ...boxes.map(([l]) => l)), el('button', { className: 'btn', textContent: 'Start the team', disabled: Boolean(o.missing) }),
      txt('small', `The team stops for your approval of the script and of the final video. AI limit for each project: $${o.settings.project_budget_usd.toFixed(2)}.`));
    const mode = [['new', 'Make a new video'], ['own', 'Use my own video']].map(([id, label]) => { const x = btn(label, () => { this.mode = id; this.render(); }, ''); x.setAttribute('aria-pressed', (this.mode || 'new') === id); return x; });
    form.onsubmit = (e) => { e.preventDefault(); if (!lang.value) { lang.focus(); this.toast('Choose the language of the script first.'); return; } this.act(async () => { const { id } = await call('/projects', 'POST', { description: topic.value, language: lang.value, ratio: ratio.value, seconds: Number(seconds.value), platforms: boxes.filter(([, i]) => i.checked).map(([, i]) => i.value) }); this.open = id; this.tab = 'workflow'; }, 'The team started.')(); };
    return [card(txt('h3', 'New project'), el('div', { className: 'seg', role: 'group', ariaLabel: 'Kind of project' }, ...mode), o.missing && txt('p', o.missing, 'doubt'), this.mode === 'own' ? this.dropForm(o.missing) : form), this.state.projects.map((p) => card(el('div', { className: 'pc-head' }, txt('h3', p.name), flag(p.status)), el('progress', { max: p.steps, value: p.done, ariaLabel: 'Progress' }), txt('small', `${p.done} of ${p.steps} steps · AI ${usd(p.cost)} · ${when(p.created_at)}`), btn('Open', () => this.go('workflow', p.id))))];
  }

  async workflow() {
    const all = this.state.projects; const id = all.some((p) => p.id === this.open) ? this.open : all[0]?.id; if (!id) return [txt('p', 'No projects yet.', 'hint')];
    this.open = id; const p = await call(`/projects/${id}`); const out = Object.fromEntries(p.tasks.map((t) => [t.step, t.output])); const names = Object.fromEntries(p.tasks.map((t) => [t.id, t.title])); const who = Object.fromEntries(this.state.team.map((e) => [e.id, e.name]));
    const file = (kind) => p.assets.find((a) => a.asset_type === kind); const film = file('animation') || file('video') || file('preview');
    const own = p.project_type === 'repurpose';
    return [
      card(el('div', { className: 'pc-head' }, txt('h3', out.script?.title || out.kit?.title || p.name), p.paused && p.status === 'active' ? txt('span', 'Paused', 'flag yellow') : flag(p.status)), txt('small', `${p.description} · AI ${usd(p.cost)}`),
        this.controls(p), el('div', { className: 'acts' }, out.plan && btn('Open as 2D animation', this.act(() => this.bring({ ...p, tasks: 0 }, () => call(`/projects/${id}/studio`))))),
        film && this.film(film), this.footage(p)),
      this.questions(id), own && out.listen && this.wordsForm(p), txt('h3', 'Production workflow'),
      ...p.tasks.map((t) => { const d = el('details', { className: 'job' }, el('summary', {}, el('span', {}, txt('b', t.title), txt('small', `${who[t.employee_id] || 'Not assigned yet'}${t.after.length ? ` · after ${t.after.map((x) => names[x].toLowerCase()).join(' and ')}` : ''}${t.attempts > 1 ? ` · try ${t.attempts}` : ''}`)), flag(t.status)),
        t.error_message && txt('p', t.error_message, 'doubt'), t.note && txt('p', `Asked to change: ${t.note}`), t.output && this.result(t.step, t.output), ['completed', 'failed'].includes(t.status) && this.again(id, t)); d.dataset.id = t.id; return d; })];
  }
  film(a) {
    const box = el('div', { className: 'pc-film' });
    box.append(btn(a.asset_type === 'animation' ? 'Watch the 2D animation' : a.asset_type === 'preview' ? 'Watch your video' : "Watch Casper's video", this.act(async () => {
      const r = await fetch(`/api/files/${a.file_path}`); if (!r.ok) throw new Error("The video isn't there."); const v = el('video', { controls: true, src: URL.createObjectURL(await r.blob()) }); box.replaceChildren(v, el('a', { href: `/api/files/${a.file_path}?download=true`, download: '', className: 'btn alt', textContent: 'Save the MP4' })); v.play().catch(() => {});
    }), 'btn'));
    return box;
  }
  /** More of the owner's videos, kept with this project. */
  footage(p) {
    const mine = p.assets.filter((a) => a.asset_type === 'footage'); const [l, file] = field('Add a video to this project', { type: 'file', accept: VIDEO }); file.onchange = this.act(() => file.files[0] && call(`/projects/${p.id}/footage?${new URLSearchParams({ name: file.files[0].name })}`, 'POST', file.files[0]), 'Added.');
    return el('details', {}, txt('summary', `Added videos (${mine.length})`), ...mine.map((a) => el('p', {}, el('a', { href: `/api/files/${a.file_path}?download=true`, download: '', textContent: a.metadata.name }), txt('small', ` ${Math.round(a.metadata.seconds)} s, ${a.metadata.width}×${a.metadata.height}`))), l);
  }
  again(id, t) { const [l, note] = field('Do it again, with this change', { rows: 2, maxLength: 2000 }, 'textarea'); return el('div', {}, l, btn('Do this step again', this.act(() => call(`/projects/${id}/redo`, 'POST', { step: t.step, note: note.value }), 'It is back in the queue, with every step after it.'))); }
  /** The real result of a step, in words. */
  result(step, d) {
    const list = (items) => el('ol', {}, ...items.map((x) => (typeof x === 'string' ? txt('li', x) : el('li', {}, ...x)))); const line = (k, v) => v && txt('p', `${k}: ${v}`);
    const show = {
      init: () => [line('Title', d.title), line('Angle', d.angle), line('Audience', d.audience), list(d.questions)], research: () => [list(d.facts.map((f) => [`${f.claim} `, link(f.source_url, f.source_title)])), line('Not found', d.gaps)],
      verify: () => [list(d.facts.map((f) => [el('span', { className: `flag ${{ confirmed: 'green', uncertain: 'yellow', rejected: 'red' }[f.status]}`, textContent: f.status }), ` ${f.claim} `, txt('small', f.reason), ' ', link(f.source_url, f.source_title)]))],
      script: () => [list(d.scenes.map((s) => [txt('b', s.caption), ` ${s.narration}`]))], script_check: () => [d.problems.length ? list(d.problems.map((x) => `Scene ${x.scene}: ${x.problem}`)) : txt('p', 'Every line is supported by the checked facts.')], review: () => [line('Strong', d.strengths), line('Changes', d.changes)],
      plan: () => [list(d.shots.map((s) => s.direction))], visuals: () => [el('div', { className: 'pc-pics' }, ...[d.thumbnail, ...d.scenes.map((s) => s.file)].map((f) => el('img', { src: `/api/files/${f}`, alt: '', loading: 'lazy' })))], audio: () => [txt('p', d.recorded ? `${d.lines.length} recordings` : d.reason)],
      assemble: () => [txt('p', `${d.seconds} seconds, ${d.width}×${d.height}`)], seo: () => [line('Title', d.title), line('Description', d.description), line('Keywords', d.keywords.join(', ')), line('Hashtags', d.hashtags.join(' '))], analysis: () => [list(d.numbers), txt('b', 'Suggestions'), list(d.suggestions)], final: () => [txt('p', d.summary), list(d.concerns)],
    };
    return el('div', { className: 'pc-out' }, ...(show[step] || (() => this.dropped(line, list)[step](d)))().filter(Boolean));
  }

  async tasks() {
    const all = await call('/tasks'); const who = Object.fromEntries(this.state.team.map((e) => [e.id, e.name])); if (!all.length) return [txt('p', 'No tasks yet.', 'hint')];
    const cols = ['pending', 'assigned', 'in_progress', 'waiting_approval', 'completed', 'failed', 'cancelled'];
    return [el('div', { className: 'kanban' }, ...cols.map((s) => { const mine = all.filter((t) => t.status === s); return el('section', { ariaLabel: STATE[s] }, el('h3', {}, txt('span', STATE[s]), txt('small', String(mine.length))), ...mine.slice(0, 30).map((t) => el('button', { type: 'button', className: 'tile', onclick: () => this.go('workflow', t.project_id) }, txt('b', t.title), txt('small', `${who[t.employee_id] || 'Not assigned'} · ${t.project}`), t.error_message && txt('small', t.error_message)))); }))];
  }

  questions(project) {
    return this.state.approvals.filter((a) => a.status === 'waiting' && (!project || a.project_id === project)).map((a) => {
      const big = a.approval_type !== 'spend'; const [l, note] = field(big ? 'What should change?' : 'Note', { rows: 2, maxLength: 2000 }, 'textarea');
      const own = this.drop(a.project_id); const [m, step] = pick('Send it back to', own ? [['captions', 'Cloudy: captions'], ['watch', 'Nofie: video analysis'], ['reuse', 'Bruno: versions'], ['thumbs', 'Oreo: thumbnails'], ['kit', 'Tofu: titles and schedule']] : [['script', 'Cloudy: script'], ['research', 'Nofie: research'], ['plan', 'Bruno: production plan'], ['visuals', 'Oreo: pictures'], ['audio', 'Bitong: narration'], ['assemble', 'Casper: editing'], ['seo', 'Tofu: titles and captions']], own ? 'captions' : 'script');
      const say = (approve) => this.act(() => call(`/approvals/${a.id}`, 'POST', { approve, note: note.value, step: approve || a.approval_type !== 'final' ? '' : step.value }), approve ? 'Approved.' : big ? 'Sent back to the team.' : 'Okay, without spending.');
      return card(el('div', { className: 'pc-head' }, txt('h3', { script: 'Approve the script?', final: own ? 'Approve the posts for this video?' : 'Approve the finished video?', spend: 'Spend on this?' }[a.approval_type]), txt('span', 'Waiting for you', 'flag yellow')), txt('p', big ? a.project : `${a.project}: ${a.detail}`),
        big && !project && btn(a.approval_type === 'final' ? (own ? 'See the captions, thumbnails and report' : 'Watch it and read the report') : 'Read it', () => this.go('workflow', a.project_id)), big && l, a.approval_type === 'final' && m, a.approval_type === 'final' && txt('small', 'Approving does not post anything. You post each platform yourself in Publishing.'),
        el('div', { className: 'acts' }, btn(big ? 'Approve' : 'Yes, spend', say(true), 'btn'), btn(big ? 'Send back' : 'No', say(false))));
    });
  }
  approvals() {
    const open = this.questions(); const past = this.state.approvals.filter((a) => ['approved', 'rejected'].includes(a.status));
    return [open.length ? open : txt('p', 'Nothing is waiting for you.', 'hint'), past.length > 0 && txt('h3', 'Your earlier decisions'), past.map((a) => card(el('div', { className: 'pc-head' }, txt('b', `${a.project}: ${a.detail}`), txt('span', a.status === 'approved' ? 'Approved' : 'Sent back', `flag ${a.status === 'approved' ? 'green' : 'red'}`)), a.note && txt('p', a.note), txt('small', when(a.approved_at))))];
  }

  async team() {
    const { providers } = await call('/office');
    return this.state.team.map((e) => {
      const f = el('div', { className: 'pc-face' }); f.innerHTML = avatar(front(e.id));
      const [a, p] = pick('Brain', [['', "The office's own"], ...providers.map((x) => [x.id, `${x.label}${x.ready ? '' : ' (needs a key)'}`])], e.provider); const [b, m] = field('Model', { value: e.model, placeholder: "The office's own", maxLength: 100 });
      return card(el('div', { className: 'pc-head' }, f, el('div', {}, txt('h3', e.name), txt('small', e.role)), txt('span', WORD[e.status], `flag ${{ ERROR: 'red', WAITING_APPROVAL: 'yellow', COMPLETED: 'green' }[e.status] || ''}`)), e.task && txt('p', `Now: ${e.task}`),
        txt('small', `${e.completed} completed · ${e.failed} failed · ${e.calls} AI calls · ${usd(e.cost)}`), el('details', {}, txt('summary', 'Brain, prompt and access'), txt('p', e.system_prompt), txt('small', `May write in: ${e.folders.join(', ')}. Can also do: ${Object.keys(e.skills).slice(1).join(', ') || 'only this work'}.`), a, b, btn('Save', this.act(() => call(`/employees/${e.id}`, 'PUT', { provider: p.value, model: m.value.trim() }), `${e.name} is updated.`))));
    });
  }

  async assets() {
    const all = await call('/assets'); if (!all.length) return [txt('p', 'No files yet.', 'hint')];
    return [el('div', { className: 'tiles' }, ...all.map((a) => el('a', { className: 'tile', href: `/api/files/${a.file_path}?download=true`, download: '' }, ['image', 'thumbnail'].includes(a.asset_type) && el('img', { src: `/api/files/${a.file_path}`, alt: '', loading: 'lazy' }), txt('b', a.asset_type.replace('-', ' ')), txt('small', `${a.project} · ${a.metadata.credit || a.file_path.split('/').pop()}`))))];
  }

  async publishing() {
    const [all, thumbs] = await Promise.all([call('/publishing'), call('/thumbnails')]); const done = new Set(this.state.projects.filter((p) => p.status === 'completed').map((p) => p.id)); const linked = Boolean(this.key());
    if (!all.length) return [txt('p', "Tofu's drafts appear here when a video is ready.", 'hint')];
    return [!linked && card(txt('p', 'Posting requires configuration: connect your accounts first. The login opens on the website; come back to this window after it.'), btn('Connect accounts', () => this.show('connect'), 'btn')),
      linked && all.some((q) => q.status === 'scheduled') && btn('Check the scheduled posts', this.act(() => call('/publishing/refresh', 'POST', undefined, { 'x-office-key': this.key() }))),
      ...all.map((q) => {
        const m = q.metadata; const out = ['published', 'scheduled'].includes(q.status); const label = ACCOUNTS[q.platform].label;
        const [a, title] = field('Title', { value: m.title, maxLength: 100, disabled: out }); const [b, text] = field('Post text', { value: m.description, rows: 6, maxLength: 4900, disabled: out }, 'textarea');
        const [c, privacy] = pick('Who can see it', [['private', 'Private'], ['unlisted', 'Unlisted'], ['public', 'Public']], m.privacy); const [d, page] = pick('Facebook Page', m.page ? [[m.page, 'The Page you chose']] : [['', 'Choose a Page']], m.page || ''); const plan = planned(q); const [f, at] = field('Schedule (empty: post now)', { type: 'datetime-local', value: plan && new Date(plan) > new Date() ? local(plan) : '' });
        const [g, version] = pick('Caption', [['', 'As it is now'], ...(m.options || []).map((_, i) => [i, `Version ${i + 1}`])], ''); version.onchange = () => { if (version.value !== '') { text.value = m.options[version.value]; text.dataset.touched = 1; } };
        const mine = thumbs.filter((x) => x.project_id === q.project_id); const [h, thumb] = pick('Thumbnail', [['', 'None'], ...mine.map((x) => [x.file_path, `${x.metadata.own ? 'Yours' : x.metadata.concept ? `Concept ${x.metadata.concept}` : "Oreo's"} ${x.metadata.ratio || '16:9'}`])], m.thumbnail || ''); const pic = el('a', { className: 'pc-thumb', download: '' }); const draw = () => { pic.hidden = !thumb.value; pic.href = `/api/files/${thumb.value}?download=true`; pic.replaceChildren(...(thumb.value ? [el('img', { src: `/api/files/${thumb.value}`, alt: 'Thumbnail' }), txt('small', 'Tap to save it. Add it by hand on the platform.')] : [])); }; draw(); thumb.onchange = draw;
        const load = btn('Load my Pages', this.act(async () => { const pages = await call('/accounts/facebook/pages', 'GET', undefined, { 'x-office-key': this.key() }); page.replaceChildren(...pages.map((x) => el('option', { value: x.id, textContent: x.name }))); if (!pages.length) this.toast("That Facebook account doesn't manage a Page."); page.dataset.touched = 1; text.dataset.touched = 1; }));
        const save = () => call(`/publishing/${q.id}`, 'PUT', { title: title.value, description: text.value, tags: m.tags, privacy: privacy.value, page: page.value, thumbnail: thumb.value }).then(() => call(`/publishing/${q.id}/plan`, 'PUT', { at: at.value ? new Date(at.value).toISOString() : null }));
        const post = async () => {
          if (q.platform === 'facebook' && !page.value) throw new Error('Choose a Facebook Page.');
          const how = q.platform === 'youtube' ? ` as ${privacy.value}` : q.platform === 'tiktok' ? ' (to your TikTok inbox)' : q.platform === 'instagram' ? ' as a public Reel' : '';
          if (!confirm(`${at.value ? `Schedule for ${when(at.value)}` : 'Post now'} to ${label}${how}:\n\n${title.value}\n\n${text.value.slice(0, 300)}`)) return;
          await save(); const send = (again) => call(`/publishing/${q.id}/publish`, 'POST', { confirm: true, again, ...(at.value && { scheduled_at: new Date(at.value).toISOString() }) }, { 'x-office-key': this.key() });
          const r = await send(false).catch((e) => { if (!e.twin) throw e; return confirm(`${e.message}\n\nPost it anyway?`) ? send(true) : null; }); if (r) this.toast(r.note || 'Done.');
        };
        return card(el('div', { className: 'pc-head' }, txt('h3', `${label}: ${q.project}`), flag(q.status)), m.note && txt('p', m.note, q.status === 'failed' ? 'doubt' : ''), out ? [txt('p', m.title), q.published_url && link(q.published_url, 'See the post'), q.status === 'scheduled' && linked && btn('Take it out of the schedule', this.act(() => call(`/publishing/${q.id}/unschedule`, 'POST', undefined, { 'x-office-key': this.key() }), 'It is a draft again.')), q.scheduled_at && txt('small', when(q.scheduled_at))].filter(Boolean).reduce((x, y) => (x.append(y), x), el('div')) : el('div', { className: 'pc-form' }, a, m.options && g, b, mine.length > 0 && h, pic, q.platform === 'youtube' && c, q.platform === 'facebook' && d, q.platform === 'facebook' && linked && load, done.has(q.project_id) && linked && f, !done.has(q.project_id) && txt('small', plan ? `Planned for ${when(plan)}` : ''),
          m.unsure ? btn("It isn't there. Let me try again", this.act(() => call(`/publishing/${q.id}/not-there`, 'POST'))) : el('div', { className: 'acts' }, btn('Save the draft', this.act(save, 'Saved.')), done.has(q.project_id) ? linked && btn(`${q.status === 'failed' ? 'Try again: post' : 'Post'} to ${label}`, this.act(post), 'btn') : txt('small', 'You can post after you approve the finished video.'))));
      })];
  }

  async analytics() {
    const d = await call('/analytics'); const tile = (b, s) => el('div', { className: 'tile' }, txt('b', String(b)), txt('small', s)); const row = (...x) => el('tr', {}, ...x.map((v) => txt('td', String(v)))); const table = (head, rows) => el('table', { className: 'pc-table' }, el('tr', {}, ...head.map((h) => txt('th', h))), ...rows);
    return [...await this.performance(), txt('h3', "The team's own work"), el('div', { className: 'tiles' }, tile(d.projects.total, 'projects'), tile(d.projects.completed || 0, 'finished'), tile(d.tasks.completed || 0, 'tasks completed'), tile(d.tasks.failed || 0, 'tasks failed'), tile((d.ai.input_tokens + d.ai.output_tokens).toLocaleString('en-US'), 'AI tokens'), tile(d.ai.cost === null ? (d.ai.calls ? 'Unknown' : '$0') : usd(d.ai.cost), d.ai.unpriced ? `estimated, without ${d.ai.unpriced} calls that have no known price` : 'estimated AI cost')),
      card(txt('h3', 'Time for each step'), table(['Step', 'Times', 'Average'], d.steps.map((s) => row(s.title, s.times, `${s.seconds.toFixed(s.seconds < 10 ? 1 : 0)} s`)))), card(txt('h3', 'AI models'), table(['Model', 'Calls', 'Tokens', 'Cost'], d.models.map((m) => row(m.model, m.calls, m.tokens.toLocaleString('en-US'), usd(m.cost)))))];
  }

  async ai() {
    const o = await call('/office'); const [a, p] = pick("The office's brain", o.providers.map((x) => [x.id, x.label]), o.settings.provider); const [b, m] = field('Model', { value: o.settings.models[o.settings.provider], maxLength: 100 }); const [c, limit] = field('Limit for each project, in US dollars (0: no limit)', { type: 'number', min: 0, max: 100, step: 0.1, value: o.settings.project_budget_usd });
    p.onchange = () => { m.value = o.settings.models[p.value] || ''; m.dataset.touched = 1; }; const row = (name, ready, why) => el('div', { className: 'pc-head pc-tool' }, txt('b', name), txt('small', ready ? '' : why), txt('span', ready ? 'Ready' : 'Requires configuration', `flag ${ready ? 'green' : 'yellow'}`));
    return [card(txt('h3', 'AI settings'), o.missing && txt('p', o.missing, 'doubt'), a, b, c, btn('Save', this.act(() => call('/settings', 'PUT', { provider: p.value, model: m.value.trim(), project_budget_usd: Number(limit.value) }), 'Saved.'), 'btn')),
      card(txt('h3', 'Keys'), txt('p', 'Keys stay in the .env file on this PC and never reach this page. After you change it, close the start.bat window and open it again.'), ...o.providers.map((x) => row(x.label, x.ready, `${x.env} in .env`))), card(txt('h3', 'Tools'), ...o.integrations.map((x) => row(x.name, x.ready, x.needs)))];
  }

  async logs() {
    const all = await call('/logs');
    return [btn('Back up the database now', this.act(async () => { const { file } = await call('/backup', 'POST'); this.toast(`Saved as data/backups/${file}.`); })), card(...(all.length ? all.map((l) => el('p', { className: `pc-log${['failed', 'not posted'].includes(l.action) ? ' bad' : ''}` }, txt('small', when(l.created_at)), txt('b', `${l.employee || 'You'} ${l.action}`), txt('span', `${l.details}${l.project ? ` · ${l.project}` : ''}`))) : [txt('p', 'Nothing has happened yet.')]))];
  }

  /** The finished 2D animation from the studio goes to the project on this PC. */
  async keep(id, blob) { await call(`/projects/${id}/animation`, 'POST', new Blob([blob], { type: blob.type.split(';')[0] })); this.toast('The 2D animation is in the PC project now, ready for posting.'); this.sync(); }
}
Object.assign(Local.prototype, pages({ txt, btn, flag, card, when, link, pick, field, call, LANG, WORKING, WORD }));
