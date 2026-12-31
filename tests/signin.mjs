// Google sign-in na bumabalik sa app: website at APK, laban sa pekeng OpenRouter at ElevenLabs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const server = createServer(async (q, r) => {
  let p = q.url.slice(1).split('?')[0] || 'index.html'; if (p === 'signin') p = 'signin.html';
  try { const b = await readFile(new URL(`../docs/${p}`, import.meta.url)); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
await new Promise((ok) => server.once('listening', ok));
const base = `http://localhost:${server.address().port}`; const SITE = 'https://office.test';
const s256 = (v) => createHash('sha256').update(v).digest('base64url');
const browser = await chromium.launch();
async function visit(apk) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', deviceScaleFactor: 2 }); const page = await ctx.newPage(); page.setDefaultTimeout(12000);
  const got = { errors: [], auth: [], renewals: 0, calls: [], dead: false, deny: false }; page.on('pageerror', (e) => got.errors.push(e.message));
  let access = 'A1'; const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  if (apk) await page.addInitScript((site) => { window.AndroidOffice = { site: () => site, hush() {}, askMic() { setTimeout(() => window.officeEvent('mic', [false]), 5); }, awake() {} }; }, SITE);
  await ctx.route(/^https:/, async (route) => {
    const u = new URL(route.request().url()); const json = (b, status = 200) => route.fulfill({ status, json: b, headers: cors });
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.pathname === '/auth' || u.pathname === '/app/oauth/authorize') {
      got.auth.push(u.searchParams); if (apk) return route.fulfill({ status: 204 }); // sa ibang browser ito nagbubukas
      const to = new URL(u.searchParams.get('callback_url') || u.searchParams.get('redirect_uri'));
      if (got.deny) to.searchParams.set('error', 'access_denied'); else to.searchParams.set('code', 'C0DE'); to.searchParams.set('state', u.searchParams.get('state'));
      return route.fulfill({ status: 302, headers: { location: to.href } });
    }
    const last = got.auth.at(-1);
    if (u.pathname === '/api/v1/auth/keys') { const d = route.request().postDataJSON(); assert.equal(d.code, 'C0DE'); assert.equal(s256(d.code_verifier), last.get('code_challenge')); return json({ key: 'sk-or-test', user_id: 'u' }); }
    if (u.pathname === '/api/v1/key') return json({ data: {} });
    if (u.pathname === '/api/v1/models') return json({ data: ['google/gemma-4-31b-it:free', 'scaledown/toolcall:free', 'anthropic/claude-opus-5.6', 'anthropic/claude-opus-4.1'].map((id) => ({ id })) });
    if (u.pathname === '/v1/oauth/token') {
      const d = new URLSearchParams(route.request().postData());
      if (d.get('grant_type') === 'refresh_token') { if (got.dead) return json({}, 400); assert.equal(d.get('refresh_token'), 'R1'); got.renewals += 1; access = 'A2'; return json({ access_token: access, expires_in: 3600 }); }
      assert.equal(s256(d.get('code_verifier')), last.get('code_challenge')); assert.equal(d.get('redirect_uri'), last.get('redirect_uri')); assert.equal(d.get('client_id'), last.get('client_id'));
      return json({ access_token: access, refresh_token: 'R1', expires_in: 3600 });
    }
    if (u.pathname === '/v1/oauth/revoke') return json({});
    if (u.pathname === '/v1/mcp-creative') {
      if (got.dead || route.request().headers().authorization !== `Bearer ${got.stale ? 'A2' : access}`) return json({}, 401);
      const d = route.request().postDataJSON(); got.calls.push(d.params?.name || d.method); if (!d.id) return route.fulfill({ status: 202, headers: cors });
      const out = d.method === 'initialize' ? { protocolVersion: '2025-06-18' } : { content: [{ type: 'text', text: JSON.stringify(d.params.name === 'creative_list_voices' ? { voices: [{ voice_id: 'v1', name: 'Luna' }] } : { flow_id: 'f', estimate: { credits: 12.5 } }) }] };
      return route.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream' }, body: `event: message\r\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: d.id, result: out })}\r\n\r\n` });
    }
    return route.abort();
  });
  await page.goto(`${base}/`); await page.click('.tabs [data-v=connect]');
  return { ctx, page, got };
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ai-office-settings') || '{}'));

async function web() {
  const { ctx, page, got } = await visit(false);
  await page.click('#brain-in'); await page.waitForSelector('#brain-out:visible'); await page.waitForFunction(() => document.querySelectorAll('#brain-model option').length === 5);
  assert.equal(new URL(page.url()).origin + new URL(page.url()).pathname, `${base}/`); assert.equal(new URL(page.url()).hash, '', 'walang code na naiiwan sa address');
  assert.equal(got.auth[0].get('callback_url'), `${base}/signin`); assert.equal((await saved(page)).ai, 'openrouter'); assert.equal((await saved(page)).freeKeys.openrouter, 'sk-or-test');
  await page.selectOption('#brain-model', 'anthropic/claude-opus-5.5'); assert.match(await page.textContent('#brain-note'), /whole office thinks with claude opus 5\.5.*\$4/); await page.selectOption('#brain-model', 'google/gemma-4-31b-it:free');
  await page.click('#voice-in'); await page.waitForSelector('#voice-out:visible'); await page.waitForFunction(() => JSON.parse(localStorage.getItem('ai-office-settings')).elevenVoices.length === 1);
  assert.equal(got.auth[1].get('client_id'), `${base}/api/signin/client.json`); assert.deepEqual(got.calls, ['initialize', 'notifications/initialized', 'creative_list_voices']);
  await page.screenshot({ path: new URL('../out/signin.png', import.meta.url).pathname });
  // Paso na ang access token: kusang nagre-renew, at libre ang presyo
  got.stale = true;
  await page.click('.tabs [data-v=video]'); await page.click('#blank'); await page.fill('.scenes textarea', 'Hello there.'); await page.locator('.scenes textarea').first().blur();
  await page.click('#eleven-go'); await page.waitForSelector('#eleven-go:has-text("about 13 credits")'); assert.equal(got.renewals, 1); got.stale = false;
  await page.screenshot({ path: new URL('../out/signin-voice.png', import.meta.url).pathname });
  // Tapos na ang sign-in: malinaw na sabi, at balik sa Connect
  got.dead = true; await page.fill('.scenes textarea', 'Another line.'); await page.locator('.scenes textarea').first().blur();
  await page.click('#eleven-go'); await page.waitForSelector('text=Your ElevenLabs sign-in ended'); assert.equal((await saved(page)).elevenAuth, null);
  // Tumanggi, at link na hindi dito nagsimula
  got.deny = true; await page.click('.tabs [data-v=connect]'); await page.click('#voice-in'); await page.waitForSelector('text=You cancelled the sign-in'); 
  await page.goto(`${base}/#signin?code=EVIL&state=web.x`); await page.reload(); assert.equal((await saved(page)).freeKeys.openrouter, 'sk-or-test'); assert.equal((await saved(page)).elevenAuth, null);
  page.once('dialog', (d) => d.accept()); await page.click('.tabs [data-v=connect]'); await page.click('#brain-out'); await page.waitForSelector('#brain-in:visible'); assert.ok(!(await saved(page)).freeKeys.openrouter);
  assert.deepEqual(got.errors, []); await ctx.close();
}
async function apk() {
  const { ctx, page, got } = await visit(true);
  await page.click('#voice-in'); await page.waitForFunction(() => localStorage.getItem('ai-office-signin')); await page.waitForTimeout(400);
  const q = got.auth[0]; assert.equal(q.get('redirect_uri'), `${SITE}/signin`); assert.match(q.get('state'), /^app\./);
  // Sa browser ng phone: may pindutang nagbubukas ng app na AI Office lang
  const other = await ctx.newPage(); await other.goto(`${base}/signin?code=C0DE&state=${q.get("state")}`, { waitUntil: "commit" }); await other.waitForSelector("#back:visible");
  assert.equal(await other.getAttribute('#back', 'href'), `intent://signin?code=C0DE&state=${q.get('state')}#Intent;scheme=aioffice;package=app.aioffice;end`); assert.equal(new URL(other.url()).search, ''); await other.screenshot({ path: new URL('../out/signin-back.png', import.meta.url).pathname });
  // Ang ginagawa ng MainActivity pagbalik; hindi nare-reload ang app
  await page.evaluate((s) => { window.alive = true; location.hash = `#signin?code=C0DE&state=${s}`; }, q.get('state'));
  await page.waitForSelector('#voice-out:visible'); assert.equal(await page.evaluate(() => window.alive), true); await page.waitForFunction(() => JSON.parse(localStorage.getItem('ai-office-settings')).elevenVoices.length === 1);
  assert.deepEqual(got.errors, []); await ctx.close();
}
try { await Promise.all([web(), apk()]); console.log('ok - Google sign-in: utak at boses, website at APK, balik sa app'); } finally { await browser.close(); server.close(); }
