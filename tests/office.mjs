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
  await page.route(/^https:/, (r) => r.abort()); await page.goto(`http://localhost:${server.address().port}/`); await page.waitForSelector(ready, { timeout: 40000 }); return page;
};
const turning = async () => {
  const page = await visit(['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], '.floor.ready');
  try {
    const where = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.walker')].map((w) => [w.dataset.agent, new DOMMatrix(getComputedStyle(w).transform).e])));
    await page.focus('.floor canvas'); await page.waitForTimeout(300);
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500);
    const front = await where(); assert.ok(front.sachi < front.cloud, 'nasa kaliwa si Sachi sa harap');
    const half = Math.round(Math.PI / 0.0085 / 22);
    for (let i = 0; i < half; i++) await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(500); const back = await where(); assert.ok(back.sachi > back.cloud, 'baligtad sa likod');
    for (let i = 0; i < half; i++) await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(500); const again = await where(); assert.ok(again.sachi < again.cloud, 'bumalik sa harap pagkatapos ng 360');
    await page.mouse.move(60, 420); await page.mouse.down(); await page.mouse.move(300, 420, { steps: 8 }); await page.mouse.up();
    assert.equal(await page.inputValue('#say'), '', 'hindi tap ang paghila'); assert.ok(await page.locator('.floor.touched').count());
    await page.locator('[data-agent=bruno]').click({ force: true }); assert.match(await page.locator('#toast').textContent(), /Bruno/);
    assert.deepEqual(page.errors, []);
  } finally { await page.context().browser().close(); }
};
const flat = async () => {
  const page = await visit(['--disable-gpu', '--disable-3d-apis'], '.floor.flat');
  try { await page.click('[data-agent=oreo]'); assert.match(await page.locator('#toast').textContent(), /Oreo/); await page.screenshot({ path: `${root}out/flat.png` }); assert.deepEqual(page.errors, []); } finally { await page.context().browser().close(); }
};
try { await Promise.all([turning(), flat()]); console.log('ok - 3D na opisina: 360, tap, at walang WebGL'); } finally { server.close(); }
