// Beat, sulat ng sinabi, at pixel effects: purong lohika.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BEAT_RATE, beatsOf } from '../docs/js/beat.js';
import { parseCommand } from '../docs/js/brain.js';
import { editFrom, planEdit, subtitles } from '../docs/js/cuts.js';
import { PX, pxFor } from '../docs/js/fx.js';
import { cutWav, phraseAt, retime, shownAt, timed } from '../docs/js/heard.js';
import { beats, motionCues, punch } from '../docs/js/motion.js';
import { music } from '../docs/js/sound.js';
import { pieces } from '../docs/js/timing.js';
import * as kit from '../docs/vendor/motion.js';

test('ang beat ay tugma sa tunay na tempo ng tugtog, at walang beat ang katahimikan', () => {
  const m = music('tech'); const r = beatsOf(Float32Array.from({ length: BEAT_RATE * 20 }, (_, i) => m[i % m.length])); assert.ok(r.steady); assert.ok(Math.abs(r.bpm - 112) < 3);
  for (const t of r.at) { const half = 30 / 112; assert.ok(Math.abs(t / half - Math.round(t / half)) * half < 0.06, t); }
  const none = beatsOf(new Float32Array(BEAT_RATE * 5)); assert.equal(none.steady, false); assert.deepEqual(none.at, []);
});
test('ang graphics ay sumusunod sa beat, magkadugtong ang card at mga punto, at may tunog ang bawat isa', () => {
  const product = { name: 'Mug', price: '₱99', points: ['Light', 'Cheap'] }; const at = Array.from({ length: 60 }, (_, i) => i * 0.53); const p = { title: 'A', shop: 'tiktok', product, beat: { at } };
  for (const total of [4, 6, 15, 30, 61]) { const list = beats(total, p); list.forEach((b, i) => { assert.ok(b.to > b.from && b.to <= total + 1e-9); if (i) assert.ok(b.from >= list[i - 1].to - 1e-9); }); }
  const list = beats(30, p); for (const b of list.filter((x) => x.kind === 'card')) assert.ok(at.includes(b.from)); assert.equal(list.find((b) => b.kind === 'point').was.kind, 'card');
  const own = { ...p, own: true, motion: true, sound: { sfx: true }, scenes: [{ trim: 0, seconds: 30 }] }; const ids = motionCues(30, own).map((c) => c.id); for (const id of ['whoosh', 'impact', 'tick', 'riser', 'click']) assert.ok(ids.includes(id), id);
  assert.deepEqual(motionCues(30, { ...own, own: false }), []); for (let t = 0; t < 30; t += 0.05) { const z = punch(t, 30, own); if (z) assert.ok(z.k >= 1 && z.k < 1.2, `${t} ${z.k}`); }
});
test('ang mga salita ay may tamang oras, kahit itama o putulin ang video', () => {
  const quiet = Array.from({ length: 400 }, (_, i) => (i > 180 && i < 220 ? 1 : 0)); assert.ok(pieces(quiet, 0, 60, 10).every(([a, b], i, all) => b > a && b - a <= 12.6 && (!i || a === all[i - 1][1])));
  const said = timed([{ text: 'Ang ganda nito', from: 0, to: 2 }, { text: 'bili na kayo', from: 2, to: 4 }], Array(400).fill(0)); assert.equal(said.length, 6); assert.ok(said[3][1] >= 2);
  const fixed = retime(said, 'Ang mura nito bili na po kayo'); assert.deepEqual(fixed.map((w) => w[0]).join(' '), 'Ang mura nito bili na po kayo'); assert.deepEqual(fixed[1].slice(1), said[1].slice(1)); fixed.forEach((w, i) => { assert.ok(w[2] >= w[1]); if (i) assert.ok(w[1] >= fixed[i - 1][1]); }); assert.deepEqual(retime(said, ''), []);
  const p = { own: true, said, scenes: [{ trim: 2, seconds: 2 }] }; assert.ok(shownAt(p, said)[0][1] < 0.5); assert.match(subtitles(p), /^1\n00:00:00,\d+ --> 00:00:0\d,\d+\nbili na kayo\n$/);
  const now = phraseAt(kit, said, said[1][1] + 0.05); assert.equal(now.words[now.now], 'ganda'); assert.equal(phraseAt(kit, said, 30), null);
  const wav = new ArrayBuffer(44 + 32000); return cutWav(wav, 0.25, 0.75, 16000).arrayBuffer().then((b) => { assert.equal(b.byteLength, 44 + 16000); assert.equal(new DataView(b).getUint32(40, true), 16000); });
});
test('ang pixel effect ay galing sa sinasabi, hindi sa malungkot, at nababago sa utos', () => {
  assert.equal(pxFor('Nanalo siya!'), 'confetti'); assert.equal(pxFor('Namatay siya sa sunog, apoy ang dahilan'), ''); for (const id of Object.keys(PX)) assert.ok(kit.EFFECTS[id], id);
  const p = { format: 'footage', scenes: ['Sumabog ang bulkan', 'Kidlat at apoy', 'Nanalo siya'].map((narration) => ({ narration, seconds: 4 })) }; assert.deepEqual(planEdit(p).map((e) => e.px), ['explosion', undefined, 'confetti']);
  assert.equal(parseCommand('Add confetti to scene 2').action, 'edit'); assert.notEqual(parseCommand('Make a video about fireworks').action, 'edit');
  assert.ok(editFrom('add confetti to scene 2', p)); assert.equal(p.scenes[1].px, 'confetti'); assert.equal(p.scenes[0].px, undefined); assert.ok(editFrom('no pixel effects', p)); assert.ok(p.scenes.every((s) => !s.px && !s.fx));
});
