// Si Sachi: umuunawa, nagpaplano, nagtatanong kapag malabo, at nagmumungkahi. Kunwari ang AI.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname; const out = `${root}out`; await mkdir(out, { recursive: true });
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; try { const b = await readFile(`${root}docs/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { if (!localStorage.getItem('ai-office-settings')) localStorage.setItem('ai-office-settings', JSON.stringify({ ai: 'openrouter', freeKeys: { openrouter: 'sk-or-test' }, chart: false, snaps: false })); });
const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = []; page.on('pageerror', (e) => errors.push(e.message));  page.on('console', (m) => process.env.LOUD && console.log(m.text())); const seen = []; let plan = {};
const step = (action, topic, label, more = {}) => ({ action, topic, label, scene: 0, ...more });
await page.route(/^https:/, async (r) => {
  const url = r.request().url(); if (!url.endsWith('/chat/completions')) return r.abort();
  const text = r.request().postData(); const sachi = text.includes('the Bot Manager'); if (sachi) seen.push(text);
  const body = sachi ? { reply: '', question: '', options: [], steps: [], suggestions: [], ...plan } : { titles: ['Bulkang Mayon', 'B', 'C'], description: 'Nakita mo na ba?', hashtags: ['#Mayon'], tip: 'Reply fast.', when: 'Friday' };
  return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ message: { content: JSON.stringify(body) } }] }) });
});
const idle = () => page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 60000 });
const tell = async (text, next) => { plan = next; if (!await page.isVisible('#v-office')) await page.click('.tabs [data-v=office]'); if (!await page.isVisible('#say')) await page.click('.chat'); await page.fill('#say', text); await page.click('#send'); await idle(); };
const last = page.locator('#log .msg:not(.me)').last(); const pick = (name) => page.locator('#log .picks').getByRole('button', { name });
try {
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForSelector('.floor.ready', { timeout: 40000 });
  // Malabo: nagtatanong muna, walang sinisimulan
  await tell('gawa ka ng maganda para sa negosyo ko', { question: 'What do you sell?', options: ['Food', 'Clothes'] });
  await last.getByText('What do you sell?').waitFor(); assert.equal(await page.locator('#shelf li').count(), 0); assert.equal(await pick('Food').count(), 1); await page.screenshot({ path: `${out}/sachi-ask.png` });
  // Ang sagot ay may kasamang naunang usapan; ang mungkahi ay ipinapakita bago magsimula
  plan = { reply: 'You want a video that sells your food.', steps: [step('make_video', 'Food business', 'Make a video about your food')], suggestions: [step('make_video', 'Your best-selling dish', 'Show your best seller only', { why: 'One dish is easier to remember than a whole menu.' })] };
  await pick('Food').click(); await last.getByText('One dish is easier to remember').waitFor(); assert.match(seen[1], /What do you sell/); assert.equal(await pick('What').count(), 0, 'nawala na ang lumang mga pindutan'); await idle(); await page.screenshot({ path: `${out}/sachi-plan.png` });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ai-office-desk') || '{}').task || null), null, 'wala pang nagsisimula');
  // Hindi: walang ginagawa. Walang bagong tawag sa AI.
  await page.fill('#say', 'hindi muna'); await page.click('#send'); await last.getByText('nothing was started').waitFor(); assert.equal(seen.length, 2);
  // Isang malinaw na utos na walang bukas na video: malinaw ang sagot, hindi nagkukunwari
  await tell('palitan mo ang music tapos i-export mo', { reply: 'Two things, in order.', steps: [step('sound', 'calm', 'Change the music to calm'), step('export', '', 'Save the video')] });
  await last.getByText('1. Change the music to calm').waitFor(); await page.fill('#say', 'sige'); await page.click('#send'); await page.getByText('Not done yet: Save the video').waitFor(); assert.equal(seen.length, 3);
  // Mungkahi ang pinili: ang gawaing iyon ang sinisimulan
  await tell('video tungkol sa Mayon', { reply: 'A video about Mayon.', steps: [step('make_video', 'Mayon', 'Make a video about Mayon')], suggestions: [step('make_video', 'Cagsawa ruins', 'Tell the story of the Cagsawa ruins', { why: 'One place gives a clearer story.' })] });
  await pick(/Cagsawa/).click(); await page.locator('#log').getByText(/making a video about Cagsawa ruins/).waitFor(); assert.equal(seen.length, 4); assert.equal(await page.locator('#log .picks').count(), 0);
  // Usapan lang
  assert.deepEqual(errors, []); console.log('sachi OK');
} catch (e) { await page.screenshot({ path: `${out}/sachi-fail.png` }); console.error(errors, seen.length, await page.locator('#log').innerText()); throw e; } finally { await browser.close(); server.close(); }
