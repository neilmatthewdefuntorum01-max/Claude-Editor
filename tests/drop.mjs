// The owner's own video on a PC: from the browser and from a watched folder, to planned posts, with captions, thumbnails and the calendar. Only the AI's answers are made up.
// PYTHON=.venv/bin/python node tests/drop.mjs
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname; mkdirSync(`${root}out`, { recursive: true }); const python = process.env.PYTHON || 'python3';
const box = mkdtempSync(`${tmpdir()}/drop `); const film = `${box}/one.mp4`; const other = `${box}/two.mp4`; const folder = `${box}/Ready`; mkdirSync(folder);
for (const [f, src] of [[film, 'testsrc2=s=720x1280:d=4'], [other, 'mandelbrot=s=640x360:r=25']]) execFileSync(python, ['-c', 'import sys;from backend.integrations.ffmpeg_engine import run;from pathlib import Path;run(sys.argv[1:],Path("."))', '-f', 'lavfi', '-i', src, '-f', 'lavfi', '-i', 'sine=d=4', '-t', '4', '-pix_fmt', 'yuv420p', f], { cwd: root });
const py = spawn(python, ['-m', 'tests.test_backend', 'serve', '8798'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
const key = String((await once(py.stdout, 'data'))[0]).trim(); const base = 'http://127.0.0.1:8798';
for (let i = 0; i < 60; i++) { try { await fetch(base); break; } catch { await new Promise((ok) => { setTimeout(ok, 250); }); } }
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 }, serviceWorkers: 'block', timezoneId: 'Asia/Tokyo' })).newPage(); page.setDefaultTimeout(20000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && /404|500/.test(m.text()) && errors.push(m.text())); await page.route(/^https:/, (r) => r.abort());
const S = (n) => page.screenshot({ path: `${root}out/drop-${n}.png` }); const V = page.locator('#v-local'); const button = (name) => V.getByRole('button', { name, exact: true }); const toast = (t) => page.locator('#toast', { hasText: t }).waitFor();
const fits = async (what) => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.getElementById('v-local').scrollWidth > document.getElementById('v-local').clientWidth), false, `fits: ${what}`);
const tab = async (id) => { await V.locator(`[data-tab=${id}]`).click(); await V.locator(`[data-tab=${id}][aria-pressed=true]`).waitFor(); await page.waitForTimeout(500); await fits(id); };
try {
  await page.goto(`${base}/?key=${key}`); await page.waitForSelector('.floor.ready', { timeout: 45000 }); await page.locator('.tabs [data-v=local]').click();
  // Cloudy gets examples, the calendar gets a weekly time in this PC's own time zone
  await tab('captions'); await V.getByLabel('Paste your old captions').fill('Sarap nito 😋 #ulam\n---\nTara kain na tayo #ulam\n---\nSulit sa halagang 99'); await button('Add them').click(); await toast('3 new captions'); await V.getByText('Counted from 3 captions').waitFor(); await button('Study my style').click(); await V.getByText('tone text').waitFor(); await S('captions');
  await tab('calendar'); await V.getByText('Asia/Tokyo').waitFor(); await button('Add this time').click(); await V.getByText('Every day at 18:00').waitFor();
  // Mode B, from the browser
  await tab('projects'); await button('Use my own video').click(); await V.getByLabel('Your video').setInputFiles(film); await button('Prepare this video').click(); await toast('Choose the language'); await V.getByLabel('Language of the captions').selectOption('tl'); await S('new'); await button('Prepare this video').click();
  await V.locator('.job').first().waitFor(); assert.equal(await V.locator('.job').count(), 11); await button('Pause').click(); await V.locator('.flag', { hasText: 'Paused' }).first().waitFor(); await button('Resume').click();
  // A watched folder
  await tab('automation'); await V.getByLabel('Folder on this PC').fill(folder); await V.getByLabel('Language of the captions').selectOption('taglish'); await button('Watch this folder').click(); await V.getByText('0 videos taken').waitFor(); copyFileSync(other, `${folder}/Ikalawa.mp4`); await V.getByRole('heading', { name: 'Ikalawa' }).waitFor(); await S('automation'); assert.equal(existsSync(`${folder}/Ikalawa.mp4`), false);
  await tab('approvals'); await V.getByText('Approve the posts for this video?').first().waitFor({ timeout: 90000 });
  await tab('projects'); await V.locator('.mate', { hasText: 'one' }).getByRole('button', { name: 'Open', exact: true }).click(); await V.getByRole('heading', { name: 'not written down' }).waitFor();
  for (const job of ['Video intake and frames', 'Caption variations', 'Versions for each platform', 'Thumbnail concepts', 'SEO and schedule']) await V.locator('.job summary').filter({ has: page.getByText(job, { exact: true }) }).click(); await page.waitForTimeout(500); assert.equal(await V.locator('.pc-pics img').count(), 6 + 9); await fits('workflow'); await V.locator('.job summary').filter({ has: page.getByText('Thumbnail concepts', { exact: true }) }).scrollIntoViewIfNeeded(); await S('workflow');
  await tab('thumbnails'); const before = await V.locator('.tile').count(); await V.locator('.pc-still').nth(1).click(); await V.getByLabel('Words on it').fill('Tara na'); await V.getByLabel('Shape').selectOption('1:1'); await button('Make the thumbnail').click(); await V.locator('.tile', { hasText: 'Yours' }).waitFor(); assert.equal(await V.locator('.tile').count(), before + 1); await S('thumbnails');
  await tab('calendar'); const chips = V.locator('.pc-chip'); if (await chips.count() < 2) { await button('›').click(); await chips.first().waitFor(); } await S('calendar'); // the next times can be in the next month
  await button('List').click(); await V.getByText('Planned, needs your yes').first().waitFor();
  await tab('approvals'); while (await button('Approve').count()) { await button('Approve').first().click(); await page.waitForTimeout(900); }
  // Posting: the time is filled in, a refused confirmation sends nothing, a twin asks again
  const sent = []; const asked = []; let yes = false; page.on('dialog', (d) => { asked.push(d.message()); yes ? d.accept() : d.dismiss(); });
  await page.route('**/api/publishing/*/publish', (r) => { const d = r.request().postDataJSON(); sent.push(d); return d.again ? r.fulfill({ json: { status: 'scheduled', note: 'Scheduled.' } }) : r.fulfill({ status: 409, json: { detail: 'The same video is already published there.', twin: true } }); });
  await tab('publishing'); assert.equal(await button('Post to YouTube').count(), 0, 'no account, no posting');
  await page.evaluate(() => { const k = 'ai-office-settings'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), officeKey: 'a'.repeat(64) })); });
  await page.reload(); await page.waitForSelector('.floor.ready', { timeout: 45000 }); await page.locator('.tabs [data-v=local]').click(); await tab('publishing');
  const post = V.locator('.mate', { hasText: 'YouTube: one' }); assert.match(await post.getByLabel('Schedule').inputValue(), /T18:00$/); await post.getByLabel('Caption', { exact: true }).selectOption('1'); await S('publishing');
  await post.getByRole('button', { name: 'Post to YouTube' }).click(); await page.waitForTimeout(500); assert.deepEqual([sent.length, asked.length], [0, 1]); yes = true; await post.getByRole('button', { name: 'Post to YouTube' }).click(); await toast('Scheduled.'); assert.deepEqual(sent.map((d) => [d.confirm, d.again]), [[true, false], [true, true]]);
  await page.setViewportSize({ width: 390, height: 844 }); for (const id of ['automation', 'captions', 'thumbnails', 'calendar', 'publishing', 'analytics']) { await tab(id); await S(`narrow-${id}`); }
  assert.deepEqual(errors, []); console.log('ok');
} catch (e) { await S('fail').catch(() => {}); console.log(errors, e); process.exitCode = 1; } finally { await browser.close(); py.kill('SIGINT'); rmSync(box, { recursive: true, force: true }); }
