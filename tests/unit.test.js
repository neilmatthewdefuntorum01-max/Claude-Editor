import test from 'node:test';
import assert from 'node:assert/strict';
import { creditsText, extractTopic, offlineScript, parseCommand, sentences, suggestStyle } from '../docs/js/brain.js';
import { breakPlan, route } from '../docs/js/office.js';
import { NODES as EAST_NODES, PLACES, SPOTS, placeAsked } from '../docs/js/places.js';
import { onTopic, pickDerivative } from '../docs/js/media.js';
import { blenderPrompt, opuscarPrompt, projectJSON, shortsPrompt } from '../docs/js/bridge.js';
import { readJSON } from '../docs/js/ai.js';
import { logApi, lokiPayload, readLog, serviceOf, usdFor } from '../docs/js/log.js';
import { cleanShot, direct, dress, ensureShots, isKeyWord, labelOf, wordsAt } from '../docs/js/director.js';
import { MODELS, modelsIn } from '../docs/js/models.js';
import { readFile } from 'node:fs/promises';
import { FINISH, finishFor } from '../docs/js/finish.js';
import { OWN, STYLES } from '../docs/js/styles.js';
import { layout, letters } from '../docs/js/pixel.js';
import { CARTOON } from '../docs/js/agents.js';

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
    ['tigil', 'stop', ''], ['Make a 2D animation about coffee', 'make_video', 'coffee'], ['gumawa ng cartoon video ng Taal', 'make_video', 'Taal'], ['gamitin ang three.js', 'studio', ''],
    ['i-export mo na', 'export', ''],
    ['i-play ang video', 'preview', ''],
    ['Gawan mo ng caption at hashtags ang video', 'publish', ''],
    ['kumusta', 'chat', ''], ['Design a thumbnail for the video', 'thumbnail', ''], ['Cloudy skies', 'make_video', 'Cloudy skies'], ['Tofu, gawan mo ng caption at hashtags', 'publish', ''], ['Research Mayon Volcano', 'research', 'Mayon Volcano'], ['Find videos and images of Mayon', 'find_media', 'Mayon'], ['Look for pictures of a jeepney', 'find_media', 'jeepney'], ['Write captions and hashtags for the video', 'publish', ''], ['export the video', 'export', ''], ['Sachi, can you make me a short video about coffee', 'make_video', 'coffee'],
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
  assert.equal(creditsText({ scenes: [{ media: m }, { media: m }, { media: null }, { media: { ...m, source: 'Phone', link: '' } }] }).split('\n').length, 1);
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
  const flag = { type: 'object', properties: { b: { type: 'boolean' } }, required: ['b'] };
  assert.deepEqual(readJSON('{"b":false}', flag), { b: false });
  assert.throws(() => readJSON('{"b":"no"}', flag));
  assert.deepEqual(readJSON('{"b":"no"}', flag, true), { b: 'no' });
  for (const bad of ['wala', '{"a":"b"}', '{}', '{"a":[1]}']) assert.throws(() => readJSON(bad, s));
});

test('mga utos para sa studio', () => {
  const p = { title: 'Mayon', ratio: '9:16', style: suggestStyle('Bulkang Mayon'), sources: [], scenes: [{ narration: 'N', caption: 'C', seconds: 3, media: { kind: 'image', blob: {}, source: 'Phone' } }] };
  assert.ok(STYLES.some(([id]) => id === p.style));
  assert.match(opuscarPrompt(p), /^\/lemo-opuscar:lemo-opuscar .*satellite-briefing/);
  assert.equal(projectJSON(p).scenes[0].media, null);
  JSON.parse(blenderPrompt(p).match(/```json\n([\s\S]+)\n```/)[1]);
});

test('istilo ng 2D: may sariling tapos na itsura, at itim at puti lang kapag hiningi', () => {
  for (const id of Object.keys(FINISH)) if (id !== 'crayon-world') assert.ok([...OWN, ...STYLES].some(([s]) => s === id), id);
  for (const id of CARTOON) assert.ok(FINISH[id], id);
  assert.equal(finishFor('Life in space'), 'scifi-toon'); assert.equal(finishFor('Mayon Volcano'), 'midcentury-toon'); assert.equal(finishFor('Alamat ng pinya'), 'crayon-book');
  for (const t of ['The first cartoon', 'Kasaysayan ng jeepney', 'My cat']) assert.ok(!FINISH[finishFor(t)].mono, t);
  assert.ok(FINISH[finishFor('Gawin mong itim at puti')].mono);
});

test('bagong istilo: pixel, cartoon sa 3D, at Pinoy short', () => {
  assert.equal(finishFor('Gawin mong pixel style'), 'pixel-rpg'); assert.equal(finishFor('Pinoy animated short tungkol sa taho'), 'pinoy-short'); assert.equal(finishFor('cartoon 3D short'), 'cartoon-3d-short');
  for (const [t, action, topic] of [['Gawin mong pixel', 'style', 'pixel-rpg'], ['Use the 2D cartoon in a 3D world style', 'style', 'cartoon-3d-short'], ['Gumawa ng pixel style video tungkol sa taho', 'make_video', 'taho'], ['Make a cartoon 3D short about Pisa', 'make_video', 'Pisa'], ['animated shorts version', 'studio', '']]) { const c = parseCommand(t); assert.deepEqual([c.action, c.topic], [action, topic], t); }
  assert.equal(letters('Parañaque “café”…').join(''), 'PARAN\u0303AQUE "CAFE"...');
  for (const t of ['Drivers rebuilt', 'Pinakamakapangyarihan sa lahat']) { const words = t.split(' ').map((w) => ({ t: w })); const { s, lines } = layout(words, 168, 3, 2); assert.ok(s >= 1); assert.equal(lines.flat().length, words.length); for (const l of lines) assert.ok((l.reduce((n, w) => n + w.cs.length * 6 + 6, 0) - 7) * s <= 168, t); }
  const p = { title: 'T', ratio: '9:16', format: 'photo', style: 'cartoon-3d-short', sources: [], scenes: [{ narration: 'N', caption: 'C', seconds: 3 }] };
  assert.match(shortsPrompt(p), /^\/cartoon-3d-short:/); assert.doesNotMatch(opuscarPrompt(p), /cartoon-3d-short/);
});

test('office: everyone can walk anywhere, and nobody shares a spot on break', () => {
  const spots = ['sachi', 'nofie', 'cloud', 'bruno', 'oreo', 'tofu', 'bitong', 'casper', 'cooper', 'fluppy', 'station1', 'station2', 'stand1', 'stand2', 'garden1', 'garden2', 'ps1', 'ps2', 'arc1', 'arc2', 'arc3', 'arc4', 'rc1', 'rc2', 'court1', 'court2', 'court3', 'court4', ...Object.keys(SPOTS)];
  for (const a of spots) for (const b of spots) { const p = route(a, b); assert.equal(p[0], a); assert.equal(p.at(-1), b); }
  for (let i = 0; i < 200; i++) {
    const free = spots.slice(0, 1 + (i % 10));
    const plan = Object.values(breakPlan(free));
    assert.equal(new Set(plan).size, free.length);
    assert.ok(plan.every((p) => spots.includes(p)), plan.join());
    assert.ok(plan.every((p) => !p.startsWith('meet')), 'si Sachi lang ang nagpapatawag ng meeting');
    assert.ok([0, 2, 4].includes(plan.filter((p) => p.startsWith('court')).length));
  }
});

test('mga bagong lugar: anim na puwesto bawat isa, at tamang utos lang ang nagpapadala', () => {
  for (const [id, p] of Object.entries(PLACES)) {
    const at = Object.values(p.spots).map((s) => s.at); assert.equal(at.length, id === 'meet' ? 10 : 6, id);
    for (const [i, a] of at.entries()) { const [x0, y0, x1, y1] = p.area; assert.ok(a[0] > x0 && a[0] < x1 && a[1] > y0 && a[1] < y1, id); for (const b of at.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.95, `${id}: nagkakapatong`); }
  }
  for (const [x, y, h = 0] of Object.values(EAST_NODES)) assert.ok(x > 14.4 && x < 22.6 && y > -5.8 && y < 35.6 && h >= 0);
  for (const [say, id] of [['Call a meeting', 'meet'], ['Sachi, call a team meeting!', 'meet'], ['mag-meeting tayo', 'meet'], ['Movie time', 'film'], ['go to the gym', 'gym'], ['kain muna kayo', 'eat'], ['Send everyone to the rooftop garden', 'roof'],
    ['Make a video about a meeting', ''], ['gym', ''], ['Gumawa ng video tungkol sa gym', ''], ['lunch box history', ''], ['movie about a rooftop', '']]) assert.equal(placeAsked(say), id, say);
});

test('storyboard: isang bida, tugmang lugar at model, at laging wasto', () => {
  const say = ['Do you know the story of the jeepney?', 'After the war, drivers rebuilt army cars in the city.', 'Typhoons and rain never stopped them.', 'Families still ride it to school.', 'Follow us for the next one!'].map((narration) => ({ narration, caption: '' }));
  const shots = direct('Jeepney', say);
  assert.deepEqual(shots, direct('Jeepney', say));
  assert.equal(new Set(shots.map((s) => s.cast[0].who)).size, 1);
  assert.equal(shots[0].vehicle, 'jeepney');
  assert.equal(shots[2].sky, 'rain');
  assert.equal(direct('Bulkang Mayon', say)[0].set, 'volcano');
  for (const s of shots) { assert.deepEqual(cleanShot(s, shots[0]), s); assert.equal(new Set(s.cast.map((c) => c.who)).size, s.cast.length); }
  const fixed = cleanShot({ set: 'constructor', cast: [{ who: 'x' }, { who: 'lola', act: '__proto__' }], vehicle: 'toString', board: 'yes' }, shots[1]);
  assert.deepEqual([fixed.set, fixed.cast, fixed.vehicle, fixed.board], [shots[1].set, [{ who: 'lola', act: 'talk', mood: 'neutral' }], shots[1].vehicle, shots[1].board]);
  assert.ok(direct('X', [{ narration: '' }])[0].cast.length);
});

test('mga salitang caption: buo at sunod-sunod', () => {
  const text = 'Dr. Fe del Mundo built an incubator from two baskets, and it worked!';
  const seen = []; for (let t = 0; t < 6; t += 0.05) { const w = wordsAt(text, t, 6); if (w && w !== seen.at(-1)) seen.push(w); }
  assert.equal(seen.join(' '), text);
  assert.ok(seen.every((w) => w.split(' ').length <= 3));
  assert.equal(wordsAt('', 1, 4), '');
  assert.equal(labelOf('This caption only repeats the narration…'), '');
  assert.equal(isKeyWord('1616', 0), true);
});

test('mga GLB: lumalabas lang kapag kailangan ng kuwento, at may credit', async () => {
  for (const m of Object.values(MODELS)) { const b = await readFile(new URL(`../docs/models/${m.file}.glb`, import.meta.url)); assert.equal(b.toString('latin1', 0, 4), 'glTF'); assert.ok(b.length < 5.5e6, m.file); }
  const want = { 'Ang hari ng dyip': 'jeepney', 'A Yamaha R1M story': 'r1m', 'My ZX-6R': 'r1m', 'A Toyota Supra': 'ae86', 'The trailer truck': 'trailer', 'A truck': 'truck', 'The old tricycle': 'tuktuk',
    'He delivered a speech to the human race': undefined, 'Grab a book about continental drift': undefined, 'The movie trailer': undefined, 'Mayon Volcano': undefined };
  for (const [text, id] of Object.entries(want)) assert.equal(modelsIn(text)[0], id, text);
  const make = (title, ...lines) => { const p = { title, format: '2d', ratio: '9:16', sources: [], style: 'paper-popup', scenes: lines.map((narration) => ({ narration, caption: '', seconds: 3 })) }; ensureShots(p); return p; };
  assert.deepEqual(make('City life', 'The road was long.', 'He fixed an engine in the garage.', 'Night on the highway.').scenes.map((s) => s.shot.vehicle), ['none', 'none', 'none']);
  const jeep = make('The first jeepney', 'It began after the war.', 'People loved it.');
  assert.deepEqual(jeep.scenes.map((s) => s.shot.vehicle), ['jeepney', 'jeepney']);
  // Ang utos ng user ang nasusunod, kahit wala sa pamagat.
  const p = make('Mayon Volcano', 'It is tall.', 'It erupts.', 'Go see it.'); const rides = () => p.scenes.map((s) => s.shot.vehicle).join(' ');
  for (const s of p.scenes) delete s.shot;
  p.wish = 'Make a video about Mayon with a jeepney'; ensureShots(p); assert.equal(rides(), 'jeepney jeepney jeepney');
  assert.equal(dress(p, 'Tanggalin ang jeepney sa scene 2'), true); assert.equal(rides(), 'jeepney none jeepney');
  assert.equal(dress(p, 'replace the jeepney with a trailer truck'), true); assert.equal(dress(p, 'replace the jeepney with a trailer truck'), false); assert.equal(rides(), 'trailer none trailer');
  assert.equal(dress(p, 'Lagyan mo ng tricycle ang scene 2'), true); assert.equal(rides(), 'trailer tuktuk trailer');
  assert.equal(dress(p, 'Make the tricycle line shorter'), false);
  assert.equal(parseCommand('Lagyan mo ng jeepney ang scene 2').action, 'edit_script');
  assert.equal(parseCommand('Make a video about the jeepney').action, 'make_video');
  assert.match(creditsText(jeep, MODELS), /Maclin Macalindong/);
  for (const p of [opuscarPrompt, shortsPrompt]) assert.match(p(jeep), /Storyboard: .*jeepney/);
});

test('pitik ng daliri: nahuhuli ang maikling matinis na tunog, hindi ang boses, katok o tuloy-tuloy na ingay', async () => {
  const { SnapDetector } = await import('../docs/js/snap.js');
  const rate = 48000;
  const hear = (f) => new SnapDetector(rate).push(Float32Array.from({ length: rate * 2 }, (_, i) => f(i / rate) + Math.sin(i * 12.9898) * 0.001));
  const at = (t, start) => (t < start ? 0 : t - start);
  const snap = (t, s) => (t < s ? 0 : 0.5 * Math.sin(2 * Math.PI * 2800 * at(t, s)) * Math.exp(-at(t, s) / 0.008));
  assert.equal(hear((t) => snap(t, 0.5)), 1);
  assert.equal(hear((t) => snap(t, 0.5) + snap(t, 1.4)), 2);
  for (const gap of [0.25, 0.35, 0.5]) assert.equal(hear((t) => snap(t, 0.5) + snap(t, 0.5 + gap)), 2, `dalawa, ${gap} s ang pagitan`);
  assert.equal(hear((t) => snap(t, 0.5) + 0.2 * snap(t, 0.56) + 0.1 * snap(t, 0.62)), 1, 'may alingawngaw');
  assert.equal(hear((t) => (t < 0.5 ? 0 : 0.6 * Math.sin(2 * Math.PI * 120 * t) * Math.exp(-at(t, 0.5) / 0.03))), 0, 'katok');
  assert.equal(hear((t) => 0.3 * Math.sin(2 * Math.PI * 3000 * t)), 0, 'tuloy-tuloy');
  assert.equal(hear((t) => (t < 0.5 ? 0 : 0.2 * (Math.sin(2 * Math.PI * 200 * t) + Math.sin(2 * Math.PI * 2400 * t)))), 0, 'boses');
});
