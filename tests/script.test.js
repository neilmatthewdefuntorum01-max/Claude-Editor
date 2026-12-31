import test from 'node:test';
import assert from 'node:assert/strict';
import { langOf, scriptSaid, splitScript } from '../docs/js/script.js';
import { castBy, direct } from '../docs/js/director.js';
import { MODELS, modelsIn, ownModel } from '../docs/js/models.js';
import { checkFacts } from '../docs/js/quality.js';
import { offlineTale, parseCommand, wantsFacts } from '../docs/js/brain.js';

test('sagot sa “may script ka na ba?”', () => {
  for (const [t, a] of [['wala pa po', 'write'], ['Write one for me', 'write'], ['wala pa akong script, ikaw na ang gumawa', 'write'], ['Meron na', 'have'], ['yes', 'have'], ['May script na ako', 'have'], ['Wala akong pera. Tapos may dumating na pulubi.', ''], ['Ako si Boyet.\nDelivery rider.', 'paste'], [Array(25).fill('salita').join(' '), 'paste']]) assert.equal(scriptSaid(t), a, t);
  assert.equal(parseCommand('May script na ako').topic, 'My script'); assert.equal(langOf('Ako si Boyet at hindi ako sumuko sa laban ng buhay.'), 'tl'); assert.equal(langOf('This is the story of my father and the jeep.'), 'en'); assert.equal(langOf('Ako yung delivery rider and this is my last trip for the day.'), 'taglish');
});
test('sariling script: walang salitang nababago o nawawala', () => {
  const plain = splitScript('Ako si Boyet, delivery rider.\nIsang tanghali, uminom ako ng tatlong buko shake\n\nTandaan: huwag gayahin. Tapos tumunog ang cellphone ko. Kuya, pa-deliver po! Kaya n\'yo ba?\n\nHindi na ako umabot.');
  assert.equal(plain.scenes.map((s) => s.narration).join(' '), "Ako si Boyet, delivery rider. Isang tanghali, uminom ako ng tatlong buko shake. Tandaan: huwag gayahin. Tapos tumunog ang cellphone ko. Kuya, pa-deliver po! Kaya n'yo ba? Hindi na ako umabot."); assert.equal(plain.scenes[0].by, undefined);
  const s = splitScript('**Title: Habulin!**\n\n**Scene 1: Sa kanto**\n[Close up kay Kulas]\n**Narrator:** Araw-araw, pareho ang eksena.\nPasahero (sumisigaw): Manong! Yung sukli ko!\n\nScene 2\nMang Kulas: Libre po.');
  assert.equal(s.title, 'Habulin!'); assert.deepEqual(s.scenes, [{ narration: 'Araw-araw, pareho ang eksena. Manong! Yung sukli ko!', by: ['Narrator', 'Pasahero', 'Pasahero'], note: 'Sa kanto; Close up kay Kulas' }, { narration: 'Libre po.', by: ['Mang Kulas'] }]);
  assert.deepEqual(splitScript('Scene 1: Umaga na.\nScene 2: Gabi na.').scenes.map((x) => x.narration), ['Umaga na.', 'Gabi na.']);
  assert.ok(splitScript(Array(60).fill('Tumakbo ako nang mabilis.').join(' ')).scenes.every((x) => x.narration.split(' ').length <= 26));
});
test('kuwento: tauhan ayon sa pangalan, walang picture board, at walang fact check sa kathang-isip', () => {
  const c = castBy(['Narrator', 'Lola Ising', 'Aling Nena', 'Maria', 'Boyet', 'Pasahero']); assert.equal(c['Lola Ising'], 'lola'); assert.equal(c['Aling Nena'], 'aling'); assert.equal(new Set(Object.values(c)).size, 5); assert.equal(c.Narrator, undefined);
  const scenes = [1, 2, 3, 4].map(() => ({ narration: 'Tumakbo ako.' })); assert.ok(direct('X', scenes, '', true).every((s) => !s.board)); assert.ok(direct('X', scenes).some((s) => s.board));
  const line = [{ narration: 'Hinabol ako ni Pedro sa Marikina ng 7 oras.' }]; assert.notEqual(checkFacts(line, { text: 'Jeeps are old.' })[0].status, 'ok'); assert.equal(checkFacts(line, { text: 'Jeeps are old.', skip: 'story' })[0].status, 'ok');
  assert.equal(wantsFacts('Make a video about a jeepney driver'), false); assert.equal(wantsFacts('Explain how volcanoes work'), true);
  const tale = offlineTale('Mayon', 'Mayon is an active volcano in the Philippines. It is known for the shape of its cone.'); assert.match(tale[1].narration, /Philippines\. Wait, really\?$/); assert.doesNotMatch(tale.at(-1).narration, /Follow/);
});
test('sariling GLB: nauuna sa katulad nito, at tinatanggal nang malinis', () => {
  const ids = Object.keys(MODELS).join(); const m = ownModel({ name: 'My_Red-Car (1).glb', blob: {} });
  assert.equal(m.name, 'Yours: My Red Car 1'); assert.equal(m.size, MODELS.car.size); assert.deepEqual(modelsIn('sumakay ako sa kotse'), ['mine']); assert.deepEqual(modelsIn(m.name), ['mine']); assert.deepEqual(modelsIn('isang jeepney'), ['jeepney']);
  ownModel({ name: 'Robot ni Ñoño.glb', blob: {} }); assert.deepEqual(modelsIn(MODELS.mine.name), ['mine']); assert.deepEqual(modelsIn('kotse'), ['car']);
  ownModel(null); assert.equal(Object.keys(MODELS).join(), ids);
});
