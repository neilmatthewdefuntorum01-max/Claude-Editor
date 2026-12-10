#!/usr/bin/env node
// Headless-Chromium driver for the Blender Skills site.
// Reads one command per line from stdin (pipe a heredoc, or run under tmux).
//   nav <path|url>        go to a page (paths are joined to BASE_URL)
//   wait <selector>       wait for a Playwright selector, e.g. text=Skills Guide
//   click <selector>      click an element
//   fill <selector> <txt> type into an input (goes through React's onChange)
//   press <key>           keyboard press, e.g. Enter
//   viewport <w> <h>      resize, e.g. 390 844 for the mobile layout
//   text <selector>       print innerText of the first match
//   count <selector>      print how many elements match
//   ss [name]             full-page screenshot -> $SHOT_DIR/<name>.png
//   errors                print console errors + failed requests seen so far
//   smoke                 built-in end-to-end check of every page + mobile menu
//   quit
// Env: BASE_URL (default http://localhost:3000), SHOT_DIR (default ./shots)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import readline from 'node:readline';
import { existsSync } from 'node:fs';

// The preinstalled browsers live here; without this env var Playwright looks in ~/.cache and fails.
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';

const require = createRequire(import.meta.url);
let playwright;
for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) {
  try { playwright = require(p); break; } catch {}
}
if (!playwright) { console.error('playwright not found (npm i -D playwright)'); process.exit(2); }

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const SHOT_DIR = process.env.SHOT_DIR || 'shots';
mkdirSync(SHOT_DIR, { recursive: true });

const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('requestfailed', r => errors.push('requestfailed: ' + r.url()));
page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(BASE)) errors.push(`http ${r.status()}: ${r.url()}`); });

const url = p => /^https?:/.test(p) ? p : BASE + (p.startsWith('/') ? p : '/' + p);
let n = 0;
const ss = async name => { const f = `${SHOT_DIR}/${name || 'shot-' + (++n)}.png`; await page.screenshot({ path: f, fullPage: true }); console.log('saved', f); };
const check = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; };

async function smoke() {
  await page.goto(url('/'), { waitUntil: 'networkidle' });
  check(/Blender Skills/.test(await page.title()), 'home title: ' + await page.title());
  check(await page.locator('h1').count() > 0, 'home has an h1');
  await ss('home');
  for (const [title, path] of [['Getting Started', '/getting-started/'], ['Skills Guide', '/skills/']]) {
    await page.locator('header nav').getByRole('link', { name: title }).click();
    await page.waitForURL('**' + path);
    await page.locator('h1', { hasText: title }).waitFor();
    check(true, `navbar link "${title}" -> ${new URL(page.url()).pathname}`);
    await ss(path.replace(/\//g, '') );
  }
  const sections = await page.locator('main [id]').count();
  check(sections > 5, `skills page has ${sections} anchored sections`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url('/'), { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Toggle menu' }).click();
  const drop = page.locator('header div.md\\:hidden.border-t');
  await drop.waitFor();
  check(await drop.getByRole('link').count() >= 3, 'mobile menu opens with nav links');
  await ss('mobile-menu');
  await drop.getByRole('link', { name: 'Skills Guide' }).click();
  await page.waitForURL('**/skills/');
  check(await drop.count() === 0, 'mobile menu closes after navigating');
  await page.setViewportSize({ width: 1280, height: 800 });
  check(errors.length === 0, `no console/network errors (${errors.length})`);
  errors.forEach(e => console.log('  ' + e));
}

const cmds = {
  nav: async a => { await page.goto(url(a), { waitUntil: 'networkidle' }); console.log('at', page.url(), '|', await page.title()); },
  wait: async a => { await page.locator(a).first().waitFor({ timeout: 15000 }); console.log('found', a); },
  click: async a => { await page.locator(a).first().click(); console.log('clicked', a); },
  fill: async a => { const i = a.indexOf(' '); await page.locator(a.slice(0, i)).first().fill(a.slice(i + 1)); console.log('filled'); },
  press: async a => { await page.keyboard.press(a); console.log('pressed', a); },
  viewport: async a => { const [w, h] = a.split(/\s+/).map(Number); await page.setViewportSize({ width: w, height: h }); console.log('viewport', w, h); },
  text: async a => console.log(await page.locator(a).first().innerText()),
  count: async a => console.log(await page.locator(a).count()),
  ss: async a => ss(a),
  errors: async () => { console.log(errors.length ? errors.join('\n') : 'no errors'); },
  smoke,
};

const rl = readline.createInterface({ input: process.stdin, terminal: false });
for await (const line of rl) {
  const t = line.trim(); if (!t || t.startsWith('#')) continue;
  const sp = t.indexOf(' '); const cmd = sp < 0 ? t : t.slice(0, sp); const arg = sp < 0 ? '' : t.slice(sp + 1);
  if (cmd === 'quit') break;
  console.log('> ' + t);
  try { if (!cmds[cmd]) throw new Error('unknown command ' + cmd); await cmds[cmd](arg); }
  catch (e) { console.log('ERROR', e.message.split('\n')[0]); process.exitCode = 1; }
}
await browser.close();
