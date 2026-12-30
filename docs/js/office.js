// The living office: agents walk between their own offices, the coffee shop and the pickleball court.
import { AGENTS } from './agents.js';
import { figure } from './characters.js';

const W = 390;
const H = 404;
const SPEED = { walk: 58, run: 175 };
const ROOMS = {
  sachi: { x: 0, y: 0, wall: '#f2ab9b', job: 'Manager' },
  nofie: { x: 130, y: 0, wall: '#9fd3cd', job: 'Research' },
  cloud: { x: 260, y: 0, wall: '#c8b8ee', job: 'Scripts' },
  bruno: { x: 0, y: 160, wall: '#aebdeb', job: 'Video' },
  oreo: { x: 130, y: 160, wall: '#f3b9cb', job: 'Marketing' },
};

/* ---------- Walkable map ---------- */
const NODES = {
  hall0: [112, 146], hall1: [242, 146], hall2: [370, 146],
  cafe: [370, 252], gate: [370, 301], pathR: [300, 301], pathL: [92, 301],
  cafe1: [280, 263], cafe2: [328, 263], cafe3: [345, 234],
  court1: [112, 350], court2: [278, 350], court3: [52, 391], court4: [338, 391],
};
const EDGES = [
  ['hall0', 'hall1'], ['hall1', 'hall2'], ['hall2', 'cafe'], ['cafe', 'gate'], ['gate', 'pathR'], ['pathR', 'pathL'],
  ['cafe', 'cafe1'], ['cafe', 'cafe2'], ['cafe', 'cafe3'], ['pathL', 'court1'], ['pathL', 'court3'], ['pathR', 'court2'], ['pathR', 'court4'],
];
for (const [id, r] of Object.entries(ROOMS)) {
  NODES[id] = [r.x + 53, r.y + 99];
  NODES[`${id}Side`] = [r.x + 112, r.y + 99];
  EDGES.push([id, `${id}Side`], [`${id}Side`, `hall${r.x / 130}`]);
}

/** Shortest list of nodes from one place to another, both included. */
export function route(from, to) {
  const best = { [from]: 0 };
  const back = {};
  const open = [from];
  while (open.length) {
    open.sort((a, b) => best[a] - best[b]);
    const n = open.shift();
    if (n === to) break;
    for (const [a, b] of EDGES) {
      const next = a === n ? b : b === n ? a : null;
      if (!next) continue;
      const d = best[n] + Math.hypot(NODES[n][0] - NODES[next][0], NODES[n][1] - NODES[next][1]);
      if (d < (best[next] ?? Infinity)) { best[next] = d; back[next] = n; open.push(next); }
    }
  }
  const path = [to];
  while (path[0] !== from) path.unshift(back[path[0]]);
  return path;
}

/** Where agents without a task spend their break. Pickleball needs two or four players; the rest get coffee. */
export function breakPlan(free, random = Math.random) {
  const ids = [...free].sort(() => random() - 0.5);
  const players = ids.length >= 4 && random() > 0.4 ? 4 : ids.length >= 2 ? 2 : 0;
  return Object.fromEntries(ids.map((id, i) => [id, i < players ? `court${i + 1}` : `cafe${i - players + 1}`]));
}

/* ---------- Drawing ---------- */
const rect = (x, y, w, h, fill, rx = 0, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${more}/>`;
const plant = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0-8C-12-12-11-24-7-25 -4-22-1-18 0-12 0-22 3-29 7-29 11-22 7-12 0-8z" fill="#3c8f5a"/><path d="M-6-9H6L4 0H-4z" fill="#b5552f"/></g>`;
const DECOR = {
  sachi: rect(14, 9, 40, 25, '#fff', 2) + '<path d="M19 29l8-8 7 4 14-11" fill="none" stroke="#d63c22" stroke-width="2.5"/>' + plant(12, 66),
  nofie: ['#d63c22', '#2b1650', '#ffc42e', '#1c7c7c', '#6d4bc3', '#d63c22', '#2f3f8f'].map((c, i) => rect(14 + i * 6, 12 + (i % 3), 5, 16 - (i % 3), c)).join('') + rect(11, 28, 46, 3, '#7a4a2b') + rect(11, 44, 46, 3, '#7a4a2b') + ['#2f3f8f', '#ffc42e', '#d63c22', '#1c7c7c', '#b8341d'].map((c, i) => rect(15 + i * 7, 32, 6, 12, c)).join(''),
  cloud: rect(12, 9, 44, 28, '#bfe6ff', 3, 'stroke="#fff" stroke-width="3"') + '<g fill="#fff"><circle cx="28" cy="25" r="5"/><circle cx="35" cy="22" r="7"/><circle cx="42" cy="26" r="4"/></g>' + plant(12, 66),
  bruno: rect(12, 10, 44, 27, '#160a26', 3) + '<path d="M29 17l13 6.500-13 6.500z" fill="#fff"/>' + '<g stroke="#2b1650" stroke-width="2"><path d="M14 58l-6 16M14 58l6 16"/></g>' + rect(6, 47, 17, 11, '#2b1650', 2),
  oreo: rect(12, 9, 17, 22, '#fff', 1, 'transform="rotate(-4 20 20)"') + rect(35, 9, 19, 25, '#ffc42e', 1, 'transform="rotate(3 44 20)"') + '<path d="M20 25c-9-6-4-11 0-7 4-4 9 1 0 7z" fill="#d63c22"/><path d="M39 23h4l6-5v14l-6-5h-4z" fill="#2b1650"/>' + plant(12, 66),
};
const planks = (y, h) => rect(0, y, 130, h, '#dfbd95') + [0, 1, 2, 3, 4].map((i) => `<path d="M0 ${y + 14 + i * 15}H130" stroke="#cda578" stroke-width="1"/>`).join('');

function room(id) {
  const r = ROOMS[id];
  const back = r.y ? rect(97, 6, 30, 46, '#efe6db', 2) + rect(100, 9, 24, 43, '#cfc3b4', 1) : rect(72, 9, 50, 26, '#d8f1ff', 2, 'stroke="#fff" stroke-width="3"') + '<path d="M97 9v26" stroke="#fff" stroke-width="2"/>';
  return `<g transform="translate(${r.x} ${r.y})">${planks(52, 72)}${rect(0, 0, 130, 52, r.wall)}${rect(0, 49, 130, 4, '#fff')}${DECOR[id]}${back}
    <ellipse cx="60" cy="106" rx="50" ry="14" fill="${r.wall}" opacity=".7"/></g>`;
}
const desk = (id) => `<g data-desk="${id}" transform="translate(${ROOMS[id].x} ${ROOMS[id].y})">
  ${rect(20, 86, 74, 7, '#a9693c', 2)}${rect(23, 93, 68, 21, '#8b4a24', 2)}
  <text x="57" y="102.500" class="plate">${AGENTS[id].name}</text><text x="57" y="111" class="job">${ROOMS[id].job}</text>
  ${rect(66, 71, 23, 15, '#2b1650', 2)}<rect class="scr" x="68" y="73" width="19" height="11" rx="1"/>${rect(26, 80, 6, 6, '#fff', 1)}</g>`;
const front = (id) => { const { x, y } = ROOMS[id]; return `<g transform="translate(${x} ${y})">${rect(0, 114, 96, 10, '#e9f6fb', 0, 'opacity=".55"')}${rect(0, 122, 96, 3, '#fff')}${rect(94, 104, 3, 21, '#fff')}</g>`; };

const BACKDROP = `${rect(0, 0, W, H, '#5aa870')}${rect(0, 124, W, 36, '#eee7dd')}
  ${[...Array(12)].map((_, i) => `<path d="M${i * 34} 124v36" stroke="#ddd2c4"/>`).join('')}<path d="M0 142H390" stroke="#ddd2c4"/>
  ${Object.keys(ROOMS).map(room).join('')}
  <g transform="translate(260 160)">${rect(0, 52, 130, 74, '#c9a27c')}${[0, 1, 2, 3, 4].flatMap((r) => [...Array(9)].map((_, c) => ((r + c) % 2 ? '' : rect(c * 15, 52 + r * 15, Math.min(15, 130 - c * 15), r === 4 ? 14 : 15, '#ead3b8')))).join('')}
    ${rect(0, 0, 130, 52, '#245a4c')}${rect(0, 49, 130, 4, '#17443a')}<text x="46" y="14" class="sign">COFFEE</text>
    ${rect(10, 19, 30, 19, '#16261f', 1)}<path d="M14 24h14M14 28h20M14 32h17" stroke="#e8f0ea" stroke-width="1.500"/>${rect(97, 6, 30, 46, '#efe6db', 2)}${rect(100, 9, 24, 43, '#cfc3b4', 1)}</g>
  ${[128, 258].map((x) => rect(x, 0, 4, 125, '#fff') + rect(x, 160, 4, 127, '#fff')).join('')}
  ${rect(0, 286, W, 26, '#e7d7bd')}
  ${rect(20, 315, 350, 86, '#2b6cb0', 2, 'stroke="#fff" stroke-width="2"')}${rect(148, 316, 94, 84, '#d9643f')}
  <path d="M148 315v86M242 315v86M20 358H148M242 358H370" stroke="#fff" stroke-width="2"/>`;

// Things agents can walk behind; the number is where they touch the floor.
const PROPS = [
  ...Object.entries(ROOMS).flatMap(([id, r]) => [[r.y + 112, desk(id)], [r.y + 125, front(id)]]),
  [226, `<g transform="translate(264 196)">${rect(0, 8, 66, 5, '#e8d2b2', 1)}${rect(2, 13, 62, 16, '#7a4a2b', 1)}${rect(8, -8, 21, 16, '#c9d1d6', 2)}${rect(11, -5, 15, 4, '#2b1650', 1)}<g fill="#fff">${rect(38, 2, 6, 6, '#fff', 1)}${rect(47, 2, 6, 6, '#fff', 1)}</g></g>`],
  [272, `<ellipse cx="304" cy="257" rx="17" ry="6" fill="#fff"/>${rect(302, 259, 4, 15, '#7a4a2b')}<ellipse cx="304" cy="274" rx="9" ry="3" fill="#7a4a2b"/>${rect(294, 249, 6, 6, '#d63c22', 1)}${rect(308, 249, 6, 6, '#d63c22', 1)}`],
  [286, `${rect(260, 276, 92, 10, '#e9f6fb', 0, 'opacity=".5"')}${rect(260, 284, 92, 3, '#fff')}`],
  [380, `<g>${rect(193, 306, 4, 95, '#2b1650', 2)}<path d="M195 311v78" stroke="#fff" stroke-width="7" stroke-dasharray="2 2" opacity=".9"/></g>`],
];

export class Office {
  constructor(host, onTap) {
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="The office">${BACKDROP}<g class="live"></g><g class="ball" visibility="hidden"><ellipse class="bs" rx="3.500" ry="1.500" opacity=".3"/><circle class="bb" r="3.600" fill="#e6f23c" stroke="#7f8a12" stroke-width=".8"/></g>
      ${Object.entries(ROOMS).map(([id, r]) => `<rect class="tap" data-agent="${id}" x="${r.x + 2}" y="${r.y + 2}" width="126" height="120" rx="6" tabindex="0" role="button" aria-label="${AGENTS[id].name}, ${AGENTS[id].role.replace('&', '&amp;')}"/>`).join('')}</svg>`;
    this.host = host;
    this.live = host.querySelector('.live');
    this.ball = host.querySelector('.ball');
    const node = (html) => { const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.innerHTML = html; return g; };
    this.items = PROPS.map(([y, html]) => ({ y, node: node(html) }));
    this.agents = Object.keys(AGENTS).map((id) => {
      const a = { id, x: NODES[id][0], y: NODES[id][1], at: id, path: [], task: null, state: 'idle', side: 1, swing: 0, node: node(`${figure(id)}<text class="tag" y="9">${AGENTS[id].name}</text><g class="dots"><rect x="-15" y="-78" width="30" height="15" rx="7.500" fill="#fff"/><circle cx="-7" cy="-70.500" r="2.200"/><circle cy="-70.500" r="2.200"/><circle cx="7" cy="-70.500" r="2.200"/></g>`) };
      a.node.dataset.agent = id;
      a.node.classList.add('walker');
      a.legs = a.node.querySelectorAll('.leg'); a.fig = a.node.querySelector('.fig'); a.arms = a.node.querySelectorAll('.arm');
      this.items.push(a);
      return a;
    });
    const tap = (e) => { const id = e.target.closest('[data-agent]')?.dataset.agent; if (id) onTap(id); };
    host.addEventListener('click', tap);
    host.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(e); } });
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.nextBreak = 2.5; // everyone starts at the desk, then goes on break
    this.rally = null;
    this.last = performance.now();
    this.draw();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (host.offsetParent) this.step(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** work = go to the desk; done = finish up, then take a break. */
  set(id, state) {
    const a = this.agents.find((x) => x.id === id);
    if (state === 'work') {
      a.leave = 0;
      if (a.state === 'work') return;
      a.state = 'work';
      this.go(a, id);
      this.nextBreak = Math.min(this.nextBreak, 0.6); // the others may need a new pickleball partner
    } else if (a.state === 'work') a.leave = 4;
  }

  /** Pitik ng daliri: takbo lahat sa sariling desk at doon muna nang isang minuto at kalahati. */
  gather() {
    this.hold = 90;
    for (const a of this.agents) if (a.state === 'idle') { a.hurry = true; if (a.at !== a.id || a.path.length) this.go(a, a.id); }
  }

  where(id) {
    const a = this.agents.find((x) => x.id === id);
    if (a.path.length) return a.state === 'work' ? 'running to the desk' : 'walking';
    if (a.at === id) return a.state === 'work' ? 'working' : 'at the desk';
    return a.at.startsWith('court') ? 'playing pickleball' : 'at the coffee shop';
  }

  go(a, to) {
    // Mid-walk, finish the current stretch first so nobody cuts through a wall.
    const from = a.path[0] || a.at;
    a.path = route(from, to).slice(a.path.length ? 0 : 1);
    if (this.still.matches) { a.path = []; a.at = to; [a.x, a.y] = NODES[to]; }
  }

  step(dt) {
    this.t = (this.t || 0) + dt;
    for (const a of this.agents) {
      if (a.leave && !a.path.length && (a.leave -= dt) <= 0) { a.leave = 0; a.state = 'idle'; this.nextBreak = Math.min(this.nextBreak, 0.3); }
      let left = SPEED[a.state === 'work' || a.hurry ? 'run' : 'walk'] * dt;
      while (left > 0 && a.path.length) {
        const [tx, ty] = NODES[a.path[0]];
        const d = Math.hypot(tx - a.x, ty - a.y);
        if (Math.abs(tx - a.x) > 1) a.side = Math.sign(tx - a.x);
        if (d <= left) { a.x = tx; a.y = ty; a.at = a.path.shift(); left -= d; } else { a.x += ((tx - a.x) / d) * left; a.y += ((ty - a.y) / d) * left; left = 0; }
      }
      a.swing = Math.max(0, a.swing - dt * 3.5);
    }
    if (this.hold > 0) this.hold -= dt;
    else if ((this.nextBreak -= dt) <= 0) {
      for (const a of this.agents) a.hurry = false;
      this.nextBreak = 18 + Math.random() * 10;
      const plan = breakPlan(this.agents.filter((a) => a.state === 'idle').map((a) => a.id));
      for (const a of this.agents) if (plan[a.id]) this.go(a, plan[a.id]);
    }
    this.play(dt);
    this.draw();
  }

  play(dt) {
    const team = (...slots) => this.agents.filter((a) => !a.path.length && slots.includes(a.at));
    const L = team('court1', 'court3');
    const R = team('court2', 'court4');
    const on = L.length && R.length && !this.still.matches;
    this.ball.setAttribute('visibility', on ? 'visible' : 'hidden');
    if (!on) { this.rally = null; return; }
    const any = (list) => list[Math.floor(Math.random() * list.length)];
    if (!this.rally || ![...L, ...R].includes(this.rally.to)) this.rally = { from: any(L), to: any(R), k: 0 };
    const r = this.rally;
    if ((r.k += dt / 0.95) >= 1) { const hitter = r.to; hitter.swing = 1; Object.assign(r, { from: hitter, to: any(L.includes(hitter) ? R : L), k: 0 }); }
    const hand = (a) => a.x + (a.x < W / 2 ? 24 : -24);
    const x = hand(r.from) + (hand(r.to) - hand(r.from)) * r.k;
    const y = r.from.y + (r.to.y - r.from.y) * r.k;
    this.ball.querySelector('.bs').setAttribute('transform', `translate(${x} ${y})`);
    this.ball.querySelector('.bb').setAttribute('transform', `translate(${x} ${y - 22 - 40 * 4 * r.k * (1 - r.k) * 0.8})`);
  }

  draw() {
    const t = this.t || 0;
    for (const [i, a] of this.agents.entries()) {
      const moving = a.path.length > 0;
      const court = !moving && a.at.startsWith('court');
      const typing = !moving && (a.state === 'work' || (a.hurry && a.at === a.id));
      const pace = t * (a.state === 'work' || a.hurry ? 17 : 9) + i;
      const side = court ? (a.x < W / 2 ? 1 : -1) : moving ? a.side : 1;
      const lift = moving ? Math.abs(Math.sin(pace)) * 2.5 : typing ? Math.abs(Math.sin(t * 9 + i)) * 1.6 : court ? Math.abs(Math.sin(t * 5 + i)) * 2 : Math.sin(t * 2 + i) * 0.6;
      a.node.setAttribute('transform', `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)})`);
      a.fig.setAttribute('transform', `translate(0 ${((!moving && a.at === a.id ? 9 : 0) - lift).toFixed(1)}) scale(${side} 1) rotate(${moving ? (Math.sin(pace) * 2.5).toFixed(1) : 0})`);
      const stride = moving ? Math.sin(pace) * 26 : 0;
      a.legs[0].setAttribute('transform', `rotate(${stride.toFixed(1)} 52 112)`);
      a.legs[1].setAttribute('transform', `rotate(${(-stride).toFixed(1)} 68 112)`);
      const cafe = !moving && a.at.startsWith('cafe');
      const sway = Math.sin(t * 2 + i) * 4;
      // Degrees from hanging straight down: [left, right]
      const [l, rt] = moving ? [-stride * 1.3, stride * 1.3] : typing ? [-38 + Math.sin(t * 22 + i) * 9, 38 + Math.cos(t * 22 + i) * 9]
        : court ? [35, -75 - Math.sin(a.swing * Math.PI) * 85] : cafe ? [14 + sway, -150 + sway] : [14, -14];
      a.arms[0].setAttribute('transform', `rotate(${l.toFixed(1)} 41 81)`);
      a.arms[1].setAttribute('transform', `rotate(${rt.toFixed(1)} 79 81)`);
      a.node.classList.toggle('rush', moving && (a.state === 'work' || a.hurry));
      a.node.classList.toggle('court', court);
      a.node.classList.toggle('coffee', cafe);
      a.node.classList.toggle('typing', typing);
      this.host.querySelector(`[data-desk=${a.id}]`)?.classList.toggle('on', typing);
    }
    const order = [...this.items].sort((a, b) => a.y - b.y);
    const key = order.map((o) => this.items.indexOf(o)).join();
    if (key !== this.order) { this.order = key; this.live.append(...order.map((o) => o.node)); }
  }
}
