// The office on a PC with its real backend: from a topic, through both approvals, to a video in the studio. Only the AI's and the web's answers are made up.
// PYTHON=.venv/bin/python node tests/backend.mjs
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname; await mkdir(`${root}out`, { recursive: true });
const py = spawn(process.env.PYTHON || 'python3', ['-m', 'tests.test_backend', 'serve'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
const key = String((await once(py.stdout, 'data'))[0]).trim(); const base = 'http://127.0.0.1:8799';
for (let i = 0; i < 60; i++) { try { await fetch(base); break; } catch { await new Promise((ok) => { setTimeout(ok, 250); }); } }
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 }, serviceWorkers: 'block' }); const page = await ctx.newPage(); page.setDefaultTimeout(20000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); const asked = []; page.on('dialog', (d) => { asked.push(d.message()); d.dismiss(); });
await page.route(/^https:/, (r) => r.abort());
const S = (n) => page.screenshot({ path: `${root}out/backend-${n}.png` }); const text = () => page.locator('#v-local .board-body').innerText();
const tab = async (id) => { await page.locator(`#v-local [data-tab=${id}]`).click(); await page.locator(`#v-local [data-tab=${id}][aria-pressed=true]`).waitFor(); await page.waitForTimeout(500); };
const fits = async (what) => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.getElementById('v-local').scrollWidth > document.getElementById('v-local').clientWidth), false, `fits: ${what}`);
try {
  await page.goto(`${base}/?key=${key}`); assert.equal(page.url(), `${base}/`, 'the key leaves the address');
  assert.equal(await page.evaluate(() => document.cookie), '', "scripts can't read it");
  await page.waitForSelector('.floor.ready', { timeout: 45000 }); await page.locator('.tabs [data-v=local]').click();
  const form = page.locator('#v-local form'); await form.locator('textarea').fill('Ang Bulkang Mayon'); await form.getByRole('button', { name: 'Start the team' }).click();
  await page.locator('#toast', { hasText: 'Choose the language' }).waitFor(); await form.getByLabel('Language').selectOption('taglish'); await S('new'); await form.getByRole('button', { name: 'Start the team' }).click();
  // The 3D office follows the backend
  await page.locator('.tabs [data-v=office]').click(); await page.locator('#activity .mate-row', { hasText: /(Nofie|Cooper|Cloudy)\s*(Researching|Reviewing|Writing)/ }).waitFor(); await S('office');
  await page.locator('#activity', { hasText: '1 waiting for your decision' }).waitFor(); assert.match(await page.locator('#activity').innerText(), /Sachi\s+Waiting for you: Script review/);
  await page.locator('.tabs [data-v=local]').click(); assert.equal(await page.locator('.tabs [data-v=local] .badge').innerText(), '1');
  await tab('approvals'); assert.match(await text(), /Approve the script\?/); await S('approve'); await page.getByRole('button', { name: 'Send back' }).click(); await page.locator('#toast', { hasText: 'Say what should change' }).waitFor();
  await page.getByRole('button', { name: 'Approve', exact: true }).click(); await tab('tasks'); assert.equal(await page.locator('#v-local .kanban>section').count(), 7); await S('tasks');
  await tab('approvals'); await page.getByText('Approve the finished video?').waitFor({ timeout: 90000 }); await page.getByRole('button', { name: 'Watch it and read the report' }).click();
  await page.locator('.job').first().waitFor(); assert.equal(await page.locator('.job').count(), 13); await page.getByRole('button', { name: "Watch Casper's video" }).click(); await page.waitForFunction(() => document.querySelector('.pc-film video')?.videoWidth === 1080); await page.locator('.pc-film video').evaluate((v) => v.pause());
  await page.locator('.job', { hasText: 'Visual assetsOreo' }).locator('summary').click(); assert.equal(await page.locator('.pc-pics img').count(), 6); await fits('workflow'); await S('workflow');
  await tab('publishing'); assert.match(await text(), /requires configuration/i); assert.equal(await page.getByRole('button', { name: /^Post to/ }).count(), 0, 'no posting before the final yes');
  await tab('approvals'); await page.getByRole('button', { name: 'Approve', exact: true }).click(); await page.locator('#v-local').getByText('Nothing is waiting for you.').waitFor();
  for (const [id, re] of [['team', /Nofie[\s\S]*completed/], ['assets', /thumbnail/i], ['analytics', /Time for each step[\s\S]*Video assembly/], ['ai', /Requires configuration/i], ['logs', /finished/]]) { await tab(id); assert.match(await text(), re); if (id === 'assets') assert.ok(await page.locator('.tile img').first().evaluate((i) => i.decode().then(() => i.naturalWidth > 100))); await fits(id); await S(id); }
  assert.equal(await page.locator('.tabs [data-v=local] .badge').isVisible(), false);
  // The studio draws the same project in 2D and 3D
  await tab('projects'); await page.getByRole('button', { name: 'Open', exact: true }).first().click(); await page.getByRole('button', { name: 'Open as 2D animation' }).click(); await page.waitForSelector('#v-video:not([hidden]) .scene'); assert.equal(await page.locator('.scene').count(), 5); assert.equal(await page.inputValue('#format'), '2d'); await page.waitForTimeout(2500); await S('studio');
  await page.locator('#export').click(); await page.locator('#toast', { hasText: 'in the PC project now' }).waitFor({ timeout: 60000 });
  // A phone-sized window, and a page without the key
  await page.locator('.tabs [data-v=local]').click(); await page.setViewportSize({ width: 390, height: 844 }); await fits('narrow'); await S('narrow');
  const other = await (await browser.newContext({ serviceWorkers: 'block' })).newPage(); await other.route(/^https:/, (r) => r.abort()); await other.goto(base); assert.equal((await other.request.get(`${base}/api/projects`)).status(), 401);
  assert.deepEqual(errors, []); assert.deepEqual(asked, []); console.log('ok');
} catch (e) { await S('fail').catch(() => {}); console.log(errors, e); process.exitCode = 1; } finally { await browser.close(); py.kill('SIGINT'); }
