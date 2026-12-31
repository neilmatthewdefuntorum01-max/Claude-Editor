// Ang plano ni Sachi: ligtas kahit magulo ang sagot ng AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPlan } from '../docs/js/brain.js';

test('mga kilalang gawain lang ang tumatakbo, at huli ang bagong video', () => {
  const p = cleanPlan({ reply: ' Sige ', steps: [{ action: 'rm -rf', topic: 'x' }, { action: 'sound', topic: 'calm', scene: -2, label: '' }, { action: 'make_video', topic: 'Mayon', scene: 0, label: 'Make it' }, { action: 'export' }], suggestions: [{ action: 'make_video', topic: 'Cagsawa', label: 'Cagsawa ruins', why: 'One place is easier to tell.' }, { action: 'fly', label: 'x' }] });
  assert.equal(p.reply, 'Sige'); assert.deepEqual(p.steps.map((s) => [s.action, s.topic, s.scene, s.label]), [['sound', 'calm', 0, 'sound'], ['make_video', 'Mayon', 0, 'Make it']]); assert.equal(p.tips.length, 1); assert.equal(p.tips[0].why, 'One place is easier to tell.');
});
test('kapag may tanong, walang tumatakbo; kapag hindi kilala ang istilo, wala ring hakbang', () => {
  const p = cleanPlan({ question: 'Which video?', options: ['Mayon', 'Taal', 'Both', 'More'], steps: [{ action: 'export' }] }); assert.deepEqual([p.steps.length, p.options.length], [0, 3]);
  assert.equal(cleanPlan({ steps: [{ action: 'style', topic: 'pixel' }] }).steps[0].topic, 'pixel-rpg'); assert.equal(cleanPlan({ steps: [{ action: 'style', topic: 'banana' }] }).steps.length, 0);
  assert.deepEqual(cleanPlan({}), { reply: '', question: '', options: [], steps: [], tips: [] });
});
