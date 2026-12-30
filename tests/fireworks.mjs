// Bagong Taon: isang bot ang nagsisindi, siyam ang nanonood, titigil kapag sinabi, at ang track ng RC ay galing sa GLB.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../docs/', import.meta.url).pathname; const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' }; const asked = [];
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; asked.push(p); try { const b = await readFile(root + p); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } }); page.setDefaultTimeout(25000); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.route(/^https:/, (r) => r.abort());
await page.route('**/js/office.js', async (r) => { const f = await r.fetch(); await r.fulfill({ response: f, body: (await f.text()).replace('this.host = host;', 'this.host = host; window.OFF = this;').replace('if (host.offsetParent) this.step(dt);', 'if (host.offsetParent) this.step(Math.min(dt, 0.1) * (window.FAST || 1));') }); });
const labels = () => page.evaluate(() => [...document.querySelectorAll('.walker')].map((n) => n.getAttribute('aria-label')));
const say = async (t) => { if (!await page.isVisible('#say')) await page.click('.chat'); await page.fill('#say', t); await page.press('#say', 'Enter'); };
try {
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForSelector('.floor.ready'); assert.ok(asked.includes('art/race-track.glb'));
  await page.evaluate(() => { window.OFF.fireworks(false); window.OFF.nextBreak = 1e9; window.FAST = 4; }); await say('Sachi, light the fireworks'); await page.waitForFunction(() => window.OFF.party > 0); await page.evaluate(() => { window.OFF.party = 1e4; });
  await page.waitForFunction(() => window.OFF.party > 0);
  await page.waitForFunction(() => { const l = [...document.querySelectorAll('.walker')].map((n) => n.getAttribute('aria-label')); return l.filter((x) => x.endsWith('Lighting the fireworks')).length === 1 && l.filter((x) => x.endsWith('Watching the fireworks')).length === 9; });
  // Ang tinawag sa trabaho ay umaalis sa palabas
  await page.evaluate(() => window.OFF.set('nofie', 'work')); assert.ok(!(await labels()).some((l) => /^Nofie.*fireworks$/.test(l)));
  await say('stop the fireworks'); await page.waitForFunction(() => !window.OFF.party);
  assert.deepEqual(errors, []); console.log('ok - paputok: isa ang nagsindi, siyam ang nanood, at tumigil');
} finally { await browser.close(); server.close(); }
