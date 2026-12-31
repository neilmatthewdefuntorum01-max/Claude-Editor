import assert from 'node:assert/strict';
import { test } from 'node:test';
import { subtitles } from '../docs/js/cuts.js';
import { leadOf, saidNow } from '../docs/js/dialogue.js';
import { hush, talkIn, timeWords } from '../docs/js/timing.js';

/** A pretend recording: a buzz while somebody talks, faint noise in the pauses. */
const RATE = 8000;
const record = (seconds, talks) => Float32Array.from({ length: seconds * RATE }, (_, i) => { const t = i / RATE; return Math.sin(i * 0.9) * (talks.some(([a, b]) => t >= a && t < b) ? 0.3 : 0.004); });
const near = (a, b, by = 0.15) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);

test('subtitles start with the voice and wait in its pauses', () => {
  const quiet = hush(record(6, [[1, 2], [3.5, 5]]), RATE); const talk = talkIn(quiet); near(talk[0], 1, 0.08); near(talk[1], 5, 0.08);
  const at = timeWords(['Teka', 'lang!', 'Walang', 'naniwala', 'sa', 'kanya.'], quiet, 0, 6);
  near(at[0][0], 1); near(at[1][1], 2); near(at[2][0], 3.5); near(at[5][1], 5);
  for (let i = 1; i < at.length; i++) assert.ok(at[i][0] >= at[i - 1][1] - 1e-6);

  const scene = { narration: 'Teka lang! Walang naniwala sa kanya.', voice: {}, quiet, seconds: 4.4 }; const p = { format: 'photo', scenes: [scene] };
  near(leadOf(scene), 0.92, 0.08); // the silence before the first word is skipped
  assert.equal(saidNow(p, scene, 0.3).text, 'Teka lang!'); assert.equal(saidNow(p, scene, 1.9).text, ''); assert.match(saidNow(p, scene, 2.8).text, /^Walang/); assert.equal(saidNow(p, scene, 4.6).text, '');
  assert.match(subtitles(p), /^1\n00:00:00,\d+ --> 00:00:01,\d+\nTeka lang!\n\n2\n00:00:02,\d+ --> 00:00:04,\d+\nWalang naniwala sa kanya\./);
});

test('silence, very short recordings and long texts never break the timing', () => {
  assert.equal(talkIn(hush(record(2, []).map(() => 0), RATE)), null); assert.deepEqual(hush(new Float32Array(3), RATE), []);
  const quiet = hush(record(0.4, [[0, 0.4]]), RATE); const at = timeWords('isa dalawa tatlo apat lima anim pito walo siyam sampu labing isa'.split(' '), quiet, 0, 0.4); assert.equal(at.length, 12); near(at.at(-1)[1], 0.4, 0.01);
  assert.deepEqual(timeWords([], quiet, 0, 0.4), []);
});

test("the phone's own voice moves the subtitles by the letter it has reached", () => {
  const scene = { narration: 'Alam mo ba kung bakit?', seconds: 4 }; const p = { format: '2d', scenes: [scene] };
  assert.equal(saidNow(p, scene, 0, 0).text, 'Alam mo ba'); assert.equal(saidNow(p, scene, 0, 11).text, 'kung bakit?');
});
