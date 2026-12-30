import { AGENTS, editScript, marketing, needsMedia, produce, research, route, visuals } from './agents.js';
import { avatar } from './characters.js';
import { Office } from './office.js';
import { blenderPrompt, opuscarPrompt, shortsPrompt } from './bridge.js';
import { ACTS, CAMERAS, CAST, cleanShot, direct, EFFECTS, ensureShots, MOODS, SETS, SKIES } from './director.js';
import { isMine, MODELS as MODELS_3D, readGLB, setMine } from './models.js';
import { creditsText, readSeconds } from './brain.js';
import { HOME, ready, saveAccountFile } from './account.js';
import { explain, keyOf, modelOf, PROVIDERS, testKey } from './ai.js';
import { MODELS } from './claude.js';
import { audioSeconds, Player, toon } from './editor.js';
import { download, PLATFORMS, searchMedia } from './media.js';
import { ACCOUNTS, api, ConnectError } from './connect.js';
import { clearLog, readLog, setGrafana } from './log.js';
import { loadModels, loadProject, loadSettings, saveModels, saveProject, saveSettings } from './store.js';
import { STYLES } from './styles.js';
import { listenForSnaps } from './snap.js';
import * as voice from './voice.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const settings = loadSettings();
if (HOME) settings.ai = 'account';
setGrafana(settings.grafana);
const player = new Player($('screen'));
const history = []; // usapan kay Sachi, text lang
let project = null;
let job = null; // AbortController ng kasalukuyang trabaho
let pickFor = -1; // scene na papalitan ng visual
let mediaKind = 'all';
let recording = null;

const cfg = () => ({ ...settings, signal: job?.signal, portrait: (project?.ratio || '9:16') === '9:16' });

/* ---------- Opisina ---------- */
function toast(text) {
  const t = $('toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3800);
}
function bubble(agent, text, { warn = false, sources = [] } = {}) {
  const box = el('div');
  if (agent !== 'me') box.append(el('b', { textContent: AGENTS[agent].name }));
  box.append(text);
  for (const s of sources) box.append(el('a', { href: s.url, target: '_blank', rel: 'noopener', textContent: s.title }));
  const m = el('div', { className: `msg${agent === 'me' ? ' me' : ''}${warn ? ' warn' : ''}` });
  if (agent !== 'me') m.innerHTML = avatar(agent);
  m.append(box);
  $('log').append(m);
  $('log').scrollTop = $('log').scrollHeight;
}
function say(agent, text, state = 'done', extra = {}) {
  office.set(agent, state);
  if (state === 'work') { $('busy-text').textContent = `${AGENTS[agent].name}: ${text}`; return; }
  bubble(agent, text, { warn: state === 'warn', ...extra });
}
const office = new Office($('floor'), (id) => {
  const a = AGENTS[id];
  toast(`${a.name}, ${a.role}: ${office.where(id)}`);
  $('say').value = a.starter;
  $('say').focus({ preventScroll: true });
});

function show(view) {
  for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== `v-${view}`;
  for (const b of document.querySelectorAll('.tabs [data-v]')) b.dataset.v === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (view !== 'video') pause();
  if (view !== 'media') setPick(-1);
  return view === 'connect' ? loadAccounts() : null;
}
document.querySelector('.tabs').onclick = (e) => { const v = e.target.closest('[data-v]')?.dataset.v; if (v) show(v); };

/** Isang trabaho lang sa isang pagkakataon; may Itigil na pindutan. */
async function work(label, fn) {
  if (job) { toast('The team is still working. Tap Stop to cancel.'); return null; }
  job = new AbortController();
  $('busy-text').textContent = label;
  $('busy-bar').removeAttribute('value');
  $('busy').hidden = false;
  try { return await fn(job.signal); } catch (e) {
    if (job.signal.aborted) say('sachi', 'I stopped the work.', 'done');
    else say('sachi', await explain(e), 'warn');
    return null;
  } finally {
    job = null;
    $('busy').hidden = true;
    for (const id of Object.keys(AGENTS)) office.set(id, 'done');
  }
}
$('busy-stop').onclick = () => job?.abort();

/** Tumatanggap ng utos (boses o type) at ibinabalik ang sasabihin ni Sachi. */
async function command(text) {
  bubble('me', text);
  if (job) {
    if (/^(tigil|itigil|stop|cancel|tama na|hinto|ihinto)/i.test(text)) { job.abort(); return 'Okay, stopping.'; }
    const r = 'The team is still working. Say stop to cancel.';
    bubble('sachi', r); return r;
  }
  const plan = await work('Sachi: Thinking…', () => { say('sachi', 'Thinking…', 'work'); return route(cfg(), text, history.slice(-10), project, say); });
  if (!plan) return '';
  const { action, topic, scene } = plan;
  const reply = (fallback) => {
    const r = plan.reply || fallback;
    say('sachi', r);
    history.push({ role: 'user', content: text }, { role: 'assistant', content: r });
    return r;
  };
  const reply2 = (r) => { plan.reply = ''; return reply(r); };
  const NEEDS_PROJECT = ['scene_media', 'edit_script', 'publish', 'studio', 'preview', 'export'];
  if (NEEDS_PROJECT.includes(action) && !project?.scenes.length) return reply2("We don't have a video yet. Give me a topic first.");

  switch (action) {
    case 'make_video':
      if (!topic) return reply2('What is the title or topic of the video?');
      reply(`Got it! We're making a video about ${topic}. Team, let's go!`);
      return (await makeVideo(topic)) || '';
    case 'research': {
      if (!topic) return reply2('What should Nofie research?');
      reply("Okay, I'll hand it to Nofie.");
      const r = await work('', () => research(cfg(), topic, say));
      if (!r) return '';
      const short = r.text.replace(/\s+/g, ' ').slice(0, 700);
      bubble('nofie', short + (r.text.length > 700 ? '…' : ''));
      return short.slice(0, 280);
    }
    case 'find_media':
      if (!topic) return reply2('Which images or videos should Bruno look for?');
      show('media'); $('media-q').value = topic;
      reply(`Bruno is looking for ${topic}.`);
      return findMedia(topic);
    case 'scene_media': {
      const s = project.scenes[scene - 1];
      if (!s) return reply2(`The video only has ${project.scenes.length} scenes.`);
      if (!topic) return reply2(`What should replace scene ${scene}?`);
      reply(`Bruno is replacing scene ${scene}.`);
      const old = s.media;
      Object.assign(s, { query: topic, media: null, trim: 0 });
      const flat = project.format === '2d';
      if (flat) s.shot = cleanShot({ ...direct(topic, [{ narration: topic }])[0], cast: s.shot.cast, board: true });
      await work('', () => visuals(cfg(), project, say, { only: [s] }));
      if (flat) { await changed(); show('video'); return 'Done, the scene is replaced.'; }
      if (!s.media) s.media = old;
      await changed(); show('video');
      return s.media !== old ? 'Done, the scene is replaced.' : "I couldn't find a replacement, so I kept the old one.";
    }
    case 'edit_script': {
      reply('Okay, Cloud will fix it.');
      const out = await work('', () => editScript(cfg(), project, topic || text, say));
      if (!out) return '';
      Object.assign(project, out, { pack: null });
      if (project.format === '2d') ensureShots(project);
      await work('', () => visuals(cfg(), project, say));
      await changed(); show('video');
      return 'The script is updated. Check the Video tab.';
    }
    case 'publish':
      reply("Okay, Oreo's on it.");
      await makePack();
      return 'Captions and hashtags are ready.';
    case 'studio':
      show('publish'); $('studio').scrollIntoView();
      return reply('The Blender, Lemo-Opuscar and Pinoy Animated Shorts prompts are in the Publish tab. Copy one and paste it into Claude Code.');
    case 'preview':
      show('video'); reply('Here is the video.'); setTimeout(play, 300);
      return '';
    case 'export':
      show('video');
      return reply('Tap Export video below, and keep the app open while it saves.');
    case 'stop':
      return reply("The team isn't working on anything right now.");
    default:
      return reply("I'm Sachi, the manager. Tell me a title or topic and we'll make you a video. You can also say “find images of Mayon” or “change scene 2 to a volcano”.");
  }
}

async function makeVideo(topic) {
  let done;
  await work('', async () => { done = await produce(cfg(), topic, say, (p) => { project = p; changed(); }); });
  if (!done) return "The video wasn't finished. The chat shows why.";
  await changed();
  const missing = done.format === '2d' ? 0 : done.scenes.filter((x) => !x.media).length;
  const r = missing
    ? `The script for “${done.title}” is ready, but scenes without a visual: ${missing}. In the Video tab, tap Fill missing visuals.`
    : `“${done.title}” is done! See it in the Video tab. You can edit it before exporting.`;
  say('sachi', r);
  return r;
}

$('composer').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('say').value.trim();
  if (!text) return;
  $('say').value = ''; $('say').blur();
  await command(text);
};

/* ---------- Usapan gamit ang boses ---------- */
let talking = false;
const talkState = (cls, text) => { $('talk').className = `talk ${cls}`; $('talk-state').textContent = text; };
$('talk-orb').innerHTML = avatar('sachi');
async function talk() {
  if (!voice.canListen) { toast('This browser has no speech recognition. Use your keyboard mic, or open the app in Chrome (Android) or Safari (iPhone).'); show('office'); $('say').focus(); return; }
  if (talking) return;
  talking = true;
  voice.unlock();
  await minding(); // isa lang ang puwedeng gumamit ng mic
  pause(); show('office');
  $('talk').hidden = false; $('talk-end').focus();
  let turns = 0;
  try {
    do {
      talkState('listening', 'Sachi is listening'); $('talk-text').textContent = 'Say a title or topic…';
      const heard = await voice.listen(settings.voiceLang, (t) => { $('talk-text').textContent = t; });
      if (!talking) break;
      if (!heard) { if (!turns) toast("I didn't hear anything. Try again."); break; }
      turns++;
      talkState('', 'The team is working');
      $('talk').hidden = true;
      const r = await command(heard);
      if (!talking) break;
      if (r && settings.speak) {
        $('talk').hidden = false; talkState('speaking', 'Sachi'); $('talk-text').textContent = r;
        await voice.speak(r, 'en-US');
      }
    } while (talking && settings.handsFree && settings.speak && !player.playing && !$('v-office').hidden);
  } catch (e) { toast(e.message); }
  endTalk();
}
function endTalk() { talking = false; voice.stopListening(); voice.hush(); $('talk').hidden = true; minding(); }
$('mic').onclick = () => (job ? show('office') : talk());
$('talk-end').onclick = endTalk;
$('talk-orb').onclick = () => { voice.stopListening(false); voice.hush(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('talk').hidden) endTalk(); });

/* ---------- Pitik ng daliri ---------- */
let ear = null; // ang nakabukas na mic, o ang pangakong bubuksan ito
let noEar = false; // tinanggihan ang mic: huwag nang magtanong ulit hangga't hindi binubuksan muli ang app
function onSnap() { if (!$('v-office').hidden) toast('Everyone to your desks!'); office.gather(); }
/** Bukas lang ang tainga habang nasa harap ang app at walang ibang gumagamit ng mic. */
async function minding() {
  const want = () => settings.snaps && !noEar && !document.hidden && !talking && !recording;
  if (!want()) { const old = ear; ear = null; (await old)?.stop(); return; }
  if (ear) return;
  const mine = (ear = listenForSnaps(onSnap).catch((e) => {
    noEar = true;
    if (e.name === 'NotAllowedError') toast(HOME ? "The microphone isn't available here, so finger snaps are off." : 'Microphone is off. Allow it to use voice and finger snaps.');
    return null;
  }));
  const got = await mine;
  if (ear !== mine) got?.stop();
}
document.addEventListener('visibilitychange', minding);

/* ---------- Media ---------- */
function setPick(i) {
  pickFor = i;
  $('media-note').textContent = i >= 0 ? `Pick a replacement for scene ${i + 1}.` : 'Find videos and images you can use.';
}
$('platforms').append(...PLATFORMS.map(([name, url]) => el('a', { textContent: name, target: '_blank', rel: 'noopener', href: url(''), onclick() { this.href = url(encodeURIComponent($('media-q').value || project?.title || '')); } })));
let mediaJob;
async function findMedia(q) {
  mediaJob?.abort();
  const mine = (mediaJob = new AbortController());
  $('grid').replaceChildren(el('p', { textContent: 'Searching…' }));
  try {
    const { items, errors } = await searchMedia(q, { kind: mediaKind, pexelsKey: settings.pexelsKey, portrait: cfg().portrait, signal: mine.signal });
    $('grid').replaceChildren(...items.map((m) => el('button', { className: 'pick', title: m.title, onclick: () => useMedia(m) },
      el('img', { src: m.thumb, alt: m.title, loading: 'lazy', referrerPolicy: 'no-referrer' }),
      el('span', { textContent: `${m.kind === 'video' ? 'Video' : 'Image'} · ${m.license}` }))));
    if (!items.length) $('grid').append(el('p', { textContent: errors.length ? `Couldn't connect: ${errors.join('; ')}` : 'Nothing found. Try fewer or simpler words.' }));
    else if (errors.length) toast(`One source didn't answer: ${errors[0]}`);
    return items.length ? `I found ${items.length}. Pick the one you like.` : 'I found nothing. Try different words.';
  } catch (e) {
    if (!mine.signal.aborted) $('grid').replaceChildren(el('p', { textContent: e.message }));
    return '';
  }
}
$('media-form').onsubmit = (e) => { e.preventDefault(); const q = $('media-q').value.trim(); if (q) { $('media-q').blur(); findMedia(q); } };
$('media-kind').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  mediaKind = b.dataset.k;
  for (const x of $('media-kind').children) x.setAttribute('aria-pressed', x === b);
  if ($('media-q').value.trim()) findMedia($('media-q').value.trim());
};
const blankProject = (title = 'New video', format = 'footage') => ({ title, format, ratio: '9:16', look: 'natural', sources: [], music: null, musicVolume: 0.25, pack: null, style: 'caption-news', scenes: [] });
const blankScene = () => ({ narration: '', caption: '', query: '', seconds: 4, media: null, voice: null, trim: 0 });
async function place(items) {
  project ||= blankProject($('media-q').value.trim() || undefined);
  let at = pickFor;
  for (const media of items) {
    const scene = project.scenes[at] || project.scenes[project.scenes.push(blankScene()) - 1];
    Object.assign(scene, { media, trim: 0 }); at = -1;
    if (project.format === '2d') { ensureShots(project); scene.shot.board = true; }
  }
  setPick(-1);
  await changed(); show('video');
}
async function useMedia(m) {
  const got = await work(`Bruno: Getting “${m.title.slice(0, 40)}”`, (signal) => download(m, signal));
  if (got) place([got]); else toast("Couldn't get that file. Pick another one.");
}
$('upload').onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  const ok = files.filter((f) => /^(image|video)\//.test(f.type));
  if (ok.length) place(ok.map((f) => ({ id: `up-${crypto.randomUUID()}`, kind: f.type.split('/')[0], title: f.name, author: '', license: 'Own upload', link: '', source: 'Phone', blob: f })));
};

/* ---------- Mga 3D model ---------- */
let myModels = [];
async function keepModels() {
  setMine(myModels); renderModels();
  try { await saveModels(myModels); } catch { toast('Browser storage is full, so this model lasts only while the app is open.'); }
}
$('glb').onchange = async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  let added = '';
  for (const f of files) {
    try {
      const info = await readGLB(f);
      const id = `my-${crypto.randomUUID()}`;
      const { size } = await (await toon()).loadModel(id, await f.arrayBuffer());
      myModels.push({ id, ...info, size, turn: 0, blob: new Blob([f], { type: 'model/gltf-binary' }) });
      added = info.name;
    } catch (err) { toast(err.message || `Couldn't open ${f.name}.`); }
  }
  if (added) { await keepModels(); toast(`${added} is ready. Pick it under Storyboard, 3D model.`); if (project) changed(); }
};
function renderModels() {
  $('models').replaceChildren(...Object.entries(MODELS_3D).map(([id, m]) => {
    const row = el('li', {}, el('b', { textContent: m.name }));
    if (!isMine(id)) { row.append(el('small', { textContent: m.credit ? `Built in. By ${m.credit.author}, ${m.credit.license}` : 'Built in' })); return row; }
    const mine = myModels.find((x) => x.id === id);
    const set = async (key, value) => { mine[key] = value; (await toon()).dropModel(id); await keepModels(); if (project) changed(); };
    row.append(el('small', { textContent: m.credit ? `By ${m.credit.author}, ${m.credit.license}` : 'Yours' }), el('div', { className: 'acts' },
      el('label', {}, 'Size (m)', el('input', { type: 'number', min: 0.2, max: 12, step: 0.1, value: m.size, onchange: (e) => set('size', Math.min(12, Math.max(0.2, Number(e.target.value) || 2))) })),
      el('button', { className: 'btn alt', textContent: 'Turn 90°', onclick: () => set('turn', (m.turn + 90) % 360) }),
      el('button', { className: 'btn alt', textContent: 'Remove', onclick: async () => { myModels = myModels.filter((x) => x.id !== id); (await toon()).dropModel(id); await keepModels(); if (project) changed(); } })));
    return row;
  }));
}

/* ---------- Video ---------- */
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveProject(project).catch(() => toast('Browser storage is full. The project is not being saved, so export it now.')), 400);
}
async function refresh() {
  $('seek').max = player.project ? player.duration : 1;
  const bad = await player.setProject(project);
  if (project.format === '2d' && !player.playing) {
    $('scenes').querySelectorAll('.pick img').forEach((img, i) => { if (project.scenes[i]) img.src = player.thumb(project.scenes[i]); });
    player.draw(player.t);
  }
  $('seek').max = player.duration; tick(Math.min(player.t, player.duration));
  for (const [i, why] of bad) toast(`Scene ${i + 1}: ${why}`);
}
async function changed() { pause(); render(); save(); await refresh(); }
function tick(t) { $('seek').value = t; $('clock').textContent = `${clock(t)} / ${clock(player.duration)}`; }

function render() {
  const any = Boolean(project?.scenes.length);
  $('video-empty').hidden = any; $('video-main').hidden = !any;
  renderPack();
  if (!any) return;
  $('title').value = project.title; $('format').value = project.format || 'footage'; $('ratio').value = project.ratio; $('look').value = project.look;
  $('music-vol').value = project.musicVolume; $('music-off').hidden = !project.music;
  const flat = project.format === '2d';
  if (flat) ensureShots(project);
  $('fill').hidden = !project.scenes.some((s) => needsMedia(project, s));
  $('scenes').replaceChildren(...project.scenes.map((s, i) => {
    const choose = () => { show('media'); setPick(i); if (s.query) { $('media-q').value = s.query; findMedia(s.query); } };
    const pic = el('button', { className: 'pick', ariaLabel: flat ? `Show scene ${i + 1}` : `Change the visual of scene ${i + 1}`, onclick: flat ? () => { pause(); const t = player.startOf(i) + Math.min(1.5, s.seconds / 2); player.draw(t); tick(t); $('screen').scrollIntoView({ block: 'center', behavior: 'smooth' }); } : choose });
    if (flat) pic.append(el('img', { alt: '' }), el('span', { textContent: SETS[s.shot.set] }));
    else if (s.media?.thumb) pic.append(el('img', { src: s.media.thumb, alt: '', referrerPolicy: 'no-referrer' }));
    if (!flat) pic.append(s.media ? el('span', { textContent: s.media.kind === 'video' ? 'Video' : 'Image' }) : 'Choose a visual');
    const edit = (key) => (e) => { s[key] = e.target.value; save(); player.draw(player.startOf(i) + 0.5); };
    const cap = el('input', { value: s.caption, placeholder: flat ? 'Short label at the top (up to 5 words)' : 'On-screen caption', ariaLabel: `Caption for scene ${i + 1}`, oninput: edit('caption') });
    const nar = el('textarea', { value: s.narration, placeholder: 'What the narrator says', ariaLabel: `Narration for scene ${i + 1}`, oninput: edit('narration'), onchange: () => { if (!s.voice && s.narration) { s.seconds = readSeconds(s.narration); changed(); } } });
    const secs = el('input', { type: 'number', min: 1, max: 60, step: 0.5, value: s.seconds, onchange: (e) => { s.seconds = Math.min(60, Math.max(1, Number(e.target.value) || 4)); changed(); } });
    const rec = el('button', { className: `btn ${recording?.scene === s ? 'rec' : 'alt'}`, textContent: recording?.scene === s ? 'Finish' : s.voice ? 'Voice: redo' : 'Record voice', onclick: () => toggleRecord(s) });
    const acts = el('div', { className: 'acts' }, el('label', {}, 'Seconds', secs), rec);
    if (s.voice) acts.append(el('button', { className: 'btn alt', textContent: 'Remove voice', onclick: () => { s.voice = null; changed(); } }));
    if (flat && s.shot.board) acts.append(el('button', { className: 'btn alt', textContent: s.media ? 'Change picture' : 'Choose picture', onclick: choose }));
    if (s.media?.kind === 'video') acts.append(el('label', {}, 'Clip start', el('input', { type: 'number', min: 0, step: 0.5, value: s.trim || 0, onchange: (e) => { s.trim = Math.max(0, Number(e.target.value) || 0); const v = player.els.get(s)?.el; if (v) { s.trim = Math.min(s.trim, Math.max(0, v.duration - 0.5) || 0); v.currentTime = s.trim; } changed(); } })));
    const move = (d) => () => { project.scenes.splice(i, 1); project.scenes.splice(i + d, 0, s); changed(); };
    acts.append(
      el('button', { className: 'btn alt', textContent: 'Move up', disabled: i === 0, onclick: move(-1) }),
      el('button', { className: 'btn alt', textContent: 'Move down', disabled: i === project.scenes.length - 1, onclick: move(1) }),
      el('button', { className: 'btn alt', textContent: 'Delete', onclick: () => { project.scenes.splice(i, 1); changed(); } }));
    return el('li', { className: 'scene' }, pic, el('div', { className: 'fields' }, cap, nar), ...(flat ? [shotEditor(s, i)] : []), acts);
  }));
}

/** Storyboard ng isang scene: lugar, langit, 3D model, camera, effect at mga tauhan. */
const openBoards = new WeakSet();
function shotEditor(s, i) {
  const { shot } = s;
  const pick = (label, map, value, set) => {
    const sel = el('select', { ariaLabel: `${label}, scene ${i + 1}`, onchange: () => { set(sel.value); changed(); } }, ...Object.entries(map).map(([k, v]) => el('option', { value: k, textContent: v.name || v })));
    sel.value = value;
    return el('label', {}, label, sel);
  };
  const board = el('input', { type: 'checkbox', checked: shot.board, onchange: () => { shot.board = board.checked; changed(); } });
  const people = [0, 1, 2].slice(0, shot.cast.length + 1).map((n) => {
    const c = shot.cast[n];
    const free = Object.fromEntries(Object.entries(CAST).filter(([k]) => k === c?.who || !shot.cast.some((o) => o.who === k)));
    const who = pick(`Character ${n + 1}`, n ? { '': 'None', ...free } : free, c?.who || '', (v) => { if (!v) shot.cast.splice(n, 1); else if (c) c.who = v; else shot.cast.push({ who: v, act: 'idle', mood: 'happy' }); });
    return el('div', { className: 'who' }, who, ...(c ? [pick('Doing', ACTS, c.act, (v) => { c.act = v; }), pick('Feeling', MOODS, c.mood, (v) => { c.mood = v; })] : []));
  });
  const box = el('details', { className: 'board', open: openBoards.has(s), ontoggle: () => (box.open ? openBoards.add(s) : openBoards.delete(s)) },
    el('summary', { textContent: 'Storyboard' }),
    el('div', { className: 'who' }, pick('Place', SETS, shot.set, (v) => { shot.set = v; }), pick('Sky', SKIES, shot.sky, (v) => { shot.sky = v; }), pick('3D model', { none: 'None', ...MODELS_3D }, shot.vehicle, (v) => { shot.vehicle = v; }),
      pick('Camera', CAMERAS, shot.camera, (v) => { shot.camera = v; }), pick('Effect', EFFECTS, shot.effect, (v) => { shot.effect = v; }), el('label', { className: 'check' }, board, 'Show a picture')),
    ...people);
  return box;
}

async function toggleRecord(scene) {
  if (recording) {
    const r = recording; recording = null; setTimeout(minding, 1500);
    const blob = await r.handle.stop();
    try { const d = await audioSeconds(blob); r.scene.voice = blob; r.scene.seconds = Math.max(1, Math.ceil((d + 0.3) * 2) / 2); } catch { toast('That recording is too short. Try again.'); }
    changed(); return;
  }
  pause();
  recording = { scene }; await minding();
  try { recording.handle = await voice.recordVoice(); render(); } catch {
    recording = null; minding();
    toast("Couldn't open the microphone. Allow Microphone in your phone's settings for this app or browser.");
  }
}

function pause() { player.stop(); voice.hush(); $('v-video').classList.remove('playing'); }
async function play() {
  if (!project || job || recording) return;
  if (player.playing) return pause();
  $('v-video').classList.add('playing');
  const from = player.t >= player.duration - 0.1 ? 0 : player.t;
  try { await player.play({ from }); } catch (e) { pause(); toast(`Couldn't play: ${e.message}`); }
}
player.onTick = tick;
player.onEnd = pause;
player.onScene = (i) => { const s = project.scenes[i]; if (settings.speak && !s.voice && s.narration) voice.speak(s.narration, 'en-US'); };
$('play').onclick = $('screen').onclick = play;
$('seek').oninput = (e) => { pause(); const t = Number(e.target.value); player.draw(t); tick(t); };
$('blank').onclick = () => { project = blankProject(undefined, settings.format); project.scenes.push(blankScene()); changed(); };
$('add-scene').onclick = () => { project.scenes.push(blankScene()); changed(); };
$('title').onchange = (e) => { project.title = e.target.value.trim() || 'New video'; save(); renderPack(); };
$('format').onchange = (e) => { project.format = settings.format = e.target.value; saveSettings(settings); changed(); };
$('ratio').onchange = (e) => { project.ratio = e.target.value; changed(); };
$('look').onchange = (e) => { project.look = e.target.value; changed(); };
$('music-vol').onchange = (e) => { project.musicVolume = Number(e.target.value); save(); };
$('music').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { project.music = f; changed(); } };
$('music-off').onclick = () => { project.music = null; changed(); };
$('fill').onclick = async () => { await work('', () => visuals(cfg(), project, say)); changed(); };

let finished = null; // {blob, name}
$('export').onclick = async () => {
  if (recording) return toast('Finish the recording first.');
  pause();
  const blob = await work('Bruno: Exporting the video. Please stay on this screen.', (signal) => player.export((p) => { $('busy-bar').value = p; }, signal));
  await refresh();
  if (!blob) { toast("The export didn't finish. See Sachi's message in the Office."); return; }
  finished = { blob, name: `${project.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50) || 'video'}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}` };
  $('export-note').replaceChildren(`Ready: ${finished.name} (${(blob.size / 1e6).toFixed(1)} MB) `, el('button', { id: 'save-file', className: 'btn wide', textContent: 'Save or share', onclick: saveFile }));
  $('save-file').scrollIntoView({ block: 'center' });
};
async function saveFile() {
  if (HOME) { try { if (await saveAccountFile(finished.blob, finished.name)) toast('Saved.'); } catch (e) { toast(e.message); } return; }
  const file = new File([finished.blob], finished.name, { type: finished.blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: project.title }); return; } catch (e) { if (window.AndroidOffice) toast(e.message); if (window.AndroidOffice || e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = el('a', { href: url, download: file.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- Publish ---------- */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch { toast("Couldn't copy. Press and hold the text instead."); }
}
async function makePack() {
  const pack = await work('', () => marketing(cfg(), project, say));
  if (pack) project.pack = pack;
  await changed(); show('publish');
}
function renderPack() {
  const any = Boolean(project?.scenes.length);
  $('studio').hidden = !any;
  if (any) $('style').value = project.style;
  const p = project?.pack;
  if (!any || !p) {
    $('pack').replaceChildren(any ? el('button', { className: 'btn wide', textContent: 'Make a publishing pack', onclick: makePack }) : el('p', { className: 'hint', textContent: "Oreo will make a publishing pack once there's a video." }));
    return;
  }
  const row = (text) => el('div', { className: 'copy' }, el('p', { textContent: text }), el('button', { className: 'btn alt', textContent: 'Copy', onclick: () => copy(text) }));
  const credits = creditsText(project, MODELS_3D);
  $('pack').replaceChildren(
    el('h3', { textContent: 'Title' }), ...p.titles.map(row),
    el('h3', { textContent: 'Description and hashtags' }), row(`${p.description}\n\n${p.hashtags.join(' ')}`),
    ...(credits ? [el('h3', { textContent: 'Credits (include in the description)' }), row(credits)] : []),
    el('h3', { textContent: "Oreo's tip" }), el('p', { textContent: p.tip }),
    el('button', { className: 'btn alt wide', textContent: 'Make a new one', onclick: makePack }));
}
$('style').append(...STYLES.map(([value, textContent]) => el('option', { value, textContent })));
$('style').onchange = (e) => { project.style = e.target.value; save(); };
$('copy-opuscar').onclick = () => copy(opuscarPrompt(project));
$('copy-blender').onclick = () => copy(blenderPrompt(project));
$('copy-shorts').onclick = () => { ensureShots(project); copy(shortsPrompt({ ...project, format: '2d' })); };

/* ---------- Settings ---------- */
$('set-ai').append(...Object.entries(PROVIDERS).map(([value, p]) => el('option', { value, textContent: p.label })));
let draft; // hiwalay na kopya para hindi mawala ang key kapag nagpalit ng provider bago i-save
const fillModels = (models, pick) => {
  if (!models.some(([id]) => id === pick)) models = [[pick, pick], ...models];
  $('set-model').replaceChildren(...models.map(([value, textContent]) => el('option', { value, textContent })));
  $('set-model').value = pick;
};
function keepDraft() {
  const key = $('set-key').value.trim();
  if (draft.ai === 'claude') Object.assign(draft, { claudeKey: key, model: $('set-model').value });
  else { draft.freeKeys[draft.ai] = key; draft.freeModels[draft.ai] = $('set-model').value; }
}
function showProvider() {
  const p = PROVIDERS[draft.ai];
  $('set-ai').value = draft.ai; $('ai-note').textContent = p.note; $('ai-keys').href = p.keys;
  $('set-key').placeholder = p.hint; $('set-key').value = (draft.ai === 'claude' ? draft.claudeKey : draft.freeKeys[draft.ai]) || '';
  fillModels(draft.ai === 'claude' ? MODELS : [], modelOf(draft));
  $('key-result').textContent = 'Without a key, the team uses Wikipedia and a simple template.';
}
$('set-ai').onchange = () => { keepDraft(); draft.ai = $('set-ai').value; showProvider(); };
$('key-test').onclick = async () => {
  const key = $('set-key').value.trim();
  if (!key) { $('key-result').textContent = 'Enter a key first.'; return; }
  const id = draft.ai;
  $('key-test').disabled = true; $('key-result').textContent = 'Testing…';
  try {
    const { models, best } = await testKey(id, key);
    if (draft.ai !== id) return;
    if (id !== 'claude' && models.length) fillModels(models, models.some(([m]) => m === $('set-model').value) ? $('set-model').value : best);
    $('key-result').textContent = 'The key works. Tap Save.';
  } catch (e) { if (draft.ai === id) $('key-result').textContent = await explain(e); } finally { $('key-test').disabled = false; renderLog(); }
};
$('open-settings').onclick = () => {
  draft = structuredClone(settings);
  if (!HOME) showProvider();
  $('set-pexels').value = settings.pexelsKey;
  $('set-lang').value = settings.voiceLang; $('set-snaps').checked = settings.snaps; $('set-speak').checked = settings.speak; $('set-hands').checked = settings.handsFree; $('set-grafana').checked = settings.grafana;
  renderLog();
  $('settings').showModal();
};
$('settings').onsubmit = () => {
  if (!HOME) keepDraft();
  Object.assign(settings, draft, { pexelsKey: $('set-pexels').value.trim(), voiceLang: $('set-lang').value, snaps: $('set-snaps').checked, speak: $('set-speak').checked, handsFree: $('set-hands').checked, grafana: $('set-grafana').checked });
  setGrafana(settings.grafana);
  showPlan(); noEar = false; minding();
  toast(saveSettings(settings) ? 'Saved.' : "This browser can't save settings; they last while the app is open.");
};
function renderLog() {
  const rows = readLog().reverse().slice(0, 50).map((e) => el('li', {
    className: e.level === 'error' ? 'bad' : '',
    textContent: `${new Date(e.t).toLocaleTimeString()} · ${e.service} · ${e.status || 'no connection'} · ${e.ms} ms${e.tokens_out ? ` · ${e.tokens_in + e.tokens_out} tokens` : ''}${e.usd ? ` · ~$${e.usd.toFixed(4)}` : ''}`,
  }));
  $('log-list').replaceChildren(...(rows.length ? rows : [el('li', { textContent: 'No calls yet.' })]));
}
$('log-clear').onclick = () => { clearLog(); renderLog(); };

/* ---------- Mga account ---------- */
const phoneApp = window.AndroidOffice; // APK lang: may sariling address ng server
$('server-box').hidden = !phoneApp;
if (phoneApp) $('server').value = phoneApp.server();
const STATUS = { connected: 'Connected', expired: 'Needs reconnecting' };
const connectError = (e) => {
  if (!(e instanceof ConnectError)) throw e;
  if (e.status === 401) { settings.officePass = ''; saveSettings(settings); $('accounts').hidden = true; }
  $('pass-form').hidden = !phoneApp && (Boolean(settings.officePass) || e.status === 404);
  $('connect-msg').textContent = phoneApp && e.status === 404 ? 'No AI Office server at that address. Enter the workers.dev link from your Cloudflare setup.' : e.message;
};
async function loadAccounts() {
  $('pass-form').hidden = Boolean(settings.officePass);
  if (!settings.officePass) return null;
  $('connect-msg').textContent = 'Checking your accounts…';
  try {
    const state = await api(settings.officePass);
    $('accounts').replaceChildren(...Object.entries(ACCOUNTS).map(([id, a]) => accountRow(id, a, state[id])));
    $('accounts').hidden = false;
    $('connect-msg').textContent = '';
    return state;
  } catch (e) { connectError(e); return null; }
}
function accountRow(id, a, status) {
  const on = status === 'connected';
  const btn = el('button', { className: `btn${on ? ' alt' : ''}`, textContent: on ? 'Disconnect' : 'Connect', ariaLabel: `${on ? 'Disconnect' : 'Connect'} ${a.label}` });
  btn.onclick = async () => {
    if (on && !confirm(`Disconnect ${a.label}?`)) return;
    btn.disabled = true;
    try {
      if (on) { await api(settings.officePass, `/${id}`, 'DELETE'); await loadAccounts(); return; }
      const { url } = await api(settings.officePass, `/${id}/connect`, 'POST');
      if (!url?.startsWith('https://')) throw new ConnectError("Composio didn't return a login link.");
      btn.disabled = !phoneApp;
      location.href = url; // babalik dito na may ?connect=…
    } catch (e) { connectError(e); btn.disabled = false; }
  };
  const row = el('li');
  row.innerHTML = `<svg viewBox="0 0 24 24" style="background:${a.color}" aria-hidden="true"><path d="${a.icon}"/></svg>`;
  const text = el('div');
  text.append(el('b', { textContent: a.label }), el('small', { textContent: STATUS[status] || a.note, className: on ? 'on' : '' }));
  row.append(text, btn);
  return row;
}
$('pass-form').onsubmit = (e) => {
  e.preventDefault();
  if (phoneApp) {
    $('server').value = phoneApp.setServer($('server').value);
    if (!$('server').value) { $('connect-msg').textContent = 'Enter your server address, like ai-office.your-name.workers.dev.'; return; }
  }
  settings.officePass = $('office-pass').value; $('office-pass').value = '';
  saveSettings(settings); loadAccounts();
};
window.addEventListener('pageshow', (e) => { if (e.persisted && !$('v-connect').hidden) loadAccounts(); });
// Sa APK, sa browser nagla-log in; pagbalik sa app, tingnan ulit.
if (phoneApp) document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('v-connect').hidden) loadAccounts(); });
async function backFromLogin() {
  const id = new URLSearchParams(location.search).get('connect');
  if (!Object.hasOwn(ACCOUNTS, id || '')) return;
  window.history.replaceState(null, '', location.pathname);
  const state = await show('connect'); // ang server ang tinatanong, hindi ang laman ng link
  if (state) toast(state[id] === 'connected' ? `${ACCOUNTS[id].label} is connected.` : `${ACCOUNTS[id].label} wasn't connected.`);
}

/* ---------- Simula ---------- */
// Walang key: ialok ang claude.ai edition, na gumagamit ng plan ng user.
const showPlan = () => { $('plan').hidden = HOME || Boolean(keyOf(settings)); };
showPlan();
if (HOME) ready().then((ok) => { if (!ok) bubble('sachi', "Claude isn't available here. Open this page in claude.ai while signed in.", { warn: true }); });
bubble('sachi', 'Hi! Say or type a title or topic, like “Make a video about Mayon Volcano.” Snap your fingers and we all run to our desks.');
renderModels();
loadModels().then((m) => { myModels = m; setMine(m); renderModels(); }).catch(() => {}).then(loadProject).then((p) => { if (p && !project) { project = p; render(); refresh(); } }).catch(() => {});
render();
Promise.all(['800 40px "Baloo 2"', '900 40px Montserrat'].map((f) => document.fonts?.load(f))).then(() => project && !player.playing && player.draw(player.t)).catch(() => {});
backFromLogin();
// Hinihingi ang mic pagbukas ng app; sa claude.ai, sa unang pindot dahil iyon ang pinapayagan doon.
if (HOME) addEventListener('pointerdown', minding, { once: true }); else minding();
if (!HOME && 'serviceWorker' in navigator && !phoneApp) navigator.serviceWorker.register('sw.js').catch(() => {});
