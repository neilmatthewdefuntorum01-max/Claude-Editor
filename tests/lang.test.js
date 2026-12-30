import test from 'node:test';
import assert from 'node:assert/strict';
import { langAsked, langSaid } from '../docs/js/brain.js';
import { unsupported } from '../docs/js/quality.js';

test('wika: sagot sa tanong ni Cloudy', () => {
  for (const [t, l] of [['Tagalog po', 'tl'], ['Taglish na lang', 'taglish'], ['tag-lish', 'taglish'], ['English', 'en'], ['Filipino', 'tl'], ['English or Tagalog', ''], ['yes', ''], ['make a video about the English channel and its long history', '']]) assert.equal(langSaid(t), l, t);
});
test('wika: hiling sa loob ng utos, hindi basta salita', () => {
  for (const [t, l] of [['Make a video about Mayon in Tagalog', 'tl'], ['rewrite it in Taglish please', 'taglish'], ['Gawing English po', 'en'], ['isulat mo sa Tagalog.', 'tl'], ['mention the Filipino heroes', ''], ['a letter to English kings', ''], ['make it shorter', '']]) assert.equal(langAsked(t), l, t);
});
test('wika: hindi gawa-gawa ang tawag sa Tagalog', () => {
  const r = 'Mayon is a volcano in the Philippines. It erupted in February 1814.';
  assert.deepEqual(unsupported('Ang Mayon ay nasa Pilipinas at pumutok noong Pebrero 1814.', r), []);
  assert.deepEqual(unsupported('Ang Mayon ay pumutok noong Marso 1950.', r), ['1950', 'marso']);
});
