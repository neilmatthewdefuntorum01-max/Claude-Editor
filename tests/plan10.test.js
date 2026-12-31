// 1.34: ang plano ng sampu (at nina Mijo at Bob), sariling modelo bawat isa, mga file, at mga numero ng YouTube.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
const store = {}; globalThis.localStorage ||= { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
const { Studio } = await import('../docs/js/studio.js'); const { perform, plan } = await import('../docs/js/crew.js');
const { forAgent, modelOf } = await import('../docs/js/ai.js'); const { readUsage } = await import('../docs/js/log.js');
const { filesOf, zip } = await import('../docs/js/files.js'); const { tubeTips } = await import('../docs/js/tube.js'); const { numbers } = await import('../server/worker.js');

test('nakakabit ang bawat gawain sa nauna, at kasama sina Mijo at Bob kapag affiliate', () => {
  const s = new Studio(); const task = { topic: 'Mayon', shops: true }; plan(s, task); plan(s, task);
  assert.deepEqual(s.tasks.map((t) => t.agent), ['nofie', 'cooper', 'cloud', 'bruno', 'bruno', 'oreo', 'bitong', 'casper', 'cooper', 'tofu', 'fluppy', 'mijo', 'bob'], 'walang doble');
  assert.deepEqual(s.tasks.slice(0, 3).map((t) => s.stage(t)), ['assigned', 'pending', 'pending']); s.end(s.start(s.tasks[0]), 'done'); assert.equal(s.stage(s.tasks[1]), 'assigned');
  s.start(s.tasks[1]); s.reviewing(s.tasks[1], 'sachi'); assert.equal(s.stage(s.tasks[1]), 'review'); s.reviewing(s.tasks[1], ''); assert.equal(s.reassign(s.tasks[1], 'sachi'), false, 'hindi habang gumagawa');
  s.end(s.tasks[1], 'failed', { error: 'x' }); assert.equal(s.stage(s.tasks[1]), 'failed'); assert.equal(s.reassign(s.tasks[1], 'oreo'), false, 'walang kakayahan'); assert.ok(s.reassign(s.tasks[1], 'sachi')); s.start(s.tasks[1]); assert.equal(s.tasks[1].agent, 'sachi');
  assert.deepEqual([s.progress(task.job).done, s.progress(task.job).all], [1, 13]);
});

test('si Cooper ang humahanap ng kulang na source, sa sariling modelo, bago magsulat', async () => {
  const cfg = { ai: 'account', freeKeys: {}, freeModels: {}, reviews: 'rules', signal: new AbortController().signal };
  const good = { text: 'Mayon is a volcano in Albay province.', status: 'verified', url: 'https://a.test/1' }; const facts = { title: 'Mayon', text: 'x', claims: [good, { text: 'Mayon has 900 secret caves inside it.', status: 'unverified', url: '' }], sources: [{ title: 'A', url: 'https://a.test/1' }], query: 'Mayon' };
  const s = new Studio(); const task = { topic: 'Mayon', step: 'check', facts }; plan(s, task); const said = [];
  const t = await perform(cfg, s, task, null, (who, text) => said.push([who, text]), () => {}); // walang Claude dito, kaya hindi makakahanap
  assert.equal(t.status, 'done'); assert.deepEqual(task.facts.claims, [good]); assert.equal(task.facts.dropped.length, 1); assert.doesNotMatch(task.facts.text, /caves/); assert.match(said.at(-1)[1], /left out 1/);
});

test('sariling modelo bawat empleyado, at bilang ng gamit', async () => {
  const s = { ai: 'openrouter', freeKeys: { openrouter: 'k' }, freeModels: { openrouter: 'a/team' }, crewModels: { openrouter: { cloud: 'a/writer' }, claude: { nofie: 'z' } } };
  assert.deepEqual(['cloud', 'nofie'].map((id) => modelOf(forAgent(s, id))), ['a/writer', 'a/team']); assert.equal(modelOf(forAgent({ ...s, ai: 'claude', model: 'c' }, 'nofie')), 'z');
  const { ask } = await import('../docs/js/ai.js'); let used; globalThis.fetch = async (u, o) => { used = JSON.parse(o.body).model; return Response.json({ usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.02 }, choices: [{ message: { content: 'oo' } }] }); };
  await ask(forAgent(s, 'cloud'), { system: '', messages: [] }); assert.equal(used, 'a/writer'); assert.deepEqual(readUsage().cloud, { calls: 1, tokens: 15, usd: 0.02 });
});

test('mga folder at tunay na ZIP', async () => {
  const p = { title: 'Bulkang Mayon', scenes: [{ narration: 'Ito ang Mayon.', caption: 'Mayon', seconds: 3, voice: new Blob(['abc'], { type: 'audio/mpeg' }), media: { blob: new Blob(['larawan'], { type: 'image/jpeg' }) } }], facts: { text: 'Bulkan ito.', claims: [] }, sources: [], pack: { titles: ['T'], description: 'D', hashtags: ['#M'] } };
  const list = filesOf(p, { final: { name: 'v.mp4', blob: new Blob(['video'], { type: 'video/mp4' }) } }); assert.ok(!list.some((f) => f.folder === 'Thumbnails'), 'ang wala ay hindi inililista');
  const at = `${mkdtempSync('/tmp/zip-')}/a.zip`; writeFileSync(at, Buffer.from(await (await zip(list)).arrayBuffer()));
  const out = execFileSync('python3', ['-I', '-c', 'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip(),"|".join(z.namelist()),z.read("Voiceovers/scene-01.mp3").decode())', at], { encoding: 'utf8' });
  assert.match(out, /^None Research\/facts\.txt\|Scripts\/script\.txt\|Scripts\/subtitles\.srt\|Voiceovers\/scene-01\.mp3\|Images\/scene-01\.jpg\|Video project\/project\.json\|Final exports\/v\.mp4\|Publishing queue\/post\.txt abc/);
});

test('YouTube: totoong bilang lang, at blangko kapag hindi ibinigay', async () => {
  const id = 'abcdefghijk'; const calls = []; const run = (analytics) => async (tool, a) => { calls.push([tool, a]); return { YOUTUBE_LIST_CHANNEL_VIDEOS: { response_data: { items: [{ snippet: { resourceId: { videoId: id } } }] } }, YOUTUBE_GET_VIDEO_DETAILS_BATCH: { items: [{ id, snippet: { title: 'Mayon' }, statistics: { viewCount: '120', likeCount: '4' } }] }, YOUTUBE_QUERY_ANALYTICS: analytics() }[tool]; };
  assert.deepEqual(await numbers(run(() => ({ rows: [[id, 41.5, 12, null, 3]] }))), [{ id, title: 'Mayon', at: '', views: 120, likes: 4, comments: null, kept: 41.5, minutes: 12, shares: null, followers: 3, url: `https://youtu.be/${id}` }]);
  assert.equal((await numbers(async (t, a) => { if (t === 'YOUTUBE_QUERY_ANALYTICS') throw new Error('scope'); return run(() => null)(t, a); }))[0].kept, null); assert.ok(calls.every(([t]) => /LIST|GET|QUERY/.test(t)));
  assert.match(tubeTips([{ title: 'A', views: 900, likes: 0, comments: 1, kept: 30 }, { title: 'B', views: 10, comments: 1, kept: null }, { title: 'C', views: 10, comments: 1, kept: null }]).join(' '), /“A” has 900 views[\s\S]*30%/);
});
