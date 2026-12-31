// Ang na-export na video: sabay ba ang subtitle sa boses, at putol ba ang katahimikan sa simula? node tests/voice.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url).pathname; const out = `${root}out`; await mkdir(out, { recursive: true });
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (q, r) => { const p = q.url.slice(1).split('?')[0] || 'index.html'; try { const b = await readFile(`${root}docs/${p}`); r.setHeader('content-type', types[p.split('.').pop()] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0); await new Promise((ok) => server.once('listening', ok));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage(); await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body>' })); await page.goto(`http://localhost:${server.address().port}/blank.html`);
  const made = await page.evaluate(async () => {
    const { Player, listen } = await import('/js/editor.js'); const { leadOf } = await import('/js/dialogue.js');
    // One scene: silence, talking, a long pause, talking. The second one is much softer.
    const wav = (secs, talks, loud) => { const rate = 24000; const n = secs * rate; const v = new DataView(new ArrayBuffer(44 + n * 2)); [[0, 'RIFF'], [8, 'WAVE'], [12, 'fmt '], [36, 'data']].forEach(([o, t]) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))); v.setUint32(4, 36 + n * 2, true); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); v.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) { const t = i / rate; v.setInt16(44 + i * 2, Math.sin(i * 0.12) * (talks.some(([a, b]) => t >= a && t < b) ? loud : 0.001) * 32767, true); } return new Blob([v], { type: 'audio/wav' }); };
    const scenes = [];
    for (const [narration, loud] of [['Teka lang! Walang naniwala.', 0.4], ['Sandali! Totoo pala.', 0.06]]) { const voice = wav(6, [[1.5, 2.2], [3.7, 4.7]], loud); const { quiet, talk } = await listen(voice); const s = { narration, voice, quiet, caption: '', cut: 'cut' }; s.seconds = Math.ceil((talk[1] - leadOf(s) + 0.35) * 10) / 10; scenes.push(s); }
    const canvas = document.createElement('canvas'); const player = new Player(canvas); await player.setProject({ title: 'x', format: 'photo', ratio: '1:1', look: 'natural', musicVolume: 0.3, scenes });
    const blob = await player.export(() => {}); const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return { data: btoa(s), seconds: scenes.map((x) => x.seconds) };
  });
  await writeFile(`${out}/voice.webm`, Buffer.from(made.data, 'base64')); assert.ok(made.seconds.every((s) => s > 3.3 && s < 3.9), `walang patay na oras: ${made.seconds}`);
  const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-i', `${out}/voice.webm`, ...a, '-'], { maxBuffer: 1e9 });
  // When the sound starts and when the subtitle appears, 100 times and 30 times a second.
  const pcm = ff('-ac', '1', '-ar', '8000', '-af', 'aresample=async=1:first_pts=0', '-f', 's16le'); const loud = []; for (let i = 0; i + 160 <= pcm.length; i += 160) { let m = 0; for (let k = i; k < i + 160; k += 2) m = Math.max(m, Math.abs(pcm.readInt16LE(k))); loud.push(m); }
  const band = ff('-vf', 'fps=30:start_time=0,crop=iw:ih*0.16:0:ih*0.78,scale=60:8,format=gray', '-f', 'rawvideo'); const words = []; for (let i = 0; i + 480 <= band.length; i += 480) words.push(band.subarray(i, i + 480).some((x) => x > 170));
  const ons = (list, on, rate, gap) => { const o = []; let off = gap; list.forEach((v, i) => { if (on(v)) { if (off >= gap) o.push(i / rate); off = 0; } else off += 1; }); return o; };
  const heard = ons(loud, (v) => v > 1500, 100, 40); const seen = ons(words, (v) => v, 30, 1);
  console.log('boses', heard.map((x) => x.toFixed(2)).join(' '), '| subtitle', seen.map((x) => x.toFixed(2)).join(' '));
  assert.equal(heard.length, 4); assert.equal(seen.length, 4); heard.forEach((h, i) => assert.ok(Math.abs(h - seen[i]) < 0.2, `hindi sabay: boses ${h}, subtitle ${seen[i]}`)); assert.ok(heard[0] < 0.4, 'nagsisimula agad ang boses');
  const peak = (a, b) => Math.max(...loud.slice(a * 100, b * 100)); const [one, two] = [peak(0, made.seconds[0]), peak(made.seconds[0], made.seconds[0] + made.seconds[1])]; assert.ok(one / two < 1.5, `pantay ang lakas: ${one} at ${two}`);
  console.log('voice ok');
} finally { await browser.close(); server.close(); }
