// Ang mga larong nilalaro ng may-ari: nananalo ang magaling, natatalo ang walang ginagawa, at natatapos lahat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FUN, Match, Pace, Punch, Racer, RcRace, Reps, Shooter } from '../docs/js/play.js';
import { route } from '../docs/js/office.js';

const seeded = (s = 7) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const run = (g, brain, most = 600) => { let t = 0; while (!g.over && t < most) { const i = brain(g) || {}; if (i.tap) g.tap(); g.step(1 / 30, { x: i.x || 0, held: Boolean(i.held) }); assert.ok(typeof g.hud === 'string' && !/NaN|undefined/.test(g.hud), g.hud); t += 1 / 30; } return t; };

test('karera: ang umiiwas ay panalo, ang nakabitaw ay talo', () => {
  const steer = (g) => { const near = g.traffic.filter((c) => c.z > 0.35 && c.z < 1.02).sort((a, b) => b.z - a.z)[0]; const to = near ? (near.x > 0 ? near.x - 0.75 : near.x + 0.75) : 0; return { x: Math.max(-1, Math.min(1, (to - g.x) * 4)), tap: true }; };
  let good = 0; let lazy = 0; for (let s = 1; s <= 12; s++) { const a = new Racer('Oreo', seeded(s * 99)); run(a, steer); good += a.won; const b = new Racer('Oreo', seeded(s * 99)); run(b, () => ({})); lazy += b.won; }
  assert.ok(good >= 10, `magaling ${good}/12`); assert.ok(lazy <= 3, `walang ginagawa ${lazy}/12`); const solo = new Racer(null, seeded()); assert.ok(run(solo, steer) < 31); assert.match(solo.over, /^\d+ m$/);
});
test('barilan: may puntos ang bumabaril, at tatlong buhay lang', () => {
  const g = new Shooter(1, seeded()); run(g, (s) => { const b = s.bombs.find((q) => q[1] > 28 && Math.abs(q[0] - s.me) < 7); const [tx] = s.at(s.bugs[0]); return { x: b ? (b[0] > s.me ? -1 : 1) : Math.max(-1, Math.min(1, (tx + 4 - s.me) / 4)), held: true }; }); assert.ok(g.score > 240 && g.wave > 1, `${g.score} w${g.wave}`);
  const lazy = new Shooter(3, seeded()); assert.ok(run(lazy, () => ({})) < 200); assert.equal(lazy.lives, 0); assert.equal(lazy.score, 0);
});
test('suntukan: umiwas saka sumuntok', () => {
  const g = new Punch(seeded()); let n = 0; run(g, (p) => ({ x: p.phase === 'wind' ? -p.side : 0, tap: true, n: n++ }), 60); assert.ok(g.round >= 3 && g.hp === 5, `round ${g.round}`);
  const lazy = new Punch(seeded()); run(lazy, () => ({ tap: true })); assert.equal(lazy.score, 0); assert.match(lazy.over, /0 points/);
});
test('pickleball: tamang tiyempo ang nananalo, hanggang 7', () => {
  const play = (hit) => { let wins = 0; for (let s = 1; s <= 12; s++) { const m = new Match(seeded(s * 31)); const me = {}; const bot = {}; let t = 0; while (!m.over && t++ < 60000) { const r = m.fly(1 / 30, [me], [bot], me); if (r?.to === me && hit(r)) m.tap(); } assert.equal(Math.max(m.us, m.them), 7); wins += m.won; } return wins; };
  assert.equal(play((r) => r.k > 0.86), 12); assert.equal(play(() => false), 0); assert.equal(play((r) => r.k > 0.3), 0, 'masyadong maaga');
  const m = new Match(seeded()); const me = {}; assert.equal(m.meter, null, 'habang papunta pa ang kalaro'); m.tap(); for (let i = 0; i < 200; i++) assert.equal(m.fly(1 / 30, [me], [], me), null, 'walang bola kung walang kalaban');
});
test('gym at RC: bilang lang ang totoong ginawa', () => {
  const p = new Pace('punches', 'PUNCH'); let i = 0; run(p, () => ({ tap: i++ % 5 === 0 })); assert.equal(p.score, p.taps); assert.ok(p.score > 80 && p.score < 100); const idle = new Pace('m', 'RUN'); assert.ok(run(idle, () => ({}), 30) >= 30, 'hindi nagsisimula ang oras hangga\'t walang pindot');
  const r = new Reps('LIFT', 2); run(r, (g) => { const m = g.meter; return { tap: g.reps < 9 ? m > g.green[0] && m < g.green[1] : m < 0.1 }; }); assert.equal(r.score, 9); assert.equal(r.over, '9 reps');
  const c = new RcRace('Tofu', 0); run(c, (g) => { if (g.rc.go) g.rc.laps[0] += 0.01; return { held: true }; }); assert.ok(c.won && c.rc.go === true); c.step(0.1, { held: true }); assert.equal(c.rc.gas, false);
});
test('bawat puwesto ng laro ay totoong lugar sa opisina', () => { for (const [id, f] of Object.entries(FUN)) { assert.equal(route('sachi', id).at(-1), id); if (f.mate) assert.equal(FUN[f.mate].mate, f.kind === 'court' ? `court${id.slice(5) % 2 ? 1 : 2}` : id); } });
