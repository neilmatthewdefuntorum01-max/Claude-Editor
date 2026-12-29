import { AGENTS, editScript, marketing, produce, research, route, visuals } from './agents.js';
import { avatar } from './characters.js';
import { blenderPrompt, opuscarPrompt } from './bridge.js';
import { creditsText, readSeconds } from './brain.js';
import { explain, MODELS } from './claude.js';
import { audioSeconds, Player } from './editor.js';
import { download, PLATFORMS, searchMedia } from './media.js';
import { loadProject, loadSettings, saveProject, saveSettings } from './store.js';
import { STYLES } from './styles.js';
import * as voice from './voice.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const settings = loadSettings();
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
  const desk = document.querySelector(`[data-agent=${agent}]`);
  desk.classList.toggle('work', state === 'work');
  desk.classList.toggle('done', state === 'done');
  if (state === 'work') { $('busy-text').textContent = `${AGENTS[agent].name}: ${text}`; return; }
  bubble(agent, text, { warn: state === 'warn', ...extra });
}
$('desks').innerHTML = Object.entries(AGENTS).map(([id, a]) => `<button class="desk" data-agent="${id}">${avatar(id)}<span class="table">${a.name}</span><small>${a.role.replace('&', '&amp;')}</small></button>`).join('');
$('desks').onclick = (e) => {
  const d = e.target.closest('.desk');
  if (!d) return;
  $('say').value = AGENTS[d.dataset.agent].starter;
  $('say').focus();
};

function show(view) {
  for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== `v-${view}`;
  for (const b of document.querySelectorAll('.tabs [data-v]')) b.dataset.v === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (view !== 'video') pause();
  if (view !== 'media') setPick(-1);
}
document.querySelector('.tabs').onclick = (e) => { const v = e.target.closest('[data-v]')?.dataset.v; if (v) show(v); };

/** Isang trabaho lang sa isang pagkakataon; may Itigil na pindutan. */
async function work(label, fn) {
  if (job) { toast('May ginagawa pa ang team. Pindutin ang Itigil kung gusto mong ihinto.'); return null; }
  job = new AbortController();
  $('busy-text').textContent = label;
  $('busy-bar').removeAttribute('value');
  $('busy').hidden = false;
  try { return await fn(job.signal); } catch (e) {
    if (job.signal.aborted) say('sachi', 'Itinigil ko na ang trabaho.', 'done');
    else say('sachi', await explain(e), 'warn');
    return null;
  } finally {
    job = null;
    $('busy').hidden = true;
    document.querySelectorAll('.desk.work').forEach((d) => d.classList.remove('work'));
  }
}
$('busy-stop').onclick = () => job?.abort();

/** Tumatanggap ng utos (boses o type) at ibinabalik ang sasabihin ni Sachi. */
async function command(text) {
  bubble('me', text);
  if (job) {
    if (/^(tigil|itigil|stop|cancel|tama na|hinto|ihinto)/i.test(text)) { job.abort(); return 'Sige, ititigil ko.'; }
    const r = 'May ginagawa pa ang team. Sabihin mong itigil kung gusto mong ihinto.';
    bubble('sachi', r); return r;
  }
  const plan = await work('Sachi: Iniintindi ko…', () => { say('sachi', 'Iniintindi ko…', 'work'); return route(cfg(), text, history.slice(-10), project, say); });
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
  if (NEEDS_PROJECT.includes(action) && !project?.scenes.length) return reply2('Wala pa tayong video. Magsabi ka muna ng topic.');

  switch (action) {
    case 'make_video':
      if (!topic) return reply2('Ano ang title o topic ng video?');
      reply(`Sige! Gagawa tayo ng video tungkol sa ${topic}. Team, simulan na!`);
      return (await makeVideo(topic)) || '';
    case 'research': {
      if (!topic) return reply2('Ano ang gusto mong ipa-research?');
      reply('Sige, ipapasa ko kay Nofie.');
      const r = await work('', () => research(cfg(), topic, say));
      if (!r) return '';
      const short = r.text.replace(/\s+/g, ' ').slice(0, 700);
      bubble('nofie', short + (r.text.length > 700 ? '…' : ''));
      return short.slice(0, 280);
    }
    case 'find_media':
      if (!topic) return reply2('Anong larawan o video ang hahanapin ni Bruno?');
      show('media'); $('media-q').value = topic;
      reply(`Hinahanap na ni Bruno: ${topic}.`);
      return findMedia(topic);
    case 'scene_media': {
      const s = project.scenes[scene - 1];
      if (!s) return reply2(`Hanggang scene ${project.scenes.length} lang ang video.`);
      if (!topic) return reply2(`Ano ang ipapalit sa scene ${scene}?`);
      reply(`Papalitan ni Bruno ang scene ${scene}.`);
      const old = s.media;
      Object.assign(s, { query: topic, media: null, trim: 0 });
      await work('', () => visuals(cfg(), [s], say));
      if (!s.media) s.media = old;
      await changed(); show('video');
      return s.media !== old ? 'Napalitan na.' : 'Wala akong nahanap na ipapalit, kaya ibinalik ko ang dati.';
    }
    case 'edit_script': {
      reply('Sige, aayusin ni Cloud.');
      const out = await work('', () => editScript(cfg(), project, topic || text, say));
      if (!out) return '';
      Object.assign(project, out, { pack: null });
      await work('', () => visuals(cfg(), project.scenes, say));
      await changed(); show('video');
      return 'Nabago na ang script. Tingnan mo sa Video tab.';
    }
    case 'publish':
      reply('Sige, si Oreo na ang bahala.');
      await makePack();
      return 'Handa na ang captions at hashtags.';
    case 'studio':
      show('publish'); $('studio').scrollIntoView();
      return reply('Nasa Publish tab ang utos para sa Blender at Lemo-Opuscar. Kopyahin at i-paste sa Claude Code.');
    case 'preview':
      show('video'); reply('Heto na ang video.'); setTimeout(play, 300);
      return '';
    case 'export':
      show('video');
      return reply('Pindutin ang I-export ang video sa ibaba, at huwag munang umalis sa app habang nagse-save.');
    case 'stop':
      return reply('Wala namang ginagawa ngayon ang team.');
    default:
      return reply('Ako si Sachi, ang manager. Sabihin mo lang ang title o topic at gagawan ka namin ng video. Puwede ring “hanapan mo ako ng larawan ng Mayon” o “palitan ang scene 2 ng bulkan”.');
  }
}

async function makeVideo(topic) {
  let done;
  await work('', async () => { done = await produce(cfg(), topic, say, (p) => { project = p; changed(); }); });
  if (!done) return 'Hindi natapos ang video. Tingnan ang usapan para sa dahilan.';
  await changed();
  const missing = done.scenes.filter((x) => !x.media).length;
  const r = missing
    ? `Handa na ang script ng “${done.title}”, pero ${missing} scene ang wala pang visual. Sa Video tab, pindutin ang Hanapan ang kulang.`
    : `Tapos na ang “${done.title}”! Tingnan mo sa Video tab, puwede mong i-edit bago i-export.`;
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
  if (!voice.canListen) { toast('Walang speech recognition ang browser na ito. Gamitin ang mic ng keyboard, o buksan sa Chrome (Android) o Safari (iPhone).'); show('office'); $('say').focus(); return; }
  if (talking) return;
  talking = true;
  voice.unlock();
  pause(); show('office');
  $('talk').hidden = false; $('talk-end').focus();
  let turns = 0;
  try {
    do {
      talkState('listening', 'Nakikinig si Sachi'); $('talk-text').textContent = 'Sabihin ang title o topic…';
      const heard = await voice.listen(settings.lang, (t) => { $('talk-text').textContent = t; });
      if (!talking) break;
      if (!heard) { if (!turns) toast('Wala akong narinig. Pindutin ulit ang mic.'); break; }
      turns++;
      talkState('', 'Nagtatrabaho ang team');
      $('talk').hidden = true;
      const r = await command(heard);
      if (!talking) break;
      if (r && settings.speak) {
        $('talk').hidden = false; talkState('speaking', 'Si Sachi'); $('talk-text').textContent = r;
        await voice.speak(r, settings.lang);
      }
    } while (talking && settings.handsFree && settings.speak && !player.playing && !$('v-office').hidden);
  } catch (e) { toast(e.message); }
  endTalk();
}
function endTalk() { talking = false; voice.stopListening(); voice.hush(); $('talk').hidden = true; }
$('mic').onclick = () => (job ? show('office') : talk());
$('talk-end').onclick = endTalk;
$('talk-orb').onclick = () => { voice.stopListening(false); voice.hush(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('talk').hidden) endTalk(); });

/* ---------- Media ---------- */
function setPick(i) {
  pickFor = i;
  $('media-note').textContent = i >= 0 ? `Pumili ng ipapalit sa scene ${i + 1}.` : 'Maghanap ng video at larawan na puwedeng gamitin.';
}
$('platforms').append(...PLATFORMS.map(([name, url]) => el('a', { textContent: name, target: '_blank', rel: 'noopener', href: url(''), onclick() { this.href = url(encodeURIComponent($('media-q').value || project?.title || '')); } })));
let mediaJob;
async function findMedia(q) {
  mediaJob?.abort();
  const mine = (mediaJob = new AbortController());
  $('grid').replaceChildren(el('p', { textContent: 'Hinahanap…' }));
  try {
    const { items, errors } = await searchMedia(q, { kind: mediaKind, pexelsKey: settings.pexelsKey, portrait: cfg().portrait, signal: mine.signal });
    $('grid').replaceChildren(...items.map((m) => el('button', { className: 'pick', title: m.title, onclick: () => useMedia(m) },
      el('img', { src: m.thumb, alt: m.title, loading: 'lazy', referrerPolicy: 'no-referrer' }),
      el('span', { textContent: `${m.kind === 'video' ? 'Video' : 'Larawan'} · ${m.license}` }))));
    if (!items.length) $('grid').append(el('p', { textContent: errors.length ? `Hindi makakonekta: ${errors.join('; ')}` : 'Walang nahanap. Subukan ang English o mas maikling salita.' }));
    else if (errors.length) toast(`May source na hindi sumagot: ${errors[0]}`);
    return items.length ? `May ${items.length} akong nahanap. Pumili ka ng gusto mo.` : 'Wala akong nahanap. Subukan ang ibang salita.';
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
const blankProject = (title = 'Bagong video') => ({ title, ratio: '9:16', look: 'natural', sources: [], music: null, musicVolume: 0.25, pack: null, style: 'caption-news', scenes: [] });
const blankScene = () => ({ narration: '', caption: '', query: '', seconds: 4, media: null, voice: null, trim: 0 });
async function place(items) {
  project ||= blankProject($('media-q').value.trim() || undefined);
  let at = pickFor;
  for (const media of items) {
    if (project.scenes[at]) { Object.assign(project.scenes[at], { media, trim: 0 }); at = -1; } else project.scenes.push({ ...blankScene(), media });
  }
  setPick(-1);
  await changed(); show('video');
}
async function useMedia(m) {
  const got = await work(`Bruno: Kinukuha ang “${m.title.slice(0, 40)}”`, (signal) => download(m, signal));
  if (got) place([got]); else toast('Hindi nakuha ang file. Pumili ng iba.');
}
$('upload').onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  const ok = files.filter((f) => /^(image|video)\//.test(f.type));
  if (ok.length) place(ok.map((f) => ({ id: `up-${crypto.randomUUID()}`, kind: f.type.split('/')[0], title: f.name, author: '', license: 'Sariling upload', link: '', source: 'Phone', blob: f })));
};

/* ---------- Video ---------- */
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveProject(project).catch(() => toast('Puno na ang storage ng browser. Hindi nase-save ang project; i-export agad.')), 400);
}
async function refresh() {
  $('seek').max = player.project ? player.duration : 1;
  const bad = await player.setProject(project);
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
  $('title').value = project.title; $('ratio').value = project.ratio; $('look').value = project.look;
  $('music-vol').value = project.musicVolume; $('music-off').hidden = !project.music;
  $('fill').hidden = project.scenes.every((s) => s.media || !s.query);
  $('scenes').replaceChildren(...project.scenes.map((s, i) => {
    const pic = el('button', { className: 'pick', ariaLabel: `Palitan ang visual ng scene ${i + 1}`, onclick: () => { show('media'); setPick(i); if (s.query) { $('media-q').value = s.query; findMedia(s.query); } } });
    if (s.media?.thumb) pic.append(el('img', { src: s.media.thumb, alt: '', referrerPolicy: 'no-referrer' }));
    pic.append(s.media ? el('span', { textContent: s.media.kind === 'video' ? 'Video' : 'Larawan' }) : 'Pumili ng visual');
    const edit = (key) => (e) => { s[key] = e.target.value; save(); player.draw(player.startOf(i) + 0.5); };
    const cap = el('input', { value: s.caption, placeholder: 'Caption sa screen', ariaLabel: `Caption ng scene ${i + 1}`, oninput: edit('caption') });
    const nar = el('textarea', { value: s.narration, placeholder: 'Sasabihin ng narrator', ariaLabel: `Narration ng scene ${i + 1}`, oninput: edit('narration'), onchange: () => { if (!s.voice && s.narration) { s.seconds = readSeconds(s.narration); changed(); } } });
    const secs = el('input', { type: 'number', min: 1, max: 60, step: 0.5, value: s.seconds, onchange: (e) => { s.seconds = Math.min(60, Math.max(1, Number(e.target.value) || 4)); changed(); } });
    const rec = el('button', { className: `btn ${recording?.scene === s ? 'rec' : 'alt'}`, textContent: recording?.scene === s ? 'Tapos na' : s.voice ? 'Boses: ulitin' : 'I-record ang boses', onclick: () => toggleRecord(s) });
    const acts = el('div', { className: 'acts' }, el('label', {}, 'Segundo', secs), rec);
    if (s.voice) acts.append(el('button', { className: 'btn alt', textContent: 'Alisin ang boses', onclick: () => { s.voice = null; changed(); } }));
    if (s.media?.kind === 'video') acts.append(el('label', {}, 'Simula ng clip', el('input', { type: 'number', min: 0, step: 0.5, value: s.trim || 0, onchange: (e) => { s.trim = Math.max(0, Number(e.target.value) || 0); const v = player.els.get(s)?.el; if (v) { s.trim = Math.min(s.trim, Math.max(0, v.duration - 0.5) || 0); v.currentTime = s.trim; } changed(); } })));
    const move = (d) => () => { project.scenes.splice(i, 1); project.scenes.splice(i + d, 0, s); changed(); };
    acts.append(
      el('button', { className: 'btn alt', textContent: 'Itaas', disabled: i === 0, onclick: move(-1) }),
      el('button', { className: 'btn alt', textContent: 'Ibaba', disabled: i === project.scenes.length - 1, onclick: move(1) }),
      el('button', { className: 'btn alt', textContent: 'Burahin', onclick: () => { project.scenes.splice(i, 1); changed(); } }));
    return el('li', { className: 'scene' }, pic, el('div', { className: 'fields' }, cap, nar), acts);
  }));
}

async function toggleRecord(scene) {
  if (recording) {
    const r = recording; recording = null;
    const blob = await r.handle.stop();
    try { const d = await audioSeconds(blob); r.scene.voice = blob; r.scene.seconds = Math.max(1, Math.ceil((d + 0.3) * 2) / 2); } catch { toast('Masyadong maikli ang recording. Subukan ulit.'); }
    changed(); return;
  }
  pause();
  try { recording = { scene, handle: await voice.recordVoice() }; render(); } catch { toast('Hindi mabuksan ang microphone. Payagan ito sa site settings.'); }
}

function pause() { player.stop(); voice.hush(); $('v-video').classList.remove('playing'); }
async function play() {
  if (!project || job || recording) return;
  if (player.playing) return pause();
  $('v-video').classList.add('playing');
  const from = player.t >= player.duration - 0.1 ? 0 : player.t;
  try { await player.play({ from }); } catch (e) { pause(); toast(`Hindi ma-play: ${e.message}`); }
}
player.onTick = tick;
player.onEnd = pause;
player.onScene = (i) => { const s = project.scenes[i]; if (settings.speak && !s.voice && s.narration) voice.speak(s.narration, settings.lang); };
$('play').onclick = $('screen').onclick = play;
$('seek').oninput = (e) => { pause(); const t = Number(e.target.value); player.draw(t); tick(t); };
$('blank').onclick = () => { project = blankProject(); project.scenes.push(blankScene()); changed(); };
$('add-scene').onclick = () => { project.scenes.push(blankScene()); changed(); };
$('title').onchange = (e) => { project.title = e.target.value.trim() || 'Bagong video'; save(); renderPack(); };
$('ratio').onchange = (e) => { project.ratio = e.target.value; changed(); };
$('look').onchange = (e) => { project.look = e.target.value; changed(); };
$('music-vol').onchange = (e) => { project.musicVolume = Number(e.target.value); save(); };
$('music').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { project.music = f; changed(); } };
$('music-off').onclick = () => { project.music = null; changed(); };
$('fill').onclick = async () => { await work('', () => visuals(cfg(), project.scenes, say)); changed(); };

let finished = null; // {blob, name}
$('export').onclick = async () => {
  if (recording) return toast('Tapusin muna ang recording.');
  pause();
  const blob = await work('Bruno: Ine-export ang video. Huwag munang umalis dito.', (signal) => player.export((p) => { $('busy-bar').value = p; }, signal));
  await refresh();
  if (!blob) { toast('Hindi natapos ang export. Tingnan ang mensahe ni Sachi sa Opisina.'); return; }
  finished = { blob, name: `${project.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50) || 'video'}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}` };
  $('export-note').replaceChildren(`Handa na: ${finished.name} (${(blob.size / 1e6).toFixed(1)} MB) `, el('button', { id: 'save-file', className: 'btn wide', textContent: 'I-save o i-share', onclick: saveFile }));
  $('save-file').scrollIntoView({ block: 'center' });
};
async function saveFile() {
  const file = new File([finished.blob], finished.name, { type: finished.blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: project.title }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = el('a', { href: url, download: file.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- Publish ---------- */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Nakopya na.'); } catch { toast('Hindi makopya. Pindutin nang matagal ang text.'); }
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
    $('pack').replaceChildren(any ? el('button', { className: 'btn wide', textContent: 'Gumawa ng publishing pack', onclick: makePack }) : el('p', { className: 'hint', textContent: 'Gagawa si Oreo ng publishing pack kapag may video na.' }));
    return;
  }
  const row = (text) => el('div', { className: 'copy' }, el('p', { textContent: text }), el('button', { className: 'btn alt', textContent: 'Kopyahin', onclick: () => copy(text) }));
  const credits = creditsText(project.scenes);
  $('pack').replaceChildren(
    el('h3', { textContent: 'Title' }), ...p.titles.map(row),
    el('h3', { textContent: 'Description at hashtags' }), row(`${p.description}\n\n${p.hashtags.join(' ')}`),
    ...(credits ? [el('h3', { textContent: 'Credits (isama sa description)' }), row(credits)] : []),
    el('h3', { textContent: 'Payo ni Oreo' }), el('p', { textContent: p.tip }),
    el('button', { className: 'btn alt wide', textContent: 'Gumawa ng bago', onclick: makePack }));
}
$('style').append(...STYLES.map(([value, textContent]) => el('option', { value, textContent })));
$('style').onchange = (e) => { project.style = e.target.value; save(); };
$('copy-opuscar').onclick = () => copy(opuscarPrompt(project));
$('copy-blender').onclick = () => copy(blenderPrompt(project));

/* ---------- Settings ---------- */
$('set-model').append(...MODELS.map(([value, textContent]) => el('option', { value, textContent })));
$('open-settings').onclick = () => {
  $('set-claude').value = settings.claudeKey; $('set-model').value = settings.model; $('set-pexels').value = settings.pexelsKey;
  $('set-lang').value = settings.lang; $('set-speak').checked = settings.speak; $('set-hands').checked = settings.handsFree;
  $('settings').showModal();
};
$('settings').onsubmit = () => {
  Object.assign(settings, { claudeKey: $('set-claude').value.trim(), model: $('set-model').value, pexelsKey: $('set-pexels').value.trim(), lang: $('set-lang').value, speak: $('set-speak').checked, handsFree: $('set-hands').checked });
  toast(saveSettings(settings) ? 'Na-save na.' : 'Hindi ma-save sa browser na ito; gagana lang habang bukas ang app.');
};

/* ---------- Simula ---------- */
bubble('sachi', 'Kumusta! Pindutin ang mic at sabihin ang title o topic. Hal. “Gawa ka ng video tungkol sa Bulkang Mayon.”');
loadProject().then((p) => { if (p && !project) { project = p; render(); refresh(); } }).catch(() => {});
render();
document.fonts?.load('800 40px "Baloo 2"').then(() => project && !player.playing && player.draw(player.t)).catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
