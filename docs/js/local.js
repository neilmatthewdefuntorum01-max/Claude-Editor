// The team that works on this PC (backend/). Loaded only when the page comes from the local server, never on the website or the phone.
import { avatar } from './characters.js';
import { ACCOUNTS } from './connect.js';
import { el } from './panel.js';

const FRONT = { cloudy: 'cloud' }; // the 3D office's own id
const front = (id) => FRONT[id] || id;
const WORD = { IDLE: 'Idle', THINKING: 'Thinking', RESEARCHING: 'Researching', WRITING: 'Writing', DESIGNING: 'Designing', PRODUCING: 'Producing', EDITING: 'Editing', REVIEWING: 'Reviewing', WAITING_APPROVAL: 'Waiting for you', COMPLETED: 'Completed', ERROR: 'Error' };
const WORKING = ['THINKING', 'RESEARCHING', 'WRITING', 'DESIGNING', 'PRODUCING', 'EDITING', 'REVIEWING'];
const STATE = { pending: 'Waiting its turn', assigned: 'Assigned', in_progress: 'In progress', waiting_approval: 'Waiting for you', completed: 'Completed', failed: 'Failed', cancelled: 'Cancelled', active: 'Active', draft: 'Draft', approved: 'Approved', scheduled: 'Scheduled', published: 'Posted' };
const TONE = { waiting_approval: 'yellow', scheduled: 'yellow', completed: 'green', published: 'green', failed: 'red' };
const TABS = [['projects', 'Projects'], ['workflow', 'Workflow'], ['tasks', 'Task board'], ['approvals', 'Approvals'], ['team', 'Employees'], ['assets', 'Assets'], ['publishing', 'Publishing'], ['analytics', 'Analytics'], ['ai', 'AI settings'], ['logs', 'Logs']];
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
  if (!r.ok) throw new Error(typeof d.detail === 'string' ? d.detail : d.error || 'Please check what you typed.');
  return d;
}

export class Local {
  /** office: the 3D office. ask/answered: the "!" above a bot. bring: opens a project in the studio. key: the link to the connected accounts. */
  constructor({ office, toast, show, ask, answered, bring, key, changed }) {
    Object.assign(this, { office, toast, show, ask, answered, bring, key, changed, tab: 'projects', open: 0, state: {}, now: {} });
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
    const es = new EventSource('/api/events');
    es.onopen = () => { if (this.lost) { this.lost = false; this.sync(); } };
    es.onerror = () => { if (!this.lost) { this.lost = true; this.toast("The PC team isn't connected. Check the start.bat window."); } };
    es.onmessage = (e) => this.event(JSON.parse(e.data));
  }

  event(e) {
    if (e.kind === 'employee') { this.be(e.id, e.status, e.task); this.changed(); }
    if (e.kind === 'activity' && e.action === 'working') { this.now[e.employee_id] = { ...this.now[e.employee_id], task: e.details }; this.office.speak(front(e.employee_id), e.details, 4); this.changed(); }
    if (e.kind === 'activity' && ['needs you', 'failed', 'finished', 'reassigned', 'not posted'].includes(e.action)) this.toast(e.action === 'needs you' ? `Your decision is needed: ${e.details}` : e.details);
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
      for (const a of open) { const t = team.find((e) => e.status === 'WAITING_APPROVAL' && e.task === a.title); this.ask({ agent: front(t?.id || 'sachi'), pc: a.id, text: `“${a.project}”: ${a.approval_type === 'script' ? 'the script is ready for you' : a.approval_type === 'final' ? 'the finished video is ready for you' : a.detail}` }); }
      this.changed();
      if (!this.host.hidden && !this.typing()) await this.render();
    } catch (e) { if (!this.lost) this.toast(e.message); }
  }
  /** Nothing is redrawn while the owner types or plays something. */
  typing() { const a = document.activeElement; return (this.body.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) || [...this.body.querySelectorAll('textarea,input')].some((x) => x.dataset.touched) || [...this.body.querySelectorAll('video,audio')].some((v) => !v.paused); }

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
    const form = el('form', { className: 'mate' }, txt('h3', 'New project'), o.missing && el('p', { className: 'doubt', textContent: o.missing }), a, el('div', { className: 'pc-row' }, b, c, d), el('fieldset', { className: 'pc-row' }, txt('legend', 'Prepare posts for'), ...boxes.map(([l]) => l)), el('button', { className: 'btn', textContent: 'Start the team', disabled: Boolean(o.missing) }),
      txt('small', `The team stops for your approval of the script and of the final video. AI limit for each project: $${o.settings.project_budget_usd.toFixed(2)}.`));
    form.onsubmit = (e) => { e.preventDefault(); if (!lang.value) { lang.focus(); this.toast('Choose the language of the script first.'); return; } this.act(async () => { const { id } = await call('/projects', 'POST', { description: topic.value, language: lang.value, ratio: ratio.value, seconds: Number(seconds.value), platforms: boxes.filter(([, i]) => i.checked).map(([, i]) => i.value) }); this.open = id; this.tab = 'workflow'; }, 'The team started.')(); };
    return [form, this.state.projects.map((p) => card(el('div', { className: 'pc-head' }, txt('h3', p.name), flag(p.status)), el('progress', { max: p.steps, value: p.done, ariaLabel: 'Progress' }), txt('small', `${p.done} of ${p.steps} steps · AI ${usd(p.cost)} · ${when(p.created_at)}`), btn('Open', () => this.go('workflow', p.id))))];
  }

  async workflow() {
    const all = this.state.projects; const id = all.some((p) => p.id === this.open) ? this.open : all[0]?.id; if (!id) return [txt('p', 'No projects yet.', 'hint')];
    this.open = id; const p = await call(`/projects/${id}`); const out = Object.fromEntries(p.tasks.map((t) => [t.step, t.output])); const names = Object.fromEntries(p.tasks.map((t) => [t.id, t.title])); const who = Object.fromEntries(this.state.team.map((e) => [e.id, e.name]));
    const file = (kind) => p.assets.find((a) => a.asset_type === kind); const film = file('animation') || file('video');
    const say = (action, label, kind, sure) => btn(label, (e) => { if (sure && !e.currentTarget.dataset.sure) { e.currentTarget.dataset.sure = 1; e.currentTarget.textContent = sure; return; } this.act(() => call(`/projects/${id}/${action}`, 'POST'))(e); }, kind);
    return [
      card(el('div', { className: 'pc-head' }, txt('h3', out.script?.title || p.name), flag(p.status)), txt('small', `${p.description} · AI ${usd(p.cost)}`),
        el('div', { className: 'acts' }, p.status === 'active' && say('cancel', 'Stop the project', 'btn alt', 'Tap again to stop'), ['failed', 'cancelled'].includes(p.status) && say('continue', 'Continue', 'btn'), out.plan && btn('Open as 2D animation', this.act(() => this.bring({ ...p, tasks: 0 }, () => call(`/projects/${id}/studio`))))),
        film && this.film(film)),
      this.questions(id), txt('h3', 'Production workflow'),
      ...p.tasks.map((t) => { const d = el('details', { className: 'job' }, el('summary', {}, el('span', {}, txt('b', t.title), txt('small', `${who[t.employee_id] || 'Not assigned yet'}${t.after.length ? ` · after ${t.after.map((x) => names[x].toLowerCase()).join(' and ')}` : ''}${t.attempts > 1 ? ` · try ${t.attempts}` : ''}`)), flag(t.status)),
        t.error_message && txt('p', t.error_message, 'doubt'), t.note && txt('p', `Asked to change: ${t.note}`), t.output && this.result(t.step, t.output), ['completed', 'failed'].includes(t.status) && this.again(id, t)); d.dataset.id = t.id; return d; })];
  }
  film(a) {
    const box = el('div', { className: 'pc-film' });
    box.append(btn(a.asset_type === 'animation' ? 'Watch the 2D animation' : "Watch Casper's video", this.act(async () => {
      const r = await fetch(`/api/files/${a.file_path}`); if (!r.ok) throw new Error("The video isn't there."); const v = el('video', { controls: true, src: URL.createObjectURL(await r.blob()) }); box.replaceChildren(v, el('a', { href: `/api/files/${a.file_path}?download=true`, download: '', className: 'btn alt', textContent: 'Save the MP4' })); v.play().catch(() => {});
    }), 'btn'));
    return box;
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
    return el('div', { className: 'pc-out' }, ...show[step]().filter(Boolean));
  }

  async tasks() {
    const all = await call('/tasks'); const who = Object.fromEntries(this.state.team.map((e) => [e.id, e.name])); if (!all.length) return [txt('p', 'No tasks yet.', 'hint')];
    const cols = ['pending', 'assigned', 'in_progress', 'waiting_approval', 'completed', 'failed', 'cancelled'];
    return [el('div', { className: 'kanban' }, ...cols.map((s) => { const mine = all.filter((t) => t.status === s); return el('section', { ariaLabel: STATE[s] }, el('h3', {}, txt('span', STATE[s]), txt('small', String(mine.length))), ...mine.slice(0, 30).map((t) => el('button', { type: 'button', className: 'tile', onclick: () => this.go('workflow', t.project_id) }, txt('b', t.title), txt('small', `${who[t.employee_id] || 'Not assigned'} · ${t.project}`), t.error_message && txt('small', t.error_message)))); }))];
  }

  questions(project) {
    return this.state.approvals.filter((a) => a.status === 'waiting' && (!project || a.project_id === project)).map((a) => {
      const big = a.approval_type !== 'spend'; const [l, note] = field(big ? 'What should change?' : 'Note', { rows: 2, maxLength: 2000 }, 'textarea');
      const [m, step] = pick('Send it back to', [['script', 'Cloudy: script'], ['research', 'Nofie: research'], ['plan', 'Bruno: production plan'], ['visuals', 'Oreo: pictures'], ['audio', 'Bitong: narration'], ['assemble', 'Casper: editing'], ['seo', 'Tofu: titles and captions']], 'script');
      const say = (approve) => this.act(() => call(`/approvals/${a.id}`, 'POST', { approve, note: note.value, step: approve || a.approval_type !== 'final' ? '' : step.value }), approve ? 'Approved.' : big ? 'Sent back to the team.' : 'Okay, without spending.');
      return card(el('div', { className: 'pc-head' }, txt('h3', { script: 'Approve the script?', final: 'Approve the finished video?', spend: 'Spend on this?' }[a.approval_type]), txt('span', 'Waiting for you', 'flag yellow')), txt('p', big ? a.project : `${a.project}: ${a.detail}`),
        big && !project && btn(a.approval_type === 'final' ? 'Watch it and read the report' : 'Read it', () => this.go('workflow', a.project_id)), big && l, a.approval_type === 'final' && m, a.approval_type === 'final' && txt('small', 'Approving does not post anything. You post each platform yourself in Publishing.'),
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
    const all = await call('/publishing'); const done = new Set(this.state.projects.filter((p) => p.status === 'completed').map((p) => p.id)); const linked = Boolean(this.key());
    if (!all.length) return [txt('p', "Tofu's drafts appear here when a video is ready.", 'hint')];
    return [!linked && card(txt('p', 'Posting requires configuration: connect your accounts first. The login opens on the website; come back to this window after it.'), btn('Connect accounts', () => this.show('connect'), 'btn')),
      linked && all.some((q) => q.status === 'scheduled') && btn('Check the scheduled posts', this.act(() => call('/publishing/refresh', 'POST', undefined, { 'x-office-key': this.key() }))),
      ...all.map((q) => {
        const m = q.metadata; const out = ['published', 'scheduled'].includes(q.status); const label = ACCOUNTS[q.platform].label;
        const [a, title] = field('Title', { value: m.title, maxLength: 100, disabled: out }); const [b, text] = field('Post text', { value: m.description, rows: 6, maxLength: 4900, disabled: out }, 'textarea');
        const [c, privacy] = pick('Who can see it', [['private', 'Private'], ['unlisted', 'Unlisted'], ['public', 'Public']], m.privacy); const [d, page] = pick('Facebook Page', m.page ? [[m.page, 'The Page you chose']] : [['', 'Choose a Page']], m.page || ''); const [f, at] = field('Schedule (empty: post now)', { type: 'datetime-local' });
        const load = btn('Load my Pages', this.act(async () => { const pages = await call('/accounts/facebook/pages', 'GET', undefined, { 'x-office-key': this.key() }); page.replaceChildren(...pages.map((x) => el('option', { value: x.id, textContent: x.name }))); if (!pages.length) this.toast("That Facebook account doesn't manage a Page."); page.dataset.touched = 1; text.dataset.touched = 1; }));
        const save = () => call(`/publishing/${q.id}`, 'PUT', { title: title.value, description: text.value, tags: m.tags, privacy: privacy.value, page: page.value });
        const post = async () => {
          if (q.platform === 'facebook' && !page.value) throw new Error('Choose a Facebook Page.');
          const how = q.platform === 'youtube' ? ` as ${privacy.value}` : q.platform === 'tiktok' ? ' (to your TikTok inbox)' : q.platform === 'instagram' ? ' as a public Reel' : '';
          if (!confirm(`${at.value ? `Schedule for ${when(at.value)}` : 'Post now'} to ${label}${how}:\n\n${title.value}\n\n${text.value.slice(0, 300)}`)) return;
          await save(); const r = await call(`/publishing/${q.id}/publish`, 'POST', { confirm: true, ...(at.value && { scheduled_at: new Date(at.value).toISOString() }) }, { 'x-office-key': this.key() }); this.toast(r.note || 'Done.');
        };
        return card(el('div', { className: 'pc-head' }, txt('h3', `${label}: ${q.project}`), flag(q.status)), m.note && txt('p', m.note, q.status === 'failed' ? 'doubt' : ''), out ? [txt('p', m.title), q.scheduled_at && txt('small', when(q.scheduled_at))].filter(Boolean).reduce((x, y) => (x.append(y), x), el('div')) : el('div', {}, a, b, q.platform === 'youtube' && c, q.platform === 'facebook' && d, q.platform === 'facebook' && linked && load, done.has(q.project_id) && linked && f,
          m.unsure ? btn("It isn't there. Let me try again", this.act(() => call(`/publishing/${q.id}/not-there`, 'POST'))) : el('div', { className: 'acts' }, btn('Save the draft', this.act(save, 'Saved.')), done.has(q.project_id) ? linked && btn(`Post to ${label}`, this.act(post), 'btn') : txt('small', 'You can post after you approve the finished video.'))));
      })];
  }

  async analytics() {
    const d = await call('/analytics'); const tile = (b, s) => el('div', { className: 'tile' }, txt('b', String(b)), txt('small', s)); const row = (...x) => el('tr', {}, ...x.map((v) => txt('td', String(v)))); const table = (head, rows) => el('table', { className: 'pc-table' }, el('tr', {}, ...head.map((h) => txt('th', h))), ...rows);
    return [el('div', { className: 'tiles' }, tile(d.projects.total, 'projects'), tile(d.projects.completed || 0, 'finished'), tile(d.tasks.completed || 0, 'tasks completed'), tile(d.tasks.failed || 0, 'tasks failed'), tile((d.ai.input_tokens + d.ai.output_tokens).toLocaleString('en-US'), 'AI tokens'), tile(d.ai.cost === null ? (d.ai.calls ? 'Unknown' : '$0') : usd(d.ai.cost), d.ai.unpriced ? `estimated, without ${d.ai.unpriced} calls that have no known price` : 'estimated AI cost')),
      card(txt('h3', 'Time for each step'), table(['Step', 'Times', 'Average'], d.steps.map((s) => row(s.title, s.times, `${s.seconds.toFixed(s.seconds < 10 ? 1 : 0)} s`)))), card(txt('h3', 'AI models'), table(['Model', 'Calls', 'Tokens', 'Cost'], d.models.map((m) => row(m.model, m.calls, m.tokens.toLocaleString('en-US'), usd(m.cost))))),
      txt('p', "Everything here is counted from the team's own work. Views are in Board, Stats, after you connect YouTube.", 'hint')];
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
