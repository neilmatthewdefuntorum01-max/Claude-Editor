// What the owner can play in POV: the four arcade games, PlayStation, RC cars, pickleball and the gym. Rules and pixels only; the office places the camera.
// Every game has: step(dt, { x, held }), tap(), hud, label (the big button), and maybe stick, meter, draw(g, w, h), over (the result).

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const BUG = ['..#..#..', '.######.', '##.##.##', '########', '.#.##.#.', '#.#..#.#'];

/** The road of the racing game, w by h pixels. */
export function road(g, w, h, dist, bend) {
  g.fillStyle = '#ff8a5c'; g.fillRect(0, 0, w, 11); g.fillStyle = '#ffc46b'; g.fillRect(0, 11, w, 11); g.fillStyle = '#fff2b0'; g.fillRect(w / 2 - 6 - bend / 2, 12, 12, 10);
  for (let y = 22; y < h; y++) {
    const k = (y - 21) / (h - 21); const band = Math.floor(6 / k + dist) % 2; const mid = w / 2 + bend * (1 - k) ** 2; const half = 4 + k * 38;
    g.fillStyle = band ? '#3fae5a' : '#36994e'; g.fillRect(0, y, w, 1); g.fillStyle = band ? '#fff' : '#e8412f'; g.fillRect(mid - half - 3 * k - 1, y, half * 2 + 6 * k + 2, 1);
    g.fillStyle = '#4a4d57'; g.fillRect(mid - half, y, half * 2, 1); if (band) { g.fillStyle = '#fff'; g.fillRect(mid - k * 1.5, y, k * 3 + 0.6, 1); }
  }
}
/** A car seen from behind; s = 1 is right in front of us. */
export function car(g, x, y, s, color) {
  const r = (c, ...n) => { g.fillStyle = c; g.fillRect(...n); };
  r('#111', x - 10 * s, y, 5 * s, 5 * s); r('#111', x + 5 * s, y, 5 * s, 5 * s); r(color, x - 8 * s, y - 4 * s, 16 * s, 7 * s); r('#bfe8ff', x - 5 * s, y - 7 * s, 10 * s, 4 * s);
}

/** 30 seconds on the road. With a rival it is a race; without one, the distance counts. */
export class Racer {
  constructor(rival, random = Math.random) { Object.assign(this, { rival, random, stick: true, label: 'BOOST', t: 0, left: 30, x: 0, v: 0, dist: 0, other: 0, boost: 0, wait: 0, hurt: 0, traffic: [], next: 1.2 }); }
  tap() { if (!this.over && this.wait <= 0) { this.boost = 1.1; this.wait = 5; } }
  step(dt, { x }) {
    if (this.over) return;
    this.t += dt; this.left -= dt; this.boost -= dt; this.wait -= dt; this.hurt -= dt;
    this.x = clamp(this.x + (x * 1.9 - Math.sin(this.t * 0.5) * 0.35 * this.v) * dt, -1, 1);
    const top = (this.boost > 0 ? 1.5 : 1) * (Math.abs(this.x) > 0.92 ? 0.55 : 1); this.v += (top - this.v) * (1 - Math.exp(-1.6 * dt)); this.dist += this.v * 50 * dt;
    if (this.rival) this.other += (this.t < 2 ? this.t * 21 : 43 + Math.sin(this.t * 0.9) * 5) * dt;
    if ((this.next -= dt) <= 0) { this.next = 0.75 + this.random() * 0.7; this.traffic.push({ z: 0, x: this.random() * 1.6 - 0.8, c: ['#ffcf3f', '#2fe0f0', '#fff'][Math.floor(this.random() * 3)] }); }
    for (const c of this.traffic) { c.z += this.v * 0.62 * dt; if (!c.hit && c.z > 0.88 && c.z < 1.02 && Math.abs(c.x - this.x) < 0.42) { c.hit = true; this.v = 0.15; this.boost = 0; this.hurt = 0.5; } }
    this.traffic = this.traffic.filter((c) => c.z < 1.1);
    if (this.left <= 0) { this.score = Math.round(this.dist); this.won = this.dist >= this.other; this.over = this.rival ? `${this.won ? 'You win!' : `${this.rival} wins!`} ${this.score} m to ${Math.round(this.other)} m` : `${this.score} m`; }
  }
  get hud() { return `${Math.ceil(Math.max(0, this.left))}s · You ${Math.round(this.dist)} m${this.rival ? ` · ${this.rival} ${Math.round(this.other)} m` : ''}`; }
  draw(g, w, h) {
    const bend = Math.sin(this.t * 0.5) * 18; road(g, w, h, this.dist / 6, bend);
    const at = (z, x) => { const k = clamp(z, 0, 1.1) ** 2; return [w / 2 + bend * (1 - k) ** 2 + x * k * 34, 23 + k * 25, 0.12 + k * 0.88]; };
    const ahead = this.other - this.dist; const all = this.traffic.map((c) => [c.z, c.x, c.c]); if (this.rival && ahead > 0 && ahead < 60) all.push([1 - ahead / 60, Math.sin(this.t * 0.7) * 0.6, '#8f5fd6']);
    for (const [z, x, c] of all.sort((a, b) => a[0] - b[0])) car(g, ...at(z, x), c);
    if (this.hurt <= 0 || Math.floor(this.t * 12) % 2) car(g, w / 2 + this.x * 34, 47, 1, '#ff3fb4');
    if (this.boost > 0) { g.fillStyle = '#ffcf3f'; g.fillRect(w / 2 + this.x * 34 - 3, 50, 6, 3 + (Math.floor(this.t * 20) % 2) * 2); }
  }
}

/** Bugs come down in waves; three lives. */
export class Shooter {
  constructor(seed = 1, random = Math.random) { Object.assign(this, { random, stick: true, label: 'FIRE', colors: seed > 1 ? ['#ffcf3f', '#ff7a2f', '#e8629b'] : ['#6cff3a', '#2fe0f0', '#ff3fb4'], back: seed > 1 ? '#2a0f3d' : '#060a1c', t: 0, me: 40, lives: 3, score: 0, wave: 0, shots: [], bombs: [], cool: 0, safe: 0 }); this.fill(); }
  fill() { this.wave += 1; this.dir = 1; this.x = 6; this.y = 5; this.bugs = Array.from({ length: 12 }, (_, i) => i); }
  tap() { if (!this.over && this.cool <= 0) { this.shots.push([this.me, 49]); this.cool = 0.28; } }
  hurt() { this.lives -= 1; this.safe = 1.6; this.bombs = []; if (this.lives <= 0) this.over = `${this.score} points`; }
  step(dt, { x, held }) {
    if (this.over) return;
    this.t += dt; this.cool -= dt; this.safe -= dt; this.me = clamp(this.me + x * 52 * dt, 5, 75); if (held) this.tap();
    const speed = (6 + this.wave * 2.5) * (1 + (12 - this.bugs.length) * 0.09); this.x += this.dir * speed * dt; const cols = this.bugs.map((i) => i % 4);
    if ((this.dir > 0 && this.x + Math.max(...cols) * 16 > 71) || (this.dir < 0 && this.x + Math.min(...cols) * 16 < 1)) { this.dir *= -1; this.y += 2.5; }
    if (this.random() < dt * (0.45 + this.wave * 0.2)) { const [a, b] = this.at(this.bugs[Math.floor(this.random() * this.bugs.length)]); this.bombs.push([a + 4, b + 7]); }
    for (const s of this.shots) s[1] -= 62 * dt; for (const b of this.bombs) b[1] += (18 + this.wave * 3) * dt;
    for (const s of this.shots) { const i = this.bugs.findIndex((n) => { const [a, b] = this.at(n); return s[0] > a - 1 && s[0] < a + 9 && s[1] > b - 2 && s[1] < b + 7; }); if (i >= 0) { this.score += (3 - Math.floor(this.bugs[i] / 4)) * 10; this.bugs.splice(i, 1); s[1] = -9; } }
    this.shots = this.shots.filter((s) => s[1] > -4); if (this.safe <= 0 && this.bombs.some((b) => b[1] > 50 && b[1] < 58 && Math.abs(b[0] - this.me) < 5)) this.hurt(); this.bombs = this.bombs.filter((b) => b[1] < 60);
    if (!this.bugs.length) this.fill(); else if (this.bugs.some((i) => this.at(i)[1] > 44)) { this.hurt(); this.y = 5; }
  }
  at(i) { return [this.x + (i % 4) * 16, this.y + Math.floor(i / 4) * 11]; }
  get hud() { return `${this.score} points · Wave ${this.wave} · ${this.lives} ${this.lives === 1 ? 'life' : 'lives'}`; }
  draw(g, w, h) {
    g.fillStyle = this.back; g.fillRect(0, 0, w, h); const beat = Math.floor(this.t * 3) % 2;
    for (const i of this.bugs) { const [x, y] = this.at(i).map(Math.round); g.fillStyle = this.colors[Math.floor(i / 4)]; BUG.forEach((row, r) => [...row].forEach((c, k) => { if (c === '#') g.fillRect(x + (beat ? k : 7 - k), y + r, 1, 1); })); }
    g.fillStyle = '#ff6a5a'; for (const [x, y] of this.bombs) g.fillRect(x - 0.5, y, 1.5, 3); g.fillStyle = '#fff'; for (const [x, y] of this.shots) g.fillRect(x - 0.5, y, 1.5, 4);
    if (this.safe <= 0 || Math.floor(this.t * 10) % 2) { g.fillRect(this.me - 5, 54, 10, 3); g.fillRect(this.me - 1, 51, 2, 3); }
  }
}

/** Dodge the punch, then hit back while the guard is open. */
export class Punch {
  constructor(random = Math.random) { Object.assign(this, { random, stick: true, label: 'PUNCH', t: 0, hp: 5, round: 1, score: 0, foe: 6, phase: 'guard', left: 1.4, side: 1, lean: 0, cool: 0, fist: 0, ouch: 0, stars: 0 }); }
  tap() {
    if (this.over || this.cool > 0) return; this.cool = 0.2; this.fist = 0.16;
    if (this.phase !== 'open') return;
    this.foe -= 1; this.score += 10; this.stars = 0.14;
    if (this.foe <= 0) { this.score += 50; this.round += 1; this.hp = Math.min(5, this.hp + 1); this.foe = 5 + this.round; this.phase = 'guard'; this.left = 1.6; }
  }
  step(dt, { x }) {
    if (this.over) return;
    this.t += dt; this.cool -= dt; this.fist -= dt; this.ouch -= dt; this.stars -= dt; this.lean = Math.abs(x) > 0.35 ? Math.sign(x) : 0;
    if ((this.left -= dt) > 0) return;
    const quick = Math.max(0.45, 1 - this.round * 0.09);
    if (this.phase === 'guard') { this.phase = 'wind'; this.side = this.random() < 0.5 ? -1 : 1; this.left = 0.95 * quick; }
    else if (this.phase === 'wind') { if (this.lean === -this.side) { this.phase = 'open'; this.left = 1.3; } else { this.hp -= 1; this.ouch = 0.35; this.phase = 'guard'; this.left = 0.9; if (this.hp <= 0) this.over = `${this.score} points, round ${this.round}`; } }
    else { this.phase = 'guard'; this.left = (0.6 + this.random() * 0.8) * quick; }
  }
  get hud() { return `${{ guard: 'Wait for the punch', wind: this.side > 0 ? '◀ Dodge left!' : 'Dodge right! ▶', open: 'Hit now!' }[this.phase]} · You ${this.hp} · Rival ${this.foe} · ${this.score} points`; }
  draw(g, w, h) {
    const r = (c, ...n) => { g.fillStyle = c; g.fillRect(...n.map(Math.round)); };
    r(this.ouch > 0 ? '#7a1420' : '#241038', 0, 0, w, h); for (const y of [16, 24, 32]) r('#e8412f', 0, y, w, 1); r('#3b6fd4', 0, 44, w, 16);
    const { phase, side } = this; const x = w / 2 - this.lean * 9 + (phase === 'open' ? Math.sin(this.t * 14) * 1.5 : 0); const y = 10 + (this.stars > 0 ? -2 : 0);
    r('#c23a5a', x - 15, y, 30, 25); r('#111', x - 12, y + 4, 24, 13); r(phase === 'open' ? '#ffcf3f' : '#ff4a35', x - 8, y + 8, 5, phase === 'open' ? 2 : 5); r(phase === 'open' ? '#ffcf3f' : '#ff4a35', x + 3, y + 8, 5, phase === 'open' ? 2 : 5); r('#8f2540', x - 11, y + 25, 22, 12);
    const glove = (gx, gy, s) => { r('#e8412f', gx - s / 2, gy - s / 2, s, s); r('#fff', gx - s / 2, gy + s / 2, s, 2); };
    if (phase === 'guard') { glove(x - 9, y + 18, 11); glove(x + 9, y + 18, 11); } else if (phase === 'wind') { const go = this.left < 0.16; glove(x - side * 12, y + 20, 11); glove(x + side * (go ? 8 : 26), go ? 38 : y + 4, go ? 20 : 13); } else { glove(x - 20, y + 32, 10); glove(x + 20, y + 32, 10); }
    if (this.stars > 0) for (const [a, b] of [[-14, -4], [0, -7], [14, -4]]) r('#ffcf3f', x + a - 1, y + b, 3, 3);
    const me = w / 2 + this.lean * 14; const up = this.fist > 0 ? 16 : 0; for (const [s, u] of [[-1, 0], [1, up]]) { r('#eef0f4', me + s * 13 - 5 - (u ? 8 : 0), 50 - u, 10, 10); r('#f2b632', me + s * 13 - 5 - (u ? 8 : 0), 58 - u, 10, 2); }
  }
}

/** Radio-controlled cars: three laps. Hold the gas on the straights, let go before the bends. The scene moves the cars and fills in laps and spun. */
export class RcRace {
  constructor(rival, mine) { Object.assign(this, { rival, label: 'GAS', t: 0, count: 3, rc: { mine, gas: false, go: false, laps: [0, 0], spun: 0 } }); }
  tap() {}
  step(dt, { held }) {
    const { rc } = this; if (this.over) { rc.gas = false; rc.go = false; return; }
    if (this.count > 0) { this.count -= dt; rc.go = this.count <= 0; return; }
    this.t += dt; rc.gas = held; const [me, it] = [rc.laps[rc.mine], rc.laps[1 - rc.mine]];
    if (me >= 3 || it >= 3) { this.won = me >= it; this.over = this.won ? `You win! ${this.t.toFixed(1)} seconds` : `${this.rival} wins this one`; }
  }
  get hud() { const { laps, mine, spun } = this.rc; if (this.count > 0) return `Ready… ${Math.ceil(this.count)}`; return spun > 0 ? 'Too fast in the bend!' : `Lap ${Math.min(3, Math.floor(laps[mine]) + 1)} of 3 · ${laps[mine] >= laps[1 - mine] ? 'You lead' : `${this.rival} leads`}`; }
}

/** Pickleball with the owner on the court. Points to 7; press while the marker is in the green. */
export class Match {
  constructor(random = Math.random) { Object.assign(this, { random, label: 'HIT', us: 0, them: 0, wait: 1.5, green: [0.68, 1] }); }
  tap() {
    const r = this.rally; const me = this.me; if (this.over || this.wait > 0 || !r || r.to !== me || r.missed) return;
    me.swing = 1; const k = r.k; if (k < 0.62) { r.missed = true; return; }
    this.sharp = Math.abs(k - 0.9) < 0.1; this.hit(me);
  }
  hit(from) { const them = this.L.includes(from) ? this.R : this.L; from.swing = 1; this.count += 1; this.rally = { from, to: them[Math.floor(this.random() * them.length)], k: 0 }; }
  point(ours) {
    if (ours) this.us += 1; else this.them += 1; this.wait = 1.6; this.last = ours; this.rally = null; this.said = true;
    if (Math.max(this.us, this.them) >= 7) { this.won = ours; this.over = `${ours ? 'You win' : 'You lose'} ${this.us} to ${this.them}`; }
  }
  step() {}
  /** Moves the ball between the two teams; returns { from, to, k } or null. */
  fly(dt, L, R, me) {
    Object.assign(this, { L, R, me }); const mine = L.includes(me) ? L : R; const others = mine === L ? R : L;
    if (this.over || !others.length) { this.rally = null; this.wait = Math.max(this.wait, 1); return null; }
    if (this.wait > 0) { if ((this.wait -= dt) > 0) return null; const server = this.last === false ? others[0] : me; this.count = 0; this.sharp = false; this.hit(server); }
    const r = this.rally; if (![...L, ...R].includes(r.to)) { this.rally = null; this.wait = 1; return null; }
    r.k += dt / 1.35;
    if (r.to === me) { if (r.k > 1.16) this.point(false); } else if (r.k >= 1) { const easy = mine.includes(r.to); if (this.random() < (easy ? 0.06 : 0.12 + this.count * 0.015 + (this.sharp ? 0.2 : 0))) this.point(!easy); else { this.sharp = false; this.hit(r.to); } }
    return this.rally;
  }
  get meter() { const r = this.rally; return r && r.to === this.me && !r.missed ? r.k / 1.16 : null; }
  get hud() { return `You ${this.us} · ${this.them} Them${this.wait > 0 && this.us + this.them ? (this.last ? ' · Your point!' : ' · Their point') : ''}`; }
}

/** The gym. pace: tap as fast as you can for 15 seconds. */
export class Pace {
  constructor(unit, label) { Object.assign(this, { unit, label, left: 15, v: 0, n: 0, dist: 0, beat: 0, taps: 0 }); }
  tap() { if (this.over) return; this.taps += 1; this.v = Math.min(1, this.v + 0.17); if (this.unit === 'punches') this.goal = this.taps * (Math.PI / 6); }
  step(dt) {
    if (this.over) { this.v = 0; return; } if (this.taps) this.left -= dt;
    this.v *= Math.exp(-1.1 * dt); this.dist += this.v * 6.5 * dt;
    this.beat = this.unit === 'm' ? this.beat + this.v * 1.3 * dt : Math.min(this.goal || 0, this.beat + dt * 4);
    if (this.left <= 0) { this.score = this.unit === 'm' ? Math.round(this.dist) : this.taps; this.over = `${this.score} ${this.unit}`; }
  }
  get meter() { return this.v; }
  get hud() { return this.taps ? `${Math.ceil(Math.max(0, this.left))}s · ${this.unit === 'm' ? Math.round(this.dist) : this.taps} ${this.unit}` : 'Tap fast! 15 seconds'; }
}
/** reps: press when the marker is in the green. Three misses end the set. */
export class Reps {
  constructor(label, turn) { Object.assign(this, { label, turn, t: 0, reps: 0, miss: 0, green: [0.4, 0.6], beat: -Math.PI / 2 / turn, goal: -Math.PI / 2 / turn, wait: 0 }); }
  tap() {
    if (this.over || this.wait > 0) return; const m = this.meter; this.wait = 0.3;
    if (m >= this.green[0] && m <= this.green[1]) { this.reps += 1; this.goal += (Math.PI * 2) / this.turn; const half = Math.max(0.05, 0.1 - this.reps * 0.004); const mid = 0.25 + ((this.reps * 0.37) % 0.5); this.green = [mid - half, mid + half]; }
    else if ((this.miss += 1) >= 3) { this.score = this.reps; this.over = `${this.reps} reps`; }
  }
  step(dt) { this.wait -= dt; if (this.over) return; this.t += dt * (0.55 + Math.min(this.reps, 15) * 0.03); this.beat = Math.min(this.goal, this.beat + ((dt * Math.PI * 2) / this.turn) / 0.75); }
  get meter() { return 1 - Math.abs(((this.t * 1.2) % 2) - 1); }
  get hud() { return `${this.reps} reps · ${3 - this.miss} ${this.miss === 2 ? 'try' : 'tries'} left`; }
}

/** What each spot offers. mate: the spot a bot takes to play along. screen: the game shows on that screen. */
export const FUN = {
  arc1: { ask: 'Play Race', kind: 'arc', screen: 'arc1', make: () => new Racer() }, arc2: { ask: 'Play Alien', kind: 'arc', screen: 'arc2', make: () => new Shooter(1) },
  arc3: { ask: 'Play Punch', kind: 'arc', screen: 'arc3', make: () => new Punch() }, arc4: { ask: 'Play Space', kind: 'arc', screen: 'arc4', make: () => new Shooter(3) },
  ps1: { ask: 'Play PlayStation', kind: 'ps', screen: 'ps', mate: 'ps2', make: (who) => new Racer(who) }, ps2: { ask: 'Play PlayStation', kind: 'ps', screen: 'ps', mate: 'ps1', make: (who) => new Racer(who) },
  rc1: { ask: 'Race RC cars', kind: 'rc', mate: 'rc2', make: (who) => new RcRace(who, 0) }, rc2: { ask: 'Race RC cars', kind: 'rc', mate: 'rc1', make: (who) => new RcRace(who, 1) },
  ...Object.fromEntries([1, 2, 3, 4].map((i) => [`court${i}`, { ask: 'Play pickleball', kind: 'court', mate: i % 2 ? 'court2' : 'court1', needs: true, make: () => new Match() }])),
  gym1: { ask: 'Run on the treadmill', kind: 'gym', make: () => new Pace('m', 'RUN') }, gym2: { ask: 'Run on the treadmill', kind: 'gym', make: () => new Pace('m', 'RUN') },
  gym3: { ask: 'Lift weights', kind: 'gym', make: () => new Reps('LIFT', 2) }, gym4: { ask: 'Curl dumbbells', kind: 'gym', make: () => new Reps('CURL', 3) },
  gym5: { ask: 'Box', kind: 'gym', make: () => new Pace('punches', 'PUNCH') }, gym6: { ask: 'Bounce on the ball', kind: 'gym', make: () => new Reps('BOUNCE', 4) },
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`film${i}`, { ask: 'Watch the movie' }])), ...Object.fromEntries([2, 3, 4, 5, 6].map((i) => [`meet${i}`, { ask: 'Take a seat' }])),
  eat1: { ask: 'Have lunch' }, eat2: { ask: 'Have a drink' }, eat3: { ask: 'Have lunch' }, eat4: { ask: 'Have a drink' }, eat5: { ask: 'Buy a soda' }, eat6: { ask: 'Get a snack' },
  roof1: { ask: 'Sit on the bench' }, roof2: { ask: 'Sit on the bench' }, roof3: { ask: 'Enjoy the view' }, roof4: { ask: 'Water the flowers' },
  garden1: { ask: 'Water the garden' }, garden2: { ask: 'Water the garden' }, station1: { ask: 'Have coffee' }, station2: { ask: 'Have coffee' }, stand1: { ask: 'Have coffee' }, stand2: { ask: 'Have coffee' },
};
