// The team chart: who reports to whom, who is busy, and the order the work goes in.
import { AGENTS, FLOW } from './agents.js';
import { avatar } from './characters.js';

const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`;
const TICK = 'M9.500 17.500l-5-5 1.800-1.800 3.200 3.200 8.200-8.200 1.800 1.800z';
const TIERS = [['nofie', 'cloud', 'bitong'], ['sachi'], ['bruno', 'oreo', 'casper', 'cooper'], ['tofu', 'fluppy']];
const LINKS = [['nofie', 'cloud'], ['cloud', 'bitong'], ['nofie', 'sachi'], ['cloud', 'sachi'], ['bitong', 'sachi'], ['sachi', 'bruno'], ['sachi', 'oreo'], ['sachi', 'casper'], ['sachi', 'cooper'], ['bruno', 'tofu'], ['cooper', 'fluppy'], ['tofu', 'fluppy']];

export class Chart {
  constructor(host, onTap, onAlert) {
    const count = Object.keys(AGENTS).length;
    const card = (id) => { const a = AGENTS[id]; return `<div class="slot"><button type="button" class="card-bot" data-bot="${id}" style="--c:${a.color}"><span class="head">${avatar(id)}</span><span class="tag-bot"><i>${icon(a.icon)}</i><b>${a.name}</b><small>${a.role.replace('&', '&amp;')}</small></span><span class="skills">${a.skills.join(' • ')}</span><span class="busy-now">At the desk</span></button><button type="button" class="bang" data-alert="${id}" data-tone="gray"><b>!</b><em></em></button></div>`; };
    this.box = Object.assign(document.createElement('div'), { className: 'chart' });
    this.box.innerHTML = `<div class="chart-top"><span class="dots" aria-hidden="true"></span><span>24/7 AI Office Canvas</span><span class="pill">${count} Active Bots</span></div>
      <div class="tree"><svg class="links" aria-hidden="true"></svg>${TIERS.map((t) => `<div class="tier n${t.length}">${t.map(card).join('')}</div>`).join('')}</div>
      <div class="flow"><b>${icon(TICK)}AI production workflow</b><ol>${FLOW.map((id) => `<li data-step="${id}">${AGENTS[id].name}</li>`).join('')}</ol><small>Sachi monitors the workflow and ensures quality in every step.</small></div>`;
    host.append(this.box);
    for (const type of ['pointerdown', 'wheel']) this.box.addEventListener(type, (e) => e.stopPropagation()); // don't turn the 3D office behind it
    this.box.addEventListener('click', (e) => { e.stopPropagation(); const call = e.target.closest('[data-alert]'); if (call) { onAlert(call.dataset.alert); return; } const id = e.target.closest('[data-bot]')?.dataset.bot; if (id) onTap(id); });
    new ResizeObserver(() => this.wire()).observe(this.box.querySelector('.tree'));
  }

  each(id, fn) { this.box.querySelectorAll(`[data-bot=${id}],[data-step=${id}]`).forEach(fn); }

  set(id, state) {
    this.each(id, (n) => { if (state !== 'work' && n.classList.contains('on')) n.classList.add('ok'); n.classList.toggle('on', state === 'work'); });
  }

  /** What they are doing right now, on their card. */
  now(id, text) { this.box.querySelector(`[data-bot=${id}] .busy-now`).textContent = text; }

  /** A new job: nobody has finished their part yet. */
  reset() { this.box.querySelectorAll('.ok').forEach((n) => n.classList.remove('ok')); }

  /** Dashed lines from card to card, measured so they fit any screen. */
  wire() {
    const svg = this.box.querySelector('.links'); const o = svg.getBoundingClientRect();
    if (!o.width) return;
    const at = (id) => { const r = this.box.querySelector(`[data-bot=${id}]`).getBoundingClientRect(); return { l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top, x: (r.left + r.right) / 2 - o.left, y: (r.top + r.bottom) / 2 - o.top }; };
    svg.innerHTML = LINKS.map(([from, to]) => {
      const a = at(from); const b = at(to); let d;
      const tier = TIERS.findIndex((t) => t.includes(from)); const side = Math.sign(Math.round(a.x - b.x));
      if (TIERS[tier].includes(to)) d = `M${a.r} ${a.y}H${b.l}`;
      else if (to === 'sachi') { d = a.x > b.l && a.x < b.r ? `M${a.x} ${a.b}V${b.t}` : `M${a.x} ${a.b}V${b.y}H${side < 0 ? b.l : b.r}`; } // beside her card when there is room
      else { const y = a.b + (from === 'sachi' ? 9 : 7); const x = b.x + side * Math.min(34, (b.r - b.l) / 2 - 6); d = `M${a.x} ${a.b}V${y}H${x}V${b.t}`; }
      return `<path d="${d}"/>`;
    }).join('');
  }
}
