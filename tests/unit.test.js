import test from 'node:test';
import assert from 'node:assert/strict';
import { creditsText, extractTopic, offlineScript, parseCommand, sentences, suggestStyle } from '../docs/js/brain.js';
import { breakPlan, route } from '../docs/js/office.js';
import { onTopic, pickDerivative } from '../docs/js/media.js';
import { blenderPrompt, opuscarPrompt, projectJSON } from '../docs/js/bridge.js';
import { readJSON } from '../docs/js/ai.js';
import { logApi, lokiPayload, readLog, serviceOf, usdFor } from '../docs/js/log.js';
import { STYLES } from '../docs/js/styles.js';

test('naiintindihan ang mga utos', () => {
  const cases = [
    ['Gawa ka ng video tungkol sa Bulkang Mayon', 'make_video', 'Bulkang Mayon'],
    ['Sachi, gawan mo ako ng video tungkol kay Jose Rizal.', 'make_video', 'Jose Rizal'],
    ['Make a video about Boracay', 'make_video', 'Boracay'],
    ['ang title ay Ang Lihim ng Banaue', 'make_video', 'Ang Lihim ng Banaue'],
    ['Taal Volcano', 'make_video', 'Taal Volcano'],
    ['Hanapan mo ako ng video at image ng Mayon', 'find_media', 'Mayon'],
    ['Bruno, kumuha ka ng mga larawan ng jeepney', 'find_media', 'jeepney'],
    ['I-research mo ang Bagyong Yolanda', 'research', 'Bagyong Yolanda'],
    ['tigil', 'stop', ''],
    ['i-export mo na', 'export', ''],
    ['i-play ang video', 'preview', ''],
    ['Gawan mo ng caption at hashtags ang video', 'publish', ''],
    ['kumusta', 'chat', ''], ['Research Mayon Volcano', 'research', 'Mayon Volcano'], ['Find videos and images of Mayon', 'find_media', 'Mayon'], ['Look for pictures of a jeepney', 'find_media', 'jeepney'], ['Write captions and hashtags for the video', 'publish', ''], ['export the video', 'export', ''], ['Sachi, can you make me a short video about coffee', 'make_video', 'coffee'],
  ];
  for (const [say, action, topic] of cases) assert.deepEqual([say, parseCommand(say).action, parseCommand(say).topic], [say, action, topic]);
});

test('pagpalit ng scene', () => {
  assert.deepEqual(parseCommand('Palitan ang scene 2 ng bulkan'), { action: 'scene_media', topic: 'bulkan', scene: 2 });
  assert.deepEqual(parseCommand('change scene three to a beach at sunset.'), { action: 'scene_media', topic: 'a beach at sunset', scene: 3 });
});

test('paksang may "ng" sa gitna ay buo', () => assert.equal(extractTopic('gumawa ka ng video tungkol sa Digmaan ng Pilipinas'), 'Digmaan ng Pilipinas'));

test('script mula sa facts', () => {
  const facts = 'Ang Mayon (Mount Mayon) ay isang aktibong bulkan sa Albay. == Kasaysayan ==\nUnang naitala ang pagputok nito noong 1616 ayon sa mga tala. Kilala ito sa halos perpektong hugis kono nito.';
  assert.ok(sentences(facts).every((s) => !s.includes('==') || s.length > 0));
  const s = offlineScript('Mayon', facts);
  assert.ok(s.length >= 4);
  assert.ok(s.every((x) => x.seconds >= 3 && x.seconds <= 20 && x.caption));
  assert.throws(() => offlineScript('X', 'maikli'));
});

test('credits: walang doble at walang sariling upload', () => {
  const m = { title: 'A', author: 'B', license: 'CC BY 4.0', source: 'Openverse', link: 'https://x/1' };
  assert.equal(creditsText([{ media: m }, { media: m }, { media: null }, { media: { ...m, source: 'Phone', link: '' } }]).split('\n').length, 1);
});

test('pinipili ang video na kayang i-play', () => {
  const list = [{ type: 'video/webm', width: 1920, height: 1080, src: 'a' }, { type: 'video/webm', width: 854, height: 480, src: 'b' }, { type: 'video/ogg', width: 960, height: 540, src: 'c' }];
  assert.equal(pickDerivative(list, (t) => (t === 'video/webm' ? 'maybe' : '')).src, 'b');
  assert.equal(pickDerivative(list, () => ''), undefined);
});

test('inaalis ang resultang walang kinalaman', () => {
  assert.equal(onTopic('Nathanallur Perumal Temple', 'Mayon'), false);
  assert.equal(onTopic('Mayon Volcano 2018', 'Mayon'), true);
  assert.equal(onTopic('Penafrancia sa Naga', 'Peñafrancia'), true);
});

test('hindi naitatala ang key o topic', () => {
  const box = {};
  globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  logApi({ service: 'claude', status: 401, ms: 5, model: 'claude-opus-5-6', key: 'sk-lihim', topic: 'pribado' });
  assert.doesNotMatch(JSON.stringify(box), /lihim|pribado/);
  assert.equal(readLog()[0].level, 'error');
  assert.equal(lokiPayload(readLog()[0]).streams[0].stream.service, 'claude');
  assert.equal(usdFor('claude-opus-5-6', 1e6, 1e6), 24);
  assert.equal(serviceOf('https://evilwikipedia.org/x'), 'other');
  delete globalThis.localStorage;
});

test('sagot ng libreng modelo: tinatanggap ang maayos, tinatanggihan ang hindi', () => {
  const s = { type: 'object', required: ['a'], properties: { a: { type: 'array', items: { type: 'string' } } } };
  assert.deepEqual(readJSON('<think>{x}</think>```json\n{"a":["b"]}\n```', s), { a: ['b'] });
  for (const bad of ['wala', '{"a":"b"}', '{}', '{"a":[1]}']) assert.throws(() => readJSON(bad, s));
});

test('mga utos para sa studio', () => {
  const p = { title: 'Mayon', ratio: '9:16', style: suggestStyle('Bulkang Mayon'), sources: [], scenes: [{ narration: 'N', caption: 'C', seconds: 3, media: { kind: 'image', blob: {}, source: 'Phone' } }] };
  assert.ok(STYLES.some(([id]) => id === p.style));
  assert.match(opuscarPrompt(p), /^\/lemo-opuscar:lemo-opuscar .*satellite-briefing/);
  assert.equal(projectJSON(p).scenes[0].media, null);
  JSON.parse(blenderPrompt(p).match(/```json\n([\s\S]+)\n```/)[1]);
});

test('office: everyone can walk anywhere, and nobody shares a spot on break', () => {
  const spots = ['sachi', 'nofie', 'cloud', 'bruno', 'oreo', 'cafe1', 'cafe2', 'cafe3', 'court1', 'court2', 'court3', 'court4'];
  for (const a of spots) for (const b of spots) { const p = route(a, b); assert.equal(p[0], a); assert.equal(p.at(-1), b); }
  for (let i = 0; i < 200; i++) {
    const free = spots.slice(0, 1 + (i % 5));
    const plan = Object.values(breakPlan(free));
    assert.equal(new Set(plan).size, free.length);
    assert.ok(plan.every((p) => spots.includes(p)), plan.join());
    assert.ok([0, 2, 4].includes(plan.filter((p) => p.startsWith('court')).length));
  }
});
