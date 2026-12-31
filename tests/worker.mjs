// Ang totoong Worker sa workerd at totoong Composio SDK, laban sa pekeng Composio: node tests/worker.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const seen = [];
const fake = createServer(async (q, r) => {
  const parts = []; for await (const c of q) parts.push(c); const body = Buffer.concat(parts);
  const path = q.url.split('?')[0]; seen.push({ m: q.method, path, body, h: q.headers });
  const send = (b) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify(b)); };
  if (q.method === 'PUT') return r.end();
  if (path.endsWith('/files/upload/request')) return send({ id: 'f', key: 'k/1', new_presigned_url: `${base}/put`, newPresignedUrl: `${base}/put`, type: 'new', metadata: { storage_backend: 's3' } });
  if (path.includes('/tools/execute/')) return send({ data: { id: 'abcdefghijk' }, error: null, successful: true, log_id: 'l' });
  if (path.includes('/connected_accounts')) return send({ items: [{ id: 'ca_1', status: 'ACTIVE', status_reason: null, word_id: 'a', alias: null, user_id: 'ai-office-owner', is_disabled: false, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', toolkit: { slug: 'youtube' }, auth_config: { id: 'ac', auth_scheme: 'OAUTH2', is_composio_managed: true, is_disabled: false }, state: { authScheme: 'OAUTH2', val: { status: 'ACTIVE' } }, data: {}, params: {}, test_request_endpoint: '' }], next_cursor: null, total_pages: 1, total_items: 1, current_page: 1 });
  const slug = path.split('/').pop();
  return send({ slug, name: slug, description: 'x', human_description: 'x', tags: [], no_auth: false, version: '20261221_00', available_versions: ['20261221_00'], toolkit: { slug: 'youtube', name: 'YouTube', logo: '' }, input_parameters: { type: 'object', properties: {} }, output_parameters: { type: 'object', properties: {} }, scopes: [], is_deprecated: false, deprecated: { displayName: 'x', version: 'x', available_versions: [], is_deprecated: false, toolkit: { logo: '' } } });
}).listen(0, '127.0.0.1');
await new Promise((ok) => fake.once('listening', ok));
const base = `http://127.0.0.1:${fake.address().port}`; const port = 8791;
const vars = { COMPOSIO_API_KEY: 'ak_test', COMPOSIO_BASE_URL: base, COMPOSIO_ALLOW_INSECURE_HTTP: '1' };
const dev = spawn('npx', ['wrangler', 'dev', '--port', String(port), '--inspector-port', '0', '--persist-to', mkdtempSync(join(tmpdir(), 'later-')), ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { cwd: new URL('..', import.meta.url), env: { ...process.env, CI: '1' }, detached: true });
let log = ''; for (const s of [dev.stdout, dev.stderr]) s.on('data', (d) => { log += d; });
try {
  for (let i = 0; !/Ready on/.test(log); i++) { if (i > 100) throw new Error(`hindi nagbukas: ${log}`); await new Promise((ok) => setTimeout(ok, 300)); }
  const call = async (path, body, type) => { const r = await fetch(`http://127.0.0.1:${port}/api/accounts/${path}`, { method: 'POST', body, headers: { 'x-office-key': 'ab'.repeat(32), 'content-type': type } }); return [r.status, await r.json()]; };
  const card = await (await fetch(`http://127.0.0.1:${port}/api/signin/client.json`)).json();
  assert.equal(card.client_id, `http://127.0.0.1:${port}/api/signin/client.json`); assert.deepEqual(card.redirect_uris, [`http://127.0.0.1:${port}/signin`]); assert.equal(card.token_endpoint_auth_method, 'none');
  const back = await fetch(`http://127.0.0.1:${port}/signin?code=a&state=web.b`, { redirect: 'manual' }); assert.equal(back.status, 200); assert.match(await back.text(), /js\/back\.js/);
  const video = Buffer.alloc(8e6).map((_, i) => (i * 7) & 255); const sum = createHash('md5').update(video).digest('hex');
  const [s1, file] = await call(`youtube/file?md5=${sum}`, video, 'video/mp4');
  assert.equal(s1, 200, JSON.stringify(file) + log);
  const put = seen.find((x) => x.m === 'PUT');
  assert.equal(createHash('md5').update(put.body).digest('hex'), sum); assert.equal(put.h['content-length'], '8000000'); assert.equal(put.h['content-type'], 'video/mp4');
  const [s2, d] = await call('youtube/post', JSON.stringify({ file, title: 'Mayon', description: 'x', privacy: 'private', tags: [] }), 'application/json');
  assert.equal(s2, 200, JSON.stringify(d) + log);
  const run = seen.filter((x) => x.path.includes('/tools/execute/')); assert.equal(run.length, 1);
  const sent = JSON.parse(run[0].body); assert.equal(sent.connected_account_id, 'ca_1'); assert.equal(sent.version, '20261221_00'); assert.deepEqual(sent.arguments.videoFilePath, { name: 'video.mp4', mimetype: 'video/mp4', s3key: 'k/1' });
  // Naka-schedule: nananatili ang video sa server at kusang napo-post sa oras, isang beses lang.
  const ask = async (path, method = 'GET', body = null) => { const r = await fetch(`http://127.0.0.1:${port}/api/accounts/later${path}`, { method, body, headers: { 'x-office-key': 'ab'.repeat(32), ...(body && { 'content-type': typeof body === 'string' ? 'application/json' : 'video/mp4' }) } }); return [r.status, await r.json()]; };
  const at = Date.now() + 63e3; const what = (o) => JSON.stringify({ at, name: 'Mayon', posts: [{ app: 'youtube', title: 'Mayon', description: 'x', privacy: 'private', tags: ['#a'] }], ...o });
  const [u1, one] = await ask(`/file?md5=${sum}`, 'POST', video); assert.equal(u1, 200, JSON.stringify(one) + log); const [, two] = await ask(`/file?md5=${sum}`, 'POST', video);
  assert.equal((await ask(`/${one.id}`, 'POST', what({ at: Date.now() })))[0], 422); assert.equal((await ask(`/${one.id}`, 'POST', what()))[0], 200); assert.equal((await ask(`/${two.id}`, 'POST', what({ at: at + 2e3 })))[0], 200);
  assert.deepEqual((await ask(''))[1].map((j) => [j.id, j.done]), [[two.id, false], [one.id, false]]); assert.equal((await ask(`/${two.id}`, 'DELETE'))[0], 200);
  const other = await fetch(`http://127.0.0.1:${port}/api/accounts/later`, { headers: { 'x-office-key': 'cd'.repeat(32) } }); assert.deepEqual(await other.json(), [], 'ibang phone, walang nakikita');
  seen.length = 0; let list; while (Date.now() < at + 15e3) { await new Promise((ok) => setTimeout(ok, 1000)); [, list] = await ask(''); if (list[0].done) break; if (Date.now() < at - 1500) assert.ok(!seen.some((x) => x.m === 'PUT'), 'maaga'); }
  assert.deepEqual(list, [{ id: one.id, at, name: 'Mayon', done: true, posts: [{ app: 'youtube', state: 'done', note: 'Uploaded as private.', url: 'https://youtu.be/abcdefghijk' }] }], log);
  await new Promise((ok) => setTimeout(ok, 4000)); const puts = seen.filter((x) => x.m === 'PUT'); assert.equal(puts.length, 1); assert.equal(createHash('md5').update(puts[0].body).digest('hex'), sum); assert.equal(puts[0].h['content-length'], '8000000');
  assert.equal(seen.filter((x) => x.path.includes('/tools/execute/')).length, 1, 'isang beses lang');
  console.log('ok - Worker sa workerd: buo ang video, tama ang utos sa Composio');
} catch (e) { console.error(e.message.slice(0, 3000)); process.exitCode = 1; } finally { process.kill(-dev.pid); fake.close(); }
