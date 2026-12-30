import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSign, fitSign, SIGN } from '../docs/js/sign.js';
test('billboard: malinis ang mensahe kahit sira ang naka-save', () => {
  assert.deepEqual(cleanSign(null), { text: '', color: 'yellow', move: 'still' });
  assert.deepEqual(cleanSign({ text: '  Hello \n  po ', color: 'toString2', move: 'x' }), { text: 'Hello po', color: 'yellow', move: 'still' });
  assert.equal([...cleanSign({ text: '😀'.repeat(200) }).text].length, SIGN.most);
});
test('billboard: laging kasya at walang nawawalang salita', () => {
  const size = (n) => (t) => t.length * n * 0.6;
  for (const t of ['SALE', 'Maligayang Bagong Taon sa inyong lahat mula sa AI Office team', 'word '.repeat(16).trim()]) { const r = fitSign(t, size, 392, 172); assert.equal(r.lines.join(' '), t); assert.ok(r.lines.every((l) => size(r.n)(l) <= 392) && r.lines.length * r.n * 1.12 <= 172, t); }
  assert.equal(fitSign('x'.repeat(80), size, 392, 172).lines.join(''), 'x'.repeat(80));
});
