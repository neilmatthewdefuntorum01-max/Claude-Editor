// Ang mga "!" ng bawat bot: totoong tanong mula sa totoong gawain, gumaganang mga pindutan, at naka-save pagka-restart.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname; await mkdir(`${root}out`, { recursive: true });
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; try { const b = await readFile(`${root}docs/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
const page = await ctx.newPage(); page.setDefaultTimeout(15000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => errors.push(d.message()));
let offline = false; const looked = [];
await page.route(/^https:/, (r) => {
  const u = new URL(r.request().url()); if (offline || !u.hostname.endsWith('wikipedia.org')) return r.abort();
  if (u.searchParams.get('generator') === 'images') return r.fulfill({ json: {}, headers: { 'access-control-allow-origin': '*' } });
  looked.push(decodeURIComponent(u.search)); const title = /taal/i.test(u.search) ? 'Taal Volcano' : 'Mayon';
  return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { query: { pages: [{ title, fullurl: `https://en.wikipedia.org/wiki/${title}`, extract: `${title} is an active volcano in the Philippines. It is known for the shape of its cone and its crater. People have recorded its eruptions for hundreds of years. Farmers grow crops on the rich soil around it. Visitors come from many countries to see the view. Scientists watch it every day with instruments.` }] } } });
});
const bang = (id) => page.locator(`.floor > [data-alert=${id}]`);
const tone = (id) => bang(id).getAttribute('data-tone');
const open = async (id) => { await bang(id).waitFor(); await bang(id).dispatchEvent('click'); await page.locator('#panel[open]').waitFor(); };
const tap = (name) => page.locator('#panel').getByRole('button', { name, exact: true }).first().click();
const idle = () => page.waitForFunction(() => document.getElementById('busy').hidden);
const shot = (n) => page.screenshot({ path: `${root}out/alert-${n}.png` });
const say = async (t) => { if (!await page.isVisible('#say')) await page.click('.chat'); await page.fill('#say', t); await page.press('#say', 'Enter'); };
const waiting = async (id) => { await bang(id).waitFor({ timeout: 45000 }); await idle(); await open(id); };
const dump = () => page.evaluate(() => localStorage.getItem('ai-office-pending'));
try {
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForSelector('.floor.ready', { timeout: 40000 });
  assert.equal(await page.locator('.floor > .bang:visible').count(), 0, 'walang alert kapag walang gawain'); assert.equal(await page.isVisible('#office-badge'), false);
  // Nofie: maling paksa, sagutin ng iba, saka aprubahan
  await say('Make a video about Mayon');
  // Cloudy: may script na ba? Naka-save ang tanong
  await waiting('cloud'); assert.match(await page.textContent('#panel'), /Do you already have a script, or should I write one\?/); assert.equal(looked.length, 0, 'wala pang research'); await shot('source');
  await page.reload(); await page.waitForSelector('.floor.ready', { timeout: 40000 }); await open('cloud'); await tap('Write one for me'); await waiting('nofie');
  assert.equal(await tone('nofie'), 'yellow'); assert.equal(await tone('sachi'), 'yellow', 'nakikita rin ni Sachi'); assert.equal(await page.textContent('#office-badge'), '1');
  assert.match(await page.textContent('#panel'), /Nofie[\s\S]*Research Specialist[\s\S]*Needs topic confirmation[\s\S]*Mayon/); await shot('nofie');
  await page.locator('#panel .ask textarea').fill('Taal Volcano'); await tap('Reply'); await page.waitForFunction(() => /Taal Volcano/.test(document.querySelector('#panel .ask')?.textContent)); assert.ok(looked.some((x) => /taal/i.test(x)));
  await idle(); await tap('Approve');
  // Cloudy: laging itinatanong ang wika; naka-save ang tanong, at hindi sagot ang "oo"
  await waiting('cloud'); assert.equal(await tone('cloud'), 'yellow'); assert.match(await page.textContent('#panel'), /English, Tagalog or Taglish\?[\s\S]*No brain is connected/); await shot('language');
  await page.reload(); await page.waitForSelector('.floor.ready', { timeout: 40000 }); await say('yes'); await page.waitForTimeout(500); assert.equal(JSON.parse(await dump()).list[0].type, 'language');
  await open('cloud'); await tap('Taglish'); await idle(); assert.match(await page.locator('#log').textContent(), /need a working brain to write in Taglish/);
  // naka-save pagka-restart; ituloy pagkatapos
  await waiting('cloud'); assert.equal(await tone('cloud'), 'green'); assert.equal(await bang('nofie').isVisible(), false, 'nawala matapos sagutin');
  await page.reload(); await page.waitForSelector('.floor.ready', { timeout: 40000 }); await open('cloud');
  assert.match(await page.textContent('#panel'), /Should I proceed with this script[\s\S]*Taal Volcano/); await shot('cloudy');
  await page.locator('#panel .ask textarea').fill('Make it shorter'); await tap('Revise'); await idle(); await waiting('cloud'); await tap('Approve');
  // Bruno: istilo
  await waiting('bruno'); assert.equal(await page.locator('#panel button.line').count(), 9); await tap('Crayon Picture Book'); assert.ok(await page.locator('#panel button.line[aria-pressed=true]').evaluate((b) => { const r = b.getBoundingClientRect(); const l = b.parentElement.getBoundingClientRect(); return r.top >= l.top && r.bottom <= l.bottom; }), 'kita ang napili'); await shot('bruno'); await tap('Approve');
  // Bruno: may GLB ba? Maling file, saka tama; ang sariling kotse ang nasa video
  await waiting('bruno'); assert.match(await page.textContent('#panel'), /Do you need a GLB file for this video\? For example, a car\./); await shot('glb');
  await page.setInputFiles('#own-model', { name: 'photo.glb', mimeType: '', buffer: Buffer.from('hindi ito glb') }); await page.locator('#log').getByText('is not a GLB file').waitFor(); assert.equal(await page.getByRole('button', { name: 'Add GLB file' }).count(), 1);
  await page.setInputFiles('#own-model', { name: 'my_red_car.glb', mimeType: '', buffer: await readFile(`${root}docs/models/ae86.glb`) });
  // Oreo: totoong mga larawan; ulitin, saka pumili
  await waiting('oreo'); await page.waitForFunction(() => document.querySelectorAll('#panel .pics canvas').length === 3); await shot('oreo');
  const names = () => page.locator('#panel .pics button').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')).join()); const old = await names();
  await tap('Regenerate'); await idle(); await waiting('oreo'); await page.waitForFunction(() => document.querySelectorAll('#panel .pics canvas').length === 3); assert.notEqual(await names(), old, 'bago ang inulit');
  await page.locator('#panel .pics button').nth(1).click(); assert.equal(await page.locator('#panel .pics button').nth(1).getAttribute('aria-pressed'), 'true'); await tap('Select');
  const rides = await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('ai-office', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').getAll(IDBKeyRange.bound('video:', 'video:~')); q.onsuccess = () => { r.result.close(); ok(q.result.sort((a, b) => b.at - a.at)[0].scenes.map((s) => s.shot.vehicle)); }; }; })); assert.ok(rides.includes('mine'), `sariling GLB: ${rides}`);
  // Tofu: baguhin, itakda ang oras, at tawagin sa oras na iyon
  await waiting('tofu'); assert.equal(await tone('tofu'), 'green'); await page.getByLabel('Title', { exact: true }).last().fill('Taal in one minute'); await page.keyboard.press('Tab'); await shot('tofu');
  const soon = await page.evaluate(() => { const d = new Date(Date.now() + 3600e3); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); });
  await page.getByLabel('Scheduled time (optional)').fill(soon); await page.keyboard.press('Tab'); await tap('Approve Publishing'); await page.locator('#panel').getByText('Scheduled for').first().waitFor(); assert.equal(await tone('tofu'), 'yellow');
  await page.evaluate(() => { const real = Date.now; const D = Date; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [real() + 7200e3])); } static now() { return real() + 7200e3; } }; });
  await page.waitForFunction(() => document.querySelector('.floor > [data-alert=tofu]').dataset.tone === 'red', null, { timeout: 20000 }); assert.match(await page.textContent('#panel'), /time to post/);
  // Sachi: lahat ng nakabinbin; bagong video habang may hindi pa tapos
  await page.click('.panel-x'); await say('Make a video about Mayon'); await waiting('sachi'); assert.equal(await page.locator('#panel .ask').count(), 2); assert.match(await page.textContent('#panel'), /Tofu, SEO & Publishing Specialist/); await shot('sachi');
  offline = true; await tap('Start the new one'); await waiting('cloud'); await tap('Write one for me'); await bang('nofie').waitFor(); await idle(); assert.equal(await tone('nofie'), 'red', 'error: pula'); await page.click('.panel-x');
  await open('nofie'); assert.match(await page.textContent('#panel'), /Stopped by an error/); offline = false; await tap('Try again'); await page.waitForFunction(() => document.querySelector('.floor > [data-alert=nofie]').dataset.tone === 'yellow'); await idle();
  // “Approve” sa chat, direktang utos sa bot, at pagtanggi
  await page.click('.panel-x'); await say('approve'); await bang('cloud').waitFor(); await idle(); await say('Tagalog po'); await page.waitForFunction(() => JSON.parse(localStorage.getItem('ai-office-pending')).list.some((a) => a.type === 'script')); assert.equal(JSON.parse(await dump()).task.lang, 'tl'); await waiting('cloud'); await tap('Reject'); assert.equal(await page.isVisible('#office-badge'), true, 'hindi agad nabubura'); await tap('Tap again to confirm'); assert.equal(await page.isVisible('#office-badge'), false, 'wala nang nakabinbin');
  // Sariling script: “may script na ako” sa chat, idikit sa card; walang research, at buo ang bawat salita
  await page.click('.panel-x'); const before = looked.length; await say('May script na ako'); await waiting('cloud');
  await page.locator('#panel .ask textarea').fill('Title: Walang Sukli\n\nScene 1\n(Umaga sa kanto)\nNarrator: Ako si Mang Kulas, jeepney driver.\nPasahero: Manong, bayad po! Isang daan.\n\nScene 2\nPasahero: Manong, yung sukli ko!\nMang Kulas: Libre po ang sakay dito.'); await tap('Use my script');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('ai-office-pending')).list.some((a) => a.type === 'script')); const mine = JSON.parse(await dump()).task; assert.equal(looked.length, before, 'walang research'); assert.equal(mine.lang, 'tl');
  assert.equal(mine.draft.title, 'Walang Sukli'); assert.deepEqual(mine.draft.scenes.map((s) => s.narration), ['Ako si Mang Kulas, jeepney driver. Manong, bayad po! Isang daan.', 'Manong, yung sukli ko! Libre po ang sakay dito.']);
  await waiting('cloud'); await shot('mine'); await tap('Approve'); await waiting('bruno'); await tap('Approve'); await waiting('bruno'); await page.locator('#panel').getByRole('button', { name: 'Use yours: my red car' }).waitFor(); await tap('No, continue'); await waiting('oreo'); await tap('Select'); await waiting('tofu');
  const cast = await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('ai-office', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.find((x) => x?.scenes && x.shelf === q.result.find((y) => typeof y === 'string'))?.scenes.map((s) => [s.shot.says, s.shot.board])); }; }; })); assert.deepEqual(cast.map((x) => x[1]), [false, false]); assert.equal(cast[0][0][0], 'narrator'); assert.equal(cast[0][0][1], cast[1][0][0], 'iisang tauhan ang pasahero'); assert.notEqual(cast[1][0][0], cast[1][0][1]);
  await page.evaluate(() => document.querySelectorAll('#panel .acts button').forEach((b) => { if (b.textContent === 'Cancel') { b.click(); b.click(); } }));
  await page.click('.panel-x'); await page.click('#chart-toggle'); assert.equal(await page.locator('.slot [data-tone=gray]').count(), 10); await page.locator('.slot [data-alert=nofie]').click(); assert.match(await page.textContent('#panel'), /Nothing is waiting[\s\S]*Nothing pending/); await shot('clear'); await page.locator('#panel .tell textarea').fill('Taal Volcano'); await page.locator('#panel .tell button').click();
  await page.locator('#log').getByText('Research is done').last().waitFor(); await idle(); await shot('chart');
  assert.deepEqual(errors, []); console.log('ok - alerts: tanong, sagot, pag-apruba, oras, error, at naka-save');
} catch (e) { console.log(await dump()); await shot('fail'); throw e; } finally { await browser.close(); server.close(); }
