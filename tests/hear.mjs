// Kusang subtitles sa phone, walang account: isang beses lang ang download, tapos bawat video ay naisusulat sa background. Kunwari ang modelo.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname; const out = `${root}out`; await mkdir(out, { recursive: true });
const clip = (name, sound) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=180x320:r=10:d=6', '-f', 'lavfi', '-i', sound, '-c:v', 'libvpx', '-c:a', 'libopus', '-shortest', `${out}/${name}.webm`]);
clip('talk', 'sine=440:d=6'); clip('quiet', 'anullsrc=d=6'); clip('talk2', 'sine=520:d=6');
const fake = `self.onmessage = async ({ data }) => { if (data.load) { postMessage({ load: 0.5 }); const c = await caches.open('transformers-cache'); for (const f of ['a', 'b']) await c.put('https://huggingface.co/whisper-small/' + f + '.onnx', new Response('x')); postMessage({ load: 1 }); return; }
  postMessage({ part: 0.5 }); await new Promise((ok) => setTimeout(ok, 1500)); const n = data.samples.length / 16000; postMessage({ language: 'tl', words: ['Ganito', 'ko', 'nilinis', 'ang', 'sapatos', '[Music]'].map((w, i) => [w, i * 0.5, i * 0.5 + 0.4]).filter((w) => w[1] < n) }); };`;
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; if (p === 'vendor/hear.js') { r.setHeader('content-type', 'text/javascript'); r.end(fake); return; } try { const b = await readFile(`${root}docs/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { if (!localStorage.getItem('ai-office-settings')) localStorage.setItem('ai-office-settings', JSON.stringify({ snaps: false })); });
const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = []; page.on('pageerror', (e) => errors.push(e.message));  page.on('console', (m) => process.env.LOUD && console.log(m.text()));
await page.route(/^https:/, (r) => r.abort());
const send = async (name) => { if (!await page.isVisible('#gallery')) await page.click('.tabs [data-v=media]'); await page.setInputFiles('#own-video', `${out}/${name}.webm`); await page.locator('#gallery').getByRole('button', { name: 'Send', exact: true }).click(); };
const ask = page.locator('#panel'); const shut = () => page.evaluate(() => document.getElementById('panel').close()); const log = page.locator('#log');
try {
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForSelector('.floor.ready', { timeout: 40000 });
  await send('talk'); await ask.getByText('about 240 MB').waitFor({ timeout: 40000 }); await ask.getByRole('button', { name: 'Download' }).click();
  await ask.getByText('Can you send me a picture of the product?').waitFor(); await shut(); await log.getByText('The subtitles of “talk” are ready').waitFor({ state: 'attached' }); // tuloy si Bruno habang nakikinig si Bitong
  await page.click('.tabs [data-v=video]'); assert.equal(await page.locator('#subs').inputValue(), '1'); await page.evaluate(() => { const s = document.getElementById('seek'); s.value = 1.1; s.dispatchEvent(new Event('input')); }); await page.waitForTimeout(500);
  const yellow = await page.evaluate(() => { const c = document.getElementById('screen'); const d = c.getContext('2d').getImageData(0, c.height * 0.55, c.width, c.height * 0.4).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && Math.abs(d[i + 1] - 216) < 14 && Math.abs(d[i + 2] - 74) < 30) n++; return n; }); await page.locator('#screen').screenshot({ path: `${out}/hear-subs.png` }); assert.ok(yellow > 100, `dilaw ang salitang sinasabi: ${yellow}`);
  // Ang pangalawang video ay hindi na nagtatanong. Kapag nagbukas ng iba habang nakikinig, sa tamang video napupunta ang mga salita.
  await send('quiet'); await log.getByText('I heard no words in “quiet”').waitFor({ state: 'attached', timeout: 40000 }); assert.equal(await log.getByText('about 240 MB').count(), 1, 'isang beses lang nagtanong'); await shut();
  await send('talk2'); await page.locator('#subs-note').getByText('Listening… 50%').waitFor({ state: 'attached', timeout: 40000 }); await shut(); await page.click('.tabs [data-v=video]'); await page.locator('#shelf').getByRole('button', { name: /quiet/ }).first().click(); await log.getByText('The subtitles of “talk2” are ready').waitFor({ state: 'attached' });
  const db = await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('ai-office'); r.onsuccess = () => { const s = r.result.transaction(r.result.objectStoreNames[0]).objectStore(r.result.objectStoreNames[0]).getAll(); s.onsuccess = () => ok(s.result.filter((p) => p?.own).map((p) => [p.title, p.said?.length, p.heard])); }; })); assert.deepEqual(db.map((x) => x.join('|')).sort(), ['quiet|0|', 'talk2|5|Ganito ko nilinis ang sapatos', 'talk|5|Ganito ko nilinis ang sapatos']);
  assert.equal(await page.evaluate(() => localStorage.getItem('ai-office-hear')), null); assert.deepEqual(errors, []); console.log('hear OK');
} catch (e) { await page.screenshot({ path: `${out}/hear-fail.png` }); console.error(errors, await log.innerText()); throw e; } finally { await browser.close(); server.close(); }
