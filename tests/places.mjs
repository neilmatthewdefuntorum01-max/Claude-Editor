// Ang limang lugar sa silangan: meeting ni Sachi, sinehan, grupo, kuwentuhan, at balik agad sa desk kapag may trabaho.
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
// Mabilis ang oras sa test para hindi hintayin ang buong lakad
await page.route('**/js/office.js', async (r) => { const f = await r.fetch(); await r.fulfill({ response: f, body: (await f.text()).replace('this.host = host;', 'this.host = host; window.OFF = this;').replace('this.nextBreak = 2.5', 'this.nextBreak = 1e9').replace('if (host.offsetParent) this.step(dt);', 'if (host.offsetParent) this.step(Math.min(dt, 0.1) * (window.FAST || 1));') }); });
const doing = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.walker')].map((n) => [n.dataset.agent, n.getAttribute('aria-label').split(': ').at(-1)])));
const until = (text, n) => page.waitForFunction(([t, k]) => [...document.querySelectorAll('.walker')].filter((x) => x.getAttribute('aria-label').endsWith(t)).length >= k, [text, n]);
const send = async (id) => { await page.click('.send'); await page.click(`[data-place=${id}]`); };
const say = async (t) => { if (!await page.isVisible('#say')) await page.click('.chat'); await page.fill('#say', t); await page.press('#say', 'Enter'); };
try {
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForSelector('.floor.ready'); await page.evaluate(() => { window.FAST = 4; });
  assert.equal((await doing()).sachi, 'At the desk');
  // Meeting: si Sachi ang nagpapatawag, at totoong estado ang iniuulat
  await say('Sachi, call a meeting'); await page.waitForSelector('.msg.notes'); const notes = await page.textContent('.msg.notes');
  assert.match(notes, /Sachi: No video yet/); for (const n of ['Nofie', 'Cloudy', 'Bitong', 'Bruno', 'Oreo', 'Casper', 'Cooper', 'Tofu', 'Fluppy']) assert.ok(notes.includes(`${n}:`), n);
  await until('In a meeting', 9); assert.equal((await doing()).sachi, 'Leading the meeting'); await page.waitForSelector('.said:visible'); assert.match(await page.locator('.said:visible').first().textContent(), /No video yet|Ready/);
  await page.evaluate(() => { window.FAST = 1; }); await page.click('.chat'); await page.waitForTimeout(1500); await page.screenshot({ path: `${root}out/place-meeting.png` });
  // May bagong trabaho: tigil ang meeting, takbo sa desk ang inutusan
  await page.evaluate(() => { window.OFF.set('nofie', 'work'); window.OFF.nextBreak = 1e9; window.FAST = 4; }); assert.equal(await page.evaluate(() => window.OFF.meeting), null);
  await page.waitForFunction(() => /: (Running to the desk|Working)$/.test(document.querySelector('[data-agent=nofie]').getAttribute('aria-label')));
  const t0 = Date.now(); await until('Working', 1); assert.ok(Date.now() - t0 < 15000);
  // Hindi umaalis ang nagtatrabaho kapag ipinadala ang iba
  await send('gym'); await until('Boxing', 1); assert.equal((await doing()).nofie, 'Working'); await page.evaluate(() => window.OFF.set('nofie', 'done')); await page.waitForFunction(() => window.OFF.agents.every((a) => a.state === 'idle'));
  for (const [id, text, n] of [['roof', 'Strolling in the garden', 1], ['eat', 'Eating lunch', 2], ['film', 'Watching a movie', 6]]) { await send(id); await until(text, n); const now = Object.values(await doing()); assert.ok(now.every((x) => !/desk/.test(x)), `${id}: ${now}`); }
  // Lumalabas ang usapan ng dalawang magkasama
  await page.evaluate(() => { window.OFF.quiet = 0; }); await page.waitForSelector('.said:visible');
  // Walang pangalan sa ulo; maliliit na bula ng usapan, hindi sabay-sabay lahat
  assert.equal(await page.locator('.walker span:visible').count(), 0); await page.evaluate(() => { window.FAST = 1; window.OFF.rest(); }); await page.waitForSelector('.said:visible:has-text("Let\'s go!")'); await page.waitForSelector('.said:visible:has-text("Break time!")'); await page.screenshot({ path: `${root}out/place-talk.png` }); assert.ok(await page.locator('.said:visible').count() <= 4); await page.evaluate(() => { window.FAST = 4; });
  // Kusang pumipili kapag walang ginagawa
  await page.evaluate(() => window.OFF.rest()); await page.waitForFunction(() => window.OFF.agents.every((a) => (a.path.at(-1) || a.at) !== a.id && !/^meet/.test(a.path.at(-1) || a.at)));
  // Dalawang pindot sa isla: ang palapag ng gym mismo
  await page.evaluate(() => { const v = window.OFF.scene.view; Object.assign(v, { x: 19.2 - 13.5, y: 33.4 - 9.7, zoom: 0.3, goal: null, touched: true }); window.OFF.rest(); }); await page.waitForTimeout(400);
  const box = await page.locator('.floor').boundingBox(); await page.locator('.floor canvas').click({ position: { x: box.width / 2, y: box.height / 2 }, force: true }); await page.waitForSelector('#toast:has-text("gym")');
  // Team chart: kita rin ang ginagawa ng bawat isa
  await page.click('#chart-toggle'); await page.waitForFunction(() => /gym|treadmill|Boxing|weights|dumbbells|ball/i.test(document.querySelector('[data-bot=sachi] .busy-now').textContent)); assert.equal(await page.isVisible('.send'), false);
  assert.deepEqual(errors, []); console.log('ok - limang lugar: meeting, sinehan, grupo, kuwentuhan, at balik sa desk');
} finally { await browser.close(); server.close(); }
