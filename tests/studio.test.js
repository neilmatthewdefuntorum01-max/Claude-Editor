import test from 'node:test';
import assert from 'node:assert/strict';
import { Studio, KINDS } from '../docs/js/studio.js';
import { checkFacts, claimsIn, factText, inspect, PASS, readFacts, withReview } from '../docs/js/quality.js';

const make = () => { let t = 1e12; let saved; const s = new Studio({ now: () => t, save: (d) => { saved = structuredClone(d); } }); return { s, tick: (ms) => { t += ms; }, saved: () => saved }; };

test('tasks: unique IDs, deadline, real times and states that survive a restart', () => {
  const { s, tick, saved } = make();
  const a = s.add('research', { job: 'P-0001', title: 'Mayon' }); const b = s.add('script', { job: 'P-0001' });
  assert.notEqual(a.id, b.id); assert.equal(a.agent, 'nofie'); assert.match(a.why, /skill/); assert.ok(a.deadline > a.created);
  s.start(a); tick(4000); s.end(a, 'approval', { score: 80 }); tick(60000); s.set(a, 'approved');
  assert.equal(a.ms, 4000, 'hindi kasama ang paghihintay sa user'); assert.equal(s.late(a), false);
  a.revisions += 1; s.start(a); tick(6 * 60000); s.end(a, 'done'); assert.equal(a.ms, 4000 + 360000);
  s.start(b);
  const again = new Studio(); again.load(saved()); assert.equal(again.get(b.id).status, 'stopped'); assert.match(again.get(b.id).error, /closed/);
  assert.equal(again.add('pack').id, 'T-0003', 'tuloy ang bilang');
});
test('assignment: skill first, a busy or failing agent gets cover, and nobody reviews their own work', () => {
  const { s } = make();
  assert.equal(s.assign('pack').agent, 'tofu');
  for (let i = 0; i < 3; i++) s.add('pack', { agent: 'tofu' });
  const c = s.assign('pack'); assert.equal(c.agent, 'cloud'); assert.match(c.why, /Covering/);
  for (const k of Object.keys(KINDS)) for (const a of Object.keys(KINDS[k].skill)) assert.notEqual(s.reviewer(k, a), a);
  const { s: x } = make(); for (let i = 0; i < 3; i++) x.end(x.start(x.add('cover')), 'failed'); assert.equal(x.assign('cover').agent, 'bruno');
});
test('performance is counted, never invented', () => {
  const { s, tick } = make(); assert.deepEqual(s.stats('oreo'), { done: 0, failed: 0, rejected: 0, open: 0, revisions: 0, score: null, ms: null, late: 0, reviews: 0 });
  const t = s.start(s.add('cover')); tick(2000); s.end(t, 'approved', { score: 90 }); s.end(s.start(s.add('cover')), 'failed');
  const g = s.stats('oreo'); assert.equal(g.done, 1); assert.equal(g.failed, 1); assert.equal(g.score, 90); assert.equal(g.ms, 2000);
});
test('versions: numbered, no copies of the same thing, and safe from later edits', () => {
  const { s } = make(); const d = { title: 'A' }; const v = s.keep('script', { job: 'P-1', by: 'cloud', data: d }); s.keep('script', { job: 'P-1', by: 'cloud', data: { title: 'A' } }); d.title = 'B'; s.keep('script', { job: 'P-1', by: 'me', data: d });
  assert.deepEqual(s.history('P-1', 'script').map((x) => [x.n, x.data.title]), [[2, 'B'], [1, 'A']]); assert.equal(v.data.title, 'A');
  for (let i = 0; i < 40; i++) s.keep('script', { job: 'P-1', by: 'me', data: { i } }); assert.ok(s.history('P-1').length <= 16);
});
test('feedback guides the right agent, and becomes a rule only when the user says so', () => {
  const { s } = make(); const t = s.add('script'); s.verdict(t, 'revision', 'Use shorter sentences');
  assert.match(s.guide('cloud'), /earlier work[\s\S]*shorter sentences/); assert.equal(s.guide('oreo'), ''); assert.equal(s.know[0].type, 'feedback');
  s.promote(s.know[0].id); assert.match(s.guide('cloud'), /Follow them:\n- Use shorter/); s.learn('brand', 'Always say AI Office'); assert.match(s.guide('oreo'), /AI Office/);
  for (let i = 0; i < 90; i++) s.verdict(t, 'revision', `Note ${i} ${'x'.repeat(300)}`); assert.ok(s.guide('cloud').length < 2500, 'tipid sa token');
});
test('facts: verified needs a page the search returned', () => {
  const pages = [{ url: 'https://www.phivolcs.gov.ph/mayon/', title: 'PHIVOLCS' }];
  const c = readFacts('1. Mayon is 2,462 metres tall. [VERIFIED: https://phivolcs.gov.ph/mayon]\n- It has 9 vents today. [VERIFIED: https://made-up.example/x]\nThe first eruption was in 1616. [UNCERTAIN: sources disagree]\nIt sits in Albay province.', pages);
  assert.deepEqual(c.map((x) => x.status), ['verified', 'unverified', 'uncertain', 'unverified']); assert.match(factText({ claims: c }), /vents today\. \[UNVERIFIED\]/);
  const facts = { title: 'Mayon', text: 'Mayon is 2,462 metres tall. It is in Albay.', claims: [] };
  assert.deepEqual(checkFacts([{ narration: 'Mayon rises 2462 metres in Albay.' }, { narration: 'It killed 1,200 people.' }, { narration: 'It was drawn by Juan Luna.' }, { narration: 'Follow us for more!' }], facts).map((x) => x.status), ['ok', 'unverified', 'unverified', 'ok']);
  assert.deepEqual(claimsIn('Mayon erupted in 1814 near Cagsawa.'), { numbers: ['1814'], names: ['cagsawa'] });
});
test('quality: a good script passes, a weak one fails with reasons, and what cannot be measured stays empty', () => {
  const facts = { title: 'Mayon', text: 'Mayon is a volcano in Albay. It erupted in 1814 and buried Cagsawa. Its cone is famous.', claims: [{ text: 'Mayon is a volcano in Albay.', status: 'verified' }] };
  const line = (narration, seconds = 7) => ({ narration, caption: 'x', query: 'mayon', seconds });
  const good = inspect('script', { draft: { title: 'Mayon', scenes: ['Why is Mayon famous?', 'Its cone looks perfect.', 'People live around it.', 'In 1814 it buried Cagsawa.', 'Farmers still return.', 'Would you climb?'].map((t) => line(t)) }, facts, topic: 'Mayon Volcano' });
  assert.ok(good.pass && good.score >= PASS, JSON.stringify(good));
  const weak = inspect('script', { draft: { title: 'Thing', scenes: [line('The thing was made in 1950 by Pedro Cruz and then it went on and on.', 20), line('The thing cost 900 pesos.', 18)] }, facts, topic: 'Mayon Volcano' });
  assert.equal(weak.pass, false); assert.ok(weak.issues.length >= 3);
  assert.equal(inspect('style', { style: 'pixel-rpg', asked: '', valid: true }).scores.creativity, null);
  const r = withReview(good, { accuracy: 100, completeness: 90, creativity: 30, consistency: 90, requirements: 90, approved: false, note: 'Weak hook.' }, 'nofie'); assert.equal(r.pass, false); assert.equal(r.reviewer, 'nofie'); assert.ok(r.scores.accuracy <= good.scores.accuracy);
});
