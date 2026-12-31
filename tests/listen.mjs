// Pakikinig sa sariling video: tamang tunog lang ang ipinapadala, napupunta sa caption ang narinig, at may bayad lang kapag pinindot.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname; const out = `${root}out`; await mkdir(out, { recursive: true });
const clip = (name, sound) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=180x320:r=10:d=6', '-f', 'lavfi', '-i', sound, '-c:v', 'libvpx', '-c:a', 'libopus', '-shortest', `${out}/${name}.webm`]);
clip('talk', 'sine=440:d=6'); clip('quiet', 'anullsrc=d=6');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; try { const b = await readFile(`${root}docs/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { if (!localStorage.getItem('ai-office-settings')) localStorage.setItem('ai-office-settings', JSON.stringify({ ai: 'openrouter', freeKeys: { openrouter: 'sk-or-test' }, chart: true, snaps: false })); });
const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = []; page.on('pageerror', (e) => errors.push(e.message));  page.on('console', (m) => process.env.LOUD && console.log(m.text())); const heard = []; const eyes = []; const fixes = []; const chats = []; let down = false;
await page.route(/^https:/, async (r) => {
  const url = r.request().url(); const json = (d, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type' }, body: JSON.stringify(d) });
  if (url.includes('output_modalities=transcription')) return json({ data: [{ id: 'x/paid' }, { id: 'x/ear:free' }] });
  if (url.endsWith('/audio/transcriptions')) { const b = r.request().postDataJSON(); heard.push(b); return down ? json({ error: { message: 'busy' } }, 500) : json({ text: b.model === 'x/ear:free' ? 'Ganito ko nilinis ang puting sapatos ko sa limang minuto' : 'Ganito ko nilinis ang rubber shoes ko sa bahay' }); }
  if (url.endsWith('/models')) return json({ data: [{ id: 'x/text:free', architecture: { input_modalities: ['text'] } }, { id: 'google/gemma-eyes:free', architecture: { input_modalities: ['image', 'text'] } }] });
  if (url.endsWith('/chat/completions') && r.request().postData().includes('image_url')) { eyes.push(r.request().postDataJSON()); return json({ choices: [{ message: { content: JSON.stringify({ name: 'Kiwi Shoe Cleaner', price: '₱149', points: ['No water needed', 'For white shoes'] }) } }] }); }
  if (url.endsWith('/chat/completions') && r.request().postData().includes('misheard some words')) { fixes.push(1); return json({ choices: [{ message: { content: JSON.stringify({ text: fixes.length > 1 ? 'Iba na ito' : 'Ganito ko nilinis ang puting sapatos ko sa limang minuto!' }) } }] }); }
  if (url.endsWith('/chat/completions')) { chats.push(JSON.stringify(r.request().postDataJSON().messages)); return json({ choices: [{ message: { content: JSON.stringify({ titles: ['Malinis agad', 'B', 'C'], description: 'Paano mo nililinis ang sapatos mo?', hashtags: ['#Sapatos'], tip: 'Reply fast.', when: 'Friday' }) } }] }); }
  return r.abort();
});
const send = async (name) => { if (!await page.isVisible('#gallery')) await page.click('.tabs [data-v=media]'); await page.setInputFiles('#own-video', `${out}/${name}.webm`); await page.locator('#gallery').getByRole('button', { name: 'Send', exact: true }).click(); };
const idle = () => page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 60000 }); const box = page.getByLabel('What your video says');
try {
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForSelector('.floor.ready', { timeout: 40000 });
  await send('talk'); const ask = page.locator('#panel'); await ask.getByText('Can you send me a picture of the product?').waitFor({ timeout: 40000 }); assert.equal(chats.length, 0, 'isang caption lang, pagkatapos malaman ang produkto');
  // Binabasa ni Bruno ang litrato gamit ang modelong nakakakita; ang user ang nagtatama
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0x00a0ff:s=3000x2000', '-frames:v', '1', `${out}/item.png`]); await page.setInputFiles('#own-photo', `${out}/item.png`); await ask.getByText('I read this from your picture').waitFor(); await page.screenshot({ path: `${out}/gal-read.png` });
  assert.equal(eyes.length, 1); assert.equal(eyes[0].model, 'google/gemma-eyes:free'); assert.match(eyes[0].messages[1].content[0].image_url.url, /^data:image\/jpeg;base64,/); assert.equal(await ask.getByLabel('Product name').inputValue(), 'Kiwi Shoe Cleaner'); assert.equal(await ask.getByLabel('Price (optional)').inputValue(), '₱149'); assert.equal(await ask.getByLabel(/Shopee link|TikTok product/).count(), 0);
  await ask.getByLabel('Price (optional)').fill('₱129'); await ask.getByRole('button', { name: 'Add it to the video' }).click(); await page.locator('#v-publish:not([hidden]) #pack textarea').waitFor({ timeout: 40000 }); await idle();
  assert.equal(heard.length, 1); assert.equal(heard[0].model, 'x/ear:free', 'libre muna'); const wav = Buffer.from(heard[0].input_audio.data, 'base64');
  assert.equal(wav.toString('latin1', 0, 4), 'RIFF'); assert.equal(wav.readUInt32LE(24), 16000); assert.ok(Math.abs((wav.length - 44) / 32000 - 6) < 0.3, 'buong tunog');
  assert.equal(fixes.length, 1, 'isang pagtatama'); assert.match(await box.inputValue(), /limang minuto!/); assert.match(await box.inputValue(), /puting sapatos/); assert.match(chats.at(-1), /puting sapatos/); await page.getByText('Paano mo nililinis').first().waitFor(); await box.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/listen.png` });
  // Itinama ng user, at ang naitama ang ginagamit sa bagong caption
  await box.fill('Ganito ko nilinis ang asul na sapatos ko'); await box.press('Tab'); await page.getByRole('button', { name: 'Make a new one' }).click(); await page.waitForTimeout(300); await idle(); assert.match(chats.at(-1), /asul na sapatos/);
  await page.getByRole('button', { name: /Listen again with Whisper \(under/ }).click(); await page.waitForFunction(() => /rubber shoes/.test(document.querySelector('#pack textarea')?.value)); await idle(); assert.equal(heard[1].model, 'openai/whisper-large-v3-turbo');
  // Pumalya ang pangalawang pakikinig: hindi nawawala ang naunang narinig
  down = true; await page.getByRole('button', { name: /Listen again/ }).click(); await page.waitForTimeout(500); await idle(); assert.match(await box.inputValue(), /rubber shoes/);
  assert.match(chats[0], /Kiwi Shoe Cleaner, ₱129, No water needed/);
  await page.evaluate(() => document.getElementById('panel').close()); await page.click('[data-v=office]'); await page.locator('.card-bot[data-bot=bitong] .live').getByText('9 words heard').waitFor();
  // Walang tunog: walang ipinapadala, at si Tofu ang nagtatanong
  down = false; const n = heard.length; await page.evaluate(() => document.getElementById('panel').close()); await send('quiet'); await page.waitForFunction(() => document.querySelectorAll('#shelf li').length === 2); await idle();
  await ask.getByRole('button', { name: 'No product' }).click(); await ask.getByText('What is this video about?').waitFor(); await page.evaluate(() => document.getElementById('panel').close());
  await page.click('[data-v=office]'); await page.locator('.card-bot[data-bot=tofu] .asks').getByText('What is this video about?').waitFor(); assert.equal(heard.length, n); assert.match(await page.locator('#log').textContent(), /I heard no words/);
  assert.deepEqual(errors, []); console.log('listen OK');
} catch (e) { await page.screenshot({ path: `${out}/listen-fail.png` }); console.error(errors, heard.length, chats.length, await page.locator('#log').innerText()); throw e; } finally { await browser.close(); server.close(); }
