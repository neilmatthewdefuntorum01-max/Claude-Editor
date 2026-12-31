import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { md5 } from '../docs/js/md5.js';
import { handle } from '../server/worker.js';

const env = { COMPOSIO_API_KEY: 'k' };
const KEY = 'ab'.repeat(32);
const USER = `office-${createHash('sha256').update(KEY).digest('hex')}`;
const req = (path, method = 'GET', key = KEY) => new Request(`https://office.test${path}`, { method, headers: { 'x-office-key': key } });
function fake(items = [], answers = {}) {
  const calls = [];
  return { calls, make: () => ({
    connectedAccounts: {
      list: async (q) => { calls.push(['list', q.userIds[0], q.toolkitSlugs, q.cursor]); return q.cursor ? { items: items.slice(1) } : { items: items.slice(0, 1), nextCursor: items.length > 1 ? 'p2' : null }; },
      delete: async (id) => calls.push(['delete', id]),
    },
    getClient: () => ({ files: { createPresignedURL: async (o) => { calls.push(['presign', o]); return { key: 'k/1', new_presigned_url: 'https://store.test/put', metadata: { storage_backend: 's3' } }; } } }),
    tools: { execute: async (tool, o) => { calls.push([tool, o]); const a = answers[tool]; if (a instanceof Error) throw a; return a?.error ? { successful: false, error: a.error, data: {} } : { successful: true, data: a || {} }; } },
    create: async (user, o) => ({ authorize: async (app, a) => { calls.push([user, o.toolkits, app, a.callbackUrl]); return { redirectUrl: 'https://login' }; } }),
  }) };
}
const acct = (id, slug, status) => ({ id, status, toolkit: { slug } });

test('sarado kapag kulang ang setup o walang key ng phone', async () => {
  const never = () => assert.fail('hindi dapat matawag ang Composio');
  assert.equal((await handle(req('/api/accounts'), {}, never)).status, 503);
  for (const p of ['', 'mali', 'AB'.repeat(32), 'ab'.repeat(33)]) assert.equal((await handle(req('/api/accounts', 'GET', p), env, never)).status, 401);
});

test('bawat phone, sariling account lang', async () => {
  const f = fake(); for (const k of [KEY, 'cd'.repeat(32)]) await handle(req('/api/accounts', 'GET', k), env, f.make);
  const [a, b] = f.calls.map((c) => c[1]); assert.equal(a, USER); assert.notEqual(a, b); assert.ok(!a.includes(KEY));
});

test('status ng lahat ng account, kahit maraming pahina', async () => {
  const f = fake([acct('1', 'youtube', 'EXPIRED'), acct('2', 'youtube', 'ACTIVE'), acct('3', 'tiktok', 'EXPIRED'), acct('4', 'facebook', 'INITIATED')]);
  assert.deepEqual(await (await handle(req('/api/accounts'), env, f.make)).json(), { youtube: 'connected', facebook: 'none', instagram: 'none', tiktok: 'expired' });
});

test('ikonekta at alisin: apat na app lang, sariling account lang', async () => {
  let f = fake();
  assert.deepEqual(await (await handle(req('/api/accounts/tiktok/connect', 'POST'), env, f.make)).json(), { url: 'https://login' });
  assert.deepEqual(f.calls, [[USER, ['tiktok'], 'tiktok', 'https://office.test/?connect=tiktok']]);
  f = fake([acct('a', 'youtube', 'ACTIVE'), acct('b', 'youtube', 'EXPIRED')]);
  await handle(req('/api/accounts/youtube', 'DELETE'), env, f.make);
  assert.deepEqual(f.calls.filter(([c]) => c === 'delete'), [['delete', 'a'], ['delete', 'b']]);
  assert.equal((await handle(req('/api/accounts/gmail/connect', 'POST'), env, f.make)).status, 404);
  assert.equal((await handle(req('/api/accounts/youtube/connect'), env, f.make)).status, 405);
});

test('hindi lumalabas ang detalye ng error ng Composio', async () => {
  const bad = () => ({ connectedAccounts: { list: async () => { throw Object.assign(new Error('lihim k'), { status: 401 }); } } });
  const r = await handle(req('/api/accounts'), env, bad);
  assert.equal(r.status, 502);
  assert.doesNotMatch(await r.text(), /lihim/);
});

test('iba ang mensahe kapag kulang ang pahintulot ng key', async () => {
  const f = (status) => () => ({ create: async () => { throw Object.assign(new Error('x'), { status }); } }); const say = async (n) => (await (await handle(req('/api/accounts/youtube/connect', 'POST'), env, f(n))).json()).error;
  assert.match(await say(403), /isn't allowed to do this/); assert.match(await say(401), /rejected/);
});

const post = (path, body, headers = {}) => new Request(`https://office.test/api/accounts/${path}`, { method: 'POST', body, headers: { 'x-office-key': KEY, ...headers } });
const file = { name: 'video.mp4', mimetype: 'video/mp4', s3key: 'k/1' };
const on = (app) => [acct('luma', app, 'EXPIRED'), acct('ok', app, 'ACTIVE')];
const send = (app, d, f) => handle(post(`${app}/post`, JSON.stringify({ file, title: 'Mayon <3', description: 'Hi #bulkan', ...d })), env, f.make);

test('md5: kapareho ng Node sa lahat ng haba', () => {
  for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 128, 100003]) { const b = Uint8Array.from({ length: n }, (_, i) => (i * 31 + 7) & 255); assert.equal(md5(b), createHash('md5').update(b).digest('hex'), String(n)); }
});

test('upload: dumadaan ang video papunta sa storage; bawal ang ibang file', async () => {
  const f = fake(); const sum = 'a'.repeat(32); let got;
  const up = (type, size, q = sum) => handle(post(`youtube/file?md5=${q}`, 'VIDEO', { 'content-type': type, 'content-length': String(size) }), env, f.make, async (url, o) => { got = [url, await new Response(o.body).text(), o.headers['content-type']]; return new Response(''); });
  assert.deepEqual(await (await up('video/mp4', 5)).json(), file);
  assert.deepEqual(got, ['https://store.test/put', 'VIDEO', 'video/mp4']);
  assert.deepEqual(f.calls[0], ['presign', { filename: 'video.mp4', mimetype: 'video/mp4', md5: sum, tool_slug: 'YOUTUBE_UPLOAD_VIDEO', toolkit_slug: 'youtube' }]);
  for (const r of [await up('text/html', 5), await up('video/mp4', 96e6), await up('video/mp4', 5, 'x')]) assert.equal(r.status, 422);
});

test('post: tamang tool at account sa bawat app', async () => {
  let f = fake(on('youtube'));
  assert.equal((await send('youtube', { privacy: 'private', tags: ['#bulkan'] }, f)).status, 200);
  const [tool, o] = f.calls.at(-1);
  assert.equal(tool, 'YOUTUBE_UPLOAD_VIDEO'); assert.equal(o.connectedAccountId, 'ok');
  assert.deepEqual(o.arguments, { title: 'Mayon 3', description: 'Hi #bulkan', tags: ['bulkan'], categoryId: '22', privacyStatus: 'private', videoFilePath: file });
  assert.equal((await send('youtube', {}, f)).status, 422, 'kailangang pumili ng makakakita');

  f = fake(on('facebook'), { FACEBOOK_LIST_MANAGED_PAGES: { data: [{ id: '123', name: 'Kainan', access_token: 'lihim' }] } });
  assert.deepEqual(await (await handle(req('/api/accounts/facebook/pages'), env, f.make)).json(), [{ id: '123', name: 'Kainan' }]);
  assert.equal((await send('facebook', {}, f)).status, 422);
  assert.equal((await send('facebook', { page: '123' }, f)).status, 200);

  f = fake(on('instagram'), { INSTAGRAM_GET_USER_INFO: { data: { id: '9', user_id: '77' } }, INSTAGRAM_POST_IG_USER_MEDIA: { id: '55' } });
  assert.equal((await send('instagram', {}, f)).status, 200);
  assert.deepEqual(f.calls.filter(([t]) => String(t).startsWith('INSTAGRAM')).map(([t, x]) => [t, x.arguments.ig_user_id, x.arguments.creation_id]), [['INSTAGRAM_GET_USER_INFO', 'me', undefined], ['INSTAGRAM_POST_IG_USER_MEDIA', '77', undefined], ['INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', '77', '55']]);
  assert.equal((await send('instagram', { file: { ...file, mimetype: 'video/webm' } }, f)).status, 422);

  f = fake(on('tiktok'));
  assert.match((await (await send('tiktok', {}, f)).json()).note, /inbox/);
  assert.equal(f.calls.at(-1)[1].arguments.publish, false);
});

test('post: walang account, tinanggihan, at hindi sigurado', async () => {
  let f = fake([acct('x', 'youtube', 'EXPIRED')]);
  assert.equal((await send('youtube', { privacy: 'private' }, f)).status, 422); assert.ok(!f.calls.some(([t]) => t === 'YOUTUBE_UPLOAD_VIDEO'));
  f = fake(on('youtube'), { YOUTUBE_UPLOAD_VIDEO: { error: `quota ${'t'.repeat(60)}` } });
  const e = (await (await send('youtube', { privacy: 'private' }, f)).json()).error; assert.match(e, /quota/); assert.doesNotMatch(e, /ttttt/);
  f = fake(on('youtube'), { YOUTUBE_UPLOAD_VIDEO: new Error('timeout') });
  assert.match((await (await send('youtube', { privacy: 'private' }, f)).json()).error, /may already be there/);
});

test('link ng post at bilang ng bawat app: totoo lang, null kapag hindi ibinigay', async () => {
  const link = async (app, d, more) => { const r = await (await send(app, d, fake(on(app), more))).json(); return r.url; };
  assert.equal(await link('youtube', { privacy: 'private' }, { YOUTUBE_UPLOAD_VIDEO: { data: { id: 'abcdefghijk' } } }), 'https://youtu.be/abcdefghijk');
  assert.equal(await link('youtube', { privacy: 'private' }, {}), '');
  assert.equal(await link('instagram', {}, { INSTAGRAM_GET_USER_INFO: { data: { id: '9' } }, INSTAGRAM_POST_IG_USER_MEDIA: { id: '55' }, INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH: { id: '66' }, INSTAGRAM_GET_IG_MEDIA: { permalink: 'https://www.instagram.com/reel/x/' } }), 'https://www.instagram.com/reel/x/');
  const stats = async (app, more, page = '') => (await handle(req(`/api/accounts/${app}/stats?all=1${page}`), env, fake(on(app), more).make)).json();
  const ig = await stats('instagram', { INSTAGRAM_GET_IG_USER_MEDIA: { data: [{ id: '1', media_type: 'VIDEO', caption: 'Ulam', permalink: 'p', timestamp: 't', like_count: 3 }, { id: '2', media_type: 'IMAGE' }] }, INSTAGRAM_GET_IG_MEDIA_INSIGHTS: { data: [{ name: 'views', values: [{ value: 90 }] }] }, INSTAGRAM_GET_USER_INFO: { followers_count: 7 } });
  assert.deepEqual(ig, { videos: [{ id: '1', title: 'Ulam', at: 't', views: 90, likes: 3, comments: null, shares: null, minutes: null, kept: null, followers: null, url: 'p' }], followers: 7 });
  const tk = await stats('tiktok', { TIKTOK_LIST_VIDEOS: { videos: [{ id: '5', create_time: 0, title: 'A', view_count: 0 }] }, TIKTOK_GET_USER_STATS: new Error('scope') });
  assert.deepEqual([tk.videos[0].views, tk.videos[0].likes, tk.followers], [0, null, null]);
  assert.match((await stats('facebook', {})).error, /Page/);
  assert.equal((await stats('facebook', { FACEBOOK_GET_PAGE_VIDEOS: { data: [{ id: '8', created_time: 't', likes: { summary: { total_count: 2 } } }] } }, '&page=123')).videos[0].likes, 2);
});
