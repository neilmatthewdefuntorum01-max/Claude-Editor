// Ang LED billboard: pindutin sa 3D, sumulat, i-post, at naroon pa rin pagbukas ulit.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname; await mkdir(`${root}out`, { recursive: true });
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; try { let b = await readFile(`${root}docs/${p}`); if (p === 'js/office.js') b = String(b).replace('this.scene = await openOffice(', 'window.OFF = this; this.scene = await openOffice('); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(20000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); await page.route(/^https:/, (r) => r.abort());
const shot = (n) => page.screenshot({ path: `${root}out/sign-${n}.png` });
const ready = () => page.waitForSelector('.floor.ready', { timeout: 40000 });
/** Hinahanap sa screen ang billboard, gaya ng nakikita ng user. */
const find = () => page.evaluate(() => { const r = document.getElementById('floor').getBoundingClientRect(); const hits = []; for (let y = r.top + 45; y < r.bottom - 5; y += 6) for (let x = r.left + 5; x < r.right; x += 6) if (OFF.scene.onSign(x, y) && document.elementFromPoint(x, y)?.tagName === 'CANVAS') hits.push([x, y]); return hits.length ? { n: hits.length, at: hits[hits.length >> 1] } : null; });
const lit = () => page.evaluate(() => { const c = document.querySelector('#sign-look canvas'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((n, v, i, d) => n + (i % 4 === 0 && d[i] < 120 && d[i + 1] > 190 && d[i + 2] > 230), 0); });
try {
  await page.goto(`http://localhost:${server.address().port}/`); await ready(); await page.waitForTimeout(1500); await shot('empty');
  const spot = await find(); assert.ok(spot?.n > 20, `kita ang billboard sa pahiga: ${JSON.stringify(spot)}`);
  await page.mouse.click(...spot.at); await page.locator('#sign[open]').waitFor(); assert.equal(await page.isVisible('#sign-clear'), false);
  await page.click('#sign-form .btn:has-text("Post")'); assert.ok(await page.isVisible('#sign'), 'walang napo-post na blangko');
  await page.fill('#sign-text', 'Welcome to our AI Office!'); assert.match(await page.textContent('#sign-left'), /^55 /); await page.click('[data-color=blue]'); await page.waitForTimeout(200); assert.ok(await lit() > 500, 'may preview'); 
  assert.ok(await page.evaluate(() => { const d = document.getElementById('sign'); const p = [...d.querySelectorAll('.btn:not([hidden])')].find((b) => b.textContent === 'Post').getBoundingClientRect(); return p.bottom <= d.getBoundingClientRect().bottom - 6 && d.scrollHeight <= d.clientHeight && d.scrollWidth <= d.clientWidth; }), 'abot ang Post nang hindi nag-i-scroll'); await shot('write');
  await page.click('#sign-form .btn:has-text("Post")'); await page.locator('#toast', { hasText: 'Posted on the LED billboard' }).waitFor(); await page.waitForTimeout(1200); await shot('posted');
  // Kahit umuugoy ang tanawin, hindi natatakpan ng mga button sa itaas
  for (const k of [0, 4.5, 13.5]) { await page.evaluate((x) => { OFF.t = x; }, k); await page.waitForTimeout(400); const top = await page.evaluate(() => { const r = document.getElementById('floor').getBoundingClientRect(); for (let y = r.top; y < r.bottom; y += 3) for (let x = r.left; x < r.right; x += 6) if (OFF.scene.onSign(x, y)) return y; return -1; }); assert.ok(top >= 36, `itaas ng billboard: ${top}`); }
  await page.reload(); await ready(); assert.deepEqual(await page.evaluate(() => OFF.scene.sign), { text: 'Welcome to our AI Office!', color: 'blue', move: 'still' }, 'naka-save');
  // POV: lapitan at pindutin
  await page.click('#pov-toggle'); await page.evaluate(() => { Object.assign(OFF.owner, { x: 15.1, y: 31.9, yaw: Math.PI / 2, pitch: 0.2 }); }); await page.waitForTimeout(1500); await shot('pov');
  const near = await find(); assert.ok(near?.n > 20, 'kita sa POV'); await page.mouse.click(...near.at); await page.locator('#sign[open]').waitFor(); await page.click('[data-move=scroll]'); await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => OFF.scene.sign.move), 'still', 'walang nagbabago kapag hindi nai-post'); assert.equal(await page.evaluate(() => OFF.walking), true);
  // Patayo, sa menu, at pagbura
  await page.click('#pov-toggle'); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(1200); assert.ok((await find())?.n > 20, 'kita rin sa patayo'); await shot('tall');
  await page.click('.send'); await page.click('[data-sign]'); assert.equal(await page.inputValue('#sign-text'), 'Welcome to our AI Office!'); await shot('tall-write'); await page.evaluate(() => { OFF.themed = false; }); await page.click('#sign-clear'); await page.locator('#toast', { hasText: 'cleared' }).waitFor(); assert.equal(await page.evaluate(() => OFF.scene.sign.text), '');
  assert.deepEqual(errors, []); console.log('ok - billboard: pindot, sulat, post, naka-save, POV, at bura');
} catch (e) { await shot('fail'); console.log(errors); throw e; } finally { await browser.close(); server.close(); }
