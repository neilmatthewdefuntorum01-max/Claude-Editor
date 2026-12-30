// Pekeng mic na may pitik: hinihingi ang mic pagbukas, at pumupunta lahat sa sariling desk.
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname;
const rate = 48000; const n = rate * 24; const wav = Buffer.alloc(44 + n * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) { const t = i / rate - 22; wav.writeInt16LE(t < 0 ? 0 : Math.round(16000 * Math.sin(2 * Math.PI * 2800 * t) * Math.exp(-t / 0.008)), 44 + i * 2); }
await mkdir(`${root}out`, { recursive: true }); await writeFile(`${root}out/snap.wav`, wav);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; try { const b = await readFile(`${root}docs/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${root}out/snap.wav`] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/^https:/, (r) => r.abort());
  await page.addInitScript(() => { const m = navigator.mediaDevices; const g = m.getUserMedia.bind(m); window.asked = 0; window.streams = []; m.getUserMedia = async (x) => { window.asked++; const s = await g(x); window.streams.push(s); return s; }; });
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.waitForFunction(() => window.asked === 1, null, { timeout: 5000 });
  assert.equal(await page.locator('.tabs .mic').count(), 0, 'wala na ang mic sa gitna');
  await page.waitForFunction(() => document.querySelectorAll('.walker.court, .walker.coffee').length >= 2, null, { timeout: 25000 });
  await page.waitForFunction(() => /desks/.test(document.getElementById('toast').textContent), null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll('.walker.typing').length === 5, null, { timeout: 15000 });
  await page.screenshot({ path: `${root}out/snap.png` });
  await page.click('#open-settings'); await page.uncheck('#set-snaps'); await page.locator('#settings button.wide').click();
  await page.waitForFunction(() => window.streams.every((s) => s.getTracks().every((t) => t.readyState === 'ended')), null, { timeout: 3000 });
  assert.deepEqual(errors, []);
  console.log('ok - pitik: mic pagbukas, lahat sa desk, napapatay sa Settings');
} finally { await browser.close(); server.close(); }
