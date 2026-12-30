// The living office: agents walk between their own offices, the coffee shop and the pickleball court.
import { AGENTS } from './agents.js';
import { avatar } from './characters.js';

const SPEED = { walk: 1.8, run: 5.4 }; // metres a second
const NET = 6;
const ROOMS = { sachi: [0, 0], nofie: [4, 0], cloud: [8, 0], bruno: [0, 4.7], oreo: [4, 4.7] };

/* ---------- Walkable map, in metres from the back left corner of the island ---------- */
const NODES = {
  hall0: [3.35, 3.9], hall1: [7.35, 3.9], hall2: [11.35, 3.9],
  cafe: [11.35, 6.5], gate: [11.35, 8.4], pathR: [9.2, 8.75], pathL: [2.8, 8.75],
  cafe1: [8.65, 7], cafe2: [10.2, 7.15], cafe3: [10.35, 6.05],
  court1: [3.2, 10.1], court2: [8.8, 10.1], court3: [1.6, 11.6], court4: [10.4, 11.6],
};
const EDGES = [
  ['hall0', 'hall1'], ['hall1', 'hall2'], ['hall2', 'cafe'], ['cafe', 'gate'], ['gate', 'pathR'], ['pathR', 'pathL'],
  ['cafe', 'cafe2'], ['cafe2', 'cafe1'], ['cafe', 'cafe3'], ['pathL', 'court1'], ['pathL', 'court3'], ['pathR', 'court2'], ['pathR', 'court4'],
];
for (const [id, [x, y]] of Object.entries(ROOMS)) {
  NODES[id] = [x + 1.63, y + 1.05];
  NODES[`${id}Side`] = [x + 3.35, y + 1.2];
  EDGES.push([id, `${id}Side`], [`${id}Side`, `hall${x / 4}`]);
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

export class Office {
  constructor(host, onTap) {
    host.innerHTML = Object.entries(AGENTS).map(([id, a]) => `<button type="button" class="walker" data-agent="${id}" aria-label="${a.name}, ${a.role.replace('&', '&amp;')}">${avatar(id)}<span>${a.name}</span><i></i></button>`).join('') + '<p class="howto" aria-hidden="true">Drag to turn it 360°</p>';
    this.host = host;
    this.agents = Object.keys(AGENTS).map((id) => ({ id, x: NODES[id][0], y: NODES[id][1], at: id, path: [], state: 'idle', face: 0, swing: 0, roll: 0, tag: host.querySelector(`[data-agent=${id}]`) }));
    host.addEventListener('click', (e) => { const id = e.target.closest('[data-agent]')?.dataset.agent || this.room(e); if (id) onTap(id); });
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.nextBreak = 2.5; // everyone starts at the desk, then goes on break
    this.rally = null;
    this.last = performance.now();
    this.open();
    const loop = (now) => {
      requestAnimationFrame(loop);
      if (now - this.last < 30) return; // about 30 frames a second is smooth enough and easy on the battery
      const dt = Math.min(0.2, (now - this.last) / 1000);
      this.last = now;
      if (host.offsetParent) this.step(dt);
    };
    requestAnimationFrame(loop);
  }

  async open() {
    try {
      const [{ openOffice }, glb] = await Promise.all([import('../vendor/office3d.js'), fetch('art/office.glb').then((r) => { if (!r.ok) throw new Error(`office.glb: ${r.status}`); return r.arrayBuffer(); })]);
      this.scene = await openOffice(this.host, glb, Object.keys(AGENTS));
      this.host.classList.add('ready');
    } catch (e) { console.warn('3D office:', e); this.host.classList.add('flat'); } // no WebGL: the team stands in a row
  }

  /** The office under a tap. */
  room(e) {
    const [x, y] = this.scene?.at(e.clientX, e.clientY) || [-1, -1];
    return Object.keys(ROOMS).find((id) => { const [rx, ry] = ROOMS[id]; return x > rx && x < rx + 4 && y > ry && y < ry + 3.1; });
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

  /** Isang pitik: takbo lahat sa sariling desk, at doon muna hanggang magpahinga o may matapos na trabaho. */
  gather() {
    this.hold = true;
    for (const a of this.agents) if (a.state === 'idle') { a.hurry = true; if (a.at !== a.id || a.path.length) this.go(a, a.id); }
  }

  /** Dalawang pitik: pahinga ang lahat ng walang ginagawa. */
  rest() { this.hold = false; this.nextBreak = 0; }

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
    this.dt = dt;
    this.t = (this.t || 0) + dt;
    for (const a of this.agents) {
      if (a.leave && !a.path.length && (a.leave -= dt) <= 0) { a.leave = 0; a.state = 'idle'; this.hold = false; this.nextBreak = Math.min(this.nextBreak, 0.3); }
      let left = SPEED[a.state === 'work' || a.hurry ? 'run' : 'walk'] * dt;
      while (left > 0 && a.path.length) {
        const [tx, ty] = NODES[a.path[0]];
        const d = Math.hypot(tx - a.x, ty - a.y);
        a.roll += Math.min(d, left) / 0.21; // radians for the distance covered
        if (d > 0.01) a.face = Math.atan2(tx - a.x, ty - a.y);
        if (d <= left) { a.x = tx; a.y = ty; a.at = a.path.shift(); left -= d; } else { a.x += ((tx - a.x) / d) * left; a.y += ((ty - a.y) / d) * left; left = 0; }
      }
      a.swing = Math.max(0, a.swing - dt * 3.5);
    }
    if (!this.hold && (this.nextBreak -= dt) <= 0) {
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
    this.shot = null;
    if (!on) { this.rally = null; return; }
    const any = (list) => list[Math.floor(Math.random() * list.length)];
    if (!this.rally || ![...L, ...R].includes(this.rally.to)) this.rally = { from: any(L), to: any(R), k: 0 };
    const r = this.rally;
    if ((r.k += dt / 0.95) >= 1) { const hitter = r.to; hitter.swing = 1; Object.assign(r, { from: hitter, to: any(L.includes(hitter) ? R : L), k: 0 }); }
    const hand = (a) => a.x + (a.x < NET ? 0.75 : -0.75);
    this.shot = [hand(r.from) + (hand(r.to) - hand(r.from)) * r.k, 0.95 + 1.5 * 4 * r.k * (1 - r.k), r.from.y + (r.to.y - r.from.y) * r.k];
  }

  draw() {
    const t = this.t || 0;
    const still = this.still.matches;
    for (const [i, a] of this.agents.entries()) {
      const moving = a.path.length > 0;
      const rush = a.state === 'work' || a.hurry;
      a.court = !moving && a.at.startsWith('court');
      a.cafe = !moving && a.at.startsWith('cafe');
      a.typing = Boolean(!moving && (a.state === 'work' || (a.hurry && a.at === a.id)));
      if (!moving) a.face = a.court ? (a.x < NET ? Math.PI / 2 : -Math.PI / 2) : a.cafe ? Math.atan2(9.4 - a.x, 6.75 - a.y) : 0;
      a.lift = still ? 0 : moving ? Math.abs(Math.sin(t * (rush ? 17 : 9) + i)) * 0.03 : a.typing ? Math.abs(Math.sin(t * 9 + i)) * 0.05 : a.court ? Math.abs(Math.sin(t * 5 + i)) * 0.06 : 0;
      a.lean = moving ? (rush ? 0.1 : 0.04) : 0;
      a.mood = a.court || a.cafe ? 'happy' : moving && rush ? 'busy' : 'calm';
      for (const c of ['court', 'typing']) a.tag.classList.toggle(c, a[c]);
      a.tag.classList.toggle('coffee', a.cafe);
    }
    this.scene?.draw(this.agents, this.shot, t, this.dt, still);
  }
}
