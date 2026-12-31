// Production board: totoong gawain, pagsusuri, feedback, mga bersyon at pag-apruba, at naka-save pagka-restart.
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
const idle = () => page.waitForFunction(() => document.getElementById('busy').hidden);
const shot = (n) => page.screenshot({ path: `${root}out/board-${n}.png` });
const say = async (t) => { await page.click('.tabs [data-v=office]'); if (!await page.isVisible('#say')) await page.click('.chat'); await page.fill('#say', t); await page.press('#say', 'Enter'); };
const tab = (id) => page.click(`[data-tab=${id}]`); const board = () => page.click('.tabs [data-v=board]');
const card = (type) => page.locator(`#v-board [data-type=${type}]`);
const press = (type, name) => card(type).getByRole('button', { name, exact: true }).click();
const text = () => page.locator('.board-body').innerText();
const wait = async (type) => { await card(type).waitFor({ timeout: 45000 }); await idle(); };
const record = () => page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('ai-office', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('studio'); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }));
const fits = async (what) => assert.equal(await page.evaluate(() => { const v = document.getElementById('v-board'); return v.scrollWidth > v.clientWidth || document.documentElement.scrollWidth > innerWidth; }), false, `kasya sa phone: ${what}`);
const url = `http://localhost:${server.address().port}/`;
try {
  await page.goto(url); await page.waitForSelector('.floor.ready', { timeout: 40000 });
  await board(); assert.match(await text(), /Nothing is waiting[\s\S]*Start new project[\s\S]*System logs/); await fits('overview'); await shot('home'); await tab('team'); assert.match(await text(), /Nofie[\s\S]*0\nCompleted[\s\S]*–\nQuality/); await tab('tasks'); assert.match(await text(), /No tasks yet/);
  // Isang tuntunin, saka isang video: sampung gawaing may ID, may-ari at deadline
  await tab('know'); await page.getByLabel('Instruction').fill('Always say the name of the province'); await page.locator('.board-body form button').click(); assert.match(await text(), /Approved instruction · Everyone[\s\S]*province/);
  await say('Make a video about Mayon'); await board(); await tab('approve'); await wait('source'); await fits('source'); await press('source', 'Write one for me'); await tab('tasks'); await page.waitForFunction(() => document.querySelectorAll('.job').length === 11);
  await tab('approve'); await wait('topic'); assert.match(await card('topic').innerText(), /Facts: 6[\s\S]*All have a source[\s\S]*Quality \d+\/100/i); await fits('approve'); await shot('approve');
  await press('topic', 'Approve'); await wait('language'); await fits('wika'); await press('language', 'English'); await wait('script'); await card('script').locator('textarea').fill('Use shorter lines'); await press('script', 'Revise'); await wait('script');
  await tab('know'); assert.match(await text(), /Revise · Cloudy · T-0003[\s\S]*Use shorter lines/); assert.match(await page.locator('#log').textContent(), /could not follow your note/); await page.getByRole('button', { name: 'Make it a rule' }).click(); assert.match(await text(), /Approved instruction · Cloudy[\s\S]*Use shorter lines/); await fits('know'); await shot('know');
  await tab('tasks'); await page.locator('.job summary', { hasText: 'T-0003' }).click(); assert.match(await text(), /Revisions\n1\n/); assert.match(await text(), /Best skills for this/); await page.locator('.job[open]').getByLabel('Change the deadline').fill('2020-01-01T10:00'); await page.keyboard.press('Tab'); await page.waitForFunction(() => /\(late\)/.test(document.querySelector('.board-body').textContent)); await fits('tasks'); await shot('tasks');
  // Naka-save pagka-restart
  await page.waitForTimeout(500); await page.reload(); await page.waitForSelector('.floor.ready', { timeout: 40000 }); await board(); await wait('script');
  const r = await record(); assert.equal(new Set(r.tasks.map((t) => t.id)).size, 11); assert.deepEqual(r.tasks.map((t) => t.status), ['approved', 'done', 'approval', ...Array(8).fill('queued')]); assert.deepEqual(r.tasks.map((t) => t.agent), ['nofie', 'cooper', 'cloud', 'bruno', 'bruno', 'oreo', 'bitong', 'casper', 'cooper', 'tofu', 'fluppy']);
  await press('script', 'Approve'); await wait('style'); await card('style').getByRole('button', { name: 'Crayon Picture Book', exact: true }).click(); await press('style', 'Approve'); await wait('model'); await fits('glb'); await press('model', 'No, continue');
  await wait('cover'); await press('cover', 'Select'); await wait('publish'); await press('publish', 'Cancel'); await press('publish', 'Tap again to confirm');
  // Tapos na pero hindi pa naaprubahan; tanggihan at ibalik
  await card('review-pack').waitFor(); await press('review-video', 'Approve'); assert.equal(await card('review-video').count(), 0);
  await card('review-pack').locator('textarea').fill('Too plain'); await press('review-pack', 'Reject'); await press('review-pack', 'Tap again to confirm'); await tab('know'); assert.match(await text(), /Rejected · Tofu[\s\S]*Too plain/); assert.match(await text(), /Chose the style Crayon Picture Book over/); assert.match(await text(), /Finished video[\s\S]*Mayon/);
  // Mga bersyon: binago ng user, saka ibinalik
  await page.click('.tabs [data-v=video]'); const line = page.locator('.scene textarea').first(); const old = await line.inputValue(); await line.fill('A line that I wrote myself.'); await line.blur(); await page.waitForTimeout(700);
  await board(); await tab('past'); const versions = page.locator('.job', { hasText: 'You ·' }); assert.ok(await versions.count() >= 1); const first = page.locator('h3:text-is("Script") + .job'); assert.match(await first.innerText(), /latest[\s\S]*You/);
  const second = page.locator('h3:text-is("Script") + .job + .job'); await second.locator('summary').first().click(); await fits('past'); await shot('past'); await second.getByRole('button', { name: 'Restore this version' }).click(); await page.locator('#toast', { hasText: 'is back as version' }).waitFor();
  await page.click('.tabs [data-v=video]'); assert.equal(await line.inputValue(), old, 'bumalik ang dating linya'); assert.ok(await page.locator('.scene .pick img').first().getAttribute('src'));
  // Pumalyang gawain: naka-tala bilang Failed, kasama ang dahilan
  offline = true; await say('Research Taal Volcano'); await bang('nofie').waitFor(); await idle(); offline = false; await board(); await tab('tasks'); await page.locator('.job').first().locator('summary').click(); assert.match(await text(), /Failed[\s\S]*Problem\n/);
  await tab('team'); assert.match(await page.locator('.mate', { hasText: 'Nofie' }).innerText(), /1\nCompleted\n1\nFailed/); await fits('team'); await shot('team');
  // Dashboard, mga yugto, files at logs
  await tab('tasks'); await page.locator('.stages button', { hasText: 'Failed' }).click(); assert.equal(await page.locator('.job').count(), 1); await page.locator('.job summary').click(); await page.getByLabel('Give it to').selectOption('cooper'); assert.match(await text(), /Cooper\. You asked this agent to take it/); await shot('stages');
  await tab('home'); await page.locator('.tile', { hasText: 'System logs' }).click(); assert.match(await text(), /Research: /); await page.getByRole('button', { name: '‹ Overview' }).click(); await page.locator('.tile', { hasText: 'File manager' }).click();
  await page.getByText('Save everything as one ZIP').waitFor(); await page.locator('.job', { hasText: 'Scripts' }).locator('summary').click(); await fits('files'); await shot('files'); let [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save script.txt' }).click()]); assert.equal(d.suggestedFilename(), 'script.txt');
  [d] = await Promise.all([page.waitForEvent('download'), page.getByText('Save everything as one ZIP').click()]); assert.match(d.suggestedFilename(), /^Mayon.*\.zip$/); await page.getByRole('button', { name: '‹ Overview' }).click(); await page.locator('.tile', { hasText: 'Analytics' }).click(); assert.match(await text(), /Nothing is shown until YouTube sends real numbers/); await fits('stats'); await shot('stats');
  // Dalawang tab: isang trabaho lang
  const two = await ctx.newPage(); await two.goto(url); await two.waitForSelector('.floor.ready', { timeout: 40000 }); await two.evaluate(() => { navigator.locks.request('ai-office-work', () => new Promise(() => {})); }); await say('Research Taal Volcano'); await page.waitForFunction(() => /already working in another tab/.test(document.getElementById('log').textContent)); await two.close(); await idle();
  await board(); await page.setViewportSize({ width: 320, height: 640 }); await fits('320'); for (const id of ['home', 'approve', 'tasks', 'know', 'past']) { await tab(id); await fits(`320 ${id}`); } await shot('small');
  assert.deepEqual(errors, []); console.log('ok - board: gawain, pagsusuri, feedback, bersyon, pag-apruba, pumalya, at naka-save');
} catch (e) { await shot('fail'); throw e; } finally { await browser.close(); server.close(); }
