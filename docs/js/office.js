// The living office: agents walk between their own offices, the break areas, the game zone and the five places on the east side.
import { AFFILIATE, AGENTS } from './agents.js';
import { Chart } from './chart.js';
import { avatar } from './characters.js';
import { officeOf, ROOMS } from './office-map.js';
import { FUN } from './play.js';
import { BOX, CHEERS, newYear, PARTY, PARTY_EDGES } from './party.js';
import { EDGES as EAST, NODES as EASTERN, PLACES, SPOTS as REGULAR, TALK, alone, placeOf } from './places.js';

const SPOTS = { ...REGULAR, ...PARTY };

const SPEED = { stroll: 1, walk: 2.6, run: 8, party: 5 }; // metres a second
const NET = 7.2;

/* ---------- Walkable map, in metres from the back left corner of the island ---------- */
const NODES = {
  station1: [1.95, 1.55], pass0: [23.35, -1], passA: [23.35, 6.75], pass1: [23.35, 7.1], passB: [23.35, 13.5], pass2: [23.35, 15.2], passC: [23.35, 20.6], pass3: [23.35, 23.3], passD: [23.35, 28.6], pass4: [23.35, 31.4],
  station2: [12.9, 12.1], gate: [13.4, 10.3], pathR: [10.2, 10.3], pathL: [4.2, 10.3], cornerL: [1, 10.3],
  court1: [4.2, 12.4], court2: [10.2, 12.4], court3: [3.1, 13.9], court4: [11.3, 13.9],
  gardenR: [13.4, 16.93], gardenL: [1, 16.93], walk: [7.3, 16.93], lane: [8.7, 17.1], stand1: [9.75, 17.3], stand2: [11.2, 17.3], garden1: [6.4, 17.45], garden2: [2.9, 17.0],
  plaza: [8.7, 20.4], plazaC: [7.2, 20.4], mid: [7.2, 24.6], cross: [7.2, 28.5], lounge: [4.6, 24.9], ps1: [2.4, 24.3], ps2: [4.0, 24.3], hall3: [9.1, 24.6], hall4: [11.9, 24.6], arc1: [9.0, 23.35], arc2: [10.45, 23.35], arc3: [11.9, 23.35], arc4: [13.35, 23.35],
  rc1: [5.0, 28.75], sideR: [13.4, 28.5], endR: [13.4, 34.7], rc2: [8.9, 34.6], ...EASTERN, ...Object.fromEntries(Object.entries(PARTY).map(([id, s]) => [id, s.at])),
};
const EDGES = [
  ['station1', 'avL'], ['gate', 'station2'], ['gate', 'pathR'], ['pathR', 'pathL'], ['pathL', 'cornerL'],
  ['pathL', 'court1'], ['pathL', 'court3'], ['pathR', 'court2'], ['pathR', 'court4'],
  ['gate', 'gardenR'], ['cornerL', 'gardenL'], ['gardenR', 'stand2'], ['stand2', 'stand1'], ['stand1', 'lane'], ['lane', 'walk'], ['walk', 'garden1'], ['garden1', 'garden2'], ['garden2', 'gardenL'],
  ['lane', 'plaza'], ['plaza', 'plazaC'], ['plazaC', 'mid'], ['mid', 'cross'], ['mid', 'lounge'], ['lounge', 'ps1'], ['lounge', 'ps2'], ['mid', 'hall3'], ['hall3', 'hall4'], ['hall3', 'arc1'], ['hall3', 'arc2'], ['hall4', 'arc3'], ['hall4', 'arc4'],
  ['cross', 'rc1'], ['cross', 'sideR'], ['sideR', 'endR'], ['endR', 'rc2'], ['laneA', 'passA'], ['laneB', 'passB'], ['av4', 'passC'], ['av6', 'passD'], ...['pass0', 'passA', 'pass1', 'passB', 'pass2', 'passC', 'pass3', 'passD', 'pass4'].map((n, i, all) => [n, all[i + 1]]).filter(([, n]) => n),
  ['nofieDoor', 'cloudDoor'], ['cloudDoor', 'av0'], ['av0', 'bitongDoor'], ['bitongDoor', 'pass0'], ['pass0', 'cooperDoor'], ['pass1', 'oreoDoor'], ['pass2', 'casperDoor'], ['pass3', 'tofuDoor'], ['pass4', 'fluppyDoor'], ['sachiDoor', 'pathL'], ['sachiDoor', 'pathR'], ['brunoDoor', 'pathR'], ['brunoDoor', 'gate'], ['mijoDoor', 'avN'], ['avN', 'bobDoor'], ...EAST, ...PARTY_EDGES,
];
/** Where a break can be spent besides the court, and what each spot looks at. */
const REST = {
  station1: [0, 1.55], station2: [14.4, 12.1], stand1: [9.75, 15], stand2: [11.2, 15], garden1: [7.3, 18.6], garden2: [3.9, 18.4],
  ps1: [2.7, 22], ps2: [3.7, 22], arc1: [9.0, 21.6], arc2: [10.45, 21.6], arc3: [11.9, 21.6], arc4: [13.35, 21.6], rc1: [6.2, 31.65], rc2: [8.0, 31.65],
  ...Object.fromEntries(Object.entries(REGULAR).filter(([id]) => placeOf(id) !== 'meet').map(([id, s]) => [id, s.look])), // meetings are for when Sachi calls one
};
const GAMES = { ps: 'Playing PlayStation', arc: 'Playing at the arcade', rc: 'Racing RC cars' };
const SHORT = { Working: 'Working', 'At the desk': 'At desk', 'Running to the desk': 'To desk', 'Playing PlayStation': 'PlayStation', 'Playing at the arcade': 'Arcade', 'Racing RC cars': 'RC race', 'Playing pickleball': 'Pickleball', 'Watering the garden': 'Garden', 'Having coffee': 'Coffee', 'Calling a meeting': 'Leading' }; // on the small name tag
const gameAt = (at) => Object.keys(GAMES).find((g) => new RegExp(`^${g}\\d`).test(at)) || '';
for (const [id, [x, y]] of Object.entries(ROOMS)) {
  NODES[id] = [x + 3.2, y + 2.45];
  NODES[`${id}Side`] = [x + 5.2, y + 2.6];
  NODES[`${id}Door`] = [x + 5.1, y + 7.1]; // the lane outside
  EDGES.push([id, `${id}Side`], [`${id}Side`, `${id}Door`]);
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

/** Where agents without a task spend their break. Pickleball needs two or four players; the others often go somewhere together, or each picks a place. */
export function breakPlan(free, random = Math.random, taken = '', full = '') {
  const ids = [...free].sort(() => random() - 0.5);
  const players = taken.startsWith('court') ? 0 : ids.length >= 4 && random() > 0.6 ? 4 : ids.length >= 2 && random() > 0.45 ? 2 : 0;
  const spots = Object.keys(REST).filter((s) => s !== taken && (!full || placeOf(s) !== full)).sort(() => random() - 0.5);
  const together = ['eat', 'roof', 'film', 'gym'][Math.floor(random() * 4)];
  if (random() > 0.35) spots.sort((a, b) => (placeOf(b) === together) - (placeOf(a) === together));
  return Object.fromEntries(ids.map((id, i) => [id, i < players ? `court${i + 1}` : spots[i]]));
}

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** The owner's best scores, kept on this device. */
function best(spot, score) {
  try { const all = JSON.parse(localStorage.getItem('office-best') || '{}'); if (score === undefined) return all[spot] || 0; localStorage.setItem('office-best', JSON.stringify({ ...all, [spot]: score })); } catch { /* no storage: only this round counts */ }
  return 0;
}

export class Office {
  constructor(host, onTap, onAlert, onPlace, onWalk = () => {}, onMode = () => {}) {
    host.innerHTML = Object.entries(AGENTS).map(([id, a]) => `<button type="button" class="walker" data-agent="${id}" aria-label="${a.name}, ${a.role.replace('&', '&amp;')}">${avatar(id)}<span>${a.name}<small></small></span><i></i></button><button type="button" class="bang" data-alert="${id}" hidden><b>!</b><em></em></button><p class="said" data-said="${id}" aria-hidden="true" hidden></p>`).join('') + '<button type="button" class="chat" aria-label="Chat with Sachi" aria-expanded="false" aria-controls="log composer"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="talk-on" d="M4 5h16v11H10l-5 4v-4H4z"/><path class="talk-off" d="M6 9l6 6 6-6"/></svg></button><button type="button" class="send" aria-label="Send the team somewhere" aria-expanded="false" aria-controls="places"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.400"/></svg></button><div class="places" id="places" hidden></div><span class="you" hidden>You</span><div class="walk" hidden><div class="walk-top"><button type="button" data-walk="stop" hidden>Stop</button><button type="button" data-walk="third" aria-pressed="false">See my bot</button></div><div class="walk-do"><button type="button" class="near" hidden></button><button type="button" class="do" hidden></button></div><div class="hud" hidden><b role="status"></b><span class="meter" hidden><i></i><u></u></span></div><button type="button" class="hit" hidden></button><div class="stick" aria-hidden="true"><i></i></div></div><p class="howto" aria-hidden="true">Drag to turn it 360°</p>';
    this.host = host;
    this.board = new Chart(host, onTap, onAlert, onMode);
    this.all = Object.keys(AGENTS).map((id, i) => ({ id, x: NODES[id][0], y: NODES[id][1], h: 0, at: id, path: [], state: 'idle', face: 0, swing: 0, phase: i * 1.1, tag: host.querySelector(`[data-agent=${id}]`), bang: host.querySelector(`[data-alert=${id}]`) }));
    for (const a of this.all) { a.note = a.tag.querySelector('small'); a.said = host.querySelector(`[data-said=${a.id}]`); }
    this.crew(false);
    this.menu(onPlace);
    this.owner = { id: 'owner', x: 15.1, y: 10.3, h: 0, yaw: -Math.PI / 2, pitch: -0.12, third: false, at: 'owner', path: [], act: '', game: '', mood: 'happy', face: -Math.PI / 2, swing: 0, lift: 0, lean: 0, phase: 7, tag: host.querySelector('.you') };
    this.walking = false; this.push = [0, 0]; this.keys = new Set(); this.met = {}; this.legs(onAlert, onWalk);
    this.chatting = host.querySelector('.chat');
    this.chatting.addEventListener('click', (e) => { e.stopPropagation(); this.chat(!host.classList.contains('small')); });
    host.addEventListener('click', (e) => { const call = e.target.closest('[data-alert]'); if (call) { onAlert(call.dataset.alert); return; } const bot = e.target.closest('[data-agent]')?.dataset.agent; if (this.walking) { if (bot) onAlert(bot); else if (!this.fun && e.target.tagName === 'CANVAS' && this.scene?.onSign(e.clientX, e.clientY)) this.onSign?.(); return; } if (!bot && this.scene?.onSign(e.clientX, e.clientY)) { this.onSign?.(); return; } const id = bot || this.room(e); if (id) { onTap(id); return; } const place = this.place(e); if (place) onPlace(place); });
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
      const file = (name) => fetch(`art/${name}.glb`).then((r) => { if (!r.ok) throw new Error(`${name}.glb: ${r.status}`); return r.arrayBuffer(); });
      const [{ openOffice }, glb, circuit] = await Promise.all([import('../vendor/office3d.js'), file('office'), file('race-track').catch((e) => { console.warn(e); return null; })]);
      this.scene = await openOffice(this.host, glb, Object.keys(AGENTS), circuit);
      this.scene.film = () => this.film?.(); if (this.board2) this.scene.notes(this.board2); this.post(this.message); this.scene.festive(this.party || this.season());
      this.host.classList.add('ready'); this.onReady?.();
    } catch (e) { console.warn('3D office:', e); this.host.classList.add('flat'); } // no WebGL: the team stands in a row
  }

  /** The chat stays out of sight until it is needed; then the office makes room for it. */
  chat(open) { this.host.classList.toggle('small', open); this.chatting.setAttribute('aria-expanded', open); this.chatting.setAttribute('aria-label', open ? 'Hide the chat' : 'Chat with Sachi'); }

  /** Affiliate Mode: Mijo and Bob come to the office, or go home. Their offices stay. */
  crew(on) {
    this.board.mode(on); this.agents = this.all.filter((a) => on || !AFFILIATE.includes(a.id));
    if (this.fun?.mate && !this.agents.includes(this.fun.mate)) this.stop();
    for (const a of this.all) { const here = this.agents.includes(a); if (a.tag.hidden === here) { a.tag.hidden = !here; if (here) Object.assign(a, { at: a.id, path: [], state: 'idle', x: NODES[a.id][0], y: NODES[a.id][1], h: 0 }); else { a.bang.hidden = a.said.hidden = true; if (this.talk?.a === a) this.talk = null; if (this.beside === a) this.beside = null; } } }
  }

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

  /* ---------- POV: the user walks around as the owner ---------- */
  legs(onTalk, onWalk) {
    const { host } = this; const q = (s) => host.querySelector(s); this.onWalk = onWalk; const stick = q('.stick'); const knob = stick.firstElementChild; let finger = null;
    const hush = (n) => { for (const type of ['pointerdown', 'wheel', 'click']) n.addEventListener(type, (e) => e.stopPropagation()); };
    q('[data-walk=third]').addEventListener('click', (e) => { this.owner.third = !this.owner.third; e.currentTarget.setAttribute('aria-pressed', this.owner.third); e.currentTarget.textContent = this.owner.third ? 'My eyes' : 'See my bot'; });
    q('.near').addEventListener('click', () => { if (this.beside) onTalk(this.beside.id); });
    q('.do').addEventListener('click', () => { if (this.offer) this.begin(this.offer); }); q('[data-walk=stop]').addEventListener('click', () => this.stop());
    const hit = q('.hit'); hit.addEventListener('pointerdown', (e) => { e.preventDefault(); this.press(true); }); for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'contextmenu']) hit.addEventListener(type, (e) => { if (type === 'contextmenu') e.preventDefault(); this.press(false); });
    const lean = (e) => { const r = stick.getBoundingClientRect(); const max = r.width / 2 - 14; let x = e.clientX - r.left - r.width / 2; let y = e.clientY - r.top - r.height / 2; const l = Math.hypot(x, y); if (l > max) { x *= max / l; y *= max / l; } knob.style.transform = `translate(${x}px,${y}px)`; this.push = l < 7 ? [0, 0] : [x / max, -y / max]; };
    this.rest0 = () => { finger = null; this.push = [0, 0]; this.held = false; this.keys.clear(); knob.style.transform = ''; };
    stick.addEventListener('pointerdown', (e) => { finger = e.pointerId; try { stick.setPointerCapture(finger); } catch { /* the finger is already up */ } lean(e); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === finger) lean(e); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(type, (e) => { if (e.pointerId === finger) this.rest0(); });
    for (const n of [q('.walk-top'), q('.walk-do'), hit, stick]) hush(n);
    const KEYS = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'tl', ArrowRight: 'tr', KeyA: 'l', KeyD: 'r' };
    addEventListener('keydown', (e) => {
      if (!this.walking || !host.offsetParent || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === 'Escape') { if (this.fun) this.stop(); else this.walk(false); return; }
      if (this.fun?.game && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); if (!e.repeat) this.press(true); return; }
      if (KEYS[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); this.keys.add(KEYS[e.code]); }
    });
    addEventListener('keyup', (e) => { this.keys.delete(KEYS[e.code]); if (e.code === 'Space' || e.code === 'Enter') this.press(false); }); addEventListener('blur', () => this.rest0());
  }

  walk(on) {
    if (on === this.walking || (on && !this.scene)) return;
    this.stop(); this.walking = on; this.offer = null; this.host.querySelector('.do').hidden = true; this.rest0(); this.beside = null; this.host.querySelector('.near').hidden = true;
    this.host.classList.toggle('walking', on); this.host.querySelector('.walk').hidden = !on; this.shown = true; this.scene.pov(on ? this.owner : null);
    if (on) this.scene.view.touched = true;
    this.onWalk(on);
  }

  /* ---------- What the owner can do at a spot ---------- */
  headed(a) { return a.path.at(-1) || a.at; }

  /** The free spot next to the owner that offers something. */
  chance() {
    const o = this.owner; const floor = o.floor ?? o.h;
    return Object.keys(FUN).map((id) => [id, Math.hypot(NODES[id][0] - o.x, NODES[id][1] - o.y)]).filter(([id, d]) => d < 1.25 && Math.abs((NODES[id][2] || 0) - floor) < 0.5 && !this.agents.some((a) => this.headed(a) === id)).sort((a, b) => a[1] - b[1])[0]?.[0] || null;
  }

  begin(spot) {
    const f = FUN[spot]; const o = this.owner; const left = (id) => id === 'court1' || id === 'court3'; let mate = null;
    if (f.mate) {
      const there = this.agents.find((a) => (f.kind === 'court' ? this.headed(a).startsWith('court') && left(this.headed(a)) !== left(spot) : this.headed(a) === f.mate));
      const [m] = NODES[f.mate] ? [NODES[f.mate]] : []; mate = there || this.agents.filter((a) => a.state === 'idle').sort((a, b) => Math.hypot(a.x - m[0], a.y - m[1]) - Math.hypot(b.x - m[0], b.y - m[1]))[0] || null;
      if (!mate && f.needs) { this.notify?.('Everyone is working. Ask again when someone is free.'); return; }
      if (mate && !there) { this.meeting = null; mate.hurry = true; this.go(mate, f.mate); this.speak(mate.id, "I'm coming, boss!", 2.4); }
    }
    const [x, y, h = 0] = NODES[spot]; const s = SPOTS[spot]; const look = s?.look || REST[spot];
    this.fun = { spot, f, mate, spotOf: mate && this.headed(mate), back: { x: o.x, y: o.y, h: o.h, floor: o.floor, third: o.third, yaw: o.yaw, pitch: o.pitch } };
    o.face = f.kind === 'court' ? (x < NET ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(look[0] - x, look[1] - y);
    Object.assign(o, { x, y, h, floor: h, at: spot, path: [], act: s?.act || '', game: gameAt(spot), court: f.kind === 'court', garden: spot.startsWith('garden') || s?.act === 'water', cafe: /^sta(tion|nd)/.test(spot), yaw: o.face, pitch: s?.act === 'watch' ? 0.1 : f.kind === 'court' ? 0.05 : -0.14, since: 9, third: f.kind === 'gym' || (!f.make && o.third) });
    this.rest0(); this.host.classList.add('playing'); this.host.classList.toggle('close', Boolean(f.screen)); this.round();
  }

  /** A new game at the same spot. */
  round() {
    const { fun } = this; const { f } = fun; fun.ended = 0; fun.game = f.make ? f.make(fun.mate ? AGENTS[fun.mate.id].name : 'Computer') : null; if (!fun.mate && f.kind === 'arc') fun.game.rival = null;
    this.scene.close = f.screen || (f.kind === 'rc' ? 'rc' : null); this.scene.game = f.screen ? fun.game : null; this.scene.rc = fun.game?.rc || null;
  }

  press(on) {
    const g = this.fun?.game; if (!g) return; this.held = on; if (!on) return;
    if (g.over) { if (this.fun.ended > 0.7) this.round(); return; }
    if (this.ready()) g.tap();
  }

  /** Everyone who plays along is at their spot. */
  ready() { const { mate, spotOf } = this.fun; return !mate || (mate.at === spotOf && !mate.path.length); }

  stop() {
    if (!this.fun) return; const { back, mate } = this.fun; const o = this.owner; if (mate) mate.hurry = false;
    this.fun = null; Object.assign(this.scene, { close: null, game: null, rc: null }); Object.assign(o, back, { at: 'owner', act: '', game: '', court: false, garden: false, cafe: false, lift: 0, swing: 0 }); delete o.beat; delete o.pace;
    this.host.classList.remove('playing', 'close'); this.rest0(); for (const c of ['.hud', '.hit', '[data-walk=stop]']) this.host.querySelector(c).hidden = true;
    this.host.querySelector('.stick').hidden = false; this.host.querySelector('[data-walk=third]').hidden = false;
  }

  /** One moment of play. */
  enjoy(dt) {
    const { fun, owner: o } = this; const { f, game: g } = fun; const q = (s) => this.host.querySelector(s); const name = fun.mate && AGENTS[fun.mate.id].name;
    if (fun.mate && (fun.mate.state === 'work' || this.headed(fun.mate) !== fun.spotOf)) { // called to work, or sent somewhere else
      if (f.needs) { this.stop(); this.notify?.(`${name} has to go. Nice game!`); return; }
      fun.mate.hurry = false; fun.mate = null;
    }
    const on = this.ready(); const k = this.keys; const x = clamp(this.push[0] + (k.has('tr') || k.has('r') ? 1 : 0) - (k.has('tl') || k.has('l') ? 1 : 0), -1, 1);
    if (g && on) {
      g.step(dt, { x, held: this.held }); o.swing = Math.max(0, o.swing - dt * 3.5); if (g.beat !== undefined) { o.beat = g.beat; o.pace = g.v ?? 1; }
      o.lift = o.act === 'run' ? Math.abs(Math.sin(o.beat * 11)) * 0.1 : o.act === 'ball' ? Math.abs(Math.sin(o.beat * 4 + 1.6)) * 0.22 : 0;
      if (g.said) { g.said = false; if (!this.talk) this.speak(fun.mate.id, g.last ? 'Nice shot, boss!' : 'My point!', 1.5); }
      if (g.over && !fun.ended) {
        fun.ended = dt; this.held = false; fun.best = '';
        if (g.score !== undefined && f.kind !== 'ps') { const old = best(fun.spot); if (g.score > old) best(fun.spot, g.score); fun.best = g.score > old ? ' · New best!' : ` · Best ${old}`; }
        if (fun.mate) this.speak(fun.mate.id, g.won ? 'You are good, boss!' : 'Rematch, boss?', 3);
      } else if (fun.ended) fun.ended += dt;
    }
    const text = !on ? `${name} is coming…` : !g ? SPOTS[fun.spot]?.doing || (o.garden ? 'Watering the garden' : 'Having coffee') : g.over ? g.over + (fun.best || '') : g.hud;
    const hud = q('.hud'); hud.hidden = false; if (hud.firstChild.textContent !== text) hud.firstChild.textContent = text;
    const m = g && on && !g.over ? g.meter ?? null : null; const bar = q('.meter'); bar.hidden = m === null; if (m !== null) { bar.lastChild.style.left = `${clamp(m, 0, 1) * 100}%`; const [a, b] = g.green || [0, 0]; Object.assign(bar.firstChild.style, { left: `${a * 100}%`, width: `${(b - a) * 100}%` }); }
    const hit = q('.hit'); const label = g?.over ? 'PLAY AGAIN' : g?.label; hit.hidden = !g; if (g && hit.textContent !== label) hit.textContent = label;
    q('.stick').hidden = !g?.stick; q('[data-walk=stop]').hidden = false; q('[data-walk=third]').hidden = Boolean(g);
  }

  /** Moves the owner; walls and furniture stop them, but they slide along instead of sticking. */
  stride(dt) {
    if (this.fun) { this.enjoy(dt); return; }
    const o = this.owner; const k = this.keys; const has = (n) => (k.has(n) ? 1 : 0); o.yaw += (has('tl') - has('tr')) * 2.1 * dt;
    let [side, ahead] = this.push; side += has('r') - has('l'); ahead += has('f') - has('b'); const l = Math.hypot(side, ahead); const go = Math.min(1, l) * 3 * dt; const moving = go > 1e-4; o.path = moving ? ['walk'] : [];
    if (moving) {
      const dx = ((Math.sin(o.yaw) * ahead - Math.cos(o.yaw) * side) / l) * go; const dy = ((Math.cos(o.yaw) * ahead + Math.sin(o.yaw) * side) / l) * go;
      const free = (x, y) => { const h = this.scene.stand(x, y, o.floor ?? o.h); return h === null || this.agents.some((a) => { const d = Math.hypot(a.x - x, a.y - y); return d < 0.62 && d < Math.hypot(a.x - o.x, a.y - o.y); }) ? null : h; };
      for (let left = Math.ceil(go / 0.08), n = left; left > 0; left--) for (const [mx, my] of [[dx / n, dy / n], [dx / n, 0], [0, dy / n]]) { const h = mx || my ? free(o.x + mx, o.y + my) : null; if (h !== null) { o.x += mx; o.y += my; o.floor = h; break; } }
      o.face = o.third ? Math.atan2(dx, dy) : o.yaw;
    } else if (!o.third) o.face = o.yaw;
    o.h += ((o.floor ?? 0) - o.h) * (1 - Math.exp(-12 * dt)); o.lean = moving && o.third ? 0.13 : 0;
    const offer = this.chance(); if (offer !== this.offer) { this.offer = offer; const b = this.host.querySelector('.do'); b.hidden = !offer; if (offer) b.textContent = FUN[offer].ask; }
    // Whoever is beside the owner says hello and can be talked to
    const [near] = this.agents.map((a) => [a, Math.hypot(a.x - o.x, a.y - o.y) + Math.abs(a.h - o.h)]).filter(([, d]) => d < 2.3).sort((a, b) => a[1] - b[1]); const a = near?.[0] || null;
    if (a !== this.beside) { this.beside = a; const b = this.host.querySelector('.near'); b.hidden = !a; if (a) b.textContent = `Talk to ${AGENTS[a.id].name}`; }
    if (a && !this.talk && !this.meeting && this.t > (this.met[a.id] || 0)) { this.met[a.id] = this.t + 45; this.speak(a.id, !a.bang.hidden ? 'Boss, I need your answer.' : a.state === 'work' ? "I'm on it, boss!" : 'Hi, boss!', 2.6); this.talk.to = o; }
  }

  /* ---------- New Year ---------- */
  /** The year being welcomed when the theme is on and it is the season, else 0. */
  season() { return this.themed ? newYear() : 0; }
  /** Turns the theme on or off: the lights, the greeting on the billboard and the show at every other break. */
  theme(on) { this.themed = on; if (!on) this.fireworks(false); this.scene?.festive(this.party || this.season()); this.post(this.message); }
  /** Starts the show with everyone who is free: one lights the rockets, the others watch. Returns how many come. */
  fireworks(on, seconds = 55) {
    if (!on) { if (this.party) { this.party = 0; this.nextBreak = Math.min(this.nextBreak, 0.4); this.scene?.festive(this.season()); this.onParty?.(false); } return 0; }
    const free = this.agents.filter((a) => a.state === 'idle' && a !== this.fun?.mate).sort(() => Math.random() - 0.5); if (!free.length) return 0;
    this.meeting = null; this.hold = false; this.party = seconds; this.nextBreak = seconds; this.fuse = 1; this.scene?.festive(true); this.onParty?.(true);
    free.forEach((a, i) => { a.hurry = false; this.go(a, `ny${i}`); }); return free.length;
  }
  /** Rockets only go up while somebody stands at the box to light them. */
  celebrate(dt) {
    if (!this.party) return; const here = this.agents.filter((a) => a.state === 'idle' && this.headed(a) in PARTY);
    if ((this.party -= dt) <= 0 || !here.length) { this.fireworks(false); return; }
    let lighter = here.find((a) => this.headed(a) === 'ny0'); if (!lighter) { lighter = here[0]; this.go(lighter, 'ny0'); } // called to work: another one takes the torch
    if (lighter.path.length || lighter.at !== 'ny0' ) return; if (this.still.matches) { this.scene?.rocket(true); return; } // reduced motion: one quiet burst that stands still
    if ((this.fuse -= dt) <= 0) { this.fuse = 0.9 + Math.random() * 1.5; lighter.swing = 1; this.scene?.rocket(); }
    const crowd = here.filter((a) => a !== lighter && !a.path.length); if (!this.talk && crowd.length && (this.quiet = (this.quiet ?? 2) - dt) <= 0) { this.quiet = 2 + Math.random() * 2; this.speak(crowd[Math.floor(Math.random() * crowd.length)].id, CHEERS[Math.floor(Math.random() * CHEERS.length)], 2.2); }
  }

  /** Puts a message on the LED billboard: { text, color, move }. */
  post(message) { this.message = message; const y = !message?.text && this.season(); this.scene?.post(y ? { text: `Happy New Year ${y}!`, color: 'yellow', move: 'still' } : message); }

  /** The team chart in place of the 3D office. */
  chart(on) { if (on) this.walk(false); this.host.classList.toggle('charted', on); if (on) this.board.wire(); }

  /** The round button that lists the places. */
  menu(onPlace) {
    const button = this.host.querySelector('.send'); const list = this.host.querySelector('.places');
    const open = (on) => { if (on) list.querySelector('[data-party]').textContent = this.party ? 'Stop the fireworks' : 'New Year fireworks'; list.hidden = !on; button.setAttribute('aria-expanded', on); };
    list.innerHTML = Object.entries(PLACES).map(([id, p]) => `<button type="button" data-place="${id}">${p.go}</button>`).join('') + '<button type="button" data-party>New Year fireworks</button><button type="button" data-sign>LED billboard</button>';
    button.addEventListener('click', (e) => { e.stopPropagation(); open(list.hidden); });
    list.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('[data-party]')) { open(false); button.focus(); this.onFireworks?.(!this.party); return; } if (e.target.closest('[data-sign]')) { open(false); button.focus(); this.onSign?.(); return; } const id = e.target.closest('[data-place]')?.dataset.place; if (id) { open(false); button.focus(); onPlace(id); } });
    for (const n of [button, list]) for (const type of ['pointerdown', 'wheel']) n.addEventListener(type, (e) => e.stopPropagation());
    this.host.addEventListener('pointerdown', () => open(false));
  }

  /** The place on the east side under a tap. */
  place(e) {
    const [x, y] = this.scene?.at(e.clientX, e.clientY) || [-1, -1];
    return Object.keys(PLACES).find((id) => { const [a, b, c, d] = PLACES[id].area; return x > a && x < c && y > b && y < d; });
  }

  /** Sends everyone without a task to one place. Returns how many go. */
  send(place) {
    const free = this.agents.filter((a) => a.state === 'idle').sort((a, b) => (b.id === 'sachi') - (a.id === 'sachi'));
    if (!free.length) return 0;
    this.fireworks(false); this.meeting = null; this.hold = false; this.nextBreak = 60;
    const spots = Object.keys(PLACES[place].spots).filter((s) => s !== this.fun?.spot); free.slice(0, spots.length).forEach((a, i) => { a.hurry = false; this.go(a, spots[i]); });
    if (place !== 'meet') { const rest = free.slice(spots.length); const plan = breakPlan(rest.map((a) => a.id), Math.random, this.fun?.spot, place); for (const a of rest) { a.hurry = false; this.go(a, plan[a.id]); } } // the place is full
    const [x0, y0, x1, y1] = PLACES[place].area; this.scene?.look((x0 + x1) / 2, (y0 + y1) / 2);
    return free.length;
  }

  /** Sachi calls everyone who is free to the meeting room; each one reports when they are all there. notes: [[id, line], …] */
  meet(title, notes) {
    const n = this.send('meet');
    if (n) this.meeting = { title, notes: notes.filter(([id]) => this.agents.find((a) => a.id === id).state === 'idle'), i: -1, k: 0 };
    return n;
  }

  /** What still needs doing, for the whiteboard. */
  todo(lines) { this.board2 = lines; this.scene?.notes(lines); }

  /** The office under a tap. */
  room(e) {
    const [x, y] = this.scene?.at(e.clientX, e.clientY) || [-1, -1];
    return Object.keys(ROOMS).find((id) => { const [rx, ry, w, d] = officeOf(id); return x > rx && x < rx + w && y > ry && y < ry + d; });
  }

  /** work = go to the desk; done = finish up, then take a break. */
  set(id, state) {
    this.board.set(id, state);
    const a = this.agents.find((x) => x.id === id);
    if (state === 'work') {
      a.leave = 0;
      if (a.state === 'work') return;
      a.state = 'work';
      this.meeting = null; // a task ends the meeting
      this.go(a, id);
      this.nextBreak = Math.min(this.nextBreak, 0.6); // the others may need a new pickleball partner
    } else if (a.state === 'work') { a.leave = 4; if (state === 'done') this.murmur(a, 'Done!'); }
  }

  /** Isang pitik: takbo lahat sa sariling desk, at doon muna hanggang magpahinga o may matapos na trabaho. */
  gather() {
    this.fireworks(false); this.hold = true; this.meeting = null;
    for (const a of this.agents) if (a.state === 'idle') { a.hurry = true; if (a.at !== a.id || a.path.length) this.go(a, a.id); }
  }

  /** Dalawang pitik: pahinga ang lahat ng walang ginagawa. */
  rest() { this.fireworks(false); this.hold = false; this.meeting = null; this.nextBreak = 0; }

  where(id) { const now = this.doing(this.agents.find((x) => x.id === id)); return now[0].toLowerCase() + now.slice(1).replace('playstation', 'PlayStation'); }

  /** What an agent is doing now, in a few words. */
  doing(a) {
    if (a.path.length && !(SPOTS[a.at]?.loop && SPOTS[a.path.at(-1)]?.loop)) {
      if (a.state === 'work') return 'Running to the desk';
      const to = a.path.at(-1); const place = placeOf(to);
      if (to in PARTY) return to === 'ny0' ? 'Bringing the fireworks' : 'Going to the fireworks';
      return place ? `Going to the ${PLACES[place].name.toLowerCase()}` : to === a.id ? 'Going to the desk' : to.startsWith('court') ? 'Going to play pickleball' : gameAt(to) ? 'Going to the game zone' : 'Taking a walk';
    }
    if (a.at === a.id) return a.state === 'work' ? 'Working' : 'At the desk';
    if (this.meeting && a.at === 'meet1' && !this.together()) return 'Calling a meeting';
    return SPOTS[a.at]?.doing || GAMES[gameAt(a.at)] || (a.at.startsWith('court') ? 'Playing pickleball' : a.at.startsWith('garden') ? 'Watering the garden' : 'Having coffee');
  }

  together() { return this.agents.every((a) => placeOf(a.path.at(-1) || a.at) !== 'meet' || !a.path.length); }

  go(a, to) {
    // Mid-walk, finish the current stretch first so nobody cuts through a wall.
    const from = a.path[0] || a.at;
    a.path = route(from, to).slice(a.path.length ? 0 : 1);
    if (this.still.matches) { a.path = []; a.at = to; [a.x, a.y, a.h = 0] = NODES[to]; }
    a.since = 0;
  }

  step(dt) {
    this.dt = dt;
    this.t = (this.t || 0) + dt;
    for (const a of this.agents) {
      if (a.leave && !a.path.length && (a.leave -= dt) <= 0) { a.leave = 0; a.state = 'idle'; this.hold = false; this.nextBreak = Math.min(this.nextBreak, 0.3); }
      let left = SPEED[a.state === 'work' || a.hurry ? 'run' : a.path.at(-1) in PARTY ? 'party' : a.at in SPOTS && SPOTS[a.path.at(-1)]?.loop ? 'stroll' : 'walk'] * dt;
      while (left > 0 && a.path.length) {
        const [tx, ty, th = 0] = NODES[a.path[0]];
        const d = Math.hypot(tx - a.x, ty - a.y);
        if (d > 0.01) a.face = Math.atan2(tx - a.x, ty - a.y);
        if (d <= left) { a.x = tx; a.y = ty; a.h = th; a.at = a.path.shift(); left -= d; } else { a.x += ((tx - a.x) / d) * left; a.y += ((ty - a.y) / d) * left; a.h += ((th - a.h) / d) * left; left = 0; }
      }
      a.swing = Math.max(0, a.swing - dt * 3.5);
      a.since = a.path.length ? 0 : (a.since || 0) + dt;
      if (a.since > 4 && a.state === 'idle' && !a.hurry && SPOTS[a.at]?.loop && !this.still.matches && !this.agents.some((b) => b !== a && (b.path.at(-1) || b.at) === SPOTS[a.at].loop)) this.go(a, SPOTS[a.at].loop); // round the garden again
    }
    if (!this.hold && !this.meeting && (this.nextBreak -= dt) <= 0 && !(this.season() && (this.turns = (this.turns || 0) + 1) % 2 && !this.fun && this.agents.filter((a) => a.state === 'idle').length > 2 && this.fireworks(true))) {
      for (const a of this.agents) a.hurry = false;
      this.nextBreak = 44 + Math.random() * 12; // long enough to reach the race track and enjoy it
      const { fun } = this; const plan = breakPlan(this.agents.filter((a) => a.state === 'idle' && a !== fun?.mate && !(fun?.f.kind === 'court' && this.headed(a).startsWith('court'))).map((a) => a.id), Math.random, fun?.spot);
      for (const a of this.agents) if (plan[a.id]) this.go(a, plan[a.id]);
      const off = this.agents.filter((a) => plan[a.id]).sort(() => Math.random() - 0.5); const far = (a) => Math.hypot(a.x - off[0].x, a.y - off[0].y);
      if (off.length) { this.murmur(off[0], "Let's go!"); if (off[1]) this.murmur(off.slice(1).sort((a, b) => far(b) - far(a))[0], 'Break time!'); }
    }
    if (this.walking) this.stride(dt);
    this.play(dt);
    this.confer(dt);
    this.celebrate(dt);
    this.chatter(dt);
    this.draw();
  }

  play(dt) {
    const match = this.fun?.f.kind === 'court' && this.fun.game; const team = (...slots) => (match ? [...this.agents, this.owner] : this.agents).filter((a) => !a.path.length && slots.includes(a.at));
    const L = team('court1', 'court3');
    const R = team('court2', 'court4');
    const on = L.length && R.length && !this.still.matches;
    this.shot = null; const hand = (a) => a.x + (a.x < NET ? 0.75 : -0.75);
    const fly = (r) => [hand(r.from) + (hand(r.to) - hand(r.from)) * r.k, 0.95 + 1.5 * 4 * r.k * (1 - r.k), r.from.y + (r.to.y - r.from.y) * r.k];
    if (match) { this.rally = null; const r = this.ready() && match.fly(dt, L, R, this.owner); if (r) this.shot = fly(r); return; }
    if (!on) { this.rally = null; return; }
    const any = (list) => list[Math.floor(Math.random() * list.length)];
    if (!this.rally || ![...L, ...R].includes(this.rally.to)) this.rally = { from: any(L), to: any(R), k: 0 };
    const r = this.rally;
    if ((r.k += dt / 0.95) >= 1) { const hitter = r.to; hitter.swing = 1; Object.assign(r, { from: hitter, to: any(L.includes(hitter) ? R : L), k: 0 }); }
    this.shot = fly(r);
  }

  /** The meeting: they sit down, everyone reports in turn, then it's over. */
  confer(dt) {
    const m = this.meeting;
    if (m && this.together() && (m.k -= dt) <= 0) {
      m.i += 1; m.k = 4;
      if (m.i < m.notes.length) this.speak(...m.notes[m.i], 3.8); else { this.meeting = null; this.nextBreak = 1; }
    }
    const slide = this.meeting ? `${this.meeting.title}\n${this.meeting.i}` : '';
    if (this.scene && slide !== this.slide) { this.slide = slide; this.scene.slide(this.meeting && { title: this.meeting.title, notes: this.meeting.notes.map(([id, line]) => [AGENTS[id].name, line]), i: this.meeting.i }); }
  }

  /** A small bubble over one bot. Several can talk at once. */
  murmur(a, text, seconds = 2.4) {
    for (const b of this.agents) if (b !== a && Math.hypot(a.x - b.x, a.y - b.y) < 1.8) b.said.hidden = true; // two bubbles side by side would cover each other
    a.said.textContent = text; a.said.hidden = false; a.saying = seconds;
  }

  /** The conversation everyone follows: one line at a time. */
  speak(id, text, seconds = 3) { if (this.talk) this.talk.a.saying = 0; const a = this.agents.find((x) => x.id === id); this.talk = { a, text, left: seconds }; this.murmur(a, text, seconds); }

  /** Two who meet greet each other; two in the same place turn and chat. */
  chatter(dt) {
    for (const a of this.agents) if (!a.said.hidden && (a.saying -= dt) <= 0) a.said.hidden = true;
    if (!this.meeting && !this.party && (this.hush = (this.hush ?? 4) - dt) <= 0) { // now and then somebody says how it is going
      this.hush = 1.6 + Math.random() * 2.4; const busy = this.agents.filter((a) => !a.said.hidden);
      const near = this.agents.filter((a) => a.said.hidden && !busy.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < 4)); const a = near[Math.floor(Math.random() * near.length)];
      if (a && busy.length < 3) { const list = alone(a.path.length && a.state !== 'work' ? 'walk' : a.state === 'work' ? 'work' : a.at === a.id ? 'desk' : placeOf(a.at) || (gameAt(a.at) || a.at.startsWith('court') ? 'play' : 'cafe')); this.murmur(a, list[Math.floor(Math.random() * list.length)]); }
    }
    if (this.talk && (this.talk.left -= dt) <= 0) { const { back } = this.talk; this.talk = null; if (back) { this.speak(...back); return; } this.quiet = 3 + Math.random() * 4; }
    if (this.talk || this.meeting || this.party || (this.quiet = (this.quiet ?? 6) - dt) > 0) return;
    const free = this.agents.filter((a) => a.state === 'idle' && !a.hurry && a.at !== a.id);
    const pairs = free.flatMap((a, i) => free.slice(i + 1).map((b) => [a, b])).filter(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y) < 3.6 && !a.path.length === !b.path.length);
    this.quiet = 1;
    if (!pairs.length) return;
    const pair = pairs[Math.floor(Math.random() * pairs.length)]; if (Math.random() < 0.5) pair.reverse();
    const [a, b] = pair; const place = a.path.length ? 'hall' : placeOf(a.at) || (gameAt(a.at) || a.at.startsWith('court') ? 'play' : 'hall');
    const line = (to) => { const list = TALK[place]; return list[Math.floor(Math.random() * list.length)].replace('{name}', AGENTS[to.id].name); };
    const first = line(b); let answer = line(a); for (let i = 0; i < 6 && answer === first; i++) answer = line(a);
    this.speak(a.id, first, 2.6); Object.assign(this.talk, { to: b, back: [b.id, answer, 2.4] });
  }

  draw() {
    const t = this.t || 0;
    const still = this.still.matches;
    for (const [i, a] of this.agents.entries()) {
      const moving = a.path.length > 0;
      const rush = a.state === 'work' || a.hurry;
      const spot = moving ? null : SPOTS[a.at];
      a.act = spot?.act || '';
      a.court = !moving && a.at.startsWith('court');
      a.garden = !moving && ((a.at.startsWith('garden') && a.at in REST) || a.act === 'water');
      a.game = moving ? '' : gameAt(a.at);
      a.cafe = !moving && !spot && !a.garden && !a.game && a.at in REST;
      a.typing = Boolean(!moving && (a.state === 'work' || (a.hurry && a.at === a.id)));
      if (!moving) { const look = spot?.look || REST[a.at]; a.face = a.court ? (a.x < NET ? Math.PI / 2 : -Math.PI / 2) : look && a.at !== a.id ? Math.atan2(look[0] - a.x, look[1] - a.y) : 0; }
      if (this.talk && !moving && !['watch', 'run', 'lift', 'ball', 'sit', 'lead'].includes(a.act) && !a.court && !a.game) { const other = this.talk.to === a ? this.talk.a : this.talk.a === a ? this.talk.to : null; if (other) a.face = Math.atan2(other.x - a.x, other.y - a.y); }
      if (this.beside === a && !moving && a.state === 'idle' && !a.act && !a.court && !a.game) a.face = Math.atan2(this.owner.x - a.x, this.owner.y - a.y); // looks at the boss
      const beat = { run: [11, 0.1], lift: [2, 0.02], box: [6, 0.05], ball: [4, 0.22], curl: [3, 0.03], cheer: [4.6, 0.5] }[a.act];
      a.lift = still ? 0 : a.typing ? Math.abs(Math.sin(t * 9 + i)) * 0.05 : beat ? Math.abs(Math.sin(t * beat[0] + i)) * beat[1] : a.court || a.game ? Math.abs(Math.sin(t * 5 + i)) * 0.06 : 0;
      a.lean = moving ? (rush ? 0.24 : 0.13) : a.act === 'run' ? 0.17 : 0;
      a.mood = a.act === 'lift' || a.act === 'run' || a.act === 'box' ? 'busy' : a.court || a.cafe || a.garden || a.game || a.act ? 'happy' : moving && rush ? 'busy' : 'calm';
      const now = this.doing(a); if (now !== a.now) { a.now = now; a.note.textContent = (!moving && spot?.tag) || SHORT[now] || 'Walking'; a.tag.setAttribute('aria-label', `${AGENTS[a.id].name}, ${AGENTS[a.id].role}: ${now}`); this.board.now(a.id, now); }
      for (const c of ['court', 'garden', 'typing']) a.tag.classList.toggle(c, a[c]);
      a.tag.classList.toggle('coffee', a.cafe);
    }
    if (!this.host.classList.contains('charted')) this.scene?.draw(this.shown ? [...this.agents, this.owner] : this.agents, this.shot, t, this.dt, still);
    if (this.scene) { for (const a of this.agents) for (const n of [a.tag, a.bang, a.said]) n.classList.toggle('unseen', Boolean(a.unseen)); this.owner.tag.hidden = !this.shown || Boolean(this.owner.unseen); }
    if (this.scene) for (const a of this.agents) { if (!a.bang.hidden) a.bang.style.transform = a.tag.style.transform; if (!a.said.hidden) { const x = parseFloat(a.tag.style.transform.slice(10)); const half = a.said.offsetWidth / 2 + 6; const push = clamp(x, half, Math.max(half, this.host.clientWidth - half)) - x; a.said.style.transform = `${a.tag.style.transform} translate(${push}px,${a.bang.hidden ? -4 : -34}px)`; a.said.style.setProperty('--tail', `${-push}px`); } }
  }
}
