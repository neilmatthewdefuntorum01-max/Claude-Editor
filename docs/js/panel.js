// The floating panel behind each "!": what the agent needs, and the buttons that answer it.
import { AGENTS } from './agents.js';
import { avatar } from './characters.js';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const STATE = { red: 'Needs attention', yellow: 'Waiting for you', green: 'Ready for approval', gray: 'Nothing pending' };

export class Panel {
  /** view(alert) gives { need, ask, body, reply, buttons }; tell(agent, text) sends an instruction. */
  constructor(box, desk, { view, tell, busy }) {
    Object.assign(this, { box, desk, view, tell, busy, agent: null });
    box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  }

  open(agent) { this.agent = agent; this.render(); if (!this.box.open) this.box.showModal(); this.box.scrollTop = 0; }
  close() { if (this.box.open) this.box.close(); }

  render() {
    if (!this.agent) return;
    const typed = Object.fromEntries([...this.box.querySelectorAll('textarea[data-key]')].map((t) => [t.dataset.key, t.value]));
    const focus = this.box.open && this.box.contains(document.activeElement) ? document.activeElement.dataset.key : '';
    const { agent, desk } = this; const a = AGENTS[agent]; const list = desk.of(agent); const tone = desk.tone(agent);
    const head = el('header', { className: 'panel-head' }); head.innerHTML = avatar(agent);
    head.append(el('div', {}, el('h2', { id: 'panel-title', textContent: a.name }), el('p', { textContent: a.role })), el('button', { className: 'panel-x', type: 'button', ariaLabel: 'Close', textContent: '×', onclick: () => this.close() }));
    const state = el('p', { className: `state ${tone}`, textContent: `${STATE[tone]}${list.length ? ` (${list.length})` : ''}` });
    const order = { red: 0, yellow: 1, green: 2 };
    this.box.replaceChildren(head, state, ...[...list].sort((x, y) => order[x.tone] - order[y.tone]).map((x) => this.card(x, agent === 'sachi')), this.message(agent));
    for (const t of this.box.querySelectorAll('textarea[data-key]')) { if (typed[t.dataset.key]) t.value = typed[t.dataset.key]; if (focus && t.dataset.key === focus) t.focus(); }
    const off = this.busy(); if (off) this.box.querySelectorAll('.acts button, .tell button').forEach((b) => { b.disabled = true; });
    if (off) state.after(el('p', { className: 'hint', textContent: 'The team is working. The buttons come back when they finish.' }));
  }

  card(alert, named) {
    const v = this.view(alert);
    const box = v.reply && el('textarea', { rows: 2, placeholder: v.reply, ariaLabel: v.reply }); if (box) box.dataset.key = alert.id;
    const acts = el('div', { className: 'acts' }, ...v.buttons.map(([label, run, kind]) => el('button', {
      type: 'button', className: `btn${kind === 'main' ? '' : ' alt'}`, textContent: label,
      onclick: (e) => {
        if (kind === 'sure' && !e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to confirm'; return; }
        const text = box?.value.trim() || '';
        if (kind === 'reply' && !text) { box.focus(); return; }
        if (box) box.value = '';
        run(text);
      },
    })));
    const card = el('section', { className: `ask ${alert.tone}` }, named && el('b', { className: 'from', textContent: `${AGENTS[alert.agent].name}, ${AGENTS[alert.agent].role}` }),
      el('p', { className: 'need' }, el('strong', { textContent: 'Pending: ' }), v.need), v.ask && el('p', {}, el('strong', { textContent: 'Question: ' }), v.ask), v.body, box, acts);
    card.dataset.type = alert.type;
    return card;
  }

  message(agent) {
    const box = el('textarea', { rows: 2, placeholder: `Message ${AGENTS[agent].name}`, ariaLabel: `Message ${AGENTS[agent].name}` }); box.dataset.key = `to-${agent}`;
    const form = el('form', { className: 'tell' }, box, el('button', { className: 'btn', textContent: 'Send' }));
    form.onsubmit = (e) => { e.preventDefault(); const text = box.value.trim(); if (!text) return box.focus(); box.value = ''; this.close(); return this.tell(agent, text); };
    return form;
  }
}
