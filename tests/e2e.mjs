// Buong daloy sa phone-size na browser: boses -> team -> edit -> export. Naka-mock ang internet at ang speech.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = new URL('../docs/', import.meta.url);
const out = new URL('../out/', import.meta.url);
await mkdir(out, { recursive: true });
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=480x854:d=3', '-c:v', 'libvpx', '-b:v', '1M', new URL('clip.webm', out).pathname]);
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'gradients=s=900x1200:d=1:c0=0x146b6b:c1=0xffb01f', '-frames:v', '1', new URL('pic.png', out).pathname]);
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=440:d=2', new URL('tone.wav', out).pathname]);
const clip = await readFile(new URL('clip.webm', out));
const pic = await readFile(new URL('pic.png', out));

const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
const srv = createServer(async (q, r) => {
  const p = q.url === '/' ? 'index.html' : q.url.slice(1).split('?')[0];
  try { const b = await readFile(new URL(p, root)); r.writeHead(200, { 'content-type': mime[p.split('.').pop()] || 'text/plain' }); r.end(b); } catch { r.writeHead(404); r.end(); }
}).listen(0);
const base = `http://localhost:${srv.address().port}/`;

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/ERR_FAILED|fonts\.g|status of (401|429)/.test(m.text() + m.location().url) && errors.push(m.text()));

const cors = { 'access-control-allow-origin': '*' };
const claudeCalls = [];
await ctx.route(/^https:\/\//, async (route) => {
  const u = new URL(route.request().url());
  const json = (b) => route.fulfill({ json: b, headers: cors });
  if (u.searchParams.get('generator') === 'images') return json({});
  if (u.hostname.endsWith('wikipedia.org')) return json({ query: { pages: [{ title: 'Bulkang Mayon', fullurl: 'https://tl.wikipedia.org/wiki/Mayon', langlinks: [{ title: 'Mayon' }], extract: 'Ang Bulkang Mayon ay isang aktibong bulkan sa lalawigan ng Albay. '.repeat(1) + 'Kilala ito sa halos perpektong hugis kono nito. Unang naitala ang pagputok nito noong taong 1616. ' + 'Ang pinakamapinsalang pagputok ay naganap noong Pebrero 1814 sa Cagsawa. ' + 'x'.repeat(400) }] } });
  if (u.hostname === 'commons.wikimedia.org') {
    const video = u.searchParams.get('prop') === 'videoinfo';
    const info = { url: 'https://upload.wikimedia.org/f', thumburl: 'https://upload.wikimedia.org/t.png', mime: 'image/png', width: 1200, height: 1600, descriptionurl: 'https://commons.wikimedia.org/wiki/x', extmetadata: { Artist: { value: '<a href="#">Juan</a><img src=x onerror=window.pwned=1>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } }, duration: 3, derivatives: [{ src: 'https://upload.wikimedia.org/c.webm', type: 'video/webm; codecs="vp8"', width: 480, height: 854 }] };
    return json({ query: { pages: [1, 2, 3, 4].map((n) => ({ pageid: (video ? 10 : 20) + n, index: n, title: `File:Mayon ${video ? "clip" : "larawan"} ${n}.png`, [video ? 'videoinfo' : 'imageinfo']: [info] })) } });
  }
  if (u.hostname === 'api.openverse.org' && u.pathname === '/v1/images/') return route.fulfill({ status: 429, headers: cors, body: '{}' });
  if (u.pathname === '/c.webm') return route.fulfill({ body: clip, contentType: 'video/webm', headers: cors });
  if (u.pathname === '/t.png') return route.fulfill({ body: pic, contentType: 'image/png', headers: cors });
  if (u.hostname === 'api.anthropic.com') {
    const h = { ...cors, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: h });
    const body = route.request().postDataJSON();
    claudeCalls.push({ body, key: (await route.request().allHeaders()).authorization?.replace('Bearer ', '') });
    if (claudeCalls.at(-1).key === 'bad') return route.fulfill({ status: 401, headers: h, json: { type: 'error', error: { type: 'authentication_error', message: 'x' } } });
    const text = JSON.stringify({ reply: 'Kumusta! Ano ang gagawin natin?', action: 'chat', topic: '', scene: 0 });
    const ev = (type, d) => `event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`;
    return route.fulfill({ headers: h, contentType: 'text/event-stream', body: ev('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } }) + ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) + ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text } }) + ev('content_block_stop', { index: 0 }) + ev('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 9 } }) + ev('message_stop', {}) });
  }
  return route.abort();
});
await page.addInitScript(() => {
  window.phrases = ['Gawa ka ng video tungkol sa Bulkang Mayon'];
  class SR { start() { this.t = setTimeout(() => { const p = window.phrases.shift(); if (p) this.onresult({ results: [[{ transcript: p }]] }); this.onend(); }, 700); } stop() {} abort() { clearTimeout(this.t); this.onend(); } }
  window.webkitSpeechRecognition = window.SpeechRecognition = SR;
  window.spoken = [];
  speechSynthesis.speak = (u) => { window.spoken.push(u.text); setTimeout(() => u.onend?.(), 50); };
});
const shot = (n) => page.screenshot({ path: new URL(`${n}.png`, out).pathname });
const step = (s) => console.log('ok -', s);

await page.goto(base);
await page.waitForSelector('.desk svg');
assert.equal(await page.locator('.desk').count(), 5);
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
await shot('1-opisina');

await page.click('#mic');
await page.waitForSelector('#talk.listening');
await shot('2-usapan');
await page.waitForSelector('text=/Tapos na ang “Bulkang Mayon”/', { timeout: 30000 });
await page.waitForFunction(() => document.getElementById('talk').hidden, null, { timeout: 8000 });
assert.ok((await page.evaluate(() => window.spoken)).some((s) => s.includes('Tapos na')));
assert.equal(await page.evaluate(() => window.pwned), undefined);
await shot('3-tapos');
step('boses -> kumpletong video');

await page.click('[data-v=video]');
const n = await page.locator('.scene').count();
assert.ok(n >= 5, `scenes: ${n}`);
assert.equal(await page.locator('.scene .pick img').count(), n);
await page.waitForTimeout(500);
await shot('4-video');

await page.reload();
await page.click('[data-v=video]');
await page.waitForSelector('.scene');
assert.equal(await page.locator('.scene').count(), n);
step('naka-save ang project pagka-reload');

while (await page.locator('.scene').count() > 3) await page.locator('.scene').last().getByText('Burahin').click();
for (let i = 0; i < 3; i++) { await page.locator('.scene input[type=number]').nth(await page.locator('.scene').nth(i).evaluate((s) => [...document.querySelectorAll('.scene input[type=number]')].indexOf(s.querySelector('input[type=number]')))).fill('2'); await page.keyboard.press('Tab'); await page.waitForTimeout(150); }
await page.locator('.scene').first().getByText('I-record ang boses').click();
await page.waitForTimeout(1300);
await page.getByText('Tapos na', { exact: true }).click();
await page.waitForSelector('text=Boses: ulitin');
await page.setInputFiles('#music', new URL('tone.wav', out).pathname);
await page.waitForSelector('#music-off:not([hidden])');
step('edit, record ng boses at music');

await page.click('#play');
await page.waitForFunction(() => Number(document.getElementById('seek').value) > 0.5);
await page.click('#play', { force: true });
await page.click('#export');
await page.waitForSelector('#save-file', { timeout: 60000 });
await page.evaluate(() => { navigator.canShare = undefined; });
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#save-file')]);
const file = new URL(dl.suggestedFilename(), out).pathname;
await dl.saveAs(file);
const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-show_streams', '-of', 'json', file]));
const v = probe.streams.find((s) => s.codec_type === 'video');
assert.deepEqual([v.width, v.height], [720, 1280]);
assert.ok(probe.streams.some((s) => s.codec_type === 'audio'), 'may audio');
assert.ok(Number(v.nb_read_packets) > 40, `frames: ${v.nb_read_packets}`);
const vol = execFileSync('sh', ['-c', `ffmpeg -i "${file}" -af volumedetect -f null - 2>&1`]).toString();
assert.ok(Number(vol.match(/max_volume: (-?[\d.]+)/)[1]) > -40, 'may naririnig');
execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', '2.8', '-i', file, '-frames:v', '1', new URL('5-export-frame.png', out).pathname]);
step(`export: ${dl.suggestedFilename()} ${v.codec_name} ${v.nb_read_packets} frames`);

await page.click('[data-v=publish]');
await page.waitForSelector('text=Credits');
await page.click('#copy-blender');
await writeFile(new URL('project.json', out), (await page.evaluate(() => navigator.clipboard.readText())).match(/```json\n([\s\S]+)\n```/)[1]);
await page.evaluate(() => document.querySelector('.view:not([hidden])').scrollTo(0, 0));
await shot('6-publish');
await page.click('[data-v=media]');
await page.fill('#media-q', 'Mayon'); await page.keyboard.press('Enter');
await page.waitForSelector('.grid .pick img');
await page.waitForTimeout(400);
await shot('7-media');
await page.locator('.grid .pick').first().click();
await page.waitForFunction(() => document.querySelectorAll('.scene').length === 4);
step('media search at dagdag ng scene');

await page.click('[data-v=office]');
const setKey = async (k) => { await page.click('#open-settings'); await page.fill('#set-claude', k); await page.click('#settings button'); };
await setKey('sk-test');
await page.fill('#say', 'kumusta'); await page.click('#send');
await page.waitForSelector('text=Ano ang gagawin natin');
const c = claudeCalls.at(-1);
assert.equal(c.key, 'sk-test'); assert.equal(c.body.model, 'claude-opus-5-6'); assert.equal(c.body.fallbacks, 'default'); assert.equal(c.body.output_config.format.type, 'json_schema');
await setKey('bad');
await page.fill('#say', 'kumusta'); await page.click('#send');
await page.waitForSelector('text=Mali o expired ang Claude API key');
step('Claude: tamang request, malinaw na error');

assert.deepEqual(errors, []);
await browser.close(); srv.close();
console.log('Pasado lahat.');
