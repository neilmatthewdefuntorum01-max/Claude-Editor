// Ang 3D na opisina: umiikot nang buo, hindi tap ang paghila, at may pamalit kapag walang WebGL.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname;
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' };
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; try { const b = await readFile(`${root}docs/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const visit = async (args, ready) => {
  const browser = await chromium.launch({ args }); const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
  await page.route(/^https:/, (r) => r.abort());
  // Nakaupo muna sila sa desk: kung naka-break, puwedeng magkapalit ng puwesto sina Sachi at Cloud habang sinusukat ang ikot
  await page.route('**/js/office.js', async (r) => { const f = await r.fetch(); const body = (await f.text()).replace('this.nextBreak = 2.5', 'this.nextBreak = 1e9'); assert.match(body, /nextBreak = 1e9/); await r.fulfill({ response: f, body }); });
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForSelector(ready, { timeout: 40000 }); return page;
};
const turning = async () => {
  const page = await visit(['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], '.floor.ready');
  try {
    // Hintayin ang susunod na mga guhit, gaano man kabagal ang makina
    const side = (sign) => page.waitForFunction((k) => { const x = (id) => new DOMMatrix(getComputedStyle(document.querySelector(`[data-agent=${id}]`)).transform).e; return (x('cloud') - x('sachi')) * k > 20; }, sign, { timeout: 15000 });
    await page.focus('.floor canvas'); 
    await page.keyboard.press('ArrowRight'); await side(1); // sa harap, nasa kaliwa si Sachi
    const half = Math.round(Math.PI / 0.0085 / 22);
    for (let i = 0; i < half; i++) await page.keyboard.press('ArrowRight');
    await side(-1); // baligtad sa likod
    for (let i = 0; i < half; i++) await page.keyboard.press('ArrowRight');
    await side(1); // buong 360
    await page.mouse.move(60, 420); await page.mouse.down(); await page.mouse.move(300, 420, { steps: 8 }); await page.mouse.up();
    assert.equal(await page.inputValue('#say'), '', 'hindi tap ang paghila'); assert.equal(await page.isVisible('#say'), false, 'nakatago ang chat sa simula'); assert.ok(await page.locator('.floor.touched').count());
    await page.locator('[data-agent=bruno]').press('Enter'); // hindi pindot sa puwesto: naglalakad sila at nagkakapatong
    assert.match(await page.locator('#toast').textContent(), /Bruno/);
    const tall = () => page.locator('.floor').evaluate((f) => f.clientHeight);
    assert.equal(await page.isVisible('#say'), true, 'lumalabas ang chat kapag pinindot ang robot'); const small = await tall();
    await page.click('.chat'); assert.ok(await tall() > small + 80, 'lumaki ang opisina'); for (const x of ['#log', '#say', '#send']) assert.equal(await page.isVisible(x), false, x);
    await page.click('.chat'); await page.fill('#say', 'hello'); await page.press('#say', 'Enter'); await page.waitForSelector('.msg.me'); assert.equal(await tall(), small);
    assert.equal(await page.locator('.floor').evaluate((f) => getComputedStyle(f).backgroundColor), 'rgb(0, 0, 0)', 'itim ang paligid');
    assert.deepEqual(page.errors, []);
  } finally { await page.context().browser().close(); }
};
const flat = async () => {
  const page = await visit(['--disable-gpu', '--disable-3d-apis'], '.floor.flat');
  try { await page.click('[data-agent=oreo]'); assert.match(await page.locator('#toast').textContent(), /Oreo/); await page.screenshot({ path: `${root}out/flat.png` }); assert.deepEqual(page.errors, []); } finally { await page.context().browser().close(); }
};
try { await Promise.all([turning(), flat()]); console.log('ok - 3D na opisina: 360, tap, at walang WebGL'); } finally { server.close(); }
