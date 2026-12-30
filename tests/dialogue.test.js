import assert from 'node:assert/strict';
import { test } from 'node:test';
import { castVoices, giveLines, keyOfLines, linesOf, NARRATOR, quiet, sentencesOf, speakers, talking, TRAITS, turnAt, turnsOf, wanted } from '../docs/js/dialogue.js';
import { CAST, cleanShot, direct } from '../docs/js/director.js';
import { subtitles } from '../docs/js/cuts.js';

const film = (...scenes) => ({ format: '2d', lang: 'tl', scenes: scenes.map(([narration, ...who]) => ({ narration, seconds: 6, shot: { cast: who.map((w) => ({ who: w, act: 'talk', mood: 'happy' })) } })) });

test('every character has traits, and sentences keep every word', () => {
  assert.deepEqual(Object.keys(TRAITS).sort(), Object.keys(CAST).sort());
  assert.deepEqual(sentencesOf('Dr. Cruz came. "Really?" Yes! He paid 3.5 pesos'), ['Dr. Cruz came.', '"Really?"', 'Yes!', 'He paid 3.5 pesos']);
  assert.deepEqual(sentencesOf('  '), []);
});
test('everybody in the video gets a line, and a choice by the user stays', () => {
  const p = film(['Uno. Dos. Tres.', 'tatay', 'lola'], ['Apat.', 'tatay', 'bata'], ['Lima. Anim.', 'bata', 'lola']); p.scenes[0].shot.says = ['', NARRATOR, 'gone'];
  giveLines(p); assert.equal(p.scenes[0].shot.says[1], NARRATOR); assert.equal(p.scenes[0].shot.says.length, 3);
  assert.deepEqual(new Set(speakers(p)), new Set(['tatay', 'lola', 'bata', NARRATOR])); assert.deepEqual(quiet(p), []);
  const once = JSON.stringify(p); giveLines(p); assert.equal(JSON.stringify(p), once, 'stable');
  const one = film(['Uno.', 'tatay', 'lola']); giveLines(one); assert.equal(quiet(one).length, 1);
});
test('each character gets a different voice that fits, and a chosen voice stays', () => {
  const p = film(['Uno. Dos. Tres.', 'tatay', 'lola', 'ate']); giveLines(p);
  const voices = [['n', 'Narrator', '', '', 'en'], ['m', 'Pedro', 'male', 'middle_aged', 'fil'], ['o', 'Aling', 'female', 'old', 'fil'], ['y', 'Ganda', 'female', 'young', 'fil'], ['e', 'Ann', 'female', 'young', 'en']];
  assert.equal(castVoices(p, voices, 'n'), 0); assert.deepEqual(p.voices, { tatay: 'm', lola: 'o', ate: 'y' });
  p.voices.ate = 'e'; castVoices(p, voices, 'n'); assert.equal(p.voices.ate, 'e');
  assert.equal(castVoices(p, voices.slice(0, 2), 'n'), 1, 'said honestly when there are too few');
  assert.equal(wanted(p, []).length, 3);
  const many = film(...Object.keys(CAST).map((w) => ['Hi.', w])); giveLines(many); const lots = Array.from({ length: 18 }, (_, i) => [`v${i}`, `V${i}`, i % 2 ? 'male' : 'female', 'young', 'en']);
  assert.equal(castVoices(many, lots, 'v0'), 0); assert.equal(new Set(Object.values(many.voices)).size, 18);
});
test('one narrator still works, and older voiced videos keep theirs', () => {
  const p = film(['Uno. Dos.', 'tatay', 'lola']); giveLines(p); p.voiceMode = 'one'; assert.deepEqual(turnsOf(p, p.scenes[0]), [{ who: NARRATOR, text: 'Uno. Dos.' }]);
  delete p.voiceMode; assert.ok(talking(p)); p.scenes[0].eleven = { text: 'Uno. Dos.', voice: 'n' }; assert.equal(talking(p), false);
  assert.equal(talking({ format: 'footage', scenes: [], voiceMode: 'cast' }), false); assert.equal(keyOfLines(linesOf(p, p.scenes[0], 'n')), '[["n","Uno. Dos."]]');
});
test('captions, lips and subtitles follow the recorded turns', () => {
  const p = film(['Uno. Dos.', 'tatay', 'lola']); giveLines(p); const s = p.scenes[0]; const [a, b] = s.shot.says; assert.notEqual(a, b);
  assert.equal(turnAt(p, s, 0.1).who, a); assert.equal(turnAt(p, s, 5).who, b);
  s.voice = {}; s.eleven = { lines: [], marks: [[0, 1], [1.2, 2]] }; assert.equal(turnAt(p, s, 1.1).who, a); assert.equal(turnAt(p, s, 1.3).who, b);
  assert.match(subtitles(p), /00:00:01,200 --> 00:00:02,000\nDos\./);
});
test('a storyboard keeps who says what', () => {
  const base = direct('x', [{ narration: 'Uno.' }])[0]; assert.deepEqual(cleanShot({ ...base, says: ['lola', 'nobody', 'narrator'] }, base).says, ['lola', '', 'narrator']); assert.ok(!('says' in cleanShot(base, base)));
});
