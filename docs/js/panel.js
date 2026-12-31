// The floating panel behind each "!": what the agent needs, and the buttons that answer it.
import { AGENTS } from './agents.js';
import { avatar } from './characters.js';

export const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const STATE = { red: 'Needs attention', yellow: 'Waiting for you', green: 'Ready for approval', gray: 'Nothing pending' };

export class Panel {
  /** view(alert) gives { need, ask, body, reply, buttons }; tell(agent, text) sends an instruction. */
  constructor(box, desk, { view, tell, busy, extra }) {
    Object.assign(this, { box, desk, view, tell, busy, extra, agent: null });
    box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  }

  open(agent) { this.agent = agent; if (!this.box.open) this.box.showModal(); this.render(); this.box.scrollTop = 0; }
  close() { if (this.box.open) this.box.close(); }

  render() {
    if (!this.agent) return;
    const typed = Object.fromEntries([...this.box.querySelectorAll('textarea[data-key]')].map((t) => [t.dataset.key, t.value]));
    const focus = this.box.open && this.box.contains(document.activeElement) ? document.activeElement.dataset.key : '';
    const { agent, desk } = this; const a = AGENTS[agent]; const list = desk.of(agent); const tone = desk.tone(agent);
    const head = el('header', { className: 'panel-head' }, el('h2', { id: 'panel-title', textContent: a.name }), list.length > 1 && el('span', { className: `flag ${tone}`, textContent: `${list.length} waiting` }),
      el('button', { className: 'panel-x', type: 'button', ariaLabel: 'Close', textContent: '×', onclick: () => this.close() }));
    const order = { red: 0, yellow: 1, green: 2 };
    const cards = [...list].sort((x, y) => order[x.tone] - order[y.tone]).map((x) => this.card(x));
    if (cards.length) cards.push(el('div', { className: 'sheet' }, this.message(agent)));
    else cards.push(this.says(agent, agent === 'sachi' ? 'Nothing is waiting for you. What should we make next?' : 'Nothing is waiting for you. What should I do next?', el('div', { className: 'sheet' }, el('span', { className: 'flag', textContent: STATE.gray }), this.message(agent))));
    this.box.replaceChildren(head, ...cards);
    for (const b of this.box.querySelectorAll('.rows [aria-pressed=true]')) b.parentElement.scrollTop = b.offsetTop - b.parentElement.offsetTop - 70; // keep the choice in sight
    for (const t of this.box.querySelectorAll('textarea[data-key]')) { if (typed[t.dataset.key]) t.value = typed[t.dataset.key]; if (focus && t.dataset.key === focus) t.focus(); }
    const off = this.busy(); if (off) this.box.querySelectorAll('.acts button, .tell button').forEach((b) => { b.disabled = true; });
    if (off) head.after(el('p', { className: 'hint', textContent: 'The team is working. The buttons come back when they finish.' }));
  }

  /** The bot and its speech bubble on top of a white card. */
  says(agent, text, sheet, props = {}) {
    const face = el('div', { className: 'face' }); face.innerHTML = avatar(agent);
    return el('section', { className: 'talks', ...props }, el('div', { className: 'speech' }, el('b', { textContent: `${AGENTS[agent].name}, ${AGENTS[agent].role}` }), el('p', { textContent: text })), face, sheet);
  }

  card(alert) {
    const card = this.make(alert.agent, { ...this.view(alert), tone: alert.tone, state: STATE[alert.tone], key: alert.id });
    card.dataset.type = alert.type; return card;
  }

  make(agent, v) {
    const box = v.reply && el('textarea', { rows: v.rows || 2, placeholder: v.reply, ariaLabel: v.reply }); if (box) box.dataset.key = v.key;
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
    return this.says(agent, v.ask || v.need, el('div', { className: 'sheet' }, el('span', { className: `flag ${v.tone}`, textContent: v.state }), v.ask && el('p', { className: 'need', textContent: v.need }), v.body, box, acts), { className: `talks ask ${v.tone}` });
  }

  message(agent) {
    const box = el('textarea', { rows: 2, placeholder: `Message ${AGENTS[agent].name}`, ariaLabel: `Message ${AGENTS[agent].name}` }); box.dataset.key = `to-${agent}`;
    const form = el('form', { className: 'tell' }, box, el('button', { className: 'btn', textContent: 'Send' }), this.extra?.(agent));
    form.onsubmit = (e) => { e.preventDefault(); const text = box.value.trim(); if (!text) return box.focus(); box.value = ''; this.close(); return this.tell(agent, text); };
    return form;
  }
}
