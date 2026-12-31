// Ang narinig sa phone: tinatanggal ang mga tag at walang katapusang ulit ng Whisper sa musika.
import test from 'node:test';
import assert from 'node:assert/strict';
import { real } from '../docs/js/hear.js';
test('mga tunay na salita lang, at hindi umuurong ang oras', () => {
  assert.deepEqual(real([['[Music]', 0, 1], ['♪', 1, 2], ['Araw', 2, 2.4], ['araw,', 2.4, 2.8], ...Array.from({ length: 9 }, (_, i) => ['Ma', 3 + i, 4 + i]), ['bayad', 13, 12.5], ['...', 14, 15]]).map((w) => w[0]), ['Araw', 'araw,', 'Ma', 'Ma', 'bayad']);
  assert.deepEqual(real([['po!', 5.123, 4]]), [['po!', 5.12, 5.12]]);
});
