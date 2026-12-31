// POV: ang may-ari ay ikapitong robot na nakakalakad sa buong opisina, hinaharang ng pader, at nakakausap ang mga bot.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname; const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; try { const b = await readFile(`${root}docs/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); page.setDefaultTimeout(25000); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.route(/^https:/, (r) => r.abort());
await page.route('**/js/office.js', async (r) => { const f = await r.fetch(); await r.fulfill({ response: f, body: `${(await f.text()).replace('this.host = host;', 'this.host = host; window.OFF = this;').replace('this.nextBreak = 2.5', 'this.nextBreak = 1e9')}\nwindow.NODES = NODES;` }); });
const shot = (n) => page.screenshot({ path: `${root}out/pov-${n}.png` });
const me = () => page.evaluate(() => { const { x, y, h, yaw } = window.OFF.owner; return { x, y, h, yaw }; });
const put = (x, y, h, yaw) => page.evaluate((o) => Object.assign(window.OFF.owner, o), { x, y, h, floor: h, yaw });
const hold = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
try {
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForSelector('.floor.ready'); assert.equal(await page.isVisible('.you'), false); await page.waitForTimeout(600); await shot('button');
  await page.click('#pov-toggle'); await page.waitForSelector('.stick:visible'); assert.equal(await page.isVisible('.send'), false);
  // Baha mula sa pinagsisimulan: abot ang lahat ng daanan ng mga bot, at walang makakalabas sa isla
  const flood = await page.evaluate(() => { const t0 = performance.now(); window.OFF.scene.stand(0, 0, 0); const read = performance.now() - t0; const key = (i, j) => i * 1000 + j; const { x, y } = window.OFF.owner; const seen = new Map([[key(Math.round(x * 10), Math.round(y * 10)), 0]]); const todo = [[Math.round(x * 10), Math.round(y * 10), 0]]; let out = 0;
    while (todo.length) { const [i, j, h] = todo.pop(); if (i < -52 || j < -176 || i > 320 || j > 370) out += 1; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + a, j + b); if (seen.has(k)) continue; const g = window.OFF.scene.stand((i + a) / 10, (j + b) / 10, h); if (g !== null) { seen.set(k, g); todo.push([i + a, j + b, g]); } } }
    const near = ([a, b]) => { for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) if (seen.has(key(Math.round(a * 10) + i, Math.round(b * 10) + j))) return true; return false; };
    return { read, area: seen.size / 100, out, top: Math.max(...seen.values()), missed: Object.entries(window.NODES).filter(([, n]) => !near(n)).map(([id]) => id) }; });
  console.log(flood); assert.deepEqual(flood.missed, []); assert.equal(flood.out, 0); assert.ok(flood.top >= 1.1 && flood.top < 1.4, 'naaakyat ang rooftop');
  // Joystick at paglingon
  const s = await page.locator('.stick').boundingBox(); const a = await me(); await page.mouse.move(s.x + 59, s.y + 59); await page.mouse.down(); await page.mouse.move(s.x + 59, s.y + 8); await page.waitForTimeout(1200); await page.mouse.up(); const b = await me(); assert.ok(a.x - b.x > 1, 'umabante'); await page.waitForTimeout(300); const c = await me(); assert.ok(Math.hypot(c.x - b.x, c.y - b.y) < 0.4, 'tumigil pagbitaw');
  await page.mouse.move(200, 300); await page.mouse.down(); await page.mouse.move(300, 300, { steps: 4 }); await page.mouse.up(); assert.ok((await me()).yaw < c.yaw - 0.3); await shot('hall');
  // Pader: tuwid sa likod ng opisina ni Nofie, hindi lumalampas
  await put(5.3, -2.6, 0, Math.PI); await hold('KeyW', 4000); const w = await me(); assert.ok(w.y > -8.1 && w.y < -5, JSON.stringify(w));
  // Kausapin ang bot; bukas ang panel, hindi gumagalaw habang nagta-type
  const n = await page.evaluate(() => { const o = window.OFF; const g = o.agents.find((x) => x.id === 'nofie'); for (const [dx, dy] of [[1.6, 0], [0, 1.6], [-1.6, 0], [1.2, 1.2], [1.9, 0.4]]) if (o.scene.stand(g.x + dx, g.y + dy, 0) !== null) return [g.x + dx, g.y + dy, Math.atan2(-dx, -dy)]; return null; });
  await page.evaluate(() => { window.OFF.met = {}; }); await put(n[0], n[1], 0, n[2]); await page.waitForSelector('.near:has-text("Talk to Nofie")'); await page.waitForSelector('.said:has-text("boss")'); await shot('nofie'); await page.click('.near'); await page.waitForSelector('#panel[open]'); const d = await me(); await page.locator('#panel textarea').first().focus(); await page.keyboard.type('wasd'); assert.deepEqual(await me(), d); await page.click('.panel-x');
  // Makita ang sarili, saka rooftop
  await put(18, 17.3, 1.2, 1.9); await page.click('[data-walk=third]'); await page.waitForSelector('.you:visible'); await page.waitForTimeout(700); await shot('third'); await page.click('[data-walk=third]'); await put(9.1, 25.2, 0, 2.6); await page.waitForTimeout(700); await shot('arcade');
  await page.click('#pov-toggle'); assert.equal(await page.isVisible('.stick'), false); assert.equal(await page.isVisible('.send'), true); assert.equal(await page.locator('.walker:visible').count(), 10); await page.waitForTimeout(700); await shot('exit');
  await page.click('#pov-toggle'); await page.click('#chart-toggle'); assert.equal(await page.isVisible('.stick'), false); assert.equal(await page.textContent('#pov-toggle'), 'POV'); await page.click('#pov-toggle'); await page.waitForSelector('.stick:visible'); await page.keyboard.press('Escape'); assert.equal(await page.isVisible('.stick'), false);
  await page.setViewportSize({ width: 320, height: 640 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320 && document.querySelector('.bar').getBoundingClientRect().height < 60)); await page.click('#pov-toggle'); await page.waitForTimeout(500); await shot('small'); await page.keyboard.press('Escape');
  // Pahigang phone: sagad ang opisina, nasa kaliwa ang mga tab, at nasa tabi ang chat
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(800); await shot('wide');
  const at = (q) => page.locator(q).boundingBox(); const floor = await at('.floor'); assert.ok(floor.width > 750 && floor.height > 380, JSON.stringify(floor)); const tabs = await at('.tabs'); assert.ok(tabs.x === 0 && tabs.width < 90 && tabs.height > 380);
  assert.ok(await page.evaluate(() => Math.abs(window.OFF.scene.view.yaw) > 1.2), 'pahiga ang isla'); await page.click('.chat'); await page.waitForTimeout(500); const say = await at('#say'); assert.ok(say.x > 400 && say.y + say.height <= 390); await shot('wide-chat'); await page.click('.chat');
  await page.click('#pov-toggle'); await page.waitForTimeout(600); await shot('wide-walk'); const pad = await at('.stick'); assert.ok(pad.y + pad.height <= 390); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 844 && document.documentElement.scrollHeight <= 390));
  assert.deepEqual(errors, []); console.log('ok - POV: lakad, pader, usap, at balik');
} catch (e) { await shot('fail'); console.log(errors); throw e; } finally { await browser.close(); server.close(); }
