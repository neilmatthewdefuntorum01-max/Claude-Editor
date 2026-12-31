// Buong daloy sa phone-size na browser: boses -> team -> edit -> export. Naka-mock ang internet at ang speech.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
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

const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', glb: 'model/gltf-binary', webmanifest: 'application/manifest+json' };
const social = { youtube: 'none', facebook: 'expired', instagram: 'none', tiktok: 'none' };
let later = []; const posts = []; const keys = new Set();
const srv = createServer(async (q, r) => {
  if (q.url.startsWith('/api/')) {
    const send = (s, b) => { r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(b)); };
    if (!/^[0-9a-f]{64}$/.test(q.headers['x-office-key'])) return send(401, { error: 'x' }); keys.add(q.headers['x-office-key']);
    const [, , , app, act] = q.url.split('?')[0].split('/');
    if (app === 'later') { // naka-schedule na mga post, nasa server
      const parts = []; for await (const c of q) parts.push(c); const body = Buffer.concat(parts);
      if (q.method === 'GET') return send(200, later);
      if (q.method === 'DELETE') { later = later.filter((j) => j.id !== act); return send(200, { ok: true }); }
      if (act === 'file') return body.length > 1000 ? send(200, { id: 'job-1' }) : send(422, { error: 'x' });
      const d = JSON.parse(body); later = [{ id: act, at: d.at, name: d.name, done: false, posts: d.posts.map((p) => ({ app: p.app, state: 'waiting', note: '', privacy: p.privacy })) }]; return send(200, { ok: true });
    }
    if (act === 'pages') return send(200, [{ id: '1', name: 'Kainan ni Nena' }, { id: '2', name: 'Lakbay PH' }]);
    if (act === 'file' || act === 'post') {
      const parts = []; for await (const c of q) parts.push(c); const body = Buffer.concat(parts);
      if (act === 'file') { posts.push({ app, size: body.length, type: q.headers['content-type'], ok: createHash('md5').update(body).digest('hex') === q.url.split('md5=')[1] }); return send(200, { s3key: 'k' }); }
      posts.push({ app, ...JSON.parse(body) });
      return app === 'tiktok' && posts.filter((x) => x.app === 'tiktok').length < 3 ? send(422, { error: 'TikTok is busy.' }) : send(200, { ok: true, note: `Uploaded to ${app}.` });
    }
    if (q.method === 'POST') return send(200, { url: `https://login.test/${app}` });
    if (q.method === 'DELETE') social[app] = 'none';
    return send(200, social);
  }
  const p = q.url.split('?')[0].slice(1) || 'index.html';
  try { const b = await readFile(new URL(p, root)); r.writeHead(200, { 'content-type': mime[p.split('.').pop()] || 'text/plain' }); r.end(b); } catch { r.writeHead(404); r.end(); }
}).listen(0);
const base = `http://localhost:${srv.address().port}/`;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
const errors = [];
const glbs = []; // mga GLB na talagang kinuha
page.on('request', (r) => { const m = r.url().match(/[^/]+\.glb$/); if (m) glbs.push(m[0]); });
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/ERR_FAILED|fonts\.g|status of (400|401|429)|status of 422.*\/tiktok\/post$/.test(m.text() + m.location().url) && errors.push(m.text()));

const cors = { 'access-control-allow-origin': '*' };
const claudeCalls = [];
await ctx.route(/^https:\/\//, async (route) => {
  const u = new URL(route.request().url());
  const json = (b) => route.fulfill({ json: b, headers: cors });
  if (u.hostname === 'login.test') { social[u.pathname.slice(1)] = 'connected'; return route.fulfill({ status: 302, headers: { location: `${base}?connect=${u.pathname.slice(1)}` } }); }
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
    const text = JSON.stringify({ reply: 'Hello! What are we making?', question: '', options: [], steps: [], suggestions: [] });
    const ev = (type, d) => `event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`;
    return route.fulfill({ headers: h, contentType: 'text/event-stream', body: ev('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } }) + ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) + ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text } }) + ev('content_block_stop', { index: 0 }) + ev('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 9 } }) + ev('message_stop', {}) });
  }
  if (u.hostname === 'generativelanguage.googleapis.com') {
    const h = { ...cors, 'access-control-allow-headers': 'authorization,content-type' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: h });
    if ((await route.request().allHeaders()).authorization !== 'Bearer libre') return route.fulfill({ status: 400, headers: h, json: [{ error: { message: 'API key not valid.' } }] });
    if (u.pathname.endsWith('/models')) return json({ data: ['gemini-2.5-pro', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.8-flash-image'].map((id) => ({ id: `models/${id}` })) });
    const sys = route.request().postDataJSON().messages[0].content;
    const out = /the Bot Manager/.test(sys) ? { reply: 'Sige!', steps: [{ label: 'Make it', action: 'make_video', topic: 'Mayon', scene: 0 }] }
      : /Scriptwriter/.test(sys) ? { title: 'Mayon ni Gemini', scenes: [1, 2, 3].map((n) => ({ narration: `Pangungusap ${n} tungkol sa bulkan.`, caption: `Caption ${n}`, query: 'Mayon' })) }
        : /Storyboard an animated short/.test(sys) ? { shots: [1, 2, 3].map((n) => ({ set: n === 2 ? 'mars colony' : 'space', sky: 'night', cast: [{ who: 'fe', act: 'think', mood: 'happy' }], vehicle: 'none', effect: 'hearts', camera: 'arc', board: false })) }
        : { titles: ['T'], description: 'D', hashtags: ['#x'], tip: 'P' };
    return json({ choices: [{ finish_reason: 'stop', message: { content: '```json\n' + JSON.stringify(out) + '\n```' } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
  }
  return route.abort();
});
await page.addInitScript(() => {
  if (!localStorage.getItem('ai-office-settings')) localStorage.setItem('ai-office-settings', '{"askMe":false}'); // tuloy-tuloy; ang mga tanong ay nasa alerts.mjs
  window.phrases = ['Gawa ka ng video tungkol sa Bulkang Mayon'];
  class SR { start() { this.t = setTimeout(() => { const p = window.phrases.shift(); if (p) this.onresult({ results: [[{ transcript: p }]] }); this.onend(); }, 700); } stop() {} abort() { clearTimeout(this.t); this.onend(); } }
  window.webkitSpeechRecognition = window.SpeechRecognition = SR;
  window.spoken = [];
  speechSynthesis.speak = (u) => { window.spoken.push(u.text); setTimeout(() => u.onend?.(), 50); };
});
const shot = (n) => page.screenshot({ path: new URL(`${n}.png`, out).pathname });
const step = (s) => console.log('ok -', s);

await page.goto(base);
await page.waitForSelector('.walker');
assert.equal(await page.locator('.walker:not([hidden])').count(), 10);
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
await shot('1-opisina');
assert.doesNotMatch(await page.evaluate(() => document.documentElement.innerHTML), /\b(ang|ng|mga|hindi|walang)\b/i, 'English lang ang app');

await page.click('.chat');
await page.click('#mic');
await page.waitForSelector('#talk.listening');
await shot('2-usapan');
const quiet = () => page.waitForFunction(() => document.getElementById('busy').hidden && document.getElementById('talk').hidden); const answer = async (q, a) => { await page.locator('#log').getByText(q).last().waitFor({ timeout: 40000 }); await quiet(); await page.fill('#say', a); await page.click('#send'); };
await page.locator('#log').getByText('Do you already have a script').last().waitFor({ timeout: 30000 }); await quiet(); await page.evaluate(() => window.phrases.push('Wala pa')); await page.click('#mic');
await page.locator('#log').getByText('English, Tagalog or Taglish?').last().waitFor({ timeout: 30000 }); await page.waitForFunction(() => document.getElementById('busy').hidden && document.getElementById('talk').hidden); assert.ok((await page.evaluate(() => window.spoken)).some((s) => s.includes('Tagalog or Taglish'))); await page.evaluate(() => window.phrases.push('English')); await page.click('#mic'); // sinasagot din sa boses
await page.locator('#log').getByText('Do you need a GLB file').last().waitFor({ timeout: 40000 }); await quiet(); await page.evaluate(() => window.phrases.push('Wala na')); await page.click('#mic');
await page.waitForSelector('text=/“Bulkang Mayon” is done/', { timeout: 30000 });
await page.waitForFunction(() => document.getElementById('talk').hidden, null, { timeout: 8000 });
assert.ok((await page.evaluate(() => window.spoken)).some((s) => s.includes('is done')));
assert.equal(await page.evaluate(() => window.pwned), undefined);
await shot('3-tapos');
step('boses -> kumpletong video');

await page.click('[data-v=video]');
const n = await page.locator('.scene').count();
assert.ok(n >= 5, `scenes: ${n}`);
await page.waitForFunction((k) => [...document.querySelectorAll('.scene .pick img')].filter((x) => x.src.startsWith('data:image/jpeg') && x.src.length > 4000).length === k, n);
assert.equal(await page.inputValue('#format'), '2d');
await page.waitForTimeout(500);
await shot('4-video');

await page.reload();
await page.click('[data-v=video]');
assert.equal(await page.locator('.scene').first().isVisible(), false); await page.click('#shelf .shelf-title'); // pamagat lang ang nakikita sa library
await page.waitForSelector('.scene');
assert.equal(await page.locator('.scene').count(), n);
step('naka-save ang project pagka-reload');

// Storyboard: palitan ang lugar, 3D model at tauhan
const first = page.locator('.scene').first();
await first.locator('summary').click();
const before = await first.locator('.pick img').getAttribute('src');
await first.getByLabel('Place, scene 1').selectOption('beach');
await first.getByLabel('3D model, scene 1').selectOption('scooter');
await first.getByLabel('Character 2, scene 1').selectOption('lola');
await page.waitForFunction((b) => { const i = document.querySelector('.scene .pick img'); return i.src && i.src !== b; }, before);
assert.equal(await first.getByLabel('Feeling, scene 1').count(), 2);
await shot('4b-storyboard');
// Istilo: mapapalitan sa Look, at makikita agad sa video
const picture = () => page.evaluate(() => document.getElementById('screen').toDataURL('image/jpeg', 0.5));
const plain = await picture(); const chosen = await page.inputValue('#look'); assert.match(chosen, /^style:/);
await page.selectOption('#look', 'style:pixel-rpg'); await page.waitForFunction((old) => document.getElementById('screen').toDataURL('image/jpeg', 0.5) !== old, plain);
assert.ok(await page.evaluate(() => { const d = document.getElementById('screen').getContext('2d').getImageData(0, 300, 40, 4).data; for (let y = 0; y < 4; y++) for (let x = 0; x < 40; x++) for (let k = 0; k < 3; k++) if (d[(y * 40 + x) * 4 + k] !== d[((y >> 2) * 160 + (x >> 2) * 4) * 4 + k]) return false; return true; }), 'malalaking tuldok na 4x4');
await shot('4d-pixel');
await page.selectOption('#look', 'style:cartoon-3d-short'); await page.waitForTimeout(1500); await shot('4e-cartoon');
await page.selectOption('#look', chosen); await page.waitForTimeout(500);
// Walang GLB tab: kinukuha lang ang file kapag kailangan
await page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => r.name.endsWith('click.glb')));
assert.equal(await page.locator('#glb, #models').count(), 0);
assert.deepEqual([...new Set(glbs)].filter((g) => !['office.glb', 'race-track.glb'].includes(g)), ['click.glb']);
step('storyboard: ang kailangang GLB lang ang kinuha');

while (await page.locator('.scene').count() > 3) await page.locator('.scene').last().getByText('Delete').click();
for (let i = 0; i < 3; i++) { await page.locator('.scene input[type=number]').nth(await page.locator('.scene').nth(i).evaluate((s) => [...document.querySelectorAll('.scene input[type=number]')].indexOf(s.querySelector('input[type=number]')))).fill('2'); await page.keyboard.press('Tab'); await page.waitForTimeout(150); }
await page.locator('.scene').first().getByText('Record voice').click();
await page.waitForTimeout(1300);
await page.getByText('Finish', { exact: true }).click();
await page.waitForSelector('text=Voice: redo');
assert.notEqual(await page.inputValue('#music-pick'), '', 'may musika si Bitong'); assert.equal(await page.inputValue('#sfx'), '1');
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
assert.ok(Number(v.nb_read_packets) / Number(v.duration) > 5, `frames: ${v.nb_read_packets} sa ${v.duration}s`); // software 3D dito, kaya mabagal; mas maikli ang video dahil walang patay na oras
const vol = execFileSync('sh', ['-c', `ffmpeg -i "${file}" -af volumedetect -f null - 2>&1`]).toString();
assert.ok(Number(vol.match(/max_volume: (-?[\d.]+)/)[1]) > -40, 'may naririnig');
execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', '2.8', '-i', file, '-frames:v', '1', new URL('5-export-frame.png', out).pathname]);
step(`export: ${dl.suggestedFilename()} ${v.codec_name} ${v.nb_read_packets} frames`);

// Bitong at Casper: sariling musika sa totoong export, at subtitles
await page.click('#music-off'); await page.selectOption('#music-pick', 'epic'); await page.waitForFunction(() => document.getElementById('music-pick').value === 'epic' && document.getElementById('music-off').hidden);
{ const [d] = await Promise.all([page.waitForEvent('download'), page.click('#srt')]); assert.match(d.suggestedFilename(), /\.srt$/); assert.match(await readFile(await d.path(), 'utf8'), /^1\n00:00:00,000 --> /); }
await page.click('#export'); await page.waitForFunction(() => document.getElementById('save-file')?.isConnected && document.getElementById('busy').hidden, null, { timeout: 60000 });
{ const [d] = await Promise.all([page.waitForEvent('download'), page.click('#save-file')]); const f = new URL(`own-${d.suggestedFilename()}`, out).pathname; await d.saveAs(f); const loud = execFileSync('sh', ['-c', `ffmpeg -i "${f}" -af "lowpass=f=300,volumedetect" -f null - 2>&1`]).toString(); assert.ok(Number(loud.match(/max_volume: (-?[\d.]+)/)[1]) > -32, `naririnig ang bass ng musika: ${loud.match(/max_volume.*/)[0]}`); }
step('sariling musika, sound effects at subtitles');

await page.click('[data-v=publish]');
await page.waitForSelector('#pack >> text=Credits');
assert.match(await page.textContent('#report'), /Fluppy's report[\s\S]*words a minute[\s\S]*Views and likes are not connected/);
assert.match(await page.textContent('#pack'), /Sketchfab|Wikimedia/);
// Walang studio card sa interface; sa utos lang lumalabas ang file para sa buong render
assert.doesNotMatch(await page.textContent('body'), /Lemo|Copy for/);
const studio = async (say) => { await page.click('[data-v=office]'); if (!await page.isVisible('#say')) await page.click('.chat'); await page.fill('#say', say); const [d] = await Promise.all([page.waitForEvent('download'), page.press('#say', 'Enter')]); await page.waitForSelector('text=full studio render'); return readFile(await d.path(), 'utf8'); };
assert.match(await studio('Pinoy animated shorts version'), /pinoy-animated-shorts[\s\S]+Storyboard: Beach[\s\S]+delivery scooter/);
await writeFile(new URL('project.json', out), (await studio('Blender version')).match(/```json\n([\s\S]+)\n```/)[1]);
await page.click('[data-v=publish]');
step('studio file sa utos lang');
await page.evaluate(() => document.querySelector('.view:not([hidden])').scrollTo(0, 0));
await shot('6-publish');
await page.click('[data-v=media]'); await page.locator('#gallery').getByRole('button', { name: 'Search online' }).click();
await page.fill('#media-q', 'Mayon'); await page.keyboard.press('Enter');
await page.waitForSelector('.grid .pick img');
await page.waitForTimeout(400);
await shot('7-media');
await page.locator('.grid .pick').first().click();
await page.waitForFunction(() => document.querySelectorAll('.scene').length === 4);
step('media search at dagdag ng scene');
await page.selectOption('#format', 'footage');
await page.waitForFunction(() => !document.querySelector('.board'));
await page.waitForTimeout(400);
await shot('7b-footage');
await page.selectOption('#format', '2d');
await page.waitForSelector('.board');

await page.click('[data-v=office]');
const setKey = async (k) => { await page.click('#open-settings'); await page.fill('#set-key', k); await page.click('#settings .btn.wide'); };
await setKey('sk-test');
await page.fill('#say', 'kumusta'); await page.click('#send');
await page.waitForSelector('text=What are we making');
const c = claudeCalls.at(-1);
assert.equal(c.key, 'sk-test'); assert.equal(c.body.model, 'claude-opus-5-6'); assert.equal(c.body.fallbacks, 'default'); assert.equal(c.body.output_config.format.type, 'json_schema');
await setKey('bad');
await page.fill('#say', 'kumusta'); await page.click('#send');
await page.waitForSelector('text=The Claude API key is wrong or expired >> visible=true');
const logged = await page.evaluate(() => localStorage.getItem('ai-office-log'));
assert.ok(!/sk-test|Mayon|kumusta/i.test(logged), 'walang key o topic sa log');
assert.deepEqual(JSON.parse(logged).filter((e) => e.service === 'claude').map((e) => e.status), [200, 401]);
step('Claude: tamang request, malinaw na error');

// Libreng provider: subukan ang key, tapos buong video gamit ito
await page.click('#open-settings');
await page.selectOption('#set-ai', 'gemini');
await page.fill('#set-key', 'mali'); await page.click('#key-test');
await page.waitForSelector('text=The Google Gemini API key is wrong or expired >> visible=true');
await page.fill('#set-key', 'libre'); await page.click('#key-test');
await page.waitForSelector('text=The key works');
assert.equal(await page.inputValue('#set-model'), 'gemini-3.8-flash');
await shot('8-settings');
await page.selectOption('#set-ai', 'claude');
assert.equal(await page.inputValue('#set-key'), 'bad', 'hiwalay ang key ng bawat provider');
await page.selectOption('#set-ai', 'gemini');
assert.equal(await page.inputValue('#set-key'), 'libre');
await page.click('#settings .btn.wide');
await page.fill('#say', 'video ng Mayon please'); await page.click('#send');
await page.waitForFunction(() => JSON.parse(localStorage.getItem('ai-office-pending')).list.some((a) => a.type === 'source')); await answer('Do you already have a script', 'wala pa');
await page.waitForFunction(() => JSON.parse(localStorage.getItem('ai-office-pending')).list.some((a) => a.type === 'language'));
await page.locator('#log').getByText('English, Tagalog or Taglish?').last().waitFor({ timeout: 30000 }); await page.waitForFunction(() => document.getElementById('busy').hidden && document.getElementById('talk').hidden); await page.fill('#say', 'Tagalog'); await page.click('#send');
await page.waitForFunction(() => JSON.parse(localStorage.getItem('ai-office-pending')).list.some((a) => a.type === 'model')); await answer('Do you need a GLB file', 'wala na');
await page.waitForSelector('text=/“Mayon ni Gemini” is done/', { timeout: 40000 });
assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.scene .pick span')].map((x) => x.textContent === 'The Moon')), [true, false, true], 'sinunod ang AI; ang maling lugar ay pinalitan');
step('libreng provider: key test at buong video');

// Social accounts sa desk ni Oreo
await page.click('.tabs [data-v=publish]');
await page.waitForSelector('#accounts li');
assert.deepEqual(await page.locator('#accounts button').allTextContents(), ['Connect TikTok', 'Connect Facebook', 'Connect YouTube', 'Connect Instagram']); assert.equal(keys.size, 0, 'walang tawag sa server hangga\'t hindi pinipindot');
await shot('9-connect');
await page.click('[aria-label="Connect YouTube"]');
await page.waitForSelector('text=YouTube is connected.');
assert.equal(new URL(page.url()).search, '');
await shot('10-connected');
await page.click('.tabs [data-v=connect]'); await shot('10b-claude'); await page.click('.tabs [data-v=publish]');
// Pag-post: export muna, saka pipili ng account; ang pumalya lang ang puwedeng ulitin
Object.assign(social, { facebook: 'connected', tiktok: 'connected' });
await page.click('.tabs [data-v=office]');
// Sinehan: ang sariling video ang palabas, may tunog, at tumitigil pag-alis sa Office
await page.click('.send'); await page.click('[data-place=film]'); await page.waitForSelector('#toast:has-text("Now showing")'); await page.waitForSelector('#v-video.playing', { state: 'attached' });
await page.click('.tabs [data-v=publish]'); await page.waitForSelector('#v-video:not(.playing)', { state: 'attached' });
await page.waitForSelector('#post-export');
await page.click('#post-export');
await page.waitForSelector('#post-form:visible', { timeout: 60000 });
for (const id of ['youtube', 'facebook', 'tiktok']) await page.check(`#post-to [value=${id}]`);
await page.waitForSelector('#post-page option:nth-child(2)', { state: 'attached' });
await page.selectOption('#post-page', '2');
await page.fill('#post-title', 'Binago kong pamagat');
await page.locator('#post').scrollIntoViewIfNeeded(); await shot('11-post');
let asked = ''; page.once('dialog', (d) => { asked = d.message(); d.accept(); });
await page.click('#post-go');
await page.waitForSelector('#post-result li:nth-child(3)');
for (const w of [/^[^]*Binago kong pamagat/, /YouTube \(private\)/, /Lakbay PH/, /inbox/]) assert.match(asked, w);
assert.deepEqual(posts.map((x) => x.app), ['tiktok', 'tiktok', 'facebook', 'facebook', 'youtube', 'youtube']);
assert.ok(posts[0].ok && posts[0].size > 1000 && /^video\/(mp4|webm)$/.test(posts[0].type));
assert.equal(posts[5].title, 'Binago kong pamagat'); assert.equal(posts[5].privacy, 'private'); assert.equal(posts[3].page, '2');
assert.deepEqual(await page.locator('#post-to input:disabled').evaluateAll((x) => x.map((i) => i.value).sort()), ['facebook', 'youtube']);
await page.locator('#post-result').scrollIntoViewIfNeeded(); await shot('12-posted');
page.once('dialog', (d) => d.accept());
await page.check('#post-to [value=tiktok]'); await page.click('#post-go');
await page.waitForSelector('text=Uploaded to tiktok');
assert.equal(posts.filter((x) => x.app === 'youtube').length, 2, 'walang dobleng post');
// Naka-schedule: nasa server ang post, at sinasabi ng app ang totoong nangyari pagbukas ulit.
await page.click('.tabs [data-v=video]'); await page.locator('.scene textarea').first().fill('Bagong linya para sa schedule.'); await page.locator('.scene textarea').first().blur(); await page.click('.tabs [data-v=publish]');
await page.click('#post-export'); await page.waitForSelector('#post-form:visible', { timeout: 60000 }); await page.check('#post-to [value=youtube]'); await page.fill('#post-title', 'Para bukas');
const local = (ms) => { const d = new Date(Date.now() + ms); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
await page.fill('#post-at', local(-36e5)); assert.equal(await page.textContent('#post-go'), 'Schedule'); await page.click('#post-go'); await page.waitForTimeout(200); assert.equal(later.length, 0, 'hindi pwede ang nakaraan');
const sentSoFar = posts.length; page.once('dialog', (d) => d.accept()); await page.fill('#post-at', local(864e5)); await page.click('#post-go'); await page.locator('#later-list').getByText('YouTube: waiting').waitFor(); assert.equal(posts.length, sentSoFar, 'walang na-post ngayon');
assert.equal(later[0].name, 'Para bukas'); assert.ok(Math.abs(later[0].at - Date.now() - 864e5) < 12e4); await page.locator('#post-to [value=youtube]:disabled').waitFor(); await page.locator('#later').scrollIntoViewIfNeeded(); await shot('12-later');
later[0] = { ...later[0], done: true, posts: [{ app: 'youtube', state: 'failed', note: 'YouTube said no.' }] }; await page.reload(); await page.waitForSelector('.floor.ready', { timeout: 40000 }); await page.waitForFunction(() => JSON.parse(localStorage['ai-office-settings']).laters.length === 0, null, { timeout: 15000 });
assert.ok(await page.evaluate(() => JSON.stringify(localStorage).includes('YouTube said no.') || document.body.textContent.includes('YouTube said no.')), 'sinasabi ang problema');
step('post: export, pumili ng account, ulitin lang ang pumalya');
await page.click('.tabs [data-v=publish]');
page.once('dialog', (d) => d.accept());
await page.click('[aria-label="Disconnect YouTube"]');
await page.waitForSelector('[aria-label="Connect YouTube"]');
assert.equal(keys.size, 1, 'iisang key bawat phone'); assert.ok(!(await page.evaluate(() => localStorage.getItem('ai-office-log'))).includes([...keys][0]));
assert.equal(await page.locator('#v-connect #accounts, #v-publish input[type=password]').count(), 0);
await page.click('.tabs [data-v=connect]');
assert.equal(await page.locator('#brain-in').isVisible() && await page.locator('#voice-in').isVisible(), true); assert.equal(await page.locator('.away a[href*="claude.ai"], #v-connect a').count(), 0, 'walang nagbubukas ng Claude');
step('publish desk: walang login, ikonekta, bumalik, alisin');

assert.deepEqual(errors, []);
await browser.close(); srv.close();
console.log('Pasado lahat.');
