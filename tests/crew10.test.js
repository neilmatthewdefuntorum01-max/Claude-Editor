// Bitong, Casper, Cooper at Fluppy: totoong tunog, edit, pagsusuri ng facts at ulat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AFFILIATE, AGENTS, FLOW, STEPS } from '../docs/js/agents.js';
import { perform, plan } from '../docs/js/crew.js';
import { cues, effect, music, RATE, soundFrom, TRACKS, trackFor } from '../docs/js/sound.js';
import { applyEdit, editFrom, least, motion, planEdit, subtitles } from '../docs/js/cuts.js';
import { parseCommand } from '../docs/js/brain.js';
import { KINDS, Studio } from '../docs/js/studio.js';

const scenes = () => ['Did you know?', 'It erupted in 1814 and buried a town.', 'Farmers grow crops on the rich soil around it.', 'Scientists watch it every day.', 'Follow us for more!'].map((narration) => ({ narration, caption: narration, query: 'x', seconds: 4 }));

test('labindalawang bot, siyam na hakbang, at si Sachi ang nagbabantay', () => {
  assert.equal(Object.keys(AGENTS).length, 12); assert.equal(new Set(Object.values(AGENTS).map((a) => a.color)).size, 12);
  assert.deepEqual([...FLOW].sort(), Object.keys(AGENTS).filter((a) => a !== 'sachi' && !AFFILIATE.includes(a)).sort());
  const seen = []; for (let k = 'research'; k; k = STEPS[k].next) seen.push(k); assert.equal(seen.length, Object.keys(STEPS).length);
  const order = seen.map((k) => Object.entries(KINDS[k].skill).sort((a, b) => b[1] - a[1])[0][0]); assert.deepEqual([...new Set(order)], FLOW);
});

test('Bitong: may tunog, walang putol ang ulit, at tama ang hiling', () => {
  for (const id of Object.keys(TRACKS)) { const m = music(id); const top = m.reduce((a, x) => Math.max(a, Math.abs(x)), 0); assert.ok(top > 0.8 && top <= 0.86, id); assert.ok(m.length > RATE * 12 && m.every(Number.isFinite)); assert.ok(Math.abs(m[0] - m.at(-1)) < 0.25, `${id}: may lagutok sa ulit`); }
  for (const id of ['whoosh', 'pop', 'hit', 'chime']) { const e = effect(id); assert.ok(e.every(Number.isFinite) && Math.abs(e.at(-1)) < 0.02, id); }
  assert.equal(trackFor('Mayon Volcano'), 'epic'); assert.equal(trackFor('Aswang'), 'mystery'); assert.equal(trackFor('Things'), 'bright');
  const now = { music: 'epic', sfx: true, volume: 0.25 };
  assert.deepEqual(soundFrom('No music', now), { ...now, music: '' }); assert.deepEqual(soundFrom('calm music and no effects', now), { music: 'calm', sfx: false, volume: 0.25 });
  assert.equal(soundFrom('lakasan mo', now).volume, 0.4); assert.equal(soundFrom('hello', now), null);
  const list = scenes(); planEdit({ format: 'footage', scenes: list }).forEach((e, i) => Object.assign(list[i], e));
  const c = cues({ scenes: list, sound: now }); assert.equal(c.length, 5); assert.equal(c[1].id, 'hit'); assert.equal(c[1].at, 4); assert.equal(c.at(-1).id, 'chime'); assert.deepEqual(cues({ scenes: list }), []);
});

test('Casper: edit, bilis at subtitles', () => {
  const p = { format: 'footage', scenes: scenes() }; p.scenes[1].narration = 'It erupted in 1814 and buried a whole town with thick ash, rocks and mud, and only the old church tower still stands today.'; p.scenes[1].seconds = 3;
  const done = applyEdit(p, planEdit(p)); assert.equal(done.paced, 1); assert.equal(p.scenes[1].seconds, least(p.scenes[1])); assert.equal(p.scenes[1].cut, 'flash');
  assert.ok(planEdit({ ...p, format: '2d' }).every((e) => !('cut' in e)));
  assert.ok(editFrom('no effects', p)); assert.ok(p.scenes.every((s) => s.fx === 'none')); assert.ok(editFrom('slide on scene 3', p)); assert.equal(p.scenes[2].cut, 'slide'); assert.equal(editFrom('hello', p), false);
  assert.equal(motion('none', 1, 4), null); for (const fx of ['push', 'pull', 'shake']) for (const t of [0, 0.02, 2, 4]) { const m = motion(fx, t, 4); assert.ok(m.k >= 1 && Math.abs(m.x) <= (m.k - 1) / 2 + 1e-9 && Math.abs(m.y) <= (m.k - 1) / 2 + 1e-9, `${fx}: lumilitaw ang gilid`); }
  const srt = subtitles({ scenes: scenes() }); assert.match(srt, /^1\n00:00:00,000 --> 00:00:04,000\nDid you know\?\n\n2\n00:00:04,000/); assert.equal(subtitles({ scenes: [{ narration: '', seconds: 2 }] }), '');
});

test('mga utos sa bagong bot, at hindi naaagaw ang mga paksa', () => {
  for (const [t, a] of [['Change the music to calm', 'sound'], ['Remove the sound effects', 'sound'], ['Walang music', 'sound'], ['Add zoom effects', 'edit'], ['Check the facts', 'facts'], ['Make a report', 'report'], ['Make a video about music', 'make_video'], ['Gumawa ng video tungkol sa sound effects', 'make_video'], ['Make a report about Rizal', 'make_video'], ['music history', 'make_video']]) assert.equal(parseCommand(t).action, a, t);
});

test('buong daloy: tunog, edit, pagsusuri at ulat ay galing sa totoong gawa', async () => {
  const studio = new Studio(); const facts = { title: 'Mayon', text: 'Mayon erupted in 1814 and buried a town. Farmers grow crops on the rich soil around it. Scientists watch it every day.', claims: [] };
  const task = { topic: 'Mayon', wish: '', format: '2d', step: 'sound', facts, draft: { title: 'Mayon', lang: 'en', scenes: scenes() } }; plan(studio, task); const said = [];
  const cfg = { ai: 'claude', claudeKey: '', freeKeys: {}, freeModels: {}, reviews: 'smart', signal: new AbortController().signal };
  let project = null; const go = (step) => { task.step = step; return perform(cfg, studio, task, project, (who, text, state) => state === 'done' && said.push([who, text]), (p) => { project = p; }); };
  await go('sound'); assert.ok(TRACKS[task.sound.music]);
  project = { id: task.job, title: 'Mayon', format: '2d', facts, sound: task.sound, musicVolume: 0.25, scenes: scenes() }; task.built = true;
  await go('edit'); assert.ok(project.scenes.every((s) => s.fx));
  await go('facts'); assert.deepEqual(project.proof.bad, []);
  project.scenes[2].narration = 'It erupted again in 1999.'; await go('facts'); assert.deepEqual(project.proof.bad, [3]); assert.match(said.at(-1)[1], /doesn't confirm scene 3/);
  await go('report'); const r = project.report; assert.equal(r.scenes, 5); assert.equal(r.backed, 4); assert.equal(r.before, null); assert.ok(r.tips.some((t) => /Cooper/.test(t))); assert.equal(r.voices, 0);
  assert.equal(studio.last(task.job, 'report').status, 'done'); assert.equal(studio.stats('fluppy').done, 1); assert.equal(studio.stats('casper').done, 1);
  assert.ok(!studio.history(task.job, 'script').some((v) => v.by === 'me'));
});
