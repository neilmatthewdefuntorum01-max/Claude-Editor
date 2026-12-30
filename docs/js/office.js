// The living office: agents walk between their own offices, the coffee stations, the garden and the pickleball court.
import { AGENTS } from './agents.js';
import { Chart } from './chart.js';
import { avatar } from './characters.js';
import { ROOMS, ROOM } from './office-map.js';

const SPEED = { walk: 2.6, run: 8 }; // metres a second
const NET = 7.2;

/* ---------- Walkable map, in metres from the back left corner of the island ---------- */
const NODES = {
  hall0: [4.1, 4.8], hall1: [8.9, 4.8], hall2: [13.7, 4.8], station1: [1.95, 4.8],
  station2: [12.9, 12.1], gate: [13.4, 10.3], pathR: [10.2, 10.3], pathL: [4.2, 10.3], cornerL: [1, 10.3],
  court1: [4.2, 12.4], court2: [10.2, 12.4], court3: [3.1, 13.9], court4: [11.3, 13.9],
  gardenR: [13.4, 16.93], gardenL: [1, 16.93], walk: [7.3, 16.93], lane: [8.7, 17.1], stand1: [9.75, 17.3], stand2: [11.2, 17.3], garden1: [6.4, 17.45], garden2: [2.9, 17.0],
  plaza: [8.7, 20.4], plazaC: [7.2, 20.4], mid: [7.2, 24.6], cross: [7.2, 28.5], lounge: [4.6, 24.9], ps1: [2.4, 24.3], ps2: [4.0, 24.3], hall3: [9.1, 24.6], hall4: [11.9, 24.6], arc1: [9.0, 23.35], arc2: [10.45, 23.35], arc3: [11.9, 23.35], arc4: [13.35, 23.35],
  rc1: [5.0, 28.75], sideR: [13.4, 28.5], endR: [13.4, 34.7], rc2: [8.9, 34.6],
};
const EDGES = [
  ['station1', 'hall0'], ['hall0', 'hall1'], ['hall1', 'hall2'], ['tofuSide', 'gate'], ['gate', 'station2'], ['gate', 'pathR'], ['pathR', 'pathL'], ['pathL', 'cornerL'],
  ['pathL', 'court1'], ['pathL', 'court3'], ['pathR', 'court2'], ['pathR', 'court4'],
  ['gate', 'gardenR'], ['cornerL', 'gardenL'], ['gardenR', 'stand2'], ['stand2', 'stand1'], ['stand1', 'lane'], ['lane', 'walk'], ['walk', 'garden1'], ['garden1', 'garden2'], ['garden2', 'gardenL'],
  ['lane', 'plaza'], ['plaza', 'plazaC'], ['plazaC', 'mid'], ['mid', 'cross'], ['mid', 'lounge'], ['lounge', 'ps1'], ['lounge', 'ps2'], ['mid', 'hall3'], ['hall3', 'hall4'], ['hall3', 'arc1'], ['hall3', 'arc2'], ['hall4', 'arc3'], ['hall4', 'arc4'],
  ['cross', 'rc1'], ['cross', 'sideR'], ['sideR', 'endR'], ['endR', 'rc2'],
];
/** Where a break can be spent besides the court, and what each spot looks at. */
const REST = {
  station1: [0, 4.8], station2: [14.4, 12.1], stand1: [9.75, 15], stand2: [11.2, 15], garden1: [7.3, 18.6], garden2: [3.9, 18.4],
  ps1: [2.7, 22], ps2: [3.7, 22], arc1: [9.0, 21.6], arc2: [10.45, 21.6], arc3: [11.9, 21.6], arc4: [13.35, 21.6], rc1: [6.2, 31.65], rc2: [8.0, 31.65],
};
const GAMES = { ps: 'playing PlayStation', arc: 'playing at the arcade', rc: 'racing RC cars' };
const gameAt = (at) => Object.keys(GAMES).find((g) => new RegExp(`^${g}\\d`).test(at)) || '';
for (const [id, [x, y]] of Object.entries(ROOMS)) {
  NODES[id] = [x + 2, y + 1.45];
  NODES[`${id}Side`] = [x + 4.1, y + 1.6];
  EDGES.push([id, `${id}Side`], [`${id}Side`, `hall${Math.round(x / 4.8)}`]);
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

/** Where agents without a task spend their break. Pickleball needs two or four players; the rest play in the game zone, get coffee or look after the garden. */
export function breakPlan(free, random = Math.random) {
  const ids = [...free].sort(() => random() - 0.5);
  const players = ids.length >= 4 && random() > 0.4 ? 4 : ids.length >= 2 ? 2 : 0;
  const spots = Object.keys(REST).sort(() => random() - 0.5);
  return Object.fromEntries(ids.map((id, i) => [id, i < players ? `court${i + 1}` : spots[i]]));
}

export class Office {
  constructor(host, onTap, onAlert) {
    host.innerHTML = Object.entries(AGENTS).map(([id, a]) => `<button type="button" class="walker" data-agent="${id}" aria-label="${a.name}, ${a.role.replace('&', '&amp;')}">${avatar(id)}<span>${a.name}</span><i></i></button><button type="button" class="bang" data-alert="${id}" hidden><b>!</b><em></em></button>`).join('') + '<button type="button" class="chat" aria-label="Chat with Sachi" aria-expanded="false" aria-controls="log composer"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="talk-on" d="M4 5h16v11H10l-5 4v-4H4z"/><path class="talk-off" d="M6 9l6 6 6-6"/></svg></button><p class="howto" aria-hidden="true">Drag to turn it 360°</p>';
    this.host = host;
    this.board = new Chart(host, onTap, onAlert);
    this.agents = Object.keys(AGENTS).map((id, i) => ({ id, x: NODES[id][0], y: NODES[id][1], at: id, path: [], state: 'idle', face: 0, swing: 0, phase: i * 1.1, tag: host.querySelector(`[data-agent=${id}]`), bang: host.querySelector(`[data-alert=${id}]`) }));
    this.chatting = host.querySelector('.chat');
    this.chatting.addEventListener('click', (e) => { e.stopPropagation(); this.chat(!host.classList.contains('small')); });
    host.addEventListener('click', (e) => { const call = e.target.closest('[data-alert]'); if (call) { onAlert(call.dataset.alert); return; } const id = e.target.closest('[data-agent]')?.dataset.agent || this.room(e); if (id) onTap(id); });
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

  /** The chat stays out of sight until it is needed; then the office makes room for it. */
  chat(open) { this.host.classList.toggle('small', open); this.chatting.setAttribute('aria-expanded', open); this.chatting.setAttribute('aria-label', open ? 'Hide the chat' : 'Chat with Sachi'); }

  /** Shows who is waiting for the user: { id: { tone, count } }. */
  alerts(all) {
    for (const [id, { tone, count }] of Object.entries(all)) {
      const name = AGENTS[id].name;
      for (const b of this.host.querySelectorAll(`[data-alert=${id}]`)) {
        b.dataset.tone = tone; b.lastElementChild.textContent = count > 1 ? count : ''; b.setAttribute('aria-label', count ? `${name} has ${count} pending` : `${name}: nothing pending`);
      }
      this.agents.find((a) => a.id === id).bang.hidden = !count;
    }
  }

  /** The team chart in place of the 3D office. */
  chart(on) { this.host.classList.toggle('charted', on); if (on) this.board.wire(); }

  /** The office under a tap. */
  room(e) {
    const [x, y] = this.scene?.at(e.clientX, e.clientY) || [-1, -1];
    return Object.keys(ROOMS).find((id) => { const [rx, ry] = ROOMS[id]; return x > rx && x < rx + ROOM[0] && y > ry && y < ry + ROOM[1]; });
  }

  /** work = go to the desk; done = finish up, then take a break. */
  set(id, state) {
    this.board.set(id, state);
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
    if (gameAt(a.at)) return GAMES[gameAt(a.at)];
    return a.at.startsWith('court') ? 'playing pickleball' : a.at.startsWith('garden') ? 'watering the garden' : 'at a coffee station';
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
        if (d > 0.01) a.face = Math.atan2(tx - a.x, ty - a.y);
        if (d <= left) { a.x = tx; a.y = ty; a.at = a.path.shift(); left -= d; } else { a.x += ((tx - a.x) / d) * left; a.y += ((ty - a.y) / d) * left; left = 0; }
      }
      a.swing = Math.max(0, a.swing - dt * 3.5);
    }
    if (!this.hold && (this.nextBreak -= dt) <= 0) {
      for (const a of this.agents) a.hurry = false;
      this.nextBreak = 44 + Math.random() * 12; // long enough to reach the race track and enjoy it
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
      a.garden = !moving && a.at.startsWith('garden') && a.at in REST;
      a.game = moving ? '' : gameAt(a.at);
      a.cafe = !moving && !a.garden && !a.game && a.at in REST;
      a.typing = Boolean(!moving && (a.state === 'work' || (a.hurry && a.at === a.id)));
      if (!moving) a.face = a.court ? (a.x < NET ? Math.PI / 2 : -Math.PI / 2) : a.cafe || a.garden || a.game ? Math.atan2(REST[a.at][0] - a.x, REST[a.at][1] - a.y) : 0;
      a.lift = still ? 0 : a.typing ? Math.abs(Math.sin(t * 9 + i)) * 0.05 : a.court || a.game ? Math.abs(Math.sin(t * 5 + i)) * 0.06 : 0;
      a.lean = moving ? (rush ? 0.24 : 0.13) : 0;
      a.mood = a.court || a.cafe || a.garden || a.game ? 'happy' : moving && rush ? 'busy' : 'calm';
      for (const c of ['court', 'garden', 'typing']) a.tag.classList.toggle(c, a[c]);
      a.tag.classList.toggle('coffee', a.cafe);
    }
    if (!this.host.classList.contains('charted')) this.scene?.draw(this.agents, this.shot, t, this.dt, still);
    for (const a of this.agents) if (!a.bang.hidden && this.scene) a.bang.style.transform = `${a.tag.style.transform} translateY(-22px)`; // just above the name
  }
}
