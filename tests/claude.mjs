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
    if (window.failReview && /Approve or reject/.test(p)) throw { code: 'rate_limited', message: 'x' };
    const text = /Approve or reject/.test(p) ? { approved: false, note: 'Start with a stronger hook.' }
      : /Correct each listed line/.test(p) ? { lines: [{ scene: 1, narration: 'Line 1 about the jeepney.', caption: 'Jeepney 1' }] }
      : /Plan the thumbnail/.test(p) ? { options: [{ scene: 2, headline: 'King of the road' }, { scene: 1, headline: 'Born from war' }, { scene: 9, headline: 'Still here' }] }
      : /the Bot Manager/.test(p) && /Give each character a different voice/.test(p) ? { reply: 'Bitong is on it.', steps: [{ label: 'Voices', action: 'voices', topic: '', scene: 0 }] }
      : /the Bot Manager/.test(p) ? { reply: 'On it!', steps: [{ label: 'Make it', action: 'make_video', topic: 'Jeepney', scene: 0 }] }
      : /Research Specialist/.test(p) ? 'Jeepneys began as rebuilt army jeeps.'
      : /Scriptwriter/.test(p) ? { title: 'The Jeepney', scenes: [1, 2].map((n) => ({ narration: `Line ${n} about the jeepney.`, caption: `Jeepney ${n}`, query: 'jeepney' })) }
      : /Storyboard an animated/.test(p) ? { shots: [1, 2].map(() => ({ set: 'road', sky: 'day', cast: [{ who: 'tatay', act: 'wave', mood: 'happy' }], vehicle: 'tuktuk', effect: 'none', camera: 'push', board: true })) }
      : /Lemo-Opuscar style/.test(p) ? { style: 'rubber-hose' }
      : { titles: ['Jeepney!'], description: 'Seen one?', hashtags: ['#jeepney'], tip: 'Post at night.', when: 'Friday, 7 PM.' };
    return { text: typeof text === 'string' ? text : `Here:\n${JSON.stringify(text)}`, truncated: false, sources: opts.webSearch ? [{ url: 'https://example.com/a', title: 'Source A' }, { url: 'javascript:alert(1)', title: 'bad' }] : undefined };
  };
  sample.limits = async () => ({ webSearch: { maxSearches: 3 } });
  const tools = { sample, downloads: { save: async (f) => { saved.push([f.filename, f.data.size]); return { status: 'saved' }; } } };
  // Kunwaring ElevenLabs: totoong WAV na dumaraan sa parehong pira-pirasong daan
  const hz = 8000; const wav = (secs) => { const n = Math.round(hz * secs) * 2; const v = new DataView(new ArrayBuffer(44 + n)); [[0, 'RIFF'], [8, 'WAVE'], [12, 'fmt '], [36, 'data']].forEach(([o, t]) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))); v.setUint32(4, 36 + n, true); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, hz, true); v.setUint32(28, hz * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); v.setUint32(40, n, true); for (let i = 0; i < n / 2; i++) v.setInt16(44 + i * 2, 9000 * Math.sin(i / 4), true); return String.fromCharCode(...new Uint8Array(v.buffer)); };
  window.tools = []; let bin = ''; let made = 0;
  tools.mcp = { callTool: async (server, tool, input) => {
    window.tools.push({ server, tool, input });
    if (window.mcpFail) throw window.mcpFail;
    const payload = tool === 'creative_list_voices' && input.gender ? { voices: [1, 2].map((n) => ({ voice_id: `${input.gender}-${input.age}-${n}`, name: `${input.gender} ${input.age} ${n}`, labels: { language: input.languages[0] } })) }
      : tool === 'creative_list_voices' ? { voices: [{ voice_id: 'v1', name: 'George <b>' }, { voice_id: 'v2', name: 'Luna' }] }
      : tool === 'creative_generate_speech' ? (input.estimate_only ? { flow_id: 'f1', estimate: { credits: 41.5 } } : { flow_id: input.flow_id, results: [{ success: true, session_id: `s${++made}` }] })
      : tool === 'creative_get_flow_run_status' ? { all_completed: true, has_failures: false, generations: [{ id: `g-${input.session_ids[0]}` }] }
      : input.inputs ? (() => { const w = input.inputs.map((_, i) => wav(1.2 + i)); bin = w.join(''); return { status: 'done', exit_code: 0, session_id: 'box', stdout: `${w.map((x) => x.length).join('\n')}\n`, stderr: '' }; })()
      : (() => { const [a, b] = [...input.command.matchAll(/tail -c \+(\d+) all\.bin \| head -c (\d+)/g)].map((m) => btoa(bin.slice(m[1] - 1, m[1] - 1 + Number(m[2])))); return { status: 'done', exit_code: 0, stdout: window.cutShort ? a.slice(0, 40) : a, stderr: b }; })();
    return { payload };
  } };
  window.claude = { use: async (n) => tools[n] || null };
});
const page = await ctx.newPage(); page.setDefaultTimeout(20000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(site);
  assert.equal(await page.locator('#plan').isVisible(), false);
  assert.equal(await page.locator('.tabs button:visible').count(), 5);
  await page.waitForSelector('#brain[open]'); assert.equal((await page.evaluate(() => window.calls)).length, 0, 'walang tawag bago pumayag');
  await page.evaluate(() => { window.failWith = { code: 'not_granted', message: 'x' }; }); await page.click('#brain-allow');
  await page.getByText('Claude needs your permission').waitFor(); await page.evaluate(() => { window.failWith = null; });
  await page.screenshot({ path: `${root}out/c-brain.png` });
  await page.click('#brain-allow'); await page.getByText('Claude is connected', { exact: true }).waitFor();
  await page.evaluate(() => { window.mcpFail = { code: 'server_not_connected', message: 'x' }; }); await page.click('#eleven-allow'); await page.locator('#brain-msg', { hasText: "isn't connected" }).waitFor();
  await page.evaluate(() => { window.mcpFail = null; }); await page.click('#eleven-allow'); await page.waitForSelector('#brain:not([open])', { state: 'attached' }); assert.equal(await page.isVisible('#say'), true);
  await page.click('#open-settings');
  assert.equal(await page.locator('#set-key').isVisible(), false, 'walang hinihinging API key');
  await page.locator('#settings button.wide').click();
  await page.evaluate(() => { window.failWith = { code: 'not_granted', message: 'x' }; });
  await page.fill('#say', 'jeepney video'); await page.click('#send');
  await page.waitForFunction(() => /Claude needs your permission/.test(document.getElementById('log').textContent + (document.querySelector('.toast:not([hidden])')?.textContent || '')));
  await page.waitForFunction(() => document.getElementById('busy').hidden);
  await page.evaluate(() => { window.failWith = null; window.calls = []; });
  await page.fill('#say', 'jeepney video'); await page.click('#send');
  await page.locator('#log').getByText('Do you already have a script').nth(1).waitFor(); await page.waitForFunction(() => document.getElementById('busy').hidden); await page.fill('#say', 'wala pa po'); await page.click('#send');
  await page.locator('#log').getByText('English, Tagalog or Taglish?').waitFor(); await page.waitForFunction(() => document.getElementById('busy').hidden); await page.fill('#say', 'Taglish po'); await page.click('#send'); await page.locator('#log').getByText('Do you need a GLB file').waitFor(); await page.waitForFunction(() => document.getElementById('busy').hidden); await page.fill('#say', 'wala na po'); await page.click('#send'); // tinatanong kahit tuloy-tuloy
  await page.getByText('The publishing pack is ready.').nth(1).waitFor();
  const calls = await page.evaluate(() => window.calls);
  // Ang piniling wika ay umaabot sa script, larawan, captions at pagsusuri
  const said = calls.map((c) => c.input[0].content); for (const re of [/You are Cloudy, the Scriptwriter\. Write a story, not an explainer/, /Plan the thumbnail/, /Give 3 titles/]) assert.match(said.find((x) => re.test(x)), /The user chose Taglish/);
  assert.ok(calls.some((c) => /Approve or reject/.test(c.input[0].content) && /The user chose this language: Taglish/.test(JSON.stringify(c.input)))); assert.doesNotMatch(said.find((x) => /Research Specialist/.test(x)), /The user chose/);
  assert.equal(calls.length, 13, 'isang paghahanap ni Cooper ng source, isang pagsusuri at isang pag-ayos sa script at sa captions'); assert.deepEqual(calls.map((c) => Boolean(c.webSearch)), [false, true, true, ...Array(10).fill(false)]);
  assert.ok(calls.every((c) => c.input[0].role === 'user' && c.input.at(-1).role === 'user'));
  assert.deepEqual(await page.locator('#log a').evaluateAll((l) => l.map((a) => a.href)), ['https://example.com/a']);
  await page.waitForFunction(() => document.getElementById('busy').hidden);
  // Board: totoong pagsusuri ng kasama, bilang ng pag-ayos, at facts na walang source
  await page.click('.tabs [data-v=board]'); const script = page.locator('[data-type=review-script]');
  assert.match(await script.textContent(), /Fixed after Cooper's review: Start with a stronger hook/); assert.match(await page.locator('[data-type=review-research]').textContent(), /1 to check[\s\S]*Not verified/);
  await page.click('[data-tab=team]'); const mate = (n) => page.locator('.mate', { hasText: n }).textContent(); assert.match(await mate('Cloudy'), /1Completed0Failed1Revisions/); assert.match(await mate('Cooper'), /[12]Reviews given/);
  // Ang itinuro ng user ay napupunta sa bot; ang pumalyang pagsusuri ay hindi humaharang at hindi nagkukunwari
  await page.click('[data-tab=know]'); await page.getByLabel('Instruction').fill('Always mention Manila'); await page.locator('.board-body form button').click(); await page.evaluate(() => { window.calls = []; window.failReview = true; });
  await page.click('.tabs [data-v=publish]'); await page.getByRole('button', { name: 'Make a new one' }).click(); await page.waitForFunction(() => window.calls.length === 2 && document.getElementById('busy').hidden); assert.match((await page.evaluate(() => window.calls))[0].input[0].content, /Approved instructions[\s\S]*Always mention Manila[\s\S]*You are Tofu/); await page.evaluate(() => { window.failReview = false; });
  await page.click('.tabs [data-v=board]'); await page.click('[data-tab=approve]'); assert.match(await page.locator('[data-type=review-pack]').textContent(), /Checked by the app\.[\s\S]*No teammate review: Claude is busy/);
  await page.click('[data-tab=past]'); assert.match(await page.locator('.board-body').textContent(), /Sent back: Start with a stronger hook/); await page.screenshot({ path: `${root}out/c-versions.png` });
  await page.click('.tabs [data-v=video]');
  assert.equal(await page.locator('#title').inputValue(), 'The Jeepney');
  const box = await page.locator('#clock').boundingBox(); assert.ok(box.x + box.width <= 390, 'buo ang orasan');
  // Boses ng ElevenLabs: presyo muna, bayad nang isang beses lang kahit pumalya ang paglipat
  const paid = () => page.evaluate(() => window.tools.filter((t) => t.tool === 'creative_generate_speech' && !t.input.estimate_only).length);
  const go = page.locator('#eleven-go');
  assert.equal(await page.locator('#eleven-voice option').first().textContent(), 'George <b>');
  await page.selectOption('#eleven-mode', 'one'); await page.selectOption('#eleven-voice', 'v2'); assert.equal(await go.textContent(), 'Voice 2 scenes: check the price');
  await go.click(); await page.getByText('Make the voice (about 42 credits)').waitFor(); assert.equal(await paid(), 0, 'libre ang presyo');
  await page.locator('#eleven').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${root}out/c-voice.png` });
  await page.evaluate(() => { window.cutShort = true; }); await go.click(); await page.locator('#eleven-msg', { hasText: "didn't arrive whole" }).waitFor(); await page.waitForFunction(() => document.getElementById('busy').hidden);
  assert.equal(await go.textContent(), 'Add the finished voice'); assert.equal(await page.getByText('Remove voice').count(), 0);
  await page.evaluate(() => { window.cutShort = false; }); await go.click(); await page.getByText('Every scene has a voice').waitFor();
  assert.equal(await paid(), 2); assert.equal(await page.getByText('Remove voice').count(), 2);
  assert.deepEqual(await page.locator('.scene .acts input[type=number]').evaluateAll((l) => l.map((x) => x.value)), ['1.2', '2.3'], 'sunod sa haba ng boses');
  assert.ok(await page.evaluate(() => window.tools.every((t) => t.server === 'Elevenlabs MCP')));
  await page.locator('textarea').first().fill('A new line.'); await page.locator('textarea').first().blur(); await page.getByText('Voice 1 scene: check the price').waitFor();
  await page.locator('textarea').first().fill('Line 1 about the jeepney.'); await page.locator('textarea').first().blur(); await page.getByText('Every scene has a voice').waitFor();
  await page.screenshot({ path: `${root}out/c-video.png` });
  // Dalawang tauhan, dalawang boses: si Bitong ang pipili, at ang narinig na boses ang sinusunod ng bidyo
  await page.selectOption('#eleven-mode', 'cast'); await page.locator('textarea').first().fill('Is this the jeepney? Yes, it is.'); await page.locator('textarea').first().blur();
  await page.locator('.scene details').first().evaluate((d) => { d.open = true; }); await page.getByLabel('Character 2').first().selectOption('lola');
  await page.waitForFunction(() => document.querySelectorAll('#eleven-cast select').length === 2);
  assert.deepEqual(await page.locator('#eleven-cast label').evaluateAll((l) => l.map((x) => x.firstChild.textContent)), ['Father with a cap', 'Grandmother']);
  const before = await paid(); await page.evaluate(() => { window.tools = []; }); await go.click(); await page.getByText('Make the voices (about 83 credits)').waitFor(); assert.equal(await paid(), 0, 'libre ang pagpili at presyo');
  const chosen = await page.locator('#eleven-cast select').evaluateAll((l) => l.map((x) => x.value)); assert.deepEqual(chosen, ['male-middle_aged-1', 'female-old-1']);
  await page.locator('#eleven').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${root}out/c-cast.png` });
  await go.click(); await page.getByText('Every scene has a voice').waitFor(); assert.equal(await paid(), 3);
  assert.deepEqual(await page.evaluate(() => window.tools.filter((t) => t.tool === 'creative_generate_speech' && !t.input.estimate_only).map((t) => [t.input.prompt, t.input.voice_id])), [['Is this the jeepney?', chosen[0]], ['Yes, it is.', chosen[1]], ['Line 2 about the jeepney.', chosen[0]]]);
  assert.equal(await page.locator('.scene .acts input[type=number]').first().inputValue(), '4', '1.2 + hinga + 2.2 segundo'); assert.ok(before >= 2);
  await page.getByLabel(/“Yes, it is.” is said by/).selectOption('tatay'); await page.getByText('Voice 1 scene: check the price').waitFor(); assert.match(await page.locator('#eleven-msg').textContent(), /No line yet: Grandmother/);
  await page.getByLabel(/“Yes, it is.” is said by/).selectOption('lola'); await page.getByText('Every scene has a voice').waitFor();
  // Thumbnail ni Oreo at oras ng post ni Tofu
  await page.click('.tabs [data-v=publish]'); await page.locator('#cover-pic canvas').waitFor(); await page.getByText('Friday, 7 PM.').waitFor();
  assert.equal(await page.inputValue('#cover-text'), 'King of the road'); assert.equal(await page.inputValue('#cover-scene'), '1');
  await page.click('#cover-save'); await page.waitForFunction(() => window.saved.length === 1); assert.match((await page.evaluate(() => window.saved))[0][0], /^The-Jeepney-thumbnail\.jpg$/); await page.evaluate(() => { window.saved = []; });
  await page.screenshot({ path: `${root}out/c-cover.png` });
  // Ang team chart: sampung bot, tapos na ang bawat isa
  await page.click('.tabs [data-v=office]'); await page.click('#chart-toggle'); assert.equal(await page.locator('.card-bot:visible').count(), 10); assert.equal(await page.locator('.links path').count(), 12);
  assert.deepEqual(await page.locator('.flow li.ok').allTextContents(), ['Nofie', 'Cooper', 'Cloudy', 'Bruno', 'Oreo', 'Bitong', 'Casper', 'Tofu', 'Fluppy']);
  await page.click('[data-bot=tofu]'); assert.match(await page.inputValue('#say'), /captions/); await page.click('#chart-toggle'); await page.click('.tabs [data-v=video]');
  // Utos sa chat: si Bitong ang nagtatanong, may mga pangalan, boses at presyo, at walang bayad bago ang pindot
  await page.selectOption('#eleven-cast label:first-child select', 'v1'); await page.evaluate(() => { window.tools = []; }); await page.evaluate(() => { document.getElementById('say').value = 'Give each character a different voice'; document.getElementById('composer').requestSubmit(); });
  const card = page.locator('#panel [data-type=voices]'); await card.waitFor(); await page.waitForFunction(() => document.getElementById('busy').hidden); assert.match(await card.textContent(), /about 42 of your ElevenLabs credits[\s\S]*2 characters speak[\s\S]*Father with a capGeorge <b>[\s\S]*Grandmotherfemale old 1/); assert.equal(await paid(), 0);
  await page.screenshot({ path: `${root}out/c-bitong.png` }); await card.getByRole('button', { name: 'Make the voices' }).click(); await page.waitForFunction(() => document.getElementById('busy').hidden && !document.querySelector('#panel [data-type=voices]')); assert.equal(await paid(), 2, 'ang dati nang bayad ay hindi na binayaran');
  await page.evaluate(() => document.getElementById('panel').close());
  await page.click('#export'); await page.locator('#save-file').click({ timeout: 45000 });
  await page.waitForFunction(() => window.saved.length === 1);
  const [name, size] = (await page.evaluate(() => window.saved))[0]; assert.match(name, /^The-Jeepney\.(mp4|webm)$/); assert.ok(size > 20000);
  assert.deepEqual(outside, []); assert.deepEqual(errors, []);
  console.log('ok - claude.ai edition: walang key, buong video, na-save');
} finally { await browser.close(); server.close(); }
