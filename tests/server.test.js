import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handle } from '../server/worker.js';

const env = { COMPOSIO_API_KEY: 'k', OFFICE_PASSWORD: 'sapat-na-haba-ñ' };
const req = (path, method = 'GET', pass = env.OFFICE_PASSWORD) => new Request(`https://office.test${path}`, { method, headers: { 'x-office-pass': encodeURIComponent(pass) } });
function fake(items = []) {
  const calls = [];
  return { calls, make: () => ({
    connectedAccounts: {
      list: async (q) => { calls.push(['list', q.userIds[0], q.toolkitSlugs, q.cursor]); return q.cursor ? { items: items.slice(1) } : { items: items.slice(0, 1), nextCursor: items.length > 1 ? 'p2' : null }; },
      delete: async (id) => calls.push(['delete', id]),
    },
    create: async (user, o) => ({ authorize: async (app, a) => { calls.push([user, o.toolkits, app, a.callbackUrl]); return { redirectUrl: 'https://login' }; } }),
  }) };
}
const acct = (id, slug, status) => ({ id, status, toolkit: { slug } });

test('sarado kapag kulang ang setup o mali ang password', async () => {
  const never = () => assert.fail('hindi dapat matawag ang Composio');
  assert.equal((await handle(req('/api/accounts'), {}, never)).status, 503);
  assert.equal((await handle(req('/api/accounts'), { ...env, OFFICE_PASSWORD: 'maikli' }, never)).status, 503);
  for (const p of ['', 'mali']) assert.equal((await handle(req('/api/accounts', 'GET', p), env, never)).status, 401);
});

test('status ng lahat ng account, kahit maraming pahina', async () => {
  const f = fake([acct('1', 'youtube', 'EXPIRED'), acct('2', 'youtube', 'ACTIVE'), acct('3', 'tiktok', 'EXPIRED'), acct('4', 'facebook', 'INITIATED')]);
  assert.deepEqual(await (await handle(req('/api/accounts'), env, f.make)).json(), { youtube: 'connected', facebook: 'none', instagram: 'none', tiktok: 'expired' });
});

test('ikonekta at alisin: apat na app lang, sariling account lang', async () => {
  let f = fake();
  assert.deepEqual(await (await handle(req('/api/accounts/tiktok/connect', 'POST'), env, f.make)).json(), { url: 'https://login' });
  assert.deepEqual(f.calls, [['ai-office-owner', ['tiktok'], 'tiktok', 'https://office.test/?connect=tiktok']]);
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
