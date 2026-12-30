// POV: nakikipaglaro ang may-ari sa arcade, PlayStation, RC, pickleball at gym; at ang arrow na nagtatago ng mga tab.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const part = process.argv[2]; // a = arcade at PlayStation; b = pickleball, gym at sinehan; c = RC; wala = lahat
const root = new URL('../', import.meta.url).pathname; const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; try { const b = await readFile(`${root}docs/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, serviceWorkers: 'block' }); page.setDefaultTimeout(20000); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
/** Pagkatapos ng full screen, may sandaling hindi pa mababago ang laki ng window. */
const resize = async (size) => { for (let i = 0; ; i++) try { await page.setViewportSize(size); return; } catch (e) { if (i > 8) throw e; await page.waitForTimeout(400); } };
await page.route(/^https:/, (r) => r.abort());
await page.route('**/js/office.js', async (r) => { const f = await r.fetch(); await r.fulfill({ response: f, body: `${(await f.text()).replace('this.host = host;', 'this.host = host; window.OFF = this;').replace('this.nextBreak = 2.5', 'this.nextBreak = 1e9').replace('if (host.offsetParent) this.step(dt);', 'if (host.offsetParent) for (let i = 0; i < (window.FAST || 1); i++) { this.mute = i + 1 < window.FAST && !this.scene?.rc; this.step(Math.min(dt, 0.1)); }').replace("if (!this.host.classList.contains('charted')) this.scene", "if (!this.mute && !this.host.classList.contains('charted')) this.scene")}\nwindow.NODES = NODES;` }); });
const shot = (n) => page.screenshot({ path: `${root}out/play-${n}.png` }); const hud = () => page.textContent('.hud b'); const fast = (n) => page.evaluate((k) => { window.FAST = k; }, n);
const go = async (id, ask) => { await page.evaluate((s) => { const [x, y, h = 0] = window.NODES[s]; Object.assign(window.OFF.owner, { x, y, h, floor: h }); }, id); await page.waitForSelector(`.do:has-text("${ask}")`); await page.click('.do'); await page.waitForSelector('.hud:visible'); };
const stop = async () => { await page.click('[data-walk=stop]'); await page.waitForSelector('.hud', { state: 'hidden' }); };
const over = () => page.waitForSelector('.hit:has-text("PLAY AGAIN")', { timeout: 25000 });
/** Ang test ang naglalaro, sa loob ng app: brain(game) ang nagsasabi kung ano ang pipindutin sa bawat sandali. */
const pilot = (body) => page.evaluate((b) => { const o = window.OFF; const brain = new Function('g', 'o', b); const enjoy = Object.getPrototypeOf(o).enjoy; o.enjoy = function (dt) { const g = this.fun?.game; if (g && !g.over && this.ready()) { const i = brain(g, this) || {}; this.push = [i.x || 0, 0]; this.held = Boolean(i.held); if (i.tap) g.tap(); } enjoy.call(this, dt); }; }, body);
try {
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForSelector('.floor.ready');
  // Arrow: tago ang mga tab, sagad ang opisina, at naaalala pagbukas ulit
  await page.click('#rail'); await page.waitForTimeout(400); assert.equal(await page.isVisible('.tabs'), false); assert.ok((await page.locator('.floor').boundingBox()).width >= 843); await shot('full'); await page.reload(); await page.waitForSelector('.floor.ready'); assert.equal(await page.isVisible('.tabs'), false); await page.click('#rail'); assert.equal(await page.isVisible('.tabs'), true); await page.click('#rail');
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await page.click('#pov-toggle');
  if (!part || part === 'a') {
  // Arcade: totoong pindot at keyboard
  await go('arc2', 'Play Alien'); assert.equal(await page.isVisible('.chat'), false); const h = await page.locator('.hit').boundingBox(); await page.mouse.move(h.x + 50, h.y + 50); await page.mouse.down(); await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => window.OFF.fun.game.me > 60 && window.OFF.fun.game.shots.length > 0); await page.keyboard.up('ArrowRight');
  await page.waitForFunction(() => window.OFF.fun.game.score > 0); await shot('alien'); await page.mouse.up(); await fast(20); await over(); assert.match(await hud(), /points · (New best|Best)/); await fast(1); await page.waitForTimeout(900); await page.click('.hit'); await page.waitForFunction(() => !window.OFF.fun.game.over && window.OFF.fun.game.score === 0); await stop();
  await go('arc3', 'Play Punch'); await page.waitForFunction(() => window.OFF.fun.game.phase === 'wind'); await shot('punch'); await page.keyboard.press('Escape'); assert.equal(await page.isVisible('.stick'), true, 'Escape: tigil ang laro, hindi ang POV'); await go('arc1', 'Play Race'); await stop();
  // PlayStation: pumupunta ang bot at kasabay sa laro
  await fast(3); await go('ps1', 'Play PlayStation'); assert.match(await hud(), /is coming/); await page.waitForFunction(() => window.OFF.ready()); await fast(1); await page.waitForTimeout(1500); assert.match(await hud(), /You \d+ m · (Sachi|Nofie|Cloudy|Bruno|Oreo|Tofu) \d+ m/); await shot('ps'); await stop();
  }
  if (!part || part === 'c') {
  // RC: panalo ang marunong magpreno; sadsad ang laging nakadiin
  await resize({ width: 560, height: 240 }); await fast(4); await go('rc1', 'Race RC cars'); await page.waitForFunction(() => window.OFF.fun.game.rc.go); await page.evaluate(() => { window.OFF.fun.game.rc.laps = [1.5, 1.5]; }); await pilot('window.spins = Math.max(window.spins || 0, g.rc.spun); return { held: true };'); await page.waitForFunction(() => window.spins > 0); await over(); const lazy = await page.evaluate(() => window.OFF.fun.game.won); assert.equal(lazy, false, 'laging gas = talo');
  await stop(); await pilot('const p = 0.2245 + g.rc.laps[g.rc.mine]; const bend = (x) => { const f = (x % 0.5) * 2; return f < 0.27 || f > 0.73; }; return { held: !bend(p) && !bend(p + 0.05) };'); await go('rc1', 'Race RC cars'); await fast(1); await page.waitForFunction(() => window.OFF.fun.game.rc.laps[0] > 0.3); await resize({ width: 844, height: 390 }); await page.waitForTimeout(400); await shot('rc'); await resize({ width: 560, height: 240 }); await page.evaluate(() => { const { laps } = window.OFF.fun.game.rc; laps[0] += 1; laps[1] += 1; }); await fast(4); await over(); console.log('rc', await hud()); assert.match(await hud(), /You win!/); await stop();
  await resize({ width: 844, height: 390 });
  }
  if (!part || part === 'b') {
  // Pickleball: may bot sa kabila; hanggang 7
  await pilot('return { tap: g.rally && g.rally.to === g.me && g.rally.k > 0.86 };'); await go('court1', 'Play pickleball'); await page.waitForFunction(() => window.OFF.fun.game.rally?.k > 0.3 && window.OFF.fun.game.rally.to === window.OFF.owner); await fast(1); await page.waitForTimeout(120); await shot('court'); await fast(20); await over(); assert.match(await hud(), /You win 7 to \d/); await stop();
  // May bagong trabaho ang kalaro: tigil ang laro
  await fast(4); await go('court1', 'Play pickleball'); await page.waitForFunction(() => window.OFF.ready()); await page.evaluate(() => window.OFF.set(window.OFF.fun.mate.id, 'work')); await page.waitForSelector('#toast:has-text("has to go")'); assert.equal(await page.isVisible('.hud'), false);
  // Gym at sinehan
  await pilot('return { tap: g.n0 = !g.n0 };'); await fast(1); await go('gym1', 'Run on the treadmill'); await page.waitForFunction(() => window.OFF.fun.game.dist > 8); await shot('gym'); await fast(15); await over(); assert.match(await hud(), /\d+ m/); await stop();
  await fast(1); await pilot('return g.green && { tap: g.meter > g.green[0] && g.meter < g.green[1] };'); await go('gym3', 'Lift weights'); await page.waitForFunction(() => window.OFF.fun.game.reps >= 2); await shot('lift'); await stop();
  await go('film2', 'Watch the movie'); assert.equal(await hud(), 'Watching a movie'); await page.waitForTimeout(500); await shot('film'); const back = await page.evaluate(() => window.OFF.fun.back.x); await stop(); assert.equal(await page.evaluate(() => window.OFF.owner.x), back);
  // Lahat ay nagtatrabaho: sinasabi nang totoo, walang pekeng kalaro
  await page.evaluate(() => { for (const a of window.OFF.agents) window.OFF.set(a.id, 'work'); }); await page.evaluate(() => { const [x, y] = window.NODES.court1; Object.assign(window.OFF.owner, { x, y, h: 0, floor: 0 }); }); await page.waitForSelector('.do:has-text("pickleball")'); await page.click('.do'); await page.waitForSelector('#toast:has-text("Everyone is working")');
  await resize({ width: 390, height: 844 }); await go('arc4', 'Play Space'); await page.waitForTimeout(500); await shot('tall'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390)); await page.click('#pov-toggle'); assert.equal(await page.isVisible('.hud'), false); assert.equal(await page.evaluate(() => window.OFF.scene.close), null);
  }
  assert.deepEqual(errors, []); console.log(part || '', 'ok - laro: arcade, PlayStation, RC, pickleball, gym, sinehan, at full screen');
} catch (e) { await shot('fail'); console.log(errors, await hud().catch(() => '')); throw e; } finally { await browser.close(); server.close(); }
