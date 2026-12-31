// Ang bahagi ng APK na nasa web: pekeng AndroidOffice ang kausap ng totoong app sa Chromium.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
let status = 'none';
const server = createServer(async (q, s) => {
  const path = new URL(q.url, 'http://x').pathname;
  if (path.startsWith('/api/')) {
    s.setHeader('content-type', 'application/json');
    return s.end(JSON.stringify(q.method === 'POST' ? { url: 'https://login.test/youtube' } : { youtube: status, facebook: 'none', instagram: 'none', tiktok: 'none' }));
  }
  try {
    const body = await readFile(new URL(`../docs${path === '/' ? '/index.html' : path}`, import.meta.url));
    s.setHeader('content-type', TYPES[extname(path === '/' ? '.html' : path)] || TYPES['.html']); s.end(body);
  } catch { s.statusCode = 404; s.end(); }
}).listen(0);
await new Promise((ok) => server.once('listening', ok));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.route(/^https:/, (r) => r.abort());
await page.addInitScript(() => {
  const calls = (window.calls = []);
  let parts = [];
  window.AndroidOffice = {
    listen: (lang, id) => { calls.push(['listen', lang, id]); window.turn = id; },
    stopListening: (cancel) => calls.push(['stop', cancel]),
    speak: (text, lang, id) => { calls.push(['speak', text, lang]); setTimeout(() => window.officeEvent('said', [id]), 20); },
    gallery: (ask) => { calls.push(['gallery', ask]); if (ask) window.allowed = true; setTimeout(() => window.officeEvent('gallery', window.allowed ? ['all', [[7, 'sapatos.mp4', 24, 9000000], [8, 'mahaba.mp4', 400, 9]]] : ['no', []]), 10); },
    askMic: () => { calls.push(['askMic']); setTimeout(() => window.officeEvent('mic', [false]), 10); },
    hush() {}, copy: (t) => calls.push(['copy', t]), awake: (on) => calls.push(['awake', on]),
    saveStart: (name, type) => { parts = []; calls.push(['save', name, type]); return ''; },
    savePart: (b) => { parts.push(b); return window.full ? 'Phone is full.' : ''; },
    saveEnd: () => { window.saved = parts; return ''; },
  };
});
try {
  await page.goto(`http://localhost:${server.address().port}/`);
  assert.equal(await page.evaluate(() => window.officeBack()), false, 'sa Office, lalabas ang app');

  // Gallery ng phone: nagpapaalam muna, tapos lumalabas ang mga video; bumabalik sa Back
  await page.click('.tabs [data-v=media]'); await page.locator('.gal-item').nth(1).waitFor(); assert.deepEqual(await page.evaluate(() => window.calls.filter(([c]) => c === 'gallery').map((c) => c[1])), [false, true]);
  assert.equal(await page.locator('.gal-item span').first().textContent(), '0:24'); assert.equal(await page.locator('.gal-item img').first().getAttribute('src'), 'gallery/thumb/7');
  await page.locator('.gal-item').nth(1).click(); await page.locator('#gallery').getByRole('button', { name: 'Send', exact: true }).click(); await page.getByText('up to 3 minutes').first().waitFor();
  await page.click('.tabs [data-v=media]'); assert.equal(await page.evaluate(() => window.officeBack()), true); assert.equal(await page.isVisible('#gallery'), false);

  await page.click('.chat'); await page.click('#mic');
  await page.waitForFunction(() => window.turn);
  await page.evaluate(() => window.officeEvent('heard', [window.turn, 'what can', false]));
  assert.match(await page.textContent('#talk-text'), /what can/);
  await page.evaluate(() => { window.first = window.turn; window.officeEvent('heard', [window.turn, 'what can you do', true]); });
  await page.waitForFunction(() => window.calls.some(([c]) => c === 'speak'));
  await page.waitForFunction(() => window.turn > window.first); // nakinig ulit matapos sumagot
  assert.equal(await page.evaluate(() => window.officeBack()), true);
  assert.equal(await page.isVisible('#talk'), false);
  await page.click('#mic');
  await page.waitForFunction(() => window.turn > window.first + 1);
  await page.evaluate(() => window.officeEvent('hearError', [window.turn, 'not-allowed']));
  await page.waitForSelector('text=/Apps, AI Office, Permissions/');
  if (await page.isVisible('#talk')) await page.evaluate(() => window.officeBack());

  assert.equal(await page.evaluate(() => navigator.mediaDevices.getUserMedia({ audio: true }).catch((e) => e.name)), 'NotAllowedError');

  const same = await page.evaluate(async () => {
    const bytes = new Uint8Array(2_000_001).map((_, i) => (i * 31) % 251);
    await navigator.share({ files: [new File([bytes], 'v.mp4', { type: 'video/mp4' })] });
    const back = window.saved.flatMap((p) => Array.from(atob(p), (c) => c.charCodeAt(0)));
    return window.saved.length === 3 && back.length === bytes.length && back.every((b, i) => b === bytes[i]);
  });
  assert.ok(same, 'buo ang video pagdating sa gallery');
  assert.equal(await page.evaluate(() => { window.full = true; return navigator.share({ files: [new File(['x'], 'v.mp4')] }).catch((e) => e.message); }), 'Phone is full.');

  await page.click('.tabs [data-v=publish]');
  await page.route('https://login.test/**', (r) => r.fulfill({ status: 204 })); await Promise.all([page.waitForResponse('https://login.test/youtube'), page.click('[aria-label="Connect YouTube"]')]); await page.waitForTimeout(300); // sa browser magla-login
  await page.waitForFunction(() => /^[0-9a-f]{64}$/.test(JSON.parse(localStorage.getItem('ai-office-settings') || '{}').officeKey));
  status = 'connected';
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForSelector('[aria-label="Disconnect YouTube"]');
  assert.ok(await page.evaluate(async () => {
    const bytes = new Uint8Array(1_000_001).map((_, i) => (i * 17) % 253); const got = []; const real = window.fetch; const sent = [];
    Object.assign(window.AndroidOffice, { bodyStart: () => { got.length = 0; return ''; }, bodyPart: (b) => { got.push(b); return ''; } });
    window.fetch = (u, o) => { sent.push([u, o.headers['x-body'], o.body, got.map((p) => atob(p).length).reduce((a, b) => a + b, 0)]); return real(u, o); };
    const { postVideo } = await import('./js/connect.js'); await postVideo('secret', 'youtube', new Blob([bytes], { type: 'video/mp4' }), { title: 'x' }); window.fetch = real;
    return sent.length === 2 && sent.every((s) => s[1] === '1' && s[2] === undefined) && sent[0][3] === bytes.length;
  }), 'ang video ay ipinapasa muna sa app');
  assert.equal(await page.evaluate(() => window.officeBack()), true);
  assert.equal(await page.isVisible('#v-office'), true);
  assert.deepEqual(errors, []);
  console.log('ok - APK bridge: pakikinig, boses, back, save, connect');
} finally { await browser.close(); server.close(); }
