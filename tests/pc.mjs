// PC o laptop: sidebar, activity sa tabi ng opisina, mga hanay ng gawain, at totoong folder sa disk.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname; await mkdir(`${root}out`, { recursive: true });
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; try { const b = await readFile(`${root}docs/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 }, serviceWorkers: 'block' });
const page = await ctx.newPage(); page.setDefaultTimeout(15000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => errors.push(d.message()));
let offline = false; const looked = [];
await page.route(/^https:/, (r) => {
  const u = new URL(r.request().url()); if (offline || !u.hostname.endsWith('wikipedia.org')) return r.abort();
  if (u.searchParams.get('generator') === 'images') return r.fulfill({ json: {}, headers: { 'access-control-allow-origin': '*' } });
  looked.push(decodeURIComponent(u.search)); const title = /taal/i.test(u.search) ? 'Taal Volcano' : 'Mayon';
  return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { query: { pages: [{ title, fullurl: `https://en.wikipedia.org/wiki/${title}`, extract: `${title} is an active volcano in the Philippines. It is known for the shape of its cone and its crater. People have recorded its eruptions for hundreds of years. Farmers grow crops on the rich soil around it. Visitors come from many countries to see the view. Scientists watch it every day with instruments.` }] } } });
});
const S = (n) => page.screenshot({ path: `${root}out/pc-${n}.png` }); const nav = (name) => page.locator('.pc-nav').getByRole('button', { name, exact: true });
const text = () => page.locator('.board-body').innerText(); const side = () => page.locator('#activity').innerText();
const fits = async (what) => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.view:not([hidden])')].some((v) => v.scrollWidth > v.clientWidth)), false, `kasya: ${what}`);
const url = `http://localhost:${server.address().port}/`;
try {
  await page.addInitScript(() => { window.asked = 0; window.showDirectoryPicker = () => { window.asked += 1; return navigator.storage.getDirectory(); }; }); // tunay na folder ng browser, hindi ang disk
  await page.goto(url); await page.waitForSelector('.floor.ready', { timeout: 40000 });
  assert.deepEqual(await page.locator('.pc-nav button:visible').allTextContents(), ['Start new project', 'Active projects', 'Employee management', 'Task manager', 'Production history', 'File manager', 'Publishing queue', 'Analytics', 'AI provider settings', 'System logs']);
  assert.match(await side(), /Nothing is waiting[\s\S]*Sachi\s+Idle/); await fits('opisina'); await S('office');
  await nav('Start new project').click(); assert.ok(await page.isVisible('#say')); assert.equal(await page.isVisible('#activity'), false, 'chat ang kapalit'); await S('chat');
  await page.fill('#say', 'Make a video about Mayon'); await page.press('#say', 'Enter'); await page.locator('#v-board [data-type=source]').waitFor({ state: 'attached', timeout: 45000 }).catch(() => {});
  await page.locator('.tabs [data-v=board]').click(); await page.locator('[data-type=source]').getByRole('button', { name: 'Write one for me' }).click(); await page.locator('[data-type=topic]').waitFor({ timeout: 45000 }); await page.waitForFunction(() => document.getElementById('busy').hidden);
  await nav('Task manager').click(); assert.equal(await nav('Task manager').getAttribute('aria-current'), 'page'); assert.equal(await page.locator('.kanban>section').count(), 8); assert.equal(await page.locator('.kanban .job').count(), 11); assert.match(await page.locator('.kanban>section[aria-label="Waiting for approval"]').innerText(), /Research/); assert.match(await page.locator('.kanban .job').first().innerText(), /Source check/, 'ang susunod ang nasa itaas'); await fits('gawain'); await S('tasks');
  await page.click('.tabs [data-v=office]'); await page.click('.chat'); assert.match(await side(), /1 waiting for your decision[\s\S]*Mayon[\s\S]*of 11 steps[\s\S]*Nofie\s+Waiting for approval: Research/); await S('live');
  await page.locator('.mate-row', { hasText: 'Nofie' }).click(); await page.locator('dialog[open]').waitFor(); await page.keyboard.press('Escape');
  for (const [name, re] of [['Employee management', /Nofie[\s\S]*Completed/], ['Production history', /Research/], ['Analytics', /YouTube/], ['System logs', /Calls to other services/], ['File manager', /No videos yet/]]) { await nav(name).click(); assert.match(await text(), re); assert.equal(await page.locator('.pc-nav [aria-current]').innerText(), name); await fits(name); }
  await nav('Employee management').click(); await S('team');
  // Isang video, at ang mga file nito sa folder
  await nav('Active projects').click(); assert.equal(await nav('Active projects').getAttribute('aria-current'), 'page'); await page.getByRole('button', { name: 'Blank project' }).click(); await page.locator('.scene textarea').first().fill('Ito ang Mayon.'); await page.locator('.scene textarea').first().blur(); await page.waitForTimeout(800); await S('video');
  await nav('File manager').click(); const save = page.getByText('Save to a folder on this PC'); await save.click(); await page.locator('#toast', { hasText: 'Saved in your folder' }).waitFor(); await fits('files'); await S('files');
  const list = () => page.evaluate(async () => { const out = []; const walk = async (d, at) => { for await (const [n, h] of d.entries()) h.kind === 'directory' ? await walk(h, `${at}${n}/`) : out.push([at + n, await (await h.getFile()).text()]); }; await walk(await navigator.storage.getDirectory(), ''); return out; });
  const files = await list(); assert.ok(files.some(([n, t]) => /^[^/]+-[0-9a-f]{4}\/Scripts\/script\.txt$/.test(n) && /Ito ang Mayon/.test(t)), JSON.stringify(files.map((f) => f[0])));
  await save.click(); await page.waitForTimeout(600); assert.equal(await page.evaluate(() => window.asked), 1, 'minsan lang nagtatanong'); assert.equal((await list()).length, files.length);
  // Maaari lang i-install kapag inalok ng browser
  assert.equal(await page.isVisible('.install'), false); await page.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.installed = true; }; dispatchEvent(e); }); await page.click('.install'); assert.ok(await page.evaluate(() => window.installed));
  // Maliit na laptop, saka phone: ang dating ayos
  await page.setViewportSize({ width: 1024, height: 560 }); await nav('System logs').scrollIntoViewIfNeeded(); await nav('System logs').click(); await fits('1024'); await page.click('.tabs [data-v=office]'); await fits('1024 opisina'); await S('small');
  await page.setViewportSize({ width: 844, height: 390 }); assert.equal(await page.isVisible('.pc-nav'), false); assert.equal(await page.isVisible('#activity'), false); assert.ok(await page.isVisible('.tabs [data-v=video]')); await fits('phone');
  assert.deepEqual(errors, []); console.log('ok - PC: sidebar, activity, mga hanay, folder, install');
} finally { await browser.close(); server.close(); }
