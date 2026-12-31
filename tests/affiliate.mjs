// Affiliate Mode mula simula hanggang post: switch, sariling video, motion graphics, tanong ni Tofu, sina Mijo at Bob, berdeng button, mga Page at library.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname; const out = `${root}out`; await mkdir(out, { recursive: true });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=360x640:r=15:d=14', '-f', 'lavfi', '-i', 'sine=440:d=14', '-c:v', 'libvpx', '-b:v', '400k', '-c:a', 'libopus', '-shortest', `${out}/my-mug_review.webm`]);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' }; const posts = []; let later = [];
const server = createServer(async (q, r) => {
  const p = q.url.slice(1).split('?')[0] || 'index.html'; const json = (d) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(d)); };
  if (p.startsWith('api/accounts')) { let body = ''; for await (const c of q) if (!p.endsWith('/file')) body += c; if (p.startsWith('api/accounts/later')) { if (q.method === 'GET') return json(later); if (q.method === 'DELETE') { later = []; return json({ ok: true }); } if (p.endsWith('/file')) return json({ id: 'job' }); const d = JSON.parse(body); later = [{ id: 'job', at: d.at, name: d.name, done: false, posts: d.posts.map((x) => ({ app: x.app, state: 'waiting', note: '' })) }]; return json({ ok: true }); } if (p === 'api/accounts') return json({ tiktok: 'connected', facebook: 'connected' }); if (p.endsWith('/pages')) return json([{ id: '1', name: 'First Page' }, { id: '2', name: 'Second Page' }]); if (p.endsWith('/file')) return json({ s3key: 'k' }); posts.push([p.split('/')[2], JSON.parse(body)]); return json({ note: 'ok' }); }
  try { const b = await readFile(`${root}docs/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { if (!localStorage.getItem('ai-office-settings')) localStorage.setItem('ai-office-settings', JSON.stringify({ officeKey: 'a'.repeat(64), chart: true, snaps: false })); });
const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => d.accept());
await page.route(/^https:/, (r) => r.abort());
const tap = (name) => page.locator('#panel').getByRole('button', { name, exact: true }).first().click(); const field = (name) => page.locator('#panel').getByLabel(name);
const bots = () => page.locator('.card-bot').count(); const face = (id) => page.locator(`.card-bot[data-bot=${id}] .head`);
const idle = () => page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 60000 });
/** Ang larawan ng video ngayon, at kung gaano karami sa kulay na iyon. */
const seen = (t, rgb) => page.evaluate(async ([t, rgb]) => { const s = document.getElementById('seek'); s.value = t; s.dispatchEvent(new Event('input')); await new Promise((ok) => setTimeout(ok, 400)); const c = document.getElementById('screen'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (Math.abs(d[i] - rgb[0]) + Math.abs(d[i + 1] - rgb[1]) + Math.abs(d[i + 2] - rgb[2]) < 12) n++; return n / (d.length / 16); }, [t, rgb]);
try {
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForSelector('.floor.ready', { timeout: 40000 });
  // Ang switch: off, wala sina Mijo at Bob; on, bumabalik; tandaan pagka-restart
  assert.equal(await bots(), 10); assert.equal(await page.locator('.walker[data-agent=mijo]').getAttribute('hidden'), '');
  await page.getByRole('switch', { name: /Affiliate Mode/ }).click(); assert.equal(await bots(), 12); await page.getByText('12 Active Bots').waitFor(); await page.screenshot({ path: `${out}/aff-chart.png` });
  await page.getByRole('switch').click(); assert.equal(await bots(), 10); await page.getByRole('switch').click(); assert.equal(await bots(), 12);
  await page.reload(); await page.waitForSelector('.floor.ready', { timeout: 40000 }); assert.equal(await bots(), 12, 'naka-save ang switch');
  // Sariling video: may motion graphics agad, at nagtatanong si Tofu
  await page.setInputFiles('#own-video', `${out}/my-mug_review.webm`); await page.locator('#v-video:not([hidden]) #video-main:not([hidden])').waitFor(); await idle();
  assert.equal(await page.inputValue('#title'), 'my mug review'); assert.equal(await page.inputValue('#ratio'), '9:16'); assert.equal(await page.inputValue('#motion'), '1');
  assert.ok(await seen(1, [255, 216, 74]) > 0.02, 'may pamagat na gumagalaw'); await page.locator('#screen').screenshot({ path: `${out}/aff-title.png` });
  // Ang larawan ng bot sa Team chart ang pinipindot para sa tanong
  await page.click('[data-v=office]'); if (await page.locator('.floor.small').count()) await page.click('.chat'); await page.locator('.card-bot[data-bot=tofu] .asks').getByText('What is this video about?').waitFor(); assert.equal(await page.locator('.card-bot[data-bot=tofu] .logos svg').count(), 2, 'mga logo ng nakakonekta'); assert.match(await page.locator('.card-bot[data-bot=oreo] .live img').getAttribute('src'), /^data:image/); await page.locator('.card-bot[data-bot=bob]').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/aff-cards.png` });
  await face('tofu').click(); await page.locator('#panel').getByText('What is this video about?').waitFor(); await page.screenshot({ path: `${out}/aff-about.png` }); await page.locator('#panel textarea').first().fill('My honest review of a ceramic coffee mug'); await tap('Write the caption');
  await page.locator('#panel').getByText('Is this post for TikTok or Shopee?').waitFor(); await page.screenshot({ path: `${out}/aff-tofu.png` });
  await tap('Shopee'); await page.locator('#panel').getByText('Which product is in this video?').waitFor();
  await field('Product name').fill('Ceramic Coffee Mug'); await field('Price (optional)').fill('₱199'); await field('Shopee link').fill('https://evil.com/x'); await field(/What is good/).fill('Keeps heat, Easy to wash'); await tap('Add it to the video');
  await page.getByText("That isn't a Shopee link").waitFor(); await field('Shopee link').fill('https://s.shopee.ph/abc123'); await page.screenshot({ path: `${out}/aff-bob.png` }); await tap('Add it to the video');
  await page.locator('#panel').getByText('Do you approve this post?').waitFor().catch(async () => { await page.evaluate(() => document.getElementById('panel').close()); await face('bob').click(); await page.locator('#panel').getByText('Do you approve this post?').waitFor(); });
  await page.evaluate(() => document.getElementById('panel').close());
  await page.click('[data-v=video]'); for (const [t, n] of [[4.2, "card"], [8, "point"], [13, "end"]]) { const k = await seen(t, n === 'point' ? [255, 216, 74] : [238, 77, 45]); await page.locator('#screen').screenshot({ path: `${out}/aff-${n}.png` }); assert.ok(k > 0.005, `${n}: ${k}`); }
  // Berde ang nakakonekta; ang arrow ang nagpapalit ng Page
  await page.click('[data-v=publish]'); await page.getByText('TikTok connected').waitFor(); assert.equal(await page.locator('.accounts .green').count(), 2); await page.waitForFunction(() => { const n = document.querySelector('.accounts .green'); return n && getComputedStyle(n).backgroundColor === 'rgb(23, 128, 61)'; }); // muling iginuguhit ang listahan pagdating ng sagot ng server
  await page.getByRole('button', { name: 'Change the Facebook Page' }).click(); await page.getByRole('button', { name: 'Second Page' }).click(); await page.locator('.accounts').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/aff-publish.png` });
  assert.equal(await page.getByRole('button', { name: /Second Page/ }).getAttribute('aria-pressed'), 'true');
  // Si Bob ang nagpo-post sa napiling Page, kasama ang link
  await page.click('[data-v=office]'); await page.setViewportSize({ width: 844, height: 390 }); await page.locator('.card-bot[data-bot=bob]').scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/aff-wide.png` }); await page.setViewportSize({ width: 390, height: 844 }); await face('bob').click(); await tap('Approve Publishing');
  await page.waitForFunction(() => document.querySelectorAll('#post-result li.on').length === 1, null, { timeout: 90000 }); await idle();
  assert.equal(posts.length, 1); assert.equal(posts[0][0], 'facebook'); assert.equal(posts[0][1].page, '2'); assert.match(posts[0][1].description, /^My honest review of a ceramic coffee mug[^]*Ceramic Coffee Mug · ₱199\nhttps:\/\/s\.shopee\.ph\/abc123\n#Shopee #affiliate/);
  // Library: pamagat lang; ang bago ay hindi pinapalitan ang luma
  await page.evaluate(() => document.getElementById('panel').close()); await page.setInputFiles('#own-video', `${out}/my-mug_review.webm`); await page.waitForFunction(() => document.querySelectorAll('#shelf li').length === 2); await idle(); await page.fill('#title', 'Second video'); await page.press('#title', 'Tab'); await page.waitForTimeout(900);
  await page.reload(); await page.waitForSelector('.floor.ready', { timeout: 40000 }); await page.click('[data-v=video]'); assert.equal(await page.locator('#shelf li').count(), 2); assert.equal(await page.isVisible('#video-main'), false, 'nakatago hanggang buksan'); await page.screenshot({ path: `${out}/aff-library.png` });
  await page.getByRole('button', { name: 'my mug review', exact: true }).click(); await page.locator('#video-main:not([hidden])').waitFor(); assert.equal(await page.inputValue('#title'), 'my mug review');
  // Mijo: TikTok, at may tunog ang video
  await page.getByRole('button', { name: 'Second video', exact: true }).click(); await page.waitForFunction(() => document.getElementById('title').value === 'Second video'); await page.click('[data-v=office]'); await face('tofu').click(); await tap('Skip'); await tap('TikTok'); await field('Product name').fill('Blue Mug'); await tap('Add it to the video'); await page.waitForTimeout(500); await page.evaluate(() => document.getElementById('panel').close()); await face('mijo').click(); const day = new Date(Date.now() + 864e5); await field('Scheduled time (optional)').fill(new Date(day - day.getTimezoneOffset() * 60000).toISOString().slice(0, 16)); await page.waitForTimeout(300); await tap('Approve Publishing');
  // May oras: iniiwan sa server, walang napo-post ngayon; puwedeng kanselahin at i-post na lang
  await page.locator('#later-list').getByText('TikTok: waiting').waitFor({ timeout: 90000 }); await idle(); assert.equal(posts.length, 1); assert.ok(Math.abs(later[0].at - day) < 6e4); assert.match(await page.locator('#log').textContent(), /You can close the app/); await page.locator('#later').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/aff-later.png` });
  await page.getByRole('button', { name: /^Cancel the post/ }).click(); await page.waitForFunction(() => document.getElementById('later').hidden); await page.check('#post-to [value=tiktok]'); assert.equal(await page.textContent('#post-go'), 'Post'); await page.click('#post-go');
  await page.waitForFunction(() => document.querySelectorAll('#post-result li.on').length === 1, null, { timeout: 90000 }); await idle(); assert.equal(posts[1][0], 'tiktok'); assert.match(await page.locator('#log').textContent(), /TikTok inbox.*Blue Mug/);
  // Tanggalin ang isa
  await page.click('[data-v=video]'); const x = page.getByRole('button', { name: 'Delete “my mug review”' }); await x.click(); await x.click(); await page.waitForFunction(() => document.querySelectorAll('#shelf li').length === 1);
  assert.deepEqual(errors, []); console.log('affiliate OK');
} catch (e) { await page.screenshot({ path: `${out}/aff-fail.png` }); console.error(errors); throw e; } finally { await browser.close(); server.close(); }
