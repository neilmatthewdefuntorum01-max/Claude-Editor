// claude.ai edition: buong video gamit ang plan ng user, walang key at walang ibang site. Mock ang window.claude.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname;
execFileSync('node', [`${root}tools/claude/build.mjs`]);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (q, r) => {
  const p = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html';
  try { const b = await readFile(`${root}out/claude/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const site = `http://localhost:${server.address().port}`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const outside = [];
await ctx.route((u) => u.origin !== site, (r) => { if (!/fonts\./.test(r.request().url())) outside.push(r.request().url()); return r.abort(); });
await ctx.addInitScript(() => {
  if (!localStorage.getItem('ai-office-settings')) localStorage.setItem('ai-office-settings', '{"askMe":false}'); // tuloy-tuloy; ang mga tanong ay nasa alerts.mjs
  window.calls = []; window.saved = [];
  const sample = async (input, opts) => {
    calls.push({ input, webSearch: opts.webSearch });
    if (window.failWith) throw window.failWith;
    const p = input[0].content;
    const text = /Approve or reject/.test(p) ? { approved: false, note: 'Start with a stronger hook.' }
      : /Plan the thumbnail/.test(p) ? { options: [{ scene: 2, headline: 'King of the road' }, { scene: 1, headline: 'Born from war' }, { scene: 9, headline: 'Still here' }] }
      : /the Bot Manager/.test(p) ? { reply: 'On it!', action: 'make_video', topic: 'Jeepney', scene: 0 }
      : /Research Specialist/.test(p) ? 'Jeepneys began as rebuilt army jeeps.'
      : /Scriptwriter/.test(p) ? { title: 'The Jeepney', scenes: [1, 2].map((n) => ({ narration: `Line ${n} about the jeepney.`, caption: `Jeepney ${n}`, query: 'jeepney' })) }
      : /Storyboard an animated/.test(p) ? { shots: [1, 2].map(() => ({ set: 'road', sky: 'day', cast: [{ who: 'tatay', act: 'wave', mood: 'happy' }], vehicle: 'tuktuk', effect: 'none', camera: 'push', board: true })) }
      : /Lemo-Opuscar style/.test(p) ? { style: 'rubber-hose' }
      : { titles: ['Jeepney!'], description: 'Seen one?', hashtags: ['#jeepney'], tip: 'Post at night.', when: 'Friday, 7 PM.' };
    return { text: typeof text === 'string' ? text : `Here:\n${JSON.stringify(text)}`, truncated: false, sources: opts.webSearch ? [{ url: 'https://example.com/a', title: 'Source A' }, { url: 'javascript:alert(1)', title: 'bad' }] : undefined };
  };
  sample.limits = async () => ({ webSearch: { maxSearches: 3 } });
  const tools = { sample, downloads: { save: async (f) => { saved.push([f.filename, f.data.size]); return { status: 'saved' }; } } };
  window.claude = { use: async (n) => tools[n] || null };
});
const page = await ctx.newPage(); page.setDefaultTimeout(20000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(site);
  assert.equal(await page.locator('#plan').isVisible(), false);
  assert.equal(await page.locator('.tabs button:visible').count(), 4);
  await page.waitForSelector('#brain[open]'); assert.equal((await page.evaluate(() => window.calls)).length, 0, 'walang tawag bago pumayag');
  await page.evaluate(() => { window.failWith = { code: 'not_granted', message: 'x' }; }); await page.click('#brain-allow');
  await page.getByText('Claude needs your permission').waitFor(); await page.evaluate(() => { window.failWith = null; });
  await page.screenshot({ path: `${root}out/c-brain.png` });
  await page.click('#brain-allow'); await page.waitForSelector('#brain:not([open])', { state: 'attached' }); assert.equal(await page.isVisible('#say'), true);
  await page.click('#open-settings');
  assert.equal(await page.locator('#set-key').isVisible(), false, 'walang hinihinging API key');
  await page.locator('#settings button.wide').click();
  await page.evaluate(() => { window.failWith = { code: 'not_granted', message: 'x' }; });
  await page.fill('#say', 'jeepney video'); await page.click('#send');
  await page.waitForFunction(() => /Claude needs your permission/.test(document.getElementById('log').textContent + (document.querySelector('.toast:not([hidden])')?.textContent || '')));
  await page.waitForFunction(() => document.getElementById('busy').hidden);
  await page.evaluate(() => { window.failWith = null; window.calls = []; });
  await page.fill('#say', 'jeepney video'); await page.click('#send');
  await page.getByText('The publishing pack is ready.').waitFor();
  const calls = await page.evaluate(() => window.calls);
  assert.equal(calls.length, 9, 'ibinalik ni Sachi ang script nang isang beses'); assert.deepEqual(calls.map((c) => Boolean(c.webSearch)), [false, true, false, false, false, false, false, false, false]);
  assert.ok(calls.every((c) => c.input[0].role === 'user' && c.input.at(-1).role === 'user'));
  assert.deepEqual(await page.locator('#log a').evaluateAll((l) => l.map((a) => a.href)), ['https://example.com/a']);
  await page.waitForFunction(() => document.getElementById('busy').hidden);
  await page.click('.tabs [data-v=video]');
  assert.equal(await page.locator('#title').inputValue(), 'The Jeepney');
  const box = await page.locator('#clock').boundingBox(); assert.ok(box.x + box.width <= 390, 'buo ang orasan');
  await page.screenshot({ path: `${root}out/c-video.png` });
  // Thumbnail ni Oreo at oras ng post ni Tofu
  await page.click('.tabs [data-v=publish]'); await page.locator('#cover-pic canvas').waitFor(); await page.getByText('Friday, 7 PM.').waitFor();
  assert.equal(await page.inputValue('#cover-text'), 'King of the road'); assert.equal(await page.inputValue('#cover-scene'), '1');
  await page.click('#cover-save'); await page.waitForFunction(() => window.saved.length === 1); assert.match((await page.evaluate(() => window.saved))[0][0], /^The-Jeepney-thumbnail\.jpg$/); await page.evaluate(() => { window.saved = []; });
  await page.screenshot({ path: `${root}out/c-cover.png` });
  // Ang team chart: anim na bot, tapos na ang bawat isa
  await page.click('.tabs [data-v=office]'); await page.click('#chart-toggle'); assert.equal(await page.locator('.card-bot:visible').count(), 6); assert.equal(await page.locator('.links path').count(), 6);
  assert.deepEqual(await page.locator('.flow li.ok').allTextContents(), ['Nofie', 'Cloudy', 'Sachi', 'Bruno', 'Oreo', 'Tofu']);
  await page.click('[data-bot=tofu]'); assert.match(await page.inputValue('#say'), /captions/); await page.click('#chart-toggle'); await page.click('.tabs [data-v=video]');
  await page.click('#export'); await page.locator('#save-file').click({ timeout: 45000 });
  await page.waitForFunction(() => window.saved.length === 1);
  const [name, size] = (await page.evaluate(() => window.saved))[0]; assert.match(name, /^The-Jeepney\.(mp4|webm)$/); assert.ok(size > 20000);
  assert.deepEqual(outside, []); assert.deepEqual(errors, []);
  console.log('ok - claude.ai edition: walang key, buong video, na-save');
} finally { await browser.close(); server.close(); }
