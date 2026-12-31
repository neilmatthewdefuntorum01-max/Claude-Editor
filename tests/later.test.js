import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Later } from '../server/later.js';

/** Pekeng imbakan ng Durable Object, at pekeng Composio. */
function box({ put = () => new Response(), run = () => ({ successful: true, data: { id: '1' } }) } = {}) {
  const db = new DatabaseSync(':memory:'); const kv = new Map(); const calls = []; const alarm = { at: null };
  const storage = {
    sql: { exec: (q, ...a) => { const s = db.prepare(q); return /^SELECT/.test(q) ? s.all(...a) : (s.run(...a.map((x) => (x instanceof ArrayBuffer ? new Uint8Array(x) : x))), []); } },
    get: async (k) => structuredClone(kv.get(k)), put: async (k, v) => { kv.set(k, structuredClone(v)); }, delete: async (k) => kv.delete(k), list: async () => structuredClone(kv), setAlarm: async (t) => { alarm.at = t; }, deleteAlarm: async () => { alarm.at = null; },
  };
  const client = () => ({ connectedAccounts: { list: async () => ({ items: [{ id: 'a', status: 'ACTIVE', toolkit: { slug: 'youtube' } }] }) }, getClient: () => ({ files: { createPresignedURL: async () => ({ key: 'k', new_presigned_url: 'https://s' }) } }), tools: { execute: async (tool) => { calls.push(tool); return run(tool); } } });
  const later = new Later({ storage }, {}, client, async (u, o) => { calls.push((await new Response(o.body).arrayBuffer()).byteLength); return put(); });
  const ask = async (path, method = 'GET', body) => { const r = await later.fetch(new Request(`https://later/${path}`, { method, body, duplex: 'half' })); return [r.status, await r.json()]; };
  return { later, ask, calls, alarm, pieces: () => db.prepare('SELECT count(*) AS n FROM piece').get().n, kv };
}
const post = (app, x = {}) => ({ app, title: 'T', description: 'd', tags: [], privacy: 'private', page: '123', state: 'waiting', note: '', ...x });
async function booked(b, posts, at = Date.now() - 1) { const [, { id }] = await b.ask('file?size=4000000&mimetype=video/mp4&md5=m', 'POST', new Uint8Array(4e6)); await b.ask(id, 'POST', JSON.stringify({ at, name: 'T', user: 'u', posts })); return id; }

test('sa oras: buo ang video, isang post bawat account, at binubura ang video pagkatapos', async () => {
  const b = box(); await booked(b, [post('youtube'), post('tiktok')]); assert.equal(b.pieces(), 3); await b.later.alarm(); await b.later.alarm();
  assert.deepEqual(b.calls, [4e6, 'YOUTUBE_UPLOAD_VIDEO', 4e6, 'TIKTOK_UPLOAD_VIDEO']); assert.equal(b.pieces(), 0);
  const [, [j]] = await b.ask(''); assert.deepEqual([j.done, j.posts.map((p) => p.state)], [true, ['done', 'done']]);
});

test('naputol habang nagpo-post: hindi inuulit, sinasabing tingnan ang account', async () => {
  const b = box(); const id = await booked(b, [post('youtube', { state: 'posting' }), post('tiktok')]); await b.later.alarm();
  assert.deepEqual(b.calls, [4e6, 'TIKTOK_UPLOAD_VIDEO']); assert.deepEqual((await b.ask(''))[1][0].posts.map((p) => p.state), ['unsure', 'done']);
  const c = box({ run: () => { throw Object.assign(new Error('x'), { status: 504 }); } }); await booked(c, [post('youtube')]); await c.later.alarm(); await c.later.alarm(); assert.equal(c.calls.length, 2); assert.equal((await c.ask(''))[1][0].posts[0].state, 'unsure'); assert.ok(id);
});

test('hindi natanggap ng Composio ang video: umuulit nang ilang beses bago sumuko', async () => {
  const b = box({ put: () => { throw new Error('network'); } }); const id = await booked(b, [post('youtube')]);
  for (let i = 0; i < 5; i++) { const j = b.kv.get(`job:${id}`); assert.ok(!j.done); if (j.retry) { assert.ok(b.alarm.at > Date.now() + 1e5); j.retry = 1; } await b.later.alarm(); }
  assert.ok(!b.calls.includes('YOUTUBE_UPLOAD_VIDEO')); const [, [j]] = await b.ask(''); assert.deepEqual([j.done, j.posts[0].state], [true, 'failed']);
});

test('kanselado, kulang, sobra at hindi itinuloy na upload', async () => {
  const b = box(); const id = await booked(b, [post('youtube')], Date.now() + 1e6); assert.ok(b.alarm.at > Date.now() + 9e5); await b.later.alarm(); assert.equal(b.calls.length, 0, 'hindi pa oras');
  b.kv.get(`job:${id}`).busy = true; assert.equal((await b.ask(id, 'DELETE'))[0], 409); delete b.kv.get(`job:${id}`).busy; assert.equal((await b.ask(id, 'DELETE'))[0], 200); assert.equal(b.pieces(), 0); assert.equal(b.alarm.at, null); assert.equal((await b.ask(id, 'POST', '{}'))[0], 410);
  assert.equal((await b.ask('file?size=9&mimetype=video/mp4&md5=m', 'POST', new Uint8Array(4)))[0], 502); assert.equal(b.kv.size, 0);
  for (let i = 0; i < 5; i++) await b.ask('file?size=4&mimetype=video/mp4&md5=m', 'POST', new Uint8Array(4)); assert.equal((await b.ask('file?size=4&mimetype=video/mp4&md5=m', 'POST', new Uint8Array(4)))[0], 422);
  for (const j of b.kv.values()) j.made = 1; await b.later.alarm(); assert.equal(b.kv.size, 0); assert.equal(b.pieces(), 0);
});
