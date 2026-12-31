import { AFFILIATE, AGENTS, CARTOON, editScript, LANGS, mergeScenes, needsMedia, route, STEPS, tidyWords, visuals } from './agents.js';
import { bestFrame } from './frame.js';
import { Board, factBox, qualityBox, versionText } from './board.js';
import { perform, plan as planTasks, snapshot, taskFor, track } from './crew.js';
import { checkFacts, inspect } from './quality.js';
import { KINDS, Studio } from './studio.js';
import { applyEdit, CUTS, FX, planEdit, subtitles } from './cuts.js';
import { Desk } from './desk.js';
import { analyse, reportRows, reportText } from './report.js';
import { TRACKS } from './sound.js';
import { BEAT_RATE, beatsOf } from './beat.js';
import { PX } from './fx.js';
import { cutWav, retime, timed } from './heard.js';
import { pieces } from './timing.js';
import { Gallery } from './gallery.js';
import { ownPack, productText, shopLink, SHOPS } from './motion.js';
import { Panel } from './panel.js';
import { finishFor } from './finish.js';
import { OWN, STYLES } from './styles.js';
import { avatar } from './characters.js';
import { Office } from './office.js';
import { partyAsked } from './party.js';
import { PLACES, placeAsked } from './places.js';
import { blenderPrompt, opuscarPrompt, shortsPrompt } from './bridge.js';
import { ACTS, CAMERAS, CAST, cleanShot, direct, dress, EFFECTS, ensureShots, MOODS, SETS, SKIES } from './director.js';
import { MODELS as MODELS_3D, modelsIn, ownModel } from './models.js';
import { cleanSign, ledSign, SIGN } from './sign.js';
import { LONGEST, langOf, scriptSaid } from './script.js';
import { creditsText, extractTopic, langAsked, langSaid, parseCommand, readSeconds, shortCaption, wantsFacts } from './brain.js';
import { allowClaude, HOME, ready, saveAccountFile } from './account.js';
import { CLAUDES, explain, forAgent, keyOf, modelOf, PROVIDERS, testKey, seeProduct, transcribe } from './ai.js';
import { MODELS } from './claude.js';
import { canHear, getEar, haveEar, HEAR_MB, hearWords, tooHeavy, tryAgain } from './hear.js';
import { joinTurns, listen, Player, samplesOf, toon } from './editor.js';
import { castVoices, giveLines, keyOfLines, leadOf, linesOf, madeOf, nameOf, NARRATOR, paidLines, quiet, sentencesOf, speakers, talking as inTurns, tongue, wanted } from './dialogue.js';
import { download, PLATFORMS, searchMedia } from './media.js';
import { ACCOUNTS, api, ConnectError, newKey, postLater, postVideo } from './connect.js';
import { clearLog, logLine, readLog, setGrafana } from './log.js';
import { MODELS as CLAUDE_MODELS } from './claude.js';
import { filesOf, safe, zip } from './files.js';
import { activity, canFolder, folder, pickFolder, sidebar, wide, writeAll } from './pc.js';
import { dropVideo, listVideos, loadFinal, saveFinal, loadModelFile, loadProject, loadVideo, loadRecord, loadSettings, saveModelFile, saveProject, saveRecord, saveSettings, saveVideo } from './store.js';
import { countSnaps, listenForSnaps } from './snap.js';
import * as voice from './voice.js';
import * as eleven from './eleven.js';
import { finishSignIn, forget, SignInError, signInURL } from './signin.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const settings = loadSettings();
if (HOME) settings.ai = 'account';
setGrafana(settings.grafana);
const player = new Player($('screen'));
const history = []; // usapan kay Sachi, text lang
let project = null;
let awake = false; // the saved work is back
const desk = new Desk();
let job = null; // AbortController ng kasalukuyang trabaho
let pickFor = -1; // scene na papalitan ng visual
let mediaKind = 'all';
let recording = null;

/* Ang tala ng production: gawain, bersyon at mga itinuro ng user. */
let recordTimer; let record; let recordFull = false;
const keepRecord = () => { clearTimeout(recordTimer); recordTimer = 0; saveRecord(record).catch(() => { if (!recordFull) toast('The work record could not be saved on this device.'); recordFull = true; }); };
const studio = new Studio({ ready: false, save: (d) => { record = d; clearTimeout(recordTimer); recordTimer = setTimeout(keepRecord, 300); }, onChange: () => { board.render(); showActivity(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && recordTimer) keepRecord(); });
const booted = loadRecord().catch(() => null).then((d) => studio.load(d));
const cfg = () => ({ ...settings, signal: job?.signal, portrait: (project?.ratio || '9:16') === '9:16', guide: (id) => studio.guide(id), past: studio.know.filter((k) => k.type === 'project').slice(-4).map((k) => k.text).join(' ') });
/** Ang mga nasa opisina ngayon: kasama lang sina Mijo at Bob kapag bukas ang Affiliate Mode. */
const crew = () => Object.keys(AGENTS).filter((id) => settings.affiliate || !AFFILIATE.includes(id));
const jobId = () => (project.id ||= studio.id('job'));
/** Isang gawaing hindi bahagi ng mga hakbang, may sariling tala. */
const logged = (kind, fn) => (signal) => track(studio, studio.add(kind, { job: jobId(), title: project.title }), signal, fn);
/** Itinatago ang binago mismo ng user bilang bagong bersyon. */
function keepMine() {
  if (!project || job || !studio.ready) return;
  for (const kind of ['script', 'sound', 'style', 'video', 'cover', 'edit', 'pack']) {
    const data = project.scenes.length ? snapshot(kind, null, project) : null; if (!data) continue;
    const first = !studio.history(jobId(), kind).length;
    studio.keep(kind, { job: project.id, by: first ? '' : 'me', note: first ? 'As it was when saving versions began.' : 'Edited by you.', data });
  }
}

/* ---------- Opisina ---------- */
function toast(text) {
  const t = $('toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3800);
}
function bubble(agent, text, { warn = false, sources = [] } = {}) {
  if (agent === 'me' || warn) office.chat(true); // the answer or the problem must be seen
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
let worker = 'sachi'; // ang huling nagtrabaho: sa kaniya ang error
function say(agent, text, state = 'done', extra = {}) {
  office.set(agent, state);
  if (state === 'work') worker = agent;
  if (state === 'warn') desk.add({ agent, type: 'notice', tone: 'red', text });
  if (state === 'work') { $('busy-text').textContent = `${AGENTS[agent].name}: ${text}`; return; }
  bubble(agent, text, { warn: state === 'warn', ...extra });
}
const office = new Office($('floor'), (id) => {
  const a = AGENTS[id];
  toast(`${a.name}, ${a.role}: ${office.where(id)}`);
  office.chat(true);
  $('say').value = a.starter;
  $('say').focus({ preventScroll: true });
}, (id) => panel.open(id), (id) => goTo(id), (on) => { $('pov-toggle').setAttribute('aria-pressed', on); $('pov-toggle').textContent = on ? 'Exit' : 'POV'; $('pov-toggle').setAttribute('aria-label', on ? 'Stop walking around' : 'Walk around as the owner'); if (on) toast('You are the owner. Use the round pad to walk and drag to look around.'); }, (on) => affiliateMode(on));
office.crew(Boolean(settings.affiliate));
office.film = () => (player.playing ? player.canvas : null); // the cinema shows the user's video while it plays

/** Ang nasa card ng bawat bot sa Team chart: galing lahat sa totoong video, tanong at mga nakakonektang account. */
let coverPic = { key: '', src: '' };
function chartFacts() {
  const p = project?.scenes.length ? project : null; const n = p?.scenes.length; const voiced = p?.scenes.filter((s) => s.voice).length;
  const logo = (id) => (linked.includes(id) ? [[ACCOUNTS[id].label, ACCOUNTS[id].color, ACCOUNTS[id].icon]] : []); const key = p?.cover && player.project === p ? [p.id || p.title, p.cover.scene, p.cover.headline, p.style, p.ratio].join('|') : '';
  if (key && key !== coverPic.key) { const c = player.cover(p.cover); const s = document.createElement('canvas'); s.height = 144; s.width = Math.round((144 * c.width) / c.height); s.getContext('2d').drawImage(c, 0, 0, s.width, s.height); coverPic = { key, src: s.toDataURL('image/jpeg', 0.8) }; }
  const good = (shop) => (p?.shop === shop && p.product?.name ? [p.product.name, p.product.price] : []); const plural = (k, word) => `${k} ${word}${k === 1 ? '' : 's'}`;
  const chips = {
    sachi: [desk.list.length ? `${plural(desk.list.length, 'question')} waiting` : 'All clear'], nofie: [p?.sources?.length && plural(p.sources.length, 'source')], cloud: [p && !p.own && plural(n, 'scene'), LANGS[p?.lang]?.name],
    bitong: p ? [p.heard && `${p.heard.split(' ').length} words heard`, p.music ? 'Your music' : TRACKS[p.sound?.music]?.name, !p.own && `${voiced}/${n} voiced`] : [], bruno: [p && !p.own && `${n - missingScenes().length}/${n} visuals`],
    casper: [p && clock(p.scenes.reduce((t, s) => t + s.seconds, 0)), p?.motion && 'Motion'], cooper: [p?.proof?.researched && (p.proof.bad.length ? `${p.proof.bad.length} to check` : 'Facts OK')],
    fluppy: [p?.report?.quality && `${p.report.quality}/100`, shelf.length && plural(shelf.length, 'video')], tofu: [...(p?.pack?.hashtags.slice(0, 3) || []), p?.pack?.at && nice(p.pack.at)], mijo: good('tiktok'), bob: good('shopee'),
  };
  office.board.facts(Object.fromEntries(crew().map((id) => { const a = desk.list.find((x) => x.agent === id); const v = a && panel.view(a); return [id, { ask: v && (v.ask || v.need), tone: a?.tone, chips: chips[id]?.filter(Boolean), picture: id === 'oreo' && key ? coverPic.src : '', logos: id === 'tofu' ? Object.keys(ACCOUNTS).flatMap(logo) : id === 'mijo' ? logo('tiktok') : id === 'bob' ? logo('facebook') : [] }]; })));
}

/** What each worker says in a meeting: the real state of the project, never a guess. */
function report(id) {
  const n = desk.of(id).length;
  if (id !== 'sachi' && n) return `I need your answer: ${panel.view(desk.of(id)[0]).need}`;
  const has = project?.scenes.length; const gaps = missingScenes().length;
  return {
    sachi: has ? `We're on “${project.title}”, ${project.scenes.length} scenes, ${Math.round(player.duration)} seconds.${n ? ` ${n} ${n > 1 ? 'questions are' : 'question is'} waiting for you.` : ''}` : 'No video yet. We are ready for a topic.',
    nofie: has ? (project.sources?.length ? `Research is done, with ${project.sources.length} source${project.sources.length > 1 ? 's' : ''}.` : 'This video has no research sources.') : 'Ready to research your topic.',
    cloud: has ? `The script has ${project.scenes.length} scenes.` : 'Ready to write the script.',
    bruno: has ? (gaps ? `${gaps} scene${gaps > 1 ? 's still need' : ' still needs'} a picture or video.` : 'Every scene has its visuals.') : 'Ready to animate.',
    oreo: has ? (project.cover ? 'The thumbnail is ready.' : 'No thumbnail yet.') : 'Ready to design the thumbnail.',
    bitong: has ? `${project.music ? 'Your own music is in' : project.sound?.music ? `${TRACKS[project.sound.music].name} music is in` : 'There is no music'}. ${project.scenes.filter((s) => s.voice).length} of ${project.scenes.length} scenes have a recorded voice.` : 'Ready to mix the sound.',
    casper: has ? (project.scenes.some((s) => s.fx) ? `The edit is done, ${Math.round(player.duration)} seconds.` : 'Not edited yet.') : 'Ready to edit.',
    cooper: has ? (!project.proof ? 'I have not checked this video yet.' : !project.proof.researched ? project.proof.why || 'No research to check it against.' : project.proof.bad.length ? `The research doesn't confirm scene ${project.proof.bad.join(', ')}.` : 'Every line matched the research.') : 'Ready to check the facts.',
    fluppy: has ? (project.report ? `${project.report.pace} words a minute${project.report.quality === null ? '' : `, average quality ${project.report.quality}/100`}.` : 'No report yet.') : 'Ready to count the results.',
    mijo: project?.shop === 'tiktok' && project.product?.name ? `“${project.product.name}” is in the video and the caption.` : 'Ready to add a TikTok Shop product.',
    bob: project?.shop === 'shopee' && project.product?.name ? `The Shopee link for “${project.product.name}” is in the caption.` : 'Ready to add a Shopee link.',
    tofu: has ? (project.pack ? 'The captions and hashtags are ready.' : 'No captions or hashtags yet.') : 'Ready to publish.',
  }[id];
}
/** Sends the team to a place. Sachi leads meetings; in the cinema the user's own video plays. Returns what Sachi says. */
function goTo(place) {
  if (job) { const r = 'The team is working right now. Try again when they finish, or tap Stop.'; toast(r); return r; }
  if (settings.chart) { settings.chart = false; saveSettings(settings); showChart(false); }
  if (place !== 'film' && player.playing) pause();
  const { name } = PLACES[place];
  if (place === 'meet') {
    const notes = crew().map((id) => [id, report(id)]);
    if (!office.meet(project?.scenes.length ? project.title : 'Team meeting', notes)) return '';
    $('log').append(el('div', { className: 'msg notes' }, el('div', {}, el('b', { textContent: 'Meeting notes' }), ...notes.map(([id, line]) => el('p', { textContent: `${AGENTS[id].name}: ${line}` })))));
    toast('Sachi called a meeting.'); $('log').scrollTop = $('log').scrollHeight;
    return 'Team, meeting room please!';
  }
  if (!office.send(place)) return '';
  if (place === 'film') {
    const own = Boolean(project?.scenes.length);
    toast(own ? `Now showing: ${project.title}` : 'Movie time! Make a video and it plays here.');
    if (own && !player.playing) play();
    return own ? `Now showing ${project.title}.` : 'Movie time!';
  }
  toast(`The team is going to the ${name.toLowerCase()}.`);
  return `Okay, everyone to the ${name.toLowerCase()}!`;
}

function showChart(on) {
  office.chart(on); if (on) chartAccounts();
  $('chart-toggle').textContent = on ? '3D office' : 'Team chart';
}
$('chart-toggle').onclick = () => { settings.chart = !settings.chart; saveSettings(settings); showChart(settings.chart); };
office.notify = (text) => toast(text);
/** The LED billboard: tap it, write a message, post it. It stays on this phone. */
const signArt = ledSign(); $('sign-look').append(signArt.canvas); let signDraft = null; let signTimer = 0;
const signColors = Object.keys(SIGN.colors).map((id) => { const b = el('button', { type: 'button', ariaLabel: id, onclick: () => { signDraft.color = id; showSign(); } }); b.dataset.color = id; b.style.background = SIGN.colors[id]; return b; });
const signMoves = Object.entries(SIGN.moves).map(([id, name]) => { const b = el('button', { type: 'button', className: 'btn alt', textContent: name, onclick: () => { signDraft.move = id; showSign(); } }); b.dataset.move = id; return b; });
$('sign-colors').append(...signColors); $('sign-moves').append(...signMoves);
function showSign() {
  signDraft.text = $('sign-text').value; const left = SIGN.most - [...signDraft.text.trim()].length;
  $('sign-left').textContent = `${Math.max(0, left)} characters left`; for (const b of signColors) b.ariaPressed = String(b.dataset.color === signDraft.color); for (const b of signMoves) b.ariaPressed = String(b.dataset.move === signDraft.move);
  signArt.draw(signDraft, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : performance.now() / 1000);
}
office.onSign = () => { signDraft = cleanSign(settings.sign); $('sign-text').value = signDraft.text; $('sign-clear').hidden = !signDraft.text; $('sign').showModal(); showSign(); clearInterval(signTimer); signTimer = setInterval(showSign, 90); };
$('sign').addEventListener('close', () => clearInterval(signTimer)); $('sign').addEventListener('click', (e) => { if (e.target === $('sign')) $('sign').close(); });
$('sign-text').oninput = showSign; $('sign-close').onclick = () => $('sign').close();
function postSign(message) { settings.sign = cleanSign(message); const kept = saveSettings(settings); office.post(settings.sign); $('sign').close(); toast(!settings.sign.text ? 'The billboard is cleared.' : kept ? 'Posted on the LED billboard.' : "Posted, but this browser can't save it."); }
$('sign-form').onsubmit = (e) => { e.preventDefault(); if (!$('sign-text').value.trim()) { $('sign-text').focus(); return; } postSign({ ...signDraft, text: $('sign-text').value }); };
$('sign-clear').onclick = () => postSign(null);
office.post(settings.sign); office.theme(settings.newYear);
/** Isang bot ang nagsisindi; ang iba ay nanonood at tumatalon. */
function celebrate(on) {
  if (!on) { office.fireworks(false); return 'The fireworks are over. Happy New Year!'; }
  if ($('v-office').hidden) show('office'); if (office.host.classList.contains('charted')) $('chart-toggle').click();
  return office.fireworks(true) ? 'Happy New Year! Everyone, to the fireworks!' : 'Everyone is working. The fireworks can start when somebody is free.';
}
office.onFireworks = (on) => toast(celebrate(on));
/** Landscape: the arrow hides the tabs and fills the whole screen. */
function rail(off) { document.documentElement.classList.toggle('no-rail', off); $('rail').setAttribute('aria-expanded', !off); $('rail').setAttribute('aria-label', off ? 'Show the tabs' : 'Hide the tabs'); }
$('rail').onclick = () => {
  settings.noRail = !settings.noRail; saveSettings(settings); rail(settings.noRail);
  const root = document.documentElement; Promise.resolve(settings.noRail ? !document.fullscreenElement && root.requestFullscreen?.({ navigationUI: 'hide' }) : document.fullscreenElement && document.exitFullscreen()).catch(() => {}); // not every browser or frame allows it
};
rail(Boolean(settings.noRail));
office.onReady = () => { $('pov-toggle').hidden = false; }; // only with the 3D office
$('pov-toggle').onclick = () => { if (settings.chart) { settings.chart = false; saveSettings(settings); showChart(false); } office.walk(!office.walking); };
showChart(Boolean(settings.chart));

function show(view, tab = false) {
  if (view === 'video' && !tab && !opened) { opened = true; render(); } // the team shows the video itself; the tab keeps the list as it was
  for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== `v-${view}`;
  for (const b of document.querySelectorAll('.tabs [data-v]')) b.dataset.v === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (view !== 'video') pause();
  if (view !== 'media') setPick(-1);
  if (view === 'board') board.render(); else board.clear();
  if (view === 'local') local?.render();
  markPage();
  return view === 'publish' && !HOME ? loadAccounts() : null;
}
document.querySelector('.tabs').onclick = (e) => { const v = e.target.closest('[data-v]')?.dataset.v; if (v === 'media') gallery.open ? gallery.close() : openGallery(); else if (v) { gallery.close(); show(v, true); } };

/** The same work never runs twice when the app is open in two tabs. */
const alone = (fn) => (navigator.locks ? navigator.locks.request('ai-office-work', { ifAvailable: true }, (lock) => { if (!lock) throw new Error('AI Office is already working in another tab. Finish or close that one first.'); return fn(); }) : fn());
/** Isang trabaho lang sa isang pagkakataon; may Itigil na pindutan. */
async function work(label, fn, onFail) {
  if (job) { toast('The team is still working. Tap Stop to cancel.'); return null; }
  job = new AbortController(); worker = 'sachi'; showAlerts();
  $('busy-text').textContent = label;
  $('busy-bar').removeAttribute('value');
  $('busy').hidden = false;
  try { await booted; return await alone(() => fn(job.signal)); } catch (e) {
    broke = true; if (job.signal.aborted) say('sachi', 'I stopped the work.', 'done');
    else if (onFail) onFail(await explain(e), worker);
    else say(worker, await explain(e), 'warn');
    return null;
  } finally {
    job = null;
    $('busy').hidden = true;
    for (const id of crew()) office.set(id, 'done');
    showAlerts();
  }
}
$('busy-stop').onclick = () => job?.abort();

/** Tumatanggap ng utos (boses o type) at ibinabalik ang sasabihin ni Sachi. */
const YES = /^(?:yes|yeah|oo|opo|sige|ok(?:ay)?|approved?|select|continue|go(?: ahead)?|proceed|ituloy(?: mo)?)[.! ]*$/i;
async function command(text) {
  bubble('me', text);
  if (!job && !desk.task?.waiting) office.board.reset(); // ang sagot sa tanong ay hindi bagong trabaho
  const was = pending; dropPlan();
  if (job) {
    if (/^(tigil|itigil|stop|cancel|tama na|hinto|ihinto)/i.test(text)) { job.abort(); return 'Okay, stopping.'; }
    const r = 'The team is still working. Say stop to cancel.';
    bubble('sachi', r); return r;
  }
  if (was && YES.test(text)) return (await was.run()) || '';
  if (was && NO.test(text)) { const r = 'Okay, nothing was started. What should we do instead?'; history.push({ role: 'user', content: text }, { role: 'assistant', content: r }); bubble('sachi', r); return r; }
  const party = partyAsked(text); if (party) { const r = celebrate(party === 'on'); bubble('sachi', r); return r; }
  const place = placeAsked(text);
  if (place) { const r = goTo(place); bubble('sachi', r); return r; }
  if (desk.find('shop') && /^\W*(?:tik ?tok|shopee)\W*$/i.test(text)) { chooseShop(/shopee/i.test(text) ? 'shopee' : 'tiktok'); return ''; }
  // “Approve” sa boses o chat: sagot sa itinatanong ngayon
  const open = desk.task?.waiting && desk.list.find((a) => TASKS.includes(a.type));
  if (open?.type === 'language') {
    const id = langSaid(text); if (id) return (await choseLang(id)) || '';
    if (YES.test(text)) { const r = panel.view(open).ask; bubble('cloud', r); return r; }
  }
  if (open?.type === 'source') {
    const a = scriptSaid(text); if (a) return (await haveScript(text)) || '';
  }
  if (open?.type === 'model') {
    if (YES.test(text) || /\b(?:glb|upload)\b/i.test(text)) { const r = 'Tap Add GLB file on my card and pick the file.'; bubble('bruno', r); panel.open('bruno'); return r; }
    if (modelsIn(text).length || /^\W*(?:no|none|nope|not|wala|hindi|di na|huwag|skip|continue)\b/i.test(text)) return (await wantModel(text)) || '';
  }
  if (open && YES.test(text)) return (await VIEWS[open.type](open).buttons[0][1]('')) || '';
  const plan = await work('Sachi: Thinking…', () => { say('sachi', 'Thinking…', 'work'); return route({ ...forAgent(cfg(), 'sachi'), office: officeNow() }, text, history.slice(-10), project, say); });
  return plan ? follow(plan, text) : '';
}
const NO = /^(?:no|nope|hindi|huwag|wag|ayaw(?: ko)?|cancel|never ?mind)(?: na| po| muna)*[.! ]*$/i;
let pending = null; // the plan Sachi showed and has not started: { run }
function dropPlan() { pending = null; for (const c of document.querySelectorAll('#log .picks')) c.remove(); } // an old plan can't be tapped any more
/** What Sachi should know before planning. */
function officeNow() {
  const ask = desk.list[0] && needing(desk.list[0]);
  return [settings.affiliate && 'Affiliate Mode is on.', project?.product?.name && `Product: ${project.product.name}${project.product.price ? `, ${project.product.price}` : ''}.`, project && `Music: ${project.music ? 'their own' : project.sound?.music || 'none'}.`, project?.pack && 'The caption is ready.', project?.cover && 'The thumbnail is ready.', ask && `Waiting for the user: ${ask}`].filter(Boolean).join(' ');
}
/** Buttons under Sachi's last message. */
function picks(list) {
  $('log').lastElementChild?.lastElementChild?.append(el('div', { className: 'picks' }, ...list.map(([label, run, main]) => el('button', { type: 'button', className: `btn${main ? '' : ' alt'}`, textContent: label, onclick: () => { if (job) { toast('The team is still working. Tap Stop to cancel.'); return; } dropPlan(); run(); } }))));
  $('log').scrollTop = $('log').scrollHeight;
}
/** One clear step starts at once. Several steps, or a new video with a better idea, are shown first and wait for a yes. */
async function follow(plan, text) {
  const { steps, tips } = plan; const tip = (t) => [`Suggestion: ${t.label}`, () => { bubble('me', t.label); runSteps([t], t.action === 'make_video' ? `${t.label}. ${text}` : t.topic || t.label); }];
  const told = (r) => { bubble('sachi', r); history.push({ role: 'user', content: text }, { role: 'assistant', content: r }); };
  const why = tips.map((t) => `My suggestion: ${t.label}. ${t.why}`.trim());
  if (plan.question) { told(plan.question); picks(plan.options.map((o) => [o, () => command(o)])); office.chat(true); return plan.question; }
  if (steps.length > 1 || (tips.length && steps[0]?.action === 'make_video')) {
    const list = steps.length > 1 ? steps.map((s, i) => `${i + 1}. ${s.label}`) : [];
    told([plan.reply || 'Here is my plan.', ...list, ...why].join('\n')); show('office'); office.chat(true);
    const run = () => runSteps(steps, text); pending = { run };
    picks([['Go', run, true], ...tips.map(tip)]); return `${[plan.reply, ...why].filter(Boolean).join(' ')} Shall I start?`;
  }
  if (!steps.length && plan.reply) { told([plan.reply, ...why].join('\n')); if (tips.length) picks(tips.map(tip)); return [plan.reply, ...why].join(' '); }
  broke = false; const r = await act({ topic: '', scene: 0, action: 'chat', ...steps[0], reply: plan.reply }, text);
  if (tips.length && !broke && !desk.task) { bubble('sachi', why.join('\n')); picks(tips.map(tip)); }
  return r;
}
let broke = false; // the last work was stopped or failed
/** Does the steps in order and stops at the first one that fails, is cancelled, or waits for an answer. */
async function runSteps(steps, text) {
  let r = '';
  for (const [i, s] of steps.entries()) {
    broke = false; r = await act({ ...s, reply: '' }, steps.length > 1 && s.topic && !['make_video', 'studio'].includes(s.action) ? s.topic : text);
    const left = steps.slice(i + 1); if (left.length && (broke || desk.task)) { bubble('sachi', `I stopped there. Not done yet: ${left.map((x) => x.label).join(', ')}.`); return ''; }
  }
  return r;
}
/** Ginagawa ang napagpasyahan ni Sachi, o ang direktang utos sa isang bot. */
async function act(plan, text) {
  const { action, topic, scene } = plan;
  const reply = (fallback) => {
    const r = plan.reply || fallback;
    say('sachi', r);
    history.push({ role: 'user', content: text }, { role: 'assistant', content: r });
    return r;
  };
  const reply2 = (r, fine) => { if (!fine) broke = true; plan.reply = ''; return reply(r); };
  const NEEDS_PROJECT = ['scene_media', 'edit_script', 'publish', 'captions', 'thumbnail', 'studio', 'preview', 'export', 'style', 'voices', 'sound', 'edit', 'facts', 'report'];
  if (NEEDS_PROJECT.includes(action) && !project?.scenes.length) return reply2("We don't have a video yet. Give me a topic first.");

  switch (action) {
    case 'make_video':
      if (!topic) { desk.add({ agent: 'nofie', type: 'title', tone: 'yellow' }); return reply2('What is the title or topic of the video?'); }
      reply(`Got it! We're making a video about ${topic}. Team, let's go!`);
      return (await makeVideo(topic, text)) || '';
    case 'research': {
      if (!topic) return reply2('What should Nofie research?');
      reply("Okay, I'll hand it to Nofie.");
      const t = { step: 'research', topic };
      if (!await work('', () => perform(cfg(), studio, t, null, say, () => {}))) return '';
      const r = t.facts;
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
      await work('', logged('media', () => visuals(cfg(), project, say, { only: [s] })));
      if (flat) { await changed(); show('video'); return 'Done, the scene is replaced.'; }
      if (!s.media) s.media = old;
      await changed(); show('video');
      broke = s.media === old; return s.media !== old ? 'Done, the scene is replaced.' : "I couldn't find a replacement, so I kept the old one.";
    }
    case 'edit_script': {
      const dressed = project.format === '2d' && dress(project, text);
      // Sasakyan lang ang binago at walang AI: hindi kailangan ang bagong script.
      if (dressed && !keyOf(cfg())) { reply('Okay, Bruno changed the storyboard.'); await changed(); show('video'); return 'Done. Check the Video tab.'; }
      reply('Okay, Cloudy will fix it.');
      keepMine();
      const note = topic || text; const lang = langAsked(text) || project.lang; let t;
      const out = await work('', (signal) => { t = taskFor(studio, { job: jobId(), topic: project.title }, 'script'); if (t.agent !== 'cloud') t.agent = 'cloud'; t.revisions += 1; return track(studio, t, signal, () => editScript({ ...forAgent(cfg(), 'cloud'), lang }, project, note, say)); });
      if (!out) return '';
      studio.verdict(t, 'revision', note);
      Object.assign(project, out, { lang, pack: null });
      if (project.format === '2d') { ensureShots(project); dress(project, text); }
      if (project.scenes.some((s) => s.fx)) { const cuts = planEdit(project); project.scenes.forEach((s, i) => { if (!s.fx) Object.assign(s, cuts[i]); }); }
      const q = inspect('script', { draft: project, facts: project.facts, topic: project.title, story: project.story, own: project.facts?.skip === 'own' });
      Object.assign(t, { score: q.score, output: studio.keep('script', { job: project.id, by: 'cloud', note: `You asked: ${note}`, data: snapshot('script', null, project), quality: q }).id });
      if (project.scenes.some((x) => needsMedia(project, x))) await work('', logged('media', () => visuals(cfg(), project, say)));
      await changed(); show('video');
      return 'The script is updated. Check the Video tab.';
    }
    case 'style':
      if (project.format !== '2d') return reply2('Animation styles are for 2D animation. Switch Format to 2D animation in the Video tab first.');
      Object.assign(project, { style: topic, look: 'auto' });
      reply(`Okay, Bruno is switching the video to ${NAMES[topic]}.`);
      await changed(); show('video');
      return 'Done. The video has the new style.';
    case 'publish':
      if (project.pack && /\b(?:i-?)?(?:post|publish)\b/i.test(text)) { show('publish'); return reply2(HOME ? 'Your title and caption are ready to paste.' : 'Choose the accounts at Tofu\'s desk, then tap Post.', true); }
      reply("Okay, Tofu's on it.");
      await makePack();
      return 'Captions and hashtags are ready.';
    case 'captions':
      reply("Okay, Tofu's on it.");
      await makePack(topic);
      return 'Captions and hashtags are ready.';
    case 'voices': {
      if (!settings.elevenVoices.length) { broke = true; show(HOME ? 'video' : 'connect'); return 'Connect ElevenLabs first, so Bitong can give each character a voice.'; }
      if (!unvoiced().length) { await show('video'); return 'Every scene already has a voice. To change one, choose another voice in the Video tab.'; }
      await offerVoices(); if (desk.find('voices')) panel.open('bitong'); return '';
    }
    case 'sound':
      reply("Okay, Bitong's on it.");
      if (project.music && !/effects?|sfx/i.test(text)) project.music = null; // a new track replaces the uploaded one
      return (await redo2('sound', topic || text, 'video')) ? 'The sound is changed. Play it in the Video tab.' : '';
    case 'edit':
      reply("Okay, Casper's on it.");
      return (await redo2('edit', topic || text, 'video')) ? 'The edit is changed. Play it in the Video tab.' : '';
    case 'facts':
      reply("Okay, Cooper's on it.");
      return checkAgain();
    case 'report':
      reply("Okay, Fluppy's on it.");
      return (await redo2('report', '', 'publish')) ? 'The report is in the Publish tab.' : '';
    case 'thumbnail':
      reply("Okay, Oreo's on it.");
      await makeCover(topic);
      return 'The thumbnail is in the Publish tab.';
    case 'studio': {
      // Hindi tumatakbo ang Blender mismo sa phone: file ito para sa buong render sa Claude Code.
      const make = /opuscar/i.test(text) ? opuscarPrompt : /animated shorts/i.test(text) ? shortsPrompt : blenderPrompt;
      if (make === shortsPrompt) ensureShots(project);
      await saveOut(new Blob([make(make === shortsPrompt ? { ...project, format: '2d' } : project)], { type: 'text/plain' }), `${project.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 50) || 'video'}-studio.txt`);
      return reply2('The video already uses Three.js, Blender-made models and lighting, and a Lemo-Opuscar style. For a full studio render, I made a file you can send to Claude Code.', true);
    }
    case 'preview':
      show('video'); reply('Here is the video.'); setTimeout(play, 300);
      return '';
    case 'export':
      show('video');
      return reply('Tap Export video below, and keep the app open while it saves.');
    case 'stop':
      return reply("The team isn't working on anything right now.");
    default:
      return reply(`I'm Sachi, the manager. Tell me a title or topic and we'll make you a video. You can also say “find images of Mayon” or “change scene 2 to a volcano”.${keyOf(cfg()) ? '' : ' Right now I only follow simple commands. Connect a brain in the Connect tab and I can understand full sentences and suggest ideas.'}`);
  }
}

/* ---------- Mga alert: ang hinihintay ng bawat bot sa user ---------- */
const NAMES = Object.fromEntries([...OWN, ...STYLES]);
const TASKS = ['source', 'topic', 'language', 'script', 'style', 'model', 'assets', 'cover', 'facts', 'failed', 'resume'];
const needing = (alert) => `${AGENTS[alert.agent].name}: ${panel.view(alert).ask || panel.view(alert).need}`;
function showAlerts() {
  const n = desk.list.length;
  office.alerts(Object.fromEntries(crew().map((id) => [id, { tone: desk.tone(id), count: desk.of(id).length }])));
  board.render(); showActivity(); chartFacts();
  office.todo(desk.list.slice(0, 5).map((a) => `${AGENTS[a.agent].name}: ${panel.view(a).need}`));
  $('office-badge').hidden = !n; $('office-badge').textContent = n; $('office-badge').setAttribute('aria-label', `${n} pending`);
  if (panel.box.open) panel.render();
}
/** Nagtatanong ang bot; ang sagot ay nasa panel, chat o boses. */
function raise(alert) {
  const a = desk.add(alert); const line = panel.view(a);
  bubble(a.agent, `${line.need} ${line.ask || ''}`.trim());
  if ($('v-board').hidden) toast(`${AGENTS[a.agent].name} needs you. Tap the ! to answer.`);
  return `${line.need} ${line.ask || ''}`.trim();
}
/** Teammates who can take over the step that failed. */
const mates = () => { const t = studio.last(desk.task?.job, desk.task?.step); return t ? Object.keys(KINDS[t.kind].skill).filter((id) => id !== t.agent) : []; };
const missingScenes = () => (project?.format === '2d' ? [] : project?.scenes.map((s, i) => (s.media ? 0 : i + 1)).filter(Boolean) || []);

/** Pinapatakbo ang video hanggang matapos o hanggang may kailangang itanong. Ibinabalik ang sasabihin sa user. */
async function runTask() {
  const { task } = desk;
  if (!task) return '';
  if (job) { toast('The team is still working. Tap Stop to cancel.'); return ''; }
  for (const t of TASKS) desk.list = desk.list.filter((a) => a.type !== t);
  task.waiting = false; task.auto = !settings.askMe; desk.save();
  let ask = null; let failed = null;
  const ended = await work('', async (signal) => {
    while (task.step) {
      const { step } = task;
      // Bago ang lahat: may script na ba ang user? Kung meron, hindi na kailangan ang research.
      if (step === 'research' && !task.source) { ask = { agent: 'cloud', type: 'source', tone: 'yellow' }; task.waiting = true; return true; }
      // Laging tinatanong ni Cloudy ang wika bago sumulat, kahit tuloy-tuloy ang trabaho.
      if (step === 'script' && !LANGS[task.lang]) { ask = { agent: 'cloud', type: 'language', tone: 'yellow', pick: langAsked(task.wish || '') }; task.waiting = true; return true; }
      // Tinatanong ni Bruno kung may 3D model na gusto ang user bago gawin ang animation.
      if (step === 'video' && task.format === '2d' && !task.built && task.glb === undefined) { ask = { agent: 'bruno', type: 'model', tone: 'yellow' }; task.waiting = true; return true; }
      if (step === 'facts' && task.auto) task.fix = true; // nobody is asked, so Cooper corrects what the research doesn't support
      const t = await perform(cfg(), studio, task, project, say, (p) => { project = p; changed(); });
      signal.throwIfAborted();
      if (step === 'video' && settings.affiliate) project.motion = true; // affiliate videos get motion graphics
      if (step === 'cover') { project.cover = task.auto ? { ...project.covers[0] } : null; studio.version(t.output).data = snapshot('cover', task, project); }
      if (!task.auto) {
        ask = { research: { agent: 'nofie', type: 'topic', tone: 'yellow' }, script: { agent: 'cloud', type: 'script', tone: 'green' }, style: task.format === '2d' && { agent: t.agent, type: 'style', tone: 'yellow', pick: task.style }, video: missingScenes().length > 0 && !HOME && { agent: 'bruno', type: 'assets', tone: 'yellow' }, cover: { agent: t.agent, type: 'cover', tone: 'green', pick: 0 }, facts: project?.proof?.researched && project.proof.bad.length > 0 && { agent: 'cooper', type: 'facts', tone: 'yellow' } }[step] || null;
        if (ask || step === 'pack') studio.set(t, 'approval');
        if (ask) { task.waiting = true; return true; }
      }
      task.step = STEPS[step].next; desk.save();
    }
    return true;
  }, (e, agent) => { failed = { agent, type: 'failed', tone: 'red', text: e }; });
  if (project && task.built) await changed();
  if (failed) { raise(failed); return "The video wasn't finished. The chat shows why."; }
  if (!ended) { raise({ agent: 'sachi', type: 'resume', tone: 'yellow', text: `You stopped “${task.topic}”.` }); return ''; }
  if (ask) return raise(ask);
  studio.learn('project', `“${project.title}”: ${project.scenes.length} scenes, ${NAMES[project.style] || project.style}.`);
  desk.task = null; desk.save();
  const missing = missingScenes().length;
  const r = missing
    ? `The script for “${project.title}” is ready, but scenes without a visual: ${missing}. In the Video tab, tap Fill missing visuals.`
    : `“${project.title}” is done! See it in the Video tab. The thumbnail and captions are in Publish. You can edit everything before exporting.`;
  const scores = Object.keys(STEPS).map((k) => studio.last(task.job, k)?.score).filter((n) => Number.isFinite(n)); const low = Object.keys(STEPS).filter((k) => { const v = studio.version(studio.last(task.job, k)?.output); return v?.quality && !v.quality.pass; });
  say('sachi', scores.length ? `${r} Average quality: ${Math.round(scores.reduce((a, b) => a + b) / scores.length)}/100.${low.length ? ` Please check: ${low.map((k) => KINDS[k].label.toLowerCase()).join(', ')}.` : ''}` : r);
  await offerVoices();
  askPost();
  return r;
}
async function makeVideo(topic, wish) {
  desk.resolve('title');
  const busy = desk.task ? desk.task.topic : desk.find('publish') && project?.title;
  if (busy && settings.askMe) return raise({ agent: 'sachi', type: 'swap', tone: 'yellow', topic, wish, old: busy });
  await booted; if (desk.task?.waiting) office.board.reset(); dropAll();
  desk.task = { topic, wish, format: settings.format, story: settings.format === '2d' && !wantsFacts(wish || topic), step: 'research', note: '', brief: '', shops: settings.affiliate }; planTasks(studio, desk.task);
  return (await runTask()) || '';
}
/** Itinutuloy ang gawain mula sa susunod na hakbang. */
const goOn = (step = STEPS[desk.task.step].next) => { desk.task.step = step; return runTask(); };
const answer = (fn) => async (text) => { if (job) { toast('The team is still working. Tap Stop to cancel.'); return ''; } if (text) bubble('me', shortCaption(text, 60)); return fn(text); };
/** Tinatanggal ang video sa pila: ang mga hindi nagawang hakbang ay “Cancelled”. */
function dropAll() { if (desk.task?.job) studio.drop(desk.task.job); if (project?.id) studio.drop(project.id); desk.drop(); }
const stopVideo = (kind = '') => { const { topic, job: id } = desk.task; const t = kind && studio.last(id, kind); if (t) { studio.verdict(t, 'rejected', '', `the ${KINDS[kind].label.toLowerCase()} for “${topic}”`); studio.set(t, 'rejected'); } dropAll(); bubble('sachi', `Okay, we dropped “${topic}”.`); };
/** Ang sagot ng user sa isang gawa: naka-tala sa gawain, at natatandaan bilang gabay. */
function judged(kind, verdict, note = '') {
  const t = studio.last(desk.task?.job || project?.id, kind); if (!t) return null;
  if (verdict === 'revision') { t.revisions += 1; studio.set(t, 'revision'); } else studio.set(t, verdict);
  studio.verdict(t, verdict, note, `the ${KINDS[kind].label.toLowerCase()} for “${desk.task?.topic || project.title}”`);
  return t;
}
const checked = (kind) => { const t = studio.last(desk.task?.job || project?.id, kind); return qualityBox(studio.version(t?.output)?.quality); };
const localTime = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const nice = (at) => new Date(at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Pag-apruba ni Tofu: sa itinakdang oras kung mayroon, kung hindi ay ngayon na. */
async function approvePost(alert, now = false) {
  const { pack } = project; if (!alert.approved) judged('pack', 'approved');
  const at = !now && pack.at && new Date(pack.at) > new Date() ? pack.at : ''; const app = SHOPS[project.shop]?.app;
  if (at && !HOME && settings.officeKey && !linked.length) await loadAccounts();
  if (at && (!linked.length || (app && !linked.includes(app)))) { Object.assign(alert, { approved: true, due: false, tone: 'yellow' }); desk.save(); toast(`Scheduled for ${nice(at)}. Tofu will call you here.${HOME ? '' : ` Connect ${app ? ACCOUNTS[app].label : 'an account'} and it can post by itself.`}`); return ''; }
  Object.assign(alert, { approved: true, tone: alert.due ? 'red' : 'yellow' }); desk.save(); panel.close();
  await show('publish');
  if (HOME) { desk.resolve(alert); toast('Approved. Copy the title and caption, then post your video.'); return ''; }
  if (!linked.length || (app && !linked.includes(app))) { toast(`Approved. Now connect ${app ? ACCOUNTS[app].label : 'an account'} to post it.`); return ''; }
  if (!finished) await $('post-export').onclick();
  if (!finished) return '';
  $('post').scrollIntoView({ block: 'start' }); setPostAt(at);
  if (chosen().length) $('post').requestSubmit(); else toast('Choose the accounts, then tap Post.');
  return '';
}
/* ---------- Affiliate Mode: TikTok Shop kay Mijo, Shopee kay Bob ---------- */
const publisher = () => SHOPS[project?.shop]?.agent || 'tofu';
const presenter = () => SHOPS[project.shop]?.agent || 'bruno'; // who puts the product in the video
const shopTask = (id) => taskFor(studio, { job: jobId(), topic: project.title }, id);
/** The shops this video is not for: their planned step is cancelled. */
const notThese = (keep) => { for (const id of Object.keys(SHOPS)) { const t = project?.id && studio.last(project.id, id); if (id !== keep && t?.status === 'queued') studio.set(t, 'cancelled'); } };
/** Ang susunod na tanong bago mag-post: saang shop, anong produkto, at saka ang pag-apruba. */
function askPost(ask = raise) {
  for (const type of ['photo', 'about', 'shop', 'product', 'publish']) desk.resolve(type);
  if (project.own && project.motion && !project.product && project.photo === undefined) return ask({ agent: 'bruno', type: 'photo', tone: 'yellow' });
  if (project.wants && !settings.affiliate && !project.product?.name) return ask({ agent: 'bruno', type: 'product', tone: 'yellow' });
  if (project.own && project.about === undefined && !project.heard && !hearing()) return ask({ agent: 'tofu', type: 'about', tone: 'yellow' });
  if (settings.affiliate && !project.shop) return ask({ agent: 'tofu', type: 'shop', tone: 'yellow' });
  if (SHOPS[project.shop]) { if (!project.product?.name) return ask({ agent: publisher(), type: 'product', tone: 'yellow' }); project.pack ||= ownPack(project); }
  return project.pack ? ask({ agent: publisher(), type: 'publish', tone: 'green', approved: false, due: false }) : '';
}
/** Pinakikinggan ni Bitong ang sariling video. Nasa project.heard ang mga salita; '' kung walang narinig, at walang laman kapag pumalya. */
const earKey = () => !HOME && settings.freeKeys.openrouter;
async function soundOf(file) {
  const wav = (await joinTurns([file], 16000).catch(() => null))?.blob; const pcm = wav && new Int16Array(await wav.slice(44).arrayBuffer());
  return pcm?.some((v) => Math.abs(v) > 600) ? { wav, pcm, ...await listen(wav) } : null; // null: silent
}
async function listenTo(paid) {
  const file = project.scenes[0]?.media?.blob; let heard = ''; let said = [];
  await work('', logged('sound', async () => {
    say('bitong', 'Listening to what your video says…', 'work');
    if (file.size > 3e8) { say('bitong', 'That file is too big for me to listen to on this device.', 'warn'); return; }
    const sound = await soundOf(file);
    if (sound) {
      const { wav, quiet, seconds } = sound; const b64 = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(b); }); const parts = [];
      for (const [from, to] of paid ? [[0, seconds]] : pieces(quiet, 0, seconds, Math.max(10, seconds / 6))) { // short pieces keep the subtitles on the voice; at most about eight free requests
        const r = await transcribe(earKey(), await b64(paid ? wav : cutWav(await wav.arrayBuffer(), from, to, 16000)), { paid, signal: job.signal }); parts.push({ text: r.text, from, to }); if (r.words) said = r.words;
      }
      heard = parts.map((p) => p.text).filter(Boolean).join(' ').slice(0, 6000); if (heard.split(' ').length < 3) heard = ''; // only music or noise
      if (!heard) said = []; else if (!said.length) said = timed(parts, quiet);
      if (heard && !paid) ({ heard, said } = await tidied(project, heard, said, job.signal));
    }
    if (heard || !project.heard) Object.assign(project, { heard, said }); await player.setProject(project); save();
    say('bitong', heard ? `I wrote down what your video says: “${shortCaption(heard, 20)}” You can correct it in the Publish tab.` : 'I heard no words in that video.');
  }));
  return Boolean(heard);
}
/** A connected brain corrects misheard words; without one, or when it fails, the words stay as they were heard. */
async function tidied(p, heard, said, signal) {
  if (!keyOf(cfg())) return { heard, said };
  const text = await tidyWords({ ...forAgent(cfg(), 'bitong'), signal }, heard, p.product?.name).catch((e) => { if (signal?.aborted) throw e; return heard; }); return { heard: text, said: retime(said, text) };
}
let hears = null; // the video being listened to in the background: { id, stop }
const hearing = () => Boolean(hears && hears.id === project?.id);
const earNote = (text) => { $('subs-note').textContent = text; };
/** Every video of the user's own is written down without being asked: with OpenRouter when it is signed in, else on this device. wanted: they asked for the subtitles now. */
async function autoHear(wanted) {
  const p = project; if (!p?.own || p.said?.length || (p.heard !== undefined && !wanted) || hears || job) return;
  if (earKey()) { await listenTo(); if (p.heard !== undefined) return; }
  if (!canHear) { if (wanted) toast(HOME ? "Subtitles for your own video need the website or the Android app. This edition can't listen." : 'This phone has too little memory to listen by itself. Sign in to OpenRouter in the Connect tab and Bitong can write the subtitles.'); return; }
  if (tooHeavy() && !wanted) return;
  if (await haveEar()) { tryAgain(); hearHere(p); return; }
  if (wanted || !settings.earLater) { raise({ agent: 'bitong', type: 'ear', tone: 'yellow' }); if (wanted) panel.open('bitong'); }
}
/** Downloads the listening model if it is missing, then writes down the video in the background, even when another one is opened meanwhile. */
async function hearHere(p) {
  const stop = new AbortController(); p.id ||= studio.id('job'); hears = { id: p.id, stop }; const step = (what) => (n) => { if (hearing()) earNote(`${what} ${Math.round(n * 100)}%`); };
  try {
    if (!await haveEar()) { say('bitong', 'Downloading my listening tools. Keep the app open.', 'work'); await getEar(step('Downloading…'), stop.signal); }
    say('bitong', `Writing down what “${p.title}” says. You can keep working.`, 'work'); const file = p.scenes[0]?.media?.blob; const sound = file?.size < 3e8 ? await soundOf(file) : null; let heard = ''; let said = [];
    if (sound) { said = await hearWords(Float32Array.from(sound.pcm, (v) => v / 32768), pieces(sound.quiet, 0, sound.seconds, 24), step('Listening…'), stop.signal); heard = said.map((w) => w[0]).join(' ').slice(0, 6000); if (said.length < 3) { heard = ''; said = []; } }
    if (heard) ({ heard, said } = await tidied(p, heard, said, stop.signal));
    if (stop.signal.aborted) return;
    const here = hearing(); hears = null; const v = here ? project : await loadVideo(p.shelf); if (!v) return; // deleted meanwhile
    Object.assign(v, { heard, said }); say('bitong', heard ? `The subtitles of “${p.title}” are ready: “${shortCaption(heard, 14)}” You can correct them in the Publish tab.` : `I heard no words in “${p.title}”.`);
    if (!here) { await saveVideo(v); return; }
    save(); if (player.playing) return; // they show at once; the page is drawn again later
    await player.setProject(project); render(); if (!job && !['ear', 'photo', 'product'].some((type) => desk.find(type))) await onward(); // not over a question that is already waiting
  } catch (e) { if (!stop.signal.aborted) say('bitong', `I couldn't write down that video (${await explain(e)}) Turn Subtitles on in the Video tab to try again.`, 'warn'); } finally { if (hears?.stop === stop) hears = null; if (!hears) earNote(''); if (!stop.signal.aborted && project?.id !== p.id) autoHear(); }
}
const listenThen = async (paid) => { if (await listenTo(paid)) await makePack(); else renderPack(); return ''; };
/** Kapag walang narinig na salita, ang user ang nagsasabi kung tungkol saan ang video. */
async function tellAbout(text) {
  project.about = text.slice(0, 600); desk.resolve('about'); save(); if (settings.affiliate) { askPost(); if (desk.find('shop')) panel.open('tofu'); return ''; }
  if (project.about) await makePack(); return '';
}
async function chooseShop(id) {
  bubble('me', SHOPS[id]?.name || 'No product'); $('post-to').replaceChildren();
  if (project.photo === undefined) project.photo = null;
  Object.assign(project, { shop: id, ...(SHOPS[id] && { motion: true }) }); if (!SHOPS[id]) Object.assign(project, { product: null, wants: false });
  notThese(id); desk.resolve('shop'); await changed(); if (!SHOPS[id] && !project.pack) { if (project.own && project.about === undefined && !project.heard) return onward(); await makePack(); return ''; }
  askPost(); if (SHOPS[id]) panel.open(publisher()); return '';
}
function affiliateMode(on) {
  if (job) { toast('The team is still working. Tap Stop to cancel.'); return; }
  settings.affiliate = on; saveSettings(settings); if (!on) notThese(''); else if (desk.task?.job) { desk.task.shops = true; planTasks(studio, desk.task); }
  if (!on) { for (const type of ['shop', 'product']) desk.resolve(type); const post = desk.find('publish'); if (AFFILIATE.includes(post?.agent)) { post.agent = 'tofu'; desk.save(); } }
  office.crew(on); showAlerts(); if (settings.chart) { showChart(true); office.host.querySelector('.mode').focus(); }
  toast(on ? 'Affiliate Mode is on. Mijo and Bob are in, and new videos get motion graphics.' : 'Affiliate Mode is off. Mijo and Bob went home.');
}
/** Ang form ng produkto; nasa alert ang draft para hindi mawala kapag nagsara ang app. */
function productForm(a) {
  const d = (a.draft ||= { points: [], ...project.seen, ...project.product }); const keep = (fn) => (e) => { fn(e.target.value.trim()); desk.keep(); }; const tiktok = project.shop === 'tiktok';
  const shop = SHOPS[project.shop]; const pic = project.photo && el('img', { className: 'shot', alt: 'Your product picture', src: URL.createObjectURL(project.photo), onload: (e) => URL.revokeObjectURL(e.target.src) });
  return el('div', { className: 'stack post-draft' }, ...(pic ? [pic] : []), ...(project.seen && !project.product ? [el('small', { textContent: 'I read this from your picture. Correct anything that is wrong.' })] : []),
    el('label', {}, 'Product name', el('input', { value: d.name || '', maxLength: 60, oninput: keep((v) => { d.name = v; }) })),
    el('label', {}, 'Price (optional)', el('input', { value: d.price || '', maxLength: 20, placeholder: '₱199', oninput: keep((v) => { d.price = v; }) })),
    shop ? el('label', {}, tiktok ? 'TikTok product link (optional)' : 'Shopee link', el('input', { type: 'url', value: d.link || '', maxLength: 500, placeholder: tiktok ? 'https://vt.tiktok.com/…' : 'https://s.shopee.ph/…', oninput: keep((v) => { d.link = v; }) })) : '',
    el('label', {}, 'What is good about it? (optional, up to 3, separated by commas)', el('input', { value: d.points.join(', '), maxLength: 120, placeholder: 'Waterproof, Fast charging', oninput: keep((v) => { d.points = v.split(',').map((x) => x.trim().slice(0, 34)).filter(Boolean).slice(0, 3); }) })),
    el('small', { textContent: tiktok ? "TikTok doesn't let other apps attach a Shop product. I put it in the video and the caption and send both to your TikTok inbox. There you add the product before you post." : shop ? 'I put the product in the video, and the link in the caption of your Facebook Page post.' : 'I put these in the motion graphics of the video.' }));
}
async function saveProduct(a) {
  const d = a.draft || {}; const no = (t) => { toast(t); if (!panel.box.open) panel.open(a.agent); return ''; };
  if (!d.name) return no('Type the product name first.');
  const link = d.link && shopLink(project.shop, d.link); if (d.link && !link) return no(`That isn't a ${project.shop === 'tiktok' ? 'TikTok' : 'Shopee'} link. Copy it from the app and paste it whole.`);
  if (project.shop === 'shopee' && !link) return no('Paste the Shopee link first.');
  const t = SHOPS[project.shop] && shopTask(project.shop); if (t) { studio.start(t); say(t.agent, `Putting “${d.name}” in the video…`, 'work'); }
  project.product = { name: d.name, price: d.price || '', link: link || '', points: d.points || [] }; project.motion = true;
  desk.resolve(a); try { await changed(); } catch (e) { if (t) studio.end(t, 'failed', { error: String(e.message).slice(0, 300) }); throw e; }
  if (t) studio.end(t, 'done', { note: `${d.name}${link ? `, ${link}` : ''}` }); say(presenter(), `“${d.name}” is now in the motion graphics${SHOPS[project.shop] ? ' and the caption' : ''}.`);
  if (project.about === undefined && !project.heard && !hearing()) project.about = [d.name, d.price, ...(d.points || [])].filter(Boolean).join(', '); // the user's own words are enough for a caption
  return onward();
}
/** Ang sariling video ng user, ipinadala kay Sachi. */
const LONG = 180;
async function takeVideo(file, words = '') {
  const no = (r) => { bubble('sachi', r, { warn: true }); return ''; };
  if (job) { toast('The team is still working. Tap Stop to cancel.'); return ''; }
  if (desk.task) return no(`We're still making “${desk.task.topic}”. Finish it or cancel it first, then send your video again.`);
  const title = words || file.name.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 60) || 'My video'; bubble('me', `My video: ${title}`);
  const size = await videoSize(file); if (!size) return no("I couldn't open that video on this device. Try an MP4.");
  if (size.seconds > LONG) return no(`That video is ${Math.round(size.seconds / 60)} minutes long. I can take up to 3 minutes.`);
  await putAway(); const { w, h, seconds } = size;
  project = Object.assign(blankProject(title), { ratio: w > h * 1.2 ? '16:9' : h > w * 1.2 ? '9:16' : '1:1', own: true });
  const media = { id: `own-${crypto.randomUUID()}`, kind: 'video', title: file.name, author: '', license: 'Own upload', link: '', source: 'Phone', blob: file, sound: true };
  for (let at = 0; seconds - at > 0.2; at += 60) project.scenes.push({ ...blankScene(), media, trim: at, seconds: Math.round(Math.min(60, seconds - at) * 10) / 10 });
  if (words) project.about = words;
  await work('', logged('cover', async () => { say('oreo', 'Looking for the best frame…', 'work'); const best = await bestFrame(file, seconds); if (best) Object.assign(project, { frame: best.blob, cover: { scene: 0, headline: title } }); say('oreo', best ? `The sharpest, brightest frame is at ${clock(best.at)}. It is the thumbnail now.` : "I couldn't read the frames on this device, so there is no thumbnail yet."); }));
  await work('', logged('edit', async () => { say('casper', 'Listening for the beat…', 'work'); Object.assign(project, { motion: true, subs: true, sound: { music: '', sfx: true, volume: project.musicVolume } }); await findBeat(); await player.setProject(project);
    say('casper', `The motion graphics are on “${title}”, ${project.beat?.steady ? `on the beat of its music (about ${project.beat.bpm} beats a minute)` : project.beat?.at.length ? 'timed to its own sound' : 'at even times, because I found no sound to follow'}.`); }));
  await autoHear(); await changed(); show('video');
  say('sachi', `“${title}” is in the Video tab.`); return onward();
}
/** Where the video's own sound has its beats; null when there is no sound to read. */
async function findBeat() { const file = project.scenes[0]?.media?.blob; project.beat = file?.size < 3e8 ? await samplesOf(file, BEAT_RATE).then(beatsOf).catch(() => null) : null; }
/** Bruno asks for the product first; the caption is made once that is settled, so it is written only once. */
async function onward() {
  if (project.photo !== undefined && (!project.wants || project.product || settings.affiliate) && !project.pack && (project.heard || (project.about && !settings.affiliate))) { panel.close(); await makePack(); return ''; }
  askPost(); const next = ['ear', 'photo', 'product', 'about', 'shop'].map((type) => desk.find(type)).find(Boolean); if (next) panel.open(next.agent); return '';
}
/** The picture of the product: Bruno reads the name, price and good points from it, and the user checks them. */
async function takePhoto(file) {
  const c = document.createElement('canvas'); const b = await createImageBitmap(file).catch(() => null); if (!b) { toast("I couldn't open that picture. Try a JPG or PNG."); return; }
  const k = Math.min(1, 1024 / Math.max(b.width, b.height)); Object.assign(c, { width: Math.round(b.width * k), height: Math.round(b.height * k) }); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height);
  bubble('me', 'A picture of the product'); Object.assign(project, { photo: await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.88)), wants: true, seen: null, product: null });
  if (keyOf(cfg())) await work('', logged('edit', async () => {
    say('bruno', 'Reading the product in your picture…', 'work');
    try { project.seen = await seeProduct(forAgent(cfg(), 'bruno'), project.photo, job.signal); say('bruno', project.seen.name ? `I see “${project.seen.name}”${project.seen.price ? ` for ${project.seen.price}` : '. I see no price in the picture'}. Please check it.` : "I couldn't read a name in that picture. Please type it."); } catch (e) { if (job.signal.aborted) throw e; say('bruno', `I couldn't read the picture (${explain(e)}) Please type the product.`, 'warn'); }
  }));
  await changed(); await onward();
}
$('own-photo').onchange = async (e) => { const [f] = e.target.files; e.target.value = ''; if (!f || !project?.own) return; if (job) { toast('The team is still working. Tap Stop to cancel.'); return; } panel.close(); await takePhoto(f); };
const gallery = new Gallery($('gallery'), { zone: document.querySelector('.wall'), input: $('own-video'), find: () => show('media'),
  onToggle: (on) => { for (const b of document.querySelectorAll('.tabs [data-v]')) (on ? b.dataset.v === 'media' : b.dataset.v === 'office') ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); },
  send: async (v) => {
    if (v.seconds > LONG) { toast(`That video is ${Math.round(v.seconds / 60)} minutes long. I can take up to 3 minutes.`); return; }
    const words = $('say').value.trim(); $('say').value = ''; office.chat(true); let f; try { toast(`Got “${v.name}”. The team is on it.`); f = await v.file(); } catch (err) { toast(err.message); return; }
    await takeVideo(f, words);
  } });
function openGallery() { panel.close(); show('office'); gallery.show(); }
const videoSize = (file) => new Promise((ok) => {
  const v = document.createElement('video'); const url = URL.createObjectURL(file); const end = (r) => { clearTimeout(late); v.src = ''; URL.revokeObjectURL(url); ok(r); }; const late = setTimeout(() => end(null), 15000);
  const done = () => { if (v.videoWidth && Number.isFinite(v.duration)) end({ w: v.videoWidth, h: v.videoHeight, seconds: v.duration }); };
  v.preload = 'metadata'; v.muted = true; v.onloadedmetadata = () => { if (Number.isFinite(v.duration)) done(); else v.currentTime = 1e9; }; v.ondurationchange = done; v.onerror = () => end(null); v.src = url; // a recorded clip only knows its length at the end
});
$('send-video').onclick = openGallery;
function coverPicker(alert) {
  if (player.project !== project) return el('p', { className: 'hint', textContent: 'Loading the pictures…' });
  return el('div', { className: 'choices pics', role: 'group', ariaLabel: 'Thumbnails' }, ...project.covers.map((c, i) => {
    const b = el('button', { type: 'button', ariaPressed: String(i === alert.pick), ariaLabel: `Thumbnail ${i + 1}: ${c.headline}`, onclick: () => { alert.pick = i; desk.save(); } }); b.append(player.cover(c)); return b;
  }));
}
function postEditor(alert) {
  const p = project.pack; const keep = (fn) => (e) => { fn(e.target.value); save(); renderPack(); };
  return el('div', { className: 'stack post-draft' },
    el('label', {}, 'Title', el('input', { value: p.titles[0] || project.title, maxLength: 100, onchange: keep((v) => { p.titles[0] = v.trim() || project.title; }) })),
    el('label', {}, 'Caption', el('textarea', { rows: 3, value: p.description, onchange: keep((v) => { p.description = v.trim(); }) })),
    el('label', {}, 'Hashtags', el('input', { value: p.hashtags.join(' '), onchange: keep((v) => { p.hashtags = v.split(/[\s,]+/).filter(Boolean).map((t) => (t.startsWith('#') ? t : `#${t}`)); }) })),
    el('label', {}, 'Scheduled time (optional)', el('input', { type: 'datetime-local', value: p.at || '', min: localTime(new Date()), onchange: keep((v) => { p.at = v; Object.assign(alert, { approved: false, due: false, tone: 'green' }); desk.save(); }) })),
    p.when ? el('small', { textContent: `Tofu suggests: ${p.when}` }) : '');
}
const lines = (list) => el('ol', { className: 'rows' }, ...list.map((s) => el('li', { className: 'line' }, el('span', {}, s.narration, s.check && s.check.status !== 'ok' ? el('small', { className: 'doubt', textContent: `${s.check.status === 'uncertain' ? 'Uncertain' : 'Not verified'}. ${s.check.why}` }) : ''), el('span', { className: 'flag', textContent: `${s.seconds}s` }))));

/** Istilong pinili ng user; kapag iba sa pinili ni Bruno, tinatandaan. */
function chose(style, words = '') {
  const { task } = desk; const old = task.style; task.style = style;
  const t = judged('style', 'approved', words || (style === old ? '' : `Chose the style ${NAMES[style]} over ${NAMES[old]}`));
  if (t && style !== old) t.output = studio.keep('style', { job: task.job, by: 'me', note: 'You chose the style.', data: { style } }).id;
}
const choseLang = (id) => { bubble('me', LANGS[id].name); desk.task.lang = id; return goOn('script'); };
/** Sagot sa tanong na wika, sa chat, boses o direktang mensahe. */
const langAnswer = (text) => (desk.task?.waiting && desk.find('language') ? langSaid(text) : '');
/** Sagot sa “may script ka na ba?”: sumulat ng bago, hintayin ang script, o ito na mismo ang script. */
function haveScript(text) {
  const { task } = desk; const a = scriptSaid(text);
  if (a === 'write') { task.source = 'write'; return goOn('research'); }
  if (a === 'have') { const r = 'Great! Paste it in the box on my card, then tap Use my script.'; bubble('cloud', r); panel.open('cloud'); return r; }
  if (text.length > LONGEST) { const r = `That script is ${text.length} letters long. I can take up to ${LONGEST}, about eight minutes. Please paste a shorter part.`; bubble('cloud', r, { warn: true }); return r; }
  Object.assign(task, { source: 'mine', own: text, story: false, lang: langOf(text), facts: { title: task.topic, text: '', claims: [], sources: [], query: task.topic, skip: 'own' } });
  for (const k of ['research', 'check']) studio.set(studio.last(task.job, k), 'cancelled'); // walang kailangang saliksikin
  return goOn('script');
}
/** Sagot kay Bruno tungkol sa 3D model: isa sa nasa app, o wala. Ang sariling file ay sa #own-model. */
function wantModel(text) {
  const id = modelsIn(text)[0]; const no = /^\W*(?:no|none|nope|not|wala|hindi|di na|huwag|skip|continue)\b/i.test(text);
  if (!id && !no) { const r = `I don't have “${shortCaption(text, 8)}”. I have: ${Object.values(MODELS_3D).map((m) => m.name.toLowerCase()).join(', ')}. For anything else, tap Add GLB file.`; bubble('bruno', r); toast(r); return r; }
  desk.task.glb = no ? '' : id; return goOn('video');
}
$('own-model').onchange = async (e) => {
  if (job) { toast('The team is still working. Add the file when they finish.'); return; }
  const [f] = e.target.files; e.target.value = ''; if (!f) return;
  const no = (r) => { bubble('bruno', r, { warn: true }); toast(r); };
  const mb = Math.round(f.size / 1e6);
  if (f.size > 500e6) return no(`That file is ${mb} MB. I can take up to 500 MB. Pick a smaller GLB.`);
  if (await f.slice(0, 4).text() !== 'glTF') return no(`“${f.name}” is not a GLB file. The name should end in .glb.`);
  if (mb > 40) { const r = `Opening “${f.name}” (${mb} MB). A big file can take a few minutes. If the app closes, this device doesn't have enough memory for it.`; bubble('bruno', r); toast(r); }
  const old = await loadModelFile().catch(() => null); const file = { name: f.name, blob: f };
  try { await player.tryModel(ownModel(file)); await saveModelFile(file); } catch (err) { ownModel(old); if (/Quota|NotReadable|RangeError/.test(err?.name)) return no(`This phone doesn't have enough free memory or storage for “${f.name}” (${mb} MB). Free some space, or use a smaller GLB.`); return no(`I couldn't open “${f.name}” (${err.message}). Export it again as a plain GLB, without Draco or Meshopt compression.`); }
  bubble('me', f.name); if (desk.task?.waiting && desk.find('model')) { desk.task.glb = 'mine'; goOn('video'); return; }
  const { name } = MODELS_3D.mine; let r = `Got “${name.slice(7)}”. I'll offer it for your next animation.`;
  if (project?.format === '2d' && project.scenes.length) {
    const on = project.scenes.filter((s) => s.shot?.vehicle !== 'none' || modelsIn(s.narration).includes('mine')); for (const s of on) s.shot.vehicle = 'mine';
    r = on.length ? `Got “${name.slice(7)}”. It is now in ${on.length} scene${on.length > 1 ? 's' : ''} of “${project.title}”.` : `Got “${name.slice(7)}”. No scene has a vehicle yet: choose it under 3D model in a scene's Storyboard, in the Video tab.`;
    await changed();
  }
  bubble('bruno', r); toast(r); if (panel.box.open) panel.render();
};
/** Laman at mga pindutan ng bawat uri ng alert. Galing lahat sa totoong gawain at project. */
const VIEWS = {
  title: () => ({ need: 'Needs a topic.', ask: 'Which topic should I research?', reply: 'Type the topic', buttons: [['Send topic', answer((t) => makeVideo(extractTopic(t) || t, t)), 'reply'], ['Never mind', () => desk.resolve('title')]] }),
  topic: () => { const { task } = desk; const f = task.facts; return {
    need: f.text ? `Needs topic confirmation. I researched “${f.title}”.` : `Needs topic confirmation. I found no article about “${f.title}”, so Cloudy would make the story up.`, ask: 'Is this the right topic?',
    body: el('div', { className: 'rows' }, el('div', { className: 'line found' }, el('small', { textContent: 'What I found' }), el('p', { textContent: f.text.replace(/\s+/g, ' ').slice(0, 320) + (f.text.length > 320 ? '…' : '') })), ...f.sources.map((s) => el('a', { className: 'line', href: s.url, target: '_blank', rel: 'noopener' }, el('span', { textContent: s.title }), el('span', { className: 'flag', textContent: 'Open' }))), factBox(f), checked('research')),
    reply: 'Or type a different topic', buttons: [['Approve', answer(() => { judged('research', 'approved'); return goOn(); }), 'main'], ['Reply', answer((t) => { task.topic = extractTopic(t) || t; const r = studio.last(task.job, 'research'); if (r) { r.revisions += 1; r.status = 'revision'; } for (const x of studio.tasks) if (x.job === task.job) x.title = task.topic; return goOn('research'); }), 'reply'], ['Reject', () => stopVideo('research'), 'sure']] }; },
  source: () => ({ need: `Every video starts with a script. This one is about “${desk.task.topic}”.`, ask: 'Do you already have a script, or should I write one?', rows: 5, reply: 'Paste your script here',
    buttons: [['Write one for me', answer(() => haveScript('write')), 'main'], ['Use my script', answer(haveScript), 'reply'], ['Cancel video', () => stopVideo(), 'sure']] }),
  language: (a) => ({
    need: `The research on “${desk.task.topic}” is ready. I start writing once you choose.${a.pick ? ` Your request says ${LANGS[a.pick].name}.` : ''}`, ask: 'English, Tagalog or Taglish? Which one should I write the script in?',
    body: keyOf(cfg()) ? '' : el('p', { className: 'hint', textContent: 'No brain is connected. I can only write in English until you connect one.' }),
    buttons: [...Object.entries(LANGS).map(([id, l]) => [l.name, answer(() => choseLang(id)), id === a.pick ? 'main' : '']), ['Cancel video', () => stopVideo(), 'sure']] }),
  script: () => { const { task } = desk; return {
    need: `The script needs approval: “${task.draft.title}”, ${task.draft.scenes.length} scenes, ${task.draft.scenes.reduce((n, s) => n + s.seconds, 0)} seconds.`, ask: 'Should I proceed with this script?', body: el('div', {}, lines(task.draft.scenes), checked('script')),
    reply: 'What should I change?', buttons: [['Approve', answer(() => { judged('script', 'approved'); return goOn(); }), 'main'], ['Revise', answer((t) => { task.note = t; task.lang = langAsked(t) || task.lang; judged('script', 'revision', t); return goOn('script'); }), 'reply'], ['Reject', () => stopVideo('script'), 'sure']] }; },
  style: (a) => { const { task } = desk; return {
    need: 'Ready to animate.', ask: 'Which animation style should I use?',
    body: el('div', { className: 'rows', role: 'group', ariaLabel: 'Animation styles' }, ...CARTOON.map((id) => el('button', { className: 'line', type: 'button', ariaLabel: `${NAMES[id]}${id === task.style ? ' (my pick)' : ''}`, ariaPressed: String(id === a.pick), onclick: () => { a.pick = id; desk.save(); } }, el('span', { textContent: NAMES[id] }), id === a.pick ? el('span', { className: 'flag green', textContent: 'Selected ✓' }) : id === task.style ? el('span', { className: 'flag', textContent: 'My pick' }) : ''))),
    reply: 'Or describe it: place, mood, characters', buttons: [['Approve', answer(() => { chose(a.pick); return goOn(); }), 'main'], ['Reply', answer((t) => { task.brief = t; const s = finishFor(t); chose(CARTOON.includes(s) && s !== 'midcentury-toon' ? s : a.pick, t); return goOn(); }), 'reply'], ['Reject', () => stopVideo('style'), 'sure']] }; },
  model: () => { const { task } = desk; const got = modelsIn(`${task.wish}; ${task.draft.title}; ${task.draft.scenes.map((s) => s.narration).join(' ')}`).map((id) => MODELS_3D[id].name.toLowerCase()); return {
    need: got.length ? `The story mentions a vehicle. I already have: ${got.join(', ')}.` : 'I see no vehicle in the script, so I would film it without a 3D model.', ask: 'Do you need a GLB file for this video? For example, a car.',
    body: el('p', { className: 'hint', textContent: 'A GLB is a 3D model file, up to 500 MB; under 40 MB is best for phones. Use one you are allowed to use. You can also type one of mine, like jeepney, car or scooter.' }), reply: 'Type a vehicle I have',
    buttons: [['No, continue', answer(() => wantModel('no')), 'main'], ['Add GLB file', () => $('own-model').click()], ...(MODELS_3D.mine ? [[`Use ${MODELS_3D.mine.name.toLowerCase()}`, answer(() => { task.glb = 'mine'; return goOn('video'); })]] : []), ['Use this', answer(wantModel), 'reply'], ['Reject', () => stopVideo('style'), 'sure']] }; },
  assets: () => { const done = () => judged('video', 'approved'); const none = missingScenes(); return {
    need: none.length ? `Waiting for video assets. No visual for scene ${none.join(', ')}.` : 'All scenes have a visual now.', ask: none.length ? 'Should I search again, or continue without them?' : 'Should I continue?',
    buttons: [['Continue', answer(() => { done(); return goOn(); }), 'main'], ...(none.length ? [['Search again', answer(() => goOn('video'))], ['Upload my own', () => { panel.close(); show('media'); setPick(none[0] - 1); }]] : [])] }; },
  cover: (a) => ({
    need: 'Thumbnail selection.', ask: 'Which thumbnail do you like?', body: el('div', {}, coverPicker(a), checked('cover')), reply: 'What should be different?',
    buttons: [['Select', answer(async () => { project.cover = { ...project.covers[a.pick || 0] }; const t = judged('cover', 'approved', a.pick ? `Chose the thumbnail “${project.cover.headline}” over “${project.covers[0].headline}”` : ''); if (t) t.output = studio.keep('cover', { job: jobId(), by: 'me', note: 'You chose the thumbnail.', data: snapshot('cover', null, project), quality: studio.version(t.output)?.quality }).id; desk.resolve(a); if (desk.task?.step === 'cover') return goOn(); await changed(); toast('The thumbnail is set.'); return ''; }), 'main'],
      ['Regenerate', answer((t) => { judged('cover', 'revision', t); if (desk.task?.step === 'cover') { desk.task.note = t; return goOn('cover'); } return makeCover(t); })],
      ['Reject', answer(() => { judged('cover', 'rejected'); project.cover = null; desk.resolve(a); save(); if (desk.task?.step === 'cover') return goOn(); renderCover(); return ''; })]] }),
  facts: (a) => { const { bad } = project.proof; const many = bad.length > 1; const mine = desk.task?.step === 'facts'; const brain = Boolean(keyOf(cfg()));
    const fix = ['Correct', answer(() => { if (!mine) return checkAgain(true); desk.task.fix = true; return goOn('facts'); }), 'main']; const keep = ['Keep as it is', answer(() => { judged('facts', 'approved'); desk.resolve(a); return mine ? goOn() : ''; }), brain ? '' : 'main'];
    return {
      need: `The research doesn't confirm ${bad.length} line${many ? 's' : ''}.`, ask: brain ? `Should I correct ${many ? 'them' : 'it'}?` : `Keep ${many ? 'them' : 'it'}, or fix ${many ? 'them' : 'it'} in the Video tab and check again?`,
      body: el('ol', { className: 'rows' }, ...bad.filter((n) => project.scenes[n - 1]).map((n) => { const s = project.scenes[n - 1]; return el('li', { className: 'line' }, el('span', {}, `Scene ${n}: ${s.narration}`, el('small', { className: 'doubt', textContent: s.check?.why || '' }))); })),
      buttons: [...(brain ? [fix, keep] : [keep]), ['Check again', answer(() => (mine ? goOn('facts') : checkAgain()))]] }; },
  voices: () => { const n = unpaid().length; const who = speakers(project); const ready = !n || price?.key === priceKey(); const many = who.length > 1; const later = ['Not now', () => { desk.resolve('voices'); toast('Okay. The voices are in the Video tab when you need them.'); }]; const run = answer(async () => { await $('eleven-go').onclick(); return ''; });
    return {
      need: voiceTrouble || (many ? `${who.length} characters speak in “${project.title}”. I chose a different ElevenLabs voice for each.` : `“${project.title}” still needs its voice.`),
      ask: !ready ? 'Should I check the price? That is free.' : n ? `Should I make the voice${many ? 's' : ''}? It uses about ${price.credits} of your ElevenLabs credits.` : 'The voices are already paid for. Should I add them?',
      body: el('ol', { className: 'rows' }, ...who.map((w) => el('li', { className: 'line' }, el('span', { textContent: nameOf(w) }), el('span', { className: 'flag', textContent: voiceName(w === NARRATOR ? settings.elevenVoice : project.voices?.[w]) || 'Not chosen' })))),
      buttons: [[!ready ? 'Check the price' : n ? `Make the voice${many ? 's' : ''}` : 'Add the voices', run, 'main'], ['Change the voices', () => { panel.close(); show('video'); $('eleven').scrollIntoView({ block: 'center' }); }], later] }; },
  about: () => ({ need: `“${project.title}” is your own video, and I ${project.heard === '' ? 'heard no words in it' : "don't know yet what it says"}.`, ask: 'What is this video about?', body: el('p', { className: 'hint', textContent: `One or two sentences are enough. I use your words for the caption and the hashtags.${HOME || earKey() ? '' : ' Connect OpenRouter in the Connect tab (free), and Bitong will listen to your next video for you.'}` }), reply: 'Example: How I clean my white shoes in five minutes',
    buttons: [['Write the caption', answer((t) => tellAbout(t)), 'reply'], ...(earKey() && project.heard === undefined ? [['Listen to the video', answer(() => listenThen())]] : []), ['Skip', answer(() => tellAbout(''))]] }),
  shop: () => ({ need: `“${project.title}” is an affiliate video.`, ask: 'Is this post for TikTok or Shopee?', body: el('p', { className: 'hint', textContent: 'TikTok goes to Mijo. Shopee goes to Bob, who posts on your Facebook Page.' }),
    buttons: [['TikTok', answer(() => chooseShop('tiktok')), 'main'], ['Shopee', answer(() => chooseShop('shopee')), 'main'], ['No product this time', answer(() => chooseShop('none'))]] }),
  ear: () => ({ need: 'I can write the subtitles of all your videos by myself, on this device. It is free and needs no account.', ask: `May I download my listening tools once, about ${HEAR_MB} MB?`, body: el('p', { className: 'hint', textContent: 'Use Wi-Fi if your mobile data is limited. After that, every video you send gets its words by itself. A one-minute video can take a few minutes, and you can keep working.' }),
    buttons: [['Download', answer(() => { desk.resolve('ear'); settings.earLater = false; saveSettings(settings); tryAgain(); hearHere(project); panel.close(); return onward(); }), 'main'], ['Not now', answer(() => { desk.resolve('ear'); settings.earLater = true; saveSettings(settings); toast('Okay. Turn Subtitles on in the Video tab when you want them.'); panel.close(); return onward(); })]] }),
  photo: () => ({ need: `“${project.title}” has its motion graphics${project.beat?.steady ? ', on the beat of its music' : ''}. Now I need the product.`, ask: 'Can you send me a picture of the product?', body: el('p', { className: 'hint', textContent: keyOf(cfg()) && settings.ai !== 'groq' ? 'I read the name, the price and the good points printed on it, and I put the picture in the video. You check everything before I add it. The picture goes to the AI you connected.' : 'I put the picture in the video. No AI that can see pictures is connected, so you type the name and the price.' }),
    buttons: [['Send a picture', () => $('own-photo').click(), 'main'], ['Type it instead', answer(() => { Object.assign(project, { photo: null, wants: true }); return onward(); })], ['No product', answer(() => chooseShop('none'))]] }),
  product: (a) => ({ need: !SHOPS[project.shop] ? 'These go in the motion graphics.' : project.shop === 'tiktok' ? 'I handle the TikTok Shop post.' : 'I handle the Shopee post on Facebook.', ask: 'Which product is in this video?', body: productForm(a),
    buttons: [['Add it to the video', answer(() => saveProduct(a)), 'main'], ...(!SHOPS[project.shop] ? [[project.photo ? 'Another picture' : 'Send a picture', () => $('own-photo').click()], ['No product', answer(() => chooseShop('none'))]] : [[project.shop === 'tiktok' ? 'Shopee instead' : 'TikTok instead', answer(() => chooseShop(project.shop === 'tiktok' ? 'shopee' : 'tiktok'))]])] }),
  publish: (a) => { const at = project.pack.at; const waits = a.approved && !a.due && at && new Date(at) > new Date(); return {
    need: a.due ? `It is time to post “${project.title}”.` : waits ? `Scheduled for ${nice(at)}. Keep the app open and I will call you then.` : a.approved ? 'Approved, but not posted yet.' : 'The post is ready for publishing.', ask: waits ? '' : a.approved ? 'Should I post it now?' : 'Do you approve this post?',
    body: el('div', {}, postEditor(a), checked('pack')), reply: 'What should I rewrite?',
    buttons: [waits ? ['Post now', answer(() => approvePost(a, true)), 'main'] : ['Approve Publishing', answer(() => approvePost(a)), 'main'], ['Edit', answer((t) => { judged('pack', 'revision', t); return makePack(t); }), 'reply'], ...(SHOPS[project.shop] ? [['Change the product', () => { desk.add({ agent: publisher(), type: 'product', tone: 'yellow', draft: null }); panel.open(publisher()); }]] : []), ['Cancel', () => { const t = studio.last(project.id, 'pack'); if (t?.status === 'approval') studio.set(t, 'done'); desk.resolve(a); toast('The post is cancelled. The video and captions stay saved.'); }, 'sure']] }; },
  failed: (a) => ({ need: `Stopped by an error: ${a.text}`, ask: 'Should I try again?', buttons: [['Try again', answer(() => goOn(desk.task.step)), 'main'], ...mates().map((id) => [`Give it to ${AGENTS[id].name}`, answer(() => { studio.reassign(studio.last(desk.task.job, desk.task.step), id); return goOn(desk.task.step); })]), ...(/key/i.test(a.text) && !HOME ? [['Open Settings', () => { panel.close(); $('open-settings').click(); }]] : []), ['Cancel video', () => stopVideo(), 'sure']] }),
  resume: (a) => ({ need: a.text, ask: 'Should we continue where we left off?', buttons: [['Continue', answer(() => goOn(desk.task.step)), 'main'], ['Cancel video', () => stopVideo(), 'sure']] }),
  swap: (a) => ({ need: `You asked for “${a.topic}”, but “${a.old}” isn't finished.`, ask: `Should we drop “${a.old}” and start “${a.topic}”?`, buttons: [['Start the new one', answer(() => { desk.resolve(a); dropAll(); return makeVideo(a.topic, a.wish); }), 'main'], ['Keep the old one', () => desk.resolve(a)]] }),
  local: (a) => ({ need: a.text, ask: '', buttons: [['Open it', () => { panel.close(); show('local'); local?.go('approvals'); }, 'main']] }),
  notice: (a) => ({ need: a.text, ask: '', buttons: [['Got it', () => desk.resolve(a), 'main'], ...(/key/i.test(a.text) && !HOME ? [['Open Settings', () => { panel.close(); $('open-settings').click(); }]] : [])] }),
};
/** Direktang utos sa isang bot. */
async function tell(agent, text) {
  if (job) { toast('The team is still working. Tap Stop to cancel.'); return; }
  const open = desk.list.find((a) => a.agent === agent && VIEWS[a.type](a).buttons.some((b) => b[2] === 'reply'));
  if (open) { await VIEWS[open.type](open).buttons.find((b) => b[2] === 'reply')[1](text); return; }
  if (AFFILIATE.includes(agent)) { // the message is the product's name or its link
    bubble('me', text); if (!project?.scenes.length) { bubble(agent, 'We need a video first. Send yours to Sachi, or give Sachi a topic.'); return; }
    const shop = Object.keys(SHOPS).find((k) => SHOPS[k].agent === agent); project.shop = shop; const link = shopLink(shop, text); const old = desk.find('product')?.draft || project.product; for (const type of ['shop', 'product', 'publish']) desk.resolve(type);
    raise({ agent, type: 'product', tone: 'yellow', draft: { points: [], ...old, ...(link ? { link } : { name: text.replace(/^product:\s*/i, '').slice(0, 60) }) } }); panel.open(agent); return;
  }
  if (agent === 'sachi' || (agent === 'cloud' && langAnswer(text))) { await command(text); return; }
  bubble('me', text); office.board.reset(); office.chat(true);
  const plan = parseCommand(text); const topic = extractTopic(text) || text;
  const as = { nofie: { action: 'research', topic }, cloud: { action: 'edit_script', topic: text }, bruno: ['scene_media', 'edit_script'].includes(plan.action) ? plan : { action: 'find_media', topic }, oreo: { action: 'thumbnail', topic: text }, tofu: { action: 'captions', topic: text }, bitong: { action: /voice|boses|elevenlabs|narrat|character|tauhan/i.test(text) ? 'voices' : 'sound', topic: text }, casper: { action: 'edit', topic: text }, cooper: { action: 'facts', topic: '' }, fluppy: { action: 'report', topic: '' } }[agent];
  await act({ reply: '', scene: 0, ...as }, text);
}
const panel = new Panel($('panel'), desk, { view: (a) => VIEWS[a.type](a), tell, busy: () => Boolean(job),
  extra: (id) => (id === 'sachi' ? el('button', { className: 'btn alt own', type: 'button', textContent: 'Send my video', onclick: openGallery }) : id === 'bruno' && !desk.find('model') && el('button', { className: 'btn alt own', type: 'button', textContent: 'Add GLB file', onclick: () => $('own-model').click() })) });

/* ---------- Production board ---------- */
/** Tapos na pero hindi pa sinusuri ng user (hal. tuloy-tuloy ang trabaho): puwede pa ring aprubahan, ibalik o tanggihan. */
function reviewCard(t) {
  const v = studio.version(t.output); const { kind } = t; const name = KINDS[kind].label.toLowerCase();
  const say2 = (verdict, note = '') => { judged(kind, verdict, note); toast(verdict === 'approved' ? 'Approved.' : 'Marked as rejected. Nothing was deleted.'); return ''; };
  const redo = { script: (x) => act({ action: 'edit_script', topic: x, scene: 0, reply: '' }, x), cover: (x) => makeCover(x), pack: (x) => makePack(x), sound: (x) => redo2('sound', x), edit: (x) => redo2('edit', x), video: project.format === '2d' && redraw,
    style: project.format === '2d' && (async (x) => { const s = finishFor(x); const same = !CARTOON.includes(s) || s === project.style; if (same) { toast('Name a style, like pixel, crayon, paper or anime.'); studio.set(t, 'done'); return ''; } Object.assign(project, { style: s, look: 'auto' }); t.output = studio.keep('style', { job: project.id, by: 'me', note: `You asked: ${x}`, data: { style: s } }).id; studio.set(t, 'done'); await changed(); return ''; }) }[kind];
  const card = panel.make(t.agent, { ask: `Do you approve the ${name}?`, need: `${KINDS[kind].label} for “${project.title}”, ${t.id}.${t.note ? ` ${t.note}` : ''}`, tone: 'green', state: v?.quality && !v.quality.pass ? 'Needs a look' : 'Finished', key: t.id,
    body: el('div', {}, el('p', { className: 'saved', textContent: versionText(kind, v?.data) }), kind === 'research' && project.facts ? factBox(project.facts) : '', qualityBox(v?.quality)), reply: redo ? 'What should change?' : '',
    buttons: [['Approve', () => say2('approved'), 'main'], ...(redo ? [['Request a revision', answer((x) => { if (kind !== 'script') judged(kind, 'revision', x); return redo(x); }), 'reply']] : []), ['Reject', answer((x) => say2('rejected', x)), 'sure']] });
  card.dataset.type = `review-${kind}`; return card;
}
/** Bagong storyboard ayon sa hiling. */
async function redraw(note) {
  const task = { step: 'video', job: jobId(), topic: project.title, note, facts: project.facts, built: true };
  await work('', () => perform(cfg(), studio, task, project, say, (p) => { project = p; })); await changed(); return '';
}
function restore(v) {
  if (job) { toast('The team is still working. Tap Stop to cancel.'); return; }
  const data = structuredClone(v.data); const { task } = desk; const early = task && !task.built && task.job === v.job; let extra = '';
  if (v.kind === 'research') { if (early) task.facts = data; if (project?.id === v.job) Object.assign(project, { facts: data, sources: data.sources }); }
  else if (v.kind === 'script') { if (early) task.draft = data; else { Object.assign(project, { title: data.title, lang: data.lang || project.lang, scenes: mergeScenes(project.scenes, data.scenes).map((s, i) => ({ ...s, seconds: s.voice ? s.seconds : data.scenes[i].seconds })) }); extra = project.pack ? ' Check that the captions still fit.' : ''; } }
  else if (v.kind === 'style') { if (early) task.style = data.style; else Object.assign(project, { style: data.style, look: 'auto' }); }
  else if (v.kind === 'sound') { if (early) task.sound = data; else Object.assign(project, { sound: data, musicVolume: data.volume }); }
  else if (v.kind === 'edit') project.scenes.forEach((s, i) => Object.assign(s, { px: '' }, data.edits[i]));
  else if (v.kind === 'video') project.scenes.forEach((s, i) => { const shot = data.scenes[i]?.shot; if (shot) s.shot = shot; });
  else if (v.kind === 'cover') Object.assign(project, { covers: data.covers, cover: data.cover || { ...data.covers[0] } });
  else project.pack = { ...data, ...(project.pack?.at && { at: project.pack.at }) };
  const now = studio.keep(v.kind, { job: v.job, by: 'me', note: `Restored version ${v.n}.`, data: v.data, quality: v.quality });
  const t = studio.last(v.job, v.kind); if (t) { Object.assign(t, { output: now.id, score: v.quality?.score ?? null }); studio.save(); }
  desk.save(); if (!early && project) changed();
  toast(`Version ${v.n} is back as version ${now.n}.${extra}`);
}
const board = new Board($('v-board'), studio, {
  busy: () => Boolean(job), crew, restore, copy: (text) => copy(text), project: () => (desk.task?.job && !desk.task.built ? desk.task.job : project?.id),
  cards: () => ({
    waiting: desk.list.map((a) => panel.card(a)),
    review: project?.id && !desk.task ? Object.keys(STEPS).map((k) => studio.last(project.id, k)).filter((t) => t?.status === 'done' && t.output && studio.version(t.output)).map(reviewCard) : [],
  }),
  office: {
    show, videos: () => shelf, canTube: !HOME, tube: () => settings.tube, report: () => (project?.report ? reportText(project.report, project.posts) : ''),
    start: () => { show('office'); office.chat(true); $('say').value = AGENTS.sachi.starter; $('say').focus({ preventScroll: true }); },
    job: () => (desk.task?.job ? { id: desk.task.job, title: desk.task.topic } : null),
    queue: () => (laters.some((j) => !j.done) ? `${laters.filter((j) => !j.done).length} scheduled` : desk.find('publish') ? 'One waits for your approval' : 'Nothing scheduled'),
    brain: () => (HOME ? 'Your Claude plan' : keyOf(settings) ? modelOf(settings).split('/').pop().replace(':free', '') : 'Not connected'),
    provider: () => (HOME ? openBrain() : show('connect')),
    affiliate: () => Boolean(settings.affiliate), setAffiliate: (on) => affiliateMode(on),
    /** Only where the user can really choose: OpenRouter and their own Claude key. */
    models: (id) => { const now = settings.crewModels[settings.ai]?.[id] || ''; return !keyOf(settings) || HOME ? null : settings.ai === 'openrouter' ? { now, list: brainList(now) } : settings.ai === 'claude' ? { now, list: CLAUDE_MODELS.map(([value, textContent]) => el('option', { value, textContent })) } : null; },
    setModel: (id, v) => { const mine = (settings.crewModels[settings.ai] ||= {}); if (v) mine[id] = v; else delete mine[id]; saveSettings(settings); toast(`${AGENTS[id].name} now thinks with ${v ? v.split('/').pop().replace(':free', '') : "the team's model"}.${/claude|anthropic/.test(v) ? ' It uses your credits.' : ''}`); },
    files: async (id) => { const here = id === project?.shelf; const p = here ? project : await loadVideo(id); const c = here && p.cover && player.project === p ? await new Promise((ok) => player.cover(p.cover).toBlob(ok, 'image/jpeg', 0.92)) : null; return p ? filesOf(p, { cover: c, final: await loadFinal(id).catch(() => null) }) : []; },
    save: (blob, name) => saveOut(blob, name), wide: () => wide.matches, shown: () => markPage(), get toFolder() { return !HOME && canFolder() ? toFolder : null; },
    saveAll: async (id, list) => { toast('Packing the files…'); await saveOut(await zip(list), `${safe(shelf.find((v) => v.shelf === id)?.title || 'video')}.zip`); },
    loadTube: async () => { if (!settings.officeKey) { toast('Connect YouTube in the Connect tab first.'); return show('connect'); } toast('Asking YouTube…'); try { settings.tube = { at: Date.now(), videos: await api(settings.officeKey, '/youtube/stats') }; saveSettings(settings); board.render(); } catch (e) { if (!(e instanceof ConnectError)) throw e; toast(e.message); } return null; },
  },
});
desk.onChange = showAlerts;
/* The wide layout for a PC. */
const markPage = sidebar(document.querySelector('.tabs'), { start: () => board.office.start(), show: (v, tab) => { gallery.close(); return show(v, tab); }, board: (tab) => { gallery.close(); show('board'); board.go(tab); }, provider: () => { gallery.close(); return board.office.provider(); }, page: () => { const v = [...document.querySelectorAll('.view')].find((s) => !s.hidden)?.id.slice(2); return v === 'board' ? `board:${board.tab}` : v; } });
const showActivity = () => activity($('activity'), { studio, crew, waiting: () => desk.list.length, bar: (id) => board.bar(id), job: () => board.office.job(), approve: () => { show('board'); board.go('approve'); }, open: (id) => panel.open(id), local: (id) => local?.doing(id) });
wide.addEventListener('change', () => { showActivity(); board.render(); });
/** Puts a video's files in the user's own folder. On its own only when the browser already allows it. */
async function toFolder(id, list, ask = true) {
  try {
    const root = await folder({ ask }); if (!root) { if (ask) toast('The folder was not allowed, so nothing was saved.'); return; }
    let name; try { name = await writeAll(root, { title: shelf.find((v) => v.shelf === id)?.title || 'video', shelf: id }, list); } catch (e) { if (!ask || e.name !== 'NotFoundError') throw e; name = await writeAll(await pickFolder(), { title: shelf.find((v) => v.shelf === id)?.title || 'video', shelf: id }, list); } // the folder was moved or deleted
    toast(`Saved in your folder, inside ${name}.`);
  } catch (e) { if (e.name !== 'AbortError') toast(`The files could not be saved in the folder. ${e.message}`); }
}
/** Kapag oras na ng post, tinatawag ni Tofu ang user. */
function checkTime() {
  const a = desk.find('publish'); const at = project?.pack?.at;
  if (laters.some((j) => !j.done && j.at <= Date.now())) loadLater();
  if (a?.approved && !a.due && at && new Date(at) <= new Date()) raise(Object.assign(a, { due: true, tone: 'red' }));
}
setInterval(checkTime, 15000);
/** Pagbukas ulit ng app: ituloy ang hindi natapos, at alisin ang alert na wala nang gawain. */
function wakeDesk() {
  awake = true; if (settings.chart) chartAccounts(); if (settings.laters.length) loadLater();
  if (desk.task?.built && !project) desk.task.built = false;
  if (desk.task?.step === 'sound' && !desk.task.built) desk.task.step = 'style'; // a video started before 1.34, when the sound came first
  if (['cover', 'sound', 'edit', 'facts', 'pack', 'report'].includes(desk.task?.step) && !project) desk.task.step = 'video';
  desk.prune(project);
  if (desk.task && !desk.list.some((a) => TASKS.includes(a.type))) desk.add({ agent: 'sachi', type: 'resume', tone: 'yellow', text: `“${desk.task.topic}” was interrupted.` });
  showAlerts(); checkTime();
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
/** Isa: balik sa desk, at simulan ang naka-type na gawain. Dalawa: pahinga. */
const onSnap = countSnaps((n) => {
  const here = !$('v-office').hidden;
  if (n > 1) { office.rest(); if (here) toast(job ? 'Break time! Anyone still working finishes first.' : 'Break time!'); return; }
  office.gather();
  if (!here || job) return;
  const text = $('say').value.trim();
  const ready = text && !Object.values(AGENTS).some((a) => a.starter === `${text} `); // hindi pa buo ang simulang galing sa pagpindot ng robot
  toast(ready ? 'Everyone to your desks! Starting the task.' : 'Everyone to your desks!');
  if (ready) $('composer').requestSubmit();
});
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
const blankProject = (title = 'New video', format = 'footage') => ({ title, format, ratio: '9:16', look: format === '2d' ? 'auto' : 'natural', sources: [], music: null, sound: null, musicVolume: 0.25, pack: null, style: 'caption-news', scenes: [] });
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

/* ---------- Video ---------- */
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
let saveTimer;
/* Library: lahat ng nagawang video, pamagat lang ang nakikita; pindutin para buksan. */
let shelf = []; let opened = false;
function renderShelf() {
  $('library').hidden = !shelf.length;
  $('shelf').replaceChildren(...shelf.map((v) => {
    const now = v.shelf === project?.shelf; const on = now && opened;
    const del = el('button', { type: 'button', className: 'shelf-x', ariaLabel: `Delete “${v.title}”`, textContent: '×', onclick: () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Delete?'; return; } removeVideo(v); } });
    return el('li', {}, el('button', { type: 'button', className: 'shelf-title', ariaExpanded: String(on), onclick: () => openVideo(v) }, el('span', { textContent: v.title })), del);
  }));
}
/** Itinatabi ang bukas na video, kasama ang mga tanong tungkol dito. */
async function putAway() {
  pause(); if (!project) return;
  clearTimeout(saveTimer); project.asks = desk.about(); if (project.asks.some((a) => a.approved && project.pack?.at)) toast('Tofu only calls you for the scheduled post while that video is open.');
  await saveProject(project).catch(() => {}); desk.list = desk.list.filter((a) => !project.asks.includes(a)); desk.save();
}
async function openVideo(v) {
  if (v.shelf === project?.shelf) { opened = !opened; pause(); render(); if (opened) await refresh(); return; }
  if (job || desk.task) { toast(job ? 'The team is still working. Tap Stop to cancel.' : `Finish or cancel “${desk.task.topic}” first.`); return; }
  const next = await loadVideo(v.shelf); if (!next) { await loadShelf(); return; }
  await putAway(); project = next; opened = true; const asks = project.asks || []; project.asks = null; for (const a of asks) desk.add(a); $('post-to').replaceChildren();
  await changed(); showAlerts(); autoHear();
}
async function removeVideo(v) {
  if (v.shelf === project?.shelf) { if (job || desk.task) { toast('Finish or cancel the current work first.'); return; } pause(); if (hearing()) hears.stop.abort(); clearTimeout(saveTimer); project = null; finished = null; opened = false; desk.drop(); }
  await dropVideo(v.shelf); shelf = shelf.filter((x) => x !== v); render(); toast(`Deleted “${v.title}”.`);
}
async function loadShelf() { shelf = await listVideos().catch(() => shelf); renderShelf(); }
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { keepMine(); saveProject(project).then(loadShelf).catch(() => toast('Browser storage is full. The project is not being saved, so export it now.')); }, 400);
}
async function refresh() {
  $('seek').max = player.project ? player.duration : 1;
  const bad = await player.setProject(project);
  if (project.format === '2d' && !player.playing) {
    $('scenes').querySelectorAll('.pick img').forEach((img, i) => { if (project.scenes[i]) img.src = player.thumb(project.scenes[i]); });
    player.draw(player.t);
  }
  $('seek').max = player.duration; tick(Math.min(player.t, player.duration));
  renderCover(); if (panel.box.open) panel.render();
  for (const [i, why] of bad) toast(`Scene ${i + 1}: ${why}`);
}
let finished = null; // {blob, name}: ang huling na-export
let linked = []; // mga nakakonektang account
let laters = []; // mga post na nasa server at naghihintay ng oras
let pages = null; // mga Facebook Page
async function changed() { opened = true; pause(); if (project?.own && project.motion && project.beat === undefined) await findBeat(); finished = null; $('export-note').textContent = ''; render(); save(); await refresh(); }
function tick(t) { $('seek').value = t; $('clock').textContent = `${clock(t)} / ${clock(player.duration)}`; }

/** Sa 2D, ang Look ay ang mga istilong iginuguhit ni Bruno; sa mga larawan, kulay lang. */
function setLooks() {
  const flat = project.format === '2d'; const opt = (value, textContent) => el('option', { value, textContent });
  $('look').replaceChildren(...(flat ? CARTOON.map((id) => opt(`style:${id}`, NAMES[id])) : [opt('auto', "Bruno's pick")]), opt('natural', flat ? 'Plain, no style' : 'Natural'), opt('cinema', 'Cinema'), opt('vintage', 'Vintage'));
  $('look').value = flat && project.look === 'auto' ? `style:${CARTOON.includes(project.style) ? project.style : 'midcentury-toon'}` : project.look;
}

function render() {
  const any = Boolean(project?.scenes.length);
  $('video-empty').hidden = any || shelf.length > 0; $('video-main').hidden = !any || !opened; renderShelf();
  renderPack(); if (awake) { desk.prune(project); chartFacts(); } // not before the saved video is back
  if (!any) return;
  $('title').value = project.title; $('format').value = project.format || 'footage'; $('ratio').value = project.ratio; $('motion').value = project.motion ? '1' : ''; $('subs').value = project.subs ? '1' : ''; $('subs').parentNode.hidden = !project.said?.length && !project.own; if (!hearing()) earNote(''); setLooks();
  $('music-vol').value = project.musicVolume; $('music-off').hidden = !project.music;
  $('music-pick').replaceChildren(...[...(project.music ? [['own', 'My file']] : []), ['', 'No music'], ...Object.entries(TRACKS).map(([k, v]) => [k, v.name])].map(([value, textContent]) => el('option', { value, textContent }))); $('music-pick').value = project.music ? 'own' : project.sound?.music || ''; $('sfx').value = project.sound?.sfx ? '1' : '';
  const flat = project.format === '2d';
  if (flat) { ensureShots(project); giveLines(project); }
  $('fill').hidden = !project.scenes.some((s) => needsMedia(project, s)); showEleven();
  $('scenes').replaceChildren(...project.scenes.map((s, i) => {
    const choose = () => { show('media'); setPick(i); if (s.query) { $('media-q').value = s.query; findMedia(s.query); } };
    const pic = el('button', { className: 'pick', ariaLabel: flat ? `Show scene ${i + 1}` : `Change the visual of scene ${i + 1}`, onclick: flat ? () => { pause(); const t = player.startOf(i) + Math.min(1.5, s.seconds / 2); player.draw(t); tick(t); $('screen').scrollIntoView({ block: 'center', behavior: 'smooth' }); } : choose });
    if (flat) pic.append(el('img', { alt: '' }), el('span', { textContent: SETS[s.shot.set] }));
    else if (s.media?.thumb) pic.append(el('img', { src: s.media.thumb, alt: '', referrerPolicy: 'no-referrer' }));
    if (!flat) pic.append(s.media ? el('span', { textContent: s.media.kind === 'video' ? 'Video' : 'Image' }) : 'Choose a visual');
    const edit = (key) => (e) => { s[key] = e.target.value; save(); player.draw(player.startOf(i) + 0.5); };
    const cap = el('input', { value: s.caption, placeholder: flat ? 'Short label at the top (up to 5 words)' : 'On-screen caption', ariaLabel: `Caption for scene ${i + 1}`, oninput: edit('caption') });
    const nar = el('textarea', { value: s.narration, placeholder: inTurns(project) ? 'What the characters say' : 'What the narrator says', ariaLabel: `Narration for scene ${i + 1}`, oninput: edit('narration'), onchange: () => { if (!s.voice && s.narration) { s.seconds = readSeconds(s.narration); changed(); } else showEleven(); } });
    const secs = el('input', { type: 'number', min: 1, max: 60, step: 0.1, value: s.seconds, onchange: (e) => { s.seconds = Math.min(60, Math.max(1, Number(e.target.value) || 4)); changed(); } });
    const rec = el('button', { className: `btn ${recording?.scene === s ? 'rec' : 'alt'}`, textContent: recording?.scene === s ? 'Finish' : s.voice ? 'Voice: redo' : 'Record voice', onclick: () => toggleRecord(s) });
    const acts = el('div', { className: 'acts' }, el('label', {}, 'Seconds', secs), rec);
    if (s.voice) acts.append(el('button', { className: 'btn alt', textContent: 'Remove voice', onclick: () => { s.voice = null; changed(); } }));
    if (flat) acts.append(el('label', {}, 'Sound word', el('input', { value: s.pop || '', maxLength: 24, placeholder: 'BEEP!', oninput: edit('pop') })));
    if (flat && s.shot.board) acts.append(el('button', { className: 'btn alt', textContent: s.media ? 'Change picture' : 'Choose picture', onclick: choose }));
    if (s.media?.kind === 'video') acts.append(el('label', {}, 'Clip start', el('input', { type: 'number', min: 0, step: 0.5, value: s.trim || 0, onchange: (e) => { s.trim = Math.max(0, Number(e.target.value) || 0); const v = player.els.get(s)?.el; if (v) { s.trim = Math.min(s.trim, Math.max(0, v.duration - 0.5) || 0); v.currentTime = s.trim; } changed(); } })));
    const choice = (label, map, key, now) => { const sel = el('select', { ariaLabel: `${label}, scene ${i + 1}`, onchange: () => { s[key] = sel.value; changed(); } }, ...Object.entries(map).map(([value, v]) => el('option', { value, textContent: v.name || v }))); sel.value = s[key] || now; return el('label', {}, label, sel); };
    acts.append(choice('Effect', FX, 'fx', 'none'), choice('Pixel effect', { '': 'None', ...PX }, 'px', '')); if (!flat && i) acts.append(choice('Transition', CUTS, 'cut', 'fade'));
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
    const sel = el('select', { ariaLabel: `${label}, scene ${i + 1}`, onchange: () => { openBoards.add(s); set(sel.value); changed(); } }, ...Object.entries(map).map(([k, v]) => el('option', { value: k, textContent: v.name || v })));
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
    ...people,
    inTurns(project) && s.narration.trim() ? el('div', { className: 'stack' }, ...sentencesOf(s.narration).map((line, k) => pick(`“${line}” is said by`, { ...Object.fromEntries(shot.cast.map((c) => [c.who, CAST[c.who]])), [NARRATOR]: 'Narrator' }, shot.says?.[k], (v) => { shot.says[k] = v; }))) : '');
  return box;
}

/** The scene is as long as the talking: no dead air before or after it. */
async function setVoice(scene, blob) { const { quiet, talk } = await listen(blob); Object.assign(scene, { voice: blob, quiet }); scene.seconds = Math.max(1, Math.ceil((talk[1] - leadOf(scene) + 0.35) * 10) / 10); }

/* Boses ng ElevenLabs, trabaho ni Bitong: iba-ibang boses sa bawat tauhan. Presyo muna, saka ang bayad na paggawa; may tala ang bawat linya para hindi magbayad nang dalawang beses. */
let price = null; // {key, credits, flow}
let voiceTrouble = '';
const linesIn = (s) => linesOf(project, s, settings.elevenVoice);
const paidFor = (s, l) => paidLines(s).find((x) => x.text === l.text && x.voice === l.voice);
const spoken = (s) => madeOf(s) === keyOfLines(linesIn(s));
const unvoiced = () => project.scenes.filter((s) => s.narration.trim() && (!s.voice || (s.eleven && !spoken(s))));
const unpaid = () => unvoiced().flatMap((s) => linesIn(s).filter((l) => !paidFor(s, l)));
const priceKey = () => keyOfLines(unpaid());
const voiceName = (id) => settings.elevenVoices.find(([v]) => v === id)?.[1] || '';
function showEleven() {
  if (!project) return;
  const on = settings.elevenVoices.length > 0; const n = on ? unvoiced().length : 0; const cast = inTurns(project); const who = speakers(project); const people = who.filter((w) => w !== NARRATOR);
  const pick = (value, set, label) => { const sel = el('select', { ariaLabel: `Voice of ${label}`, onchange: () => { voiceTrouble = ''; set(sel.value); } }, ...(value ? [] : [el('option', { value: '', textContent: 'Bitong picks' })]), ...settings.elevenVoices.map(([id, name]) => el('option', { value: id, textContent: name }))); sel.value = value; return sel; };
  $('eleven-mode-box').hidden = !on || project.format !== '2d'; $('eleven-mode').value = cast ? 'cast' : 'one';
  $('eleven-voice-box').hidden = !on || (cast && !who.includes(NARRATOR));
  if ($('eleven-voice').options.length !== settings.elevenVoices.length) $('eleven-voice').replaceChildren(...settings.elevenVoices.map(([value, textContent]) => el('option', { value, textContent })));
  $('eleven-voice').value = settings.elevenVoice;
  $('eleven-cast').replaceChildren(...(on ? people : []).map((w) => el('label', {}, nameOf(w), pick(project.voices?.[w] || '', (v) => { project.voices = { ...project.voices, [w]: v }; save(); showEleven(); }, nameOf(w)))));
  const paid = on && unpaid().length > 0; const ready = paid && price?.key === priceKey(); const silent = quiet(project).map(nameOf);
  $('eleven-go').disabled = on && !n;
  $('eleven-go').textContent = !on ? 'Connect ElevenLabs' : !n ? 'Every scene has a voice' : !paid ? 'Add the finished voice' : ready ? `Make the voice${people.length > 1 ? 's' : ''} (about ${price.credits} credits)` : `Voice ${n} scene${n > 1 ? 's' : ''}: check the price`;
  $('eleven-msg').textContent = [voiceTrouble || (!on ? 'Real voices for your video, from your own ElevenLabs account: a different one for each character. Sign in with Google; no API key.' : !n ? '' : !paid ? 'Already paid for. No new credits for the voice.' : ready ? 'Uses the credits in your ElevenLabs account. Tap to start.' : 'Checking the price is free.'),
    on && silent.length ? `No line yet: ${silent.join(', ')}. Add a sentence, or choose who says what under Storyboard.` : ''].filter(Boolean).join(' ');
}
async function connectEleven() {
  if (!HOME && !settings.elevenAuth) { await signIn('voice'); return; }
  settings.elevenVoices = await eleven.voices(); settings.elevenSought = [];
  if (!settings.elevenVoices.some(([id]) => id === settings.elevenVoice)) settings.elevenVoice = settings.elevenVoices[0][0];
  saveSettings(settings); showEleven();
}
/** Hinahanap ni Bitong ang bagay na boses sa bawat tauhan, saka tinatanong ang presyo. Libre ang dalawa. */
async function castAndPrice() {
  const p = project; if (p.format === '2d') ensureShots(p); const lang = tongue(p);
  for (const [gender, age] of wanted(p, settings.elevenVoices)) {
    const sought = `${lang} ${gender} ${age}`; if (settings.elevenSought.includes(sought)) continue;
    const more = await eleven.findVoices(lang, gender, age); const had = new Set(settings.elevenVoices.map(([id]) => id));
    settings.elevenVoices = [...settings.elevenVoices.map((v) => (v[2] ? v : more.find(([id]) => id === v[0]) || v)), ...more.filter(([id]) => !had.has(id))]; settings.elevenSought.push(sought); saveSettings(settings);
  }
  const shared = castVoices(p, settings.elevenVoices, settings.elevenVoice); if (shared) toast(`ElevenLabs has too few voices here, so ${shared} character${shared > 1 ? 's share' : ' shares'} one.`);
  save(); const lines = unpaid(); price = lines.length ? { key: keyOfLines(lines), ...await eleven.quote(lines) } : null;
}
$('eleven-voice').onchange = () => { voiceTrouble = ''; settings.elevenVoice = $('eleven-voice').value; saveSettings(settings); showEleven(); };
$('eleven-mode').onchange = () => { voiceTrouble = ''; project.voiceMode = $('eleven-mode').value; changed(); };
$('eleven-go').onclick = async () => {
  if (job || recording) { toast('Finish the current work first.'); return; }
  voiceTrouble = ''; const fail = (why) => { voiceTrouble = why; toast(why); showEleven(); };
  if (!HOME && !settings.elevenAuth) { await signIn('voice').catch((e) => fail(e.message)); return; }
  if (!settings.elevenVoices.length) { await work('Waiting for your ElevenLabs permission…', connectEleven, fail); return; }
  const p = project; const lost = speakers(p).some((w) => w !== NARRATOR && !voiceName(p.voices?.[w]));
  if (lost || (unpaid().length && price?.key !== priceKey())) { await work('Bitong: Choosing the voices and checking the price…', castAndPrice, fail); showEleven(); desk.save(); return; }
  if (p.format === '2d') p.voiceMode ||= inTurns(p) ? 'cast' : 'one';
  const list = unvoiced(); const jobs = list.map((s) => ({ s, lines: linesIn(s) })); const total = jobs.reduce((n, j) => n + j.lines.length, 0);
  pause();
  await work(`Bitong: Making the ElevenLabs voice${speakers(p).length > 1 ? 's' : ''}…`, logged('voice', async () => {
    const { signal } = job;
    say('bitong', speakers(p).length > 1 ? `Making ${speakers(p).length} voices…` : 'Making the voice…', 'work');
    let flow = list.flatMap(paidLines)[0]?.flow || price?.flow; let done = 0;
    for (const { s, lines } of jobs) for (const l of lines) {
      if (!paidFor(s, l)) {
        const made = { text: l.text, voice: l.voice, ...await eleven.speakLine(l.text, l.voice, flow, signal) }; flow ||= made.flow;
        s.eleven = { ...s.eleven, made: madeOf(s), lines: [...paidLines(s), made] };
        await saveProject(p).catch(() => {}); // bayad na ito: tandaan kahit magsara ang page
      }
      done += 1; $('busy-bar').value = 0.3 * done / total;
    }
    const all = jobs.flatMap(({ s, lines }) => lines.map((l) => ({ s, line: paidFor(s, l) })));
    for (const { s, line } of all) if (!line.id) try { line.id = await eleven.lineReady(line, signal); } catch (e) { if (e.failed) s.eleven = { ...s.eleven, made: madeOf(s), lines: paidLines(s).filter((x) => x !== line) }; throw e; }
    $('busy-bar').value = 0.4;
    const audio = new Map(); const flows = [...new Set(all.map(({ line }) => line.flow))]; let got = 0;
    for (const f of flows) {
      const part = all.filter(({ line }) => line.flow === f).map(({ line }) => line); const base = got;
      (await eleven.fetchLines(f, part.map((l) => l.id), signal, (x) => { $('busy-bar').value = 0.4 + (0.6 * (base + x * part.length)) / all.length; })).forEach((b, i) => audio.set(part[i], b)); got += part.length;
    }
    for (const { s, lines } of jobs) {
      const parts = lines.map((l) => audio.get(paidFor(s, l))); const { blob, marks } = parts.length > 1 ? await joinTurns(parts) : { blob: parts[0], marks: null };
      await setVoice(s, blob); s.eleven = { made: keyOfLines(lines), marks, lines: paidLines(s) };
    }
    studio.keep('script', { job: p.id, by: 'bitong', note: 'Timed to the voices.', data: snapshot('script', null, p) });
    if (p.report) p.report = analyse(p, studio, KINDS); // Fluppy's numbers follow the new length
    const voiced = speakers(p); say('bitong', voiced.length > 1 ? `The voices are in: ${voiced.map((w) => `${nameOf(w)} (${voiceName(w === NARRATOR ? settings.elevenVoice : p.voices[w])})`).join(', ')}.` : 'The voice is in your video.', 'done');
    desk.resolve('voices'); toast(`The ElevenLabs voice${voiced.length > 1 ? 's are' : ' is'} in your video.`);
  }), fail);
  price = null;
  if (project === p) await changed(); else saveProject(project).catch(() => {});
};
/** Si Bitong ang nag-aalok: pinili na ang boses ng bawat tauhan at may presyo na. Walang bawas hangga't hindi pumapayag ang user. */
async function offerVoices() {
  if (!settings.elevenVoices.length || !project?.scenes.length || !unvoiced().length) return '';
  voiceTrouble = ''; await work('Bitong: Choosing the voices and checking the price…', castAndPrice, (why) => { voiceTrouble = why; });
  showEleven(); return unvoiced().length ? raise({ agent: 'bitong', type: 'voices', tone: 'green' }) : '';
}

async function toggleRecord(scene) {
  if (recording) {
    const r = recording; recording = null; setTimeout(minding, 1500);
    const blob = await r.handle.stop();
    try { await setVoice(r.scene, blob); r.scene.eleven = null; } catch { toast('That recording is too short. Try again.'); }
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
player.onScene = (i) => { const s = project.scenes[i]; player.char = null; if (settings.speak && !s.voice && s.narration) voice.speak(s.narration, project.lang && project.lang !== 'en' ? 'fil-PH' : 'en-US', (n) => { player.char = [s, n]; }, Math.min(1.5, Math.max(1.05, s.narration.length / 15 / (s.seconds - 0.3)))); };
$('play').onclick = $('screen').onclick = play;
$('seek').oninput = (e) => { pause(); const t = Number(e.target.value); player.seek(t); tick(t); };
$('blank').onclick = () => { project = blankProject(undefined, settings.format); project.scenes.push(blankScene()); changed(); };
$('add-scene').onclick = () => { project.scenes.push(blankScene()); changed(); };
$('title').onchange = (e) => { project.title = e.target.value.trim() || 'New video'; save(); renderPack(); };
$('format').onchange = (e) => { project.format = settings.format = e.target.value; saveSettings(settings); changed(); };
$('motion').onchange = (e) => { project.motion = Boolean(e.target.value); changed(); };
$('subs').onchange = async (e) => { project.subs = Boolean(e.target.value); await changed(); if (project.subs && !project.said?.length) { if (hears) toast('Bitong is still listening. The subtitles appear by themselves.'); else await autoHear(true); } };
$('ratio').onchange = (e) => { project.ratio = e.target.value; changed(); };
$('look').onchange = (e) => { const [kind, id] = e.target.value.split(':'); if (id) project.style = id; project.look = id ? 'auto' : kind; changed(); };
$('music-vol').onchange = (e) => { project.musicVolume = Number(e.target.value); save(); };
$('music').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { project.music = f; changed(); } };
$('music-pick').onchange = (e) => { const v = e.target.value; if (v === 'own') return; project.music = null; project.sound = { sfx: false, ...project.sound, music: v, volume: project.musicVolume }; changed(); };
$('sfx').onchange = (e) => { project.sound = { music: '', ...project.sound, sfx: Boolean(e.target.value), volume: project.musicVolume }; changed(); };
$('srt').onclick = () => { const text = subtitles(project); if (text) saveOut(new Blob([text], { type: 'text/plain' }), `${project.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 50) || 'video'}.srt`); else toast('Write the narration first. The subtitles come from it.'); };
$('music-off').onclick = () => { project.music = null; changed(); };
$('fill').onclick = async () => { await work('', logged('media', () => visuals(cfg(), project, say))); changed(); };

$('export').onclick = async () => {
  if (hearing() && project.subs) { toast('Bitong is still writing the subtitles. Export when they are ready, or turn Subtitles off.'); return; }
  hears?.stop.abort(); // the export needs the whole device
  if (recording) return toast('Finish the recording first.');
  pause();
  const blob = await work('Casper: Exporting the video. Please stay on this screen.', logged('export', () => player.export((p) => { $('busy-bar').value = p; }, job.signal)));
  await refresh(); autoHear();
  if (!blob) { toast("The export didn't finish. See Sachi's message in the Office."); return; }
  finished = { blob, name: `${project.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50) || 'video'}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}` };
  if (project.shelf) saveFinal(project.shelf, { ...finished, at: Date.now() }).catch(() => toast('This device is full, so the file manager could not keep this export. Save it now.')).then(() => (board.office.toFolder && board.office.files(project.shelf).then((l) => toFolder(project.shelf, l, false))));
  $('export-note').replaceChildren(`Ready: ${finished.name} (${(blob.size / 1e6).toFixed(1)} MB) `, el('button', { id: 'save-file', className: 'btn wide', textContent: 'Save or share', onclick: saveFile }));
  $('save-file').scrollIntoView({ block: 'center' });
  if (local && project.pc) local.keep(project.pc, blob).catch((e) => toast(e.message));
  renderPost();
};
/* ---------- The team on this PC ---------- */
let local = null; // only when the page comes from start.bat
/** A project of the PC team in the studio: Bruno's shots become the 2D animation, with the recorded narrator. */
/** The words of a video from the PC team, written down in this browser. */
async function hearFile(blob, tell) {
  if (!await haveEar()) await getEar((n) => tell(`Downloading the listening tools (${HEAR_MB} MB, once)… ${Math.round(n * 100)}%`));
  const sound = await soundOf(blob); const said = sound && await hearWords(Float32Array.from(sound.pcm, (v) => v / 32768), pieces(sound.quiet, 0, sound.seconds, 24), (n) => tell(`Listening… ${Math.round(n * 100)}%`));
  return said?.length > 2 ? said.map((w) => w[0]).join(' ') : '';
}
async function fromPC(get) {
  if (job || desk.task) throw new Error('The studio is busy. Finish or cancel the current video first.');
  const d = await get(); const voices = await Promise.all(d.scenes.map(async (s) => { if (!s.voice) return null; const r = await fetch(`/api/files/${s.voice}`); if (!r.ok) throw new Error('A recording is missing.'); return r.blob(); }));
  await putAway(); desk.list = desk.list.filter((a) => a.type === 'local');
  const p = { ...blankProject(d.title, '2d'), id: studio.id('job'), pc: d.id, lang: d.language, ratio: d.ratio, voiceMode: 'one', sources: d.sources, pack: d.kit && { titles: [d.kit.title], description: d.kit.description, hashtags: d.kit.hashtags, tip: '', when: '' } };
  p.scenes = d.scenes.map(({ narration, caption, query, seconds, shot }) => ({ ...blankScene(), narration, caption, query, seconds, shot: { ...shot, board: false } }));
  ensureShots(p); applyEdit(p, planEdit(p)); for (const [i, v] of voices.entries()) if (v) await setVoice(p.scenes[i], v);
  project = p; opened = true; await changed(); show('video'); toast('Check the animation, then export it. The export goes back to the PC project.');
}
if (document.querySelector('meta[name=office-backend]')) import('./local.js').then(({ Local }) => {
  local = new Local({ office, toast, show, hear: canHear && hearFile, key: () => settings.officeKey, changed: () => showActivity(), bring: (_, get) => fromPC(get),
    ask: (a) => { if (!desk.list.some((x) => x.pc === a.pc)) { desk.list.push({ id: `pc${a.pc}`, type: 'local', tone: 'yellow', ...a }); desk.save(); } },
    answered: (open) => { const keep = desk.list.filter((a) => a.type !== 'local' || open.includes(a.pc)); if (keep.length !== desk.list.length) { desk.list = keep; desk.save(); } } });
  return local.start();
});
const saveFile = () => saveOut(finished.blob, finished.name);
async function saveOut(blob, name) {
  if (HOME) { try { if (await saveAccountFile(blob, name)) toast('Saved.'); } catch (e) { toast(e.message); } return; }
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: project?.title || name }); return; } catch (e) { if (window.AndroidOffice) toast(e.message); if (window.AndroidOffice || e.name === 'AbortError') return; }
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
/** Isang hakbang na hiningi nang direkta: iisang pagsusuri at tala gaya ng sa buong video. */
const again = (step, note, more) => { keepMine(); const task = { step, job: jobId(), topic: project.title, wish: project.wish, facts: project.facts, built: true, note: typeof note === 'string' ? note : '', ...more }; return work('', () => perform(cfg(), studio, task, project, say, () => {})); };
async function redo2(step, note, view = '') { const t = await again(step, note); if (t) { await changed(); if (view) show(view); } return t; }
async function checkAgain(fix = false) {
  const t = await again('facts', '', { fix }); if (!t) return '';
  await changed(); const { bad, researched, why } = project.proof; if (researched && bad.length) return raise({ agent: 'cooper', type: 'facts', tone: 'yellow' });
  desk.resolve('facts'); return researched ? 'Every line matches the research.' : why || 'This video has no research to check against.';
}
async function makePack(note) {
  const t = await again('pack', note);
  if (t && !desk.task) { if (settings.askMe) studio.set(t, 'approval'); askPost((a) => desk.add(a)); }
  render(); save(); await refresh(); show('publish'); // hindi nagbago ang video, kaya hindi kailangang i-export ulit
}
async function makeCover(note) {
  const t = await again('cover', note);
  if (t) {
    project.cover ||= { ...project.covers[0] };
    if (settings.askMe) { studio.set(t, 'approval'); desk.add({ agent: t.agent, type: 'cover', tone: 'green', pick: 0 }); } else project.cover = { ...project.covers[0] };
    studio.version(t.output).data = snapshot('cover', null, project);
  }
  render(); save(); await refresh(); show('publish');
}
/** Iginuguhit ang thumbnail ni Oreo; hinihintay muna na handa ang mga larawan ng video. */
function renderCover() {
  const any = Boolean(project?.scenes.length);
  $('cover').hidden = !any;
  if (!any) return;
  const c = project.cover;
  $('cover-new').textContent = c ? 'Design again' : 'Design a thumbnail'; $('cover-edit').hidden = !c;
  if (!c) return;
  c.scene = Math.min(c.scene, project.scenes.length - 1);
  $('cover-text').value = c.headline;
  $('cover-scene').replaceChildren(...project.scenes.map((s, i) => el('option', { value: i, textContent: `Scene ${i + 1}`, selected: i === c.scene })));
  if (player.project !== project) return;
  const pic = player.cover(c); pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', `Thumbnail: ${c.headline}`);
  $('cover-pic').replaceChildren(pic);
}
$('cover-new').onclick = makeCover;
$('cover-text').onchange = $('cover-scene').onchange = () => { Object.assign(project.cover, { headline: $('cover-text').value.trim() || project.title, scene: Number($('cover-scene').value) }); save(); renderCover(); };
$('cover-save').onclick = () => $('cover-pic').firstChild?.toBlob((b) => saveOut(b, `${project.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 50) || 'video'}-thumbnail.jpg`), 'image/jpeg', 0.92);

function renderReport() {
  const r = project?.report; $('report').hidden = !r; if (!r) return;
  $('report').replaceChildren(el('h3', { textContent: "Fluppy's report" }), el('dl', { className: 'pairs' }, ...reportRows(r, project.posts).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: String(v) })])),
    ...(r.tips.length ? [el('h3', { textContent: 'Next time' }), el('ul', {}, ...r.tips.map((t) => el('li', { textContent: t })))] : []),
    el('p', { className: 'hint', textContent: `Counted on this device on ${nice(r.at)}. Views and likes are not connected, so they are not shown.` }), el('button', { className: 'btn alt wide', textContent: 'Count again', onclick: () => redo2('report', '') }));
}
/** Ang narinig sa sariling video: naitatama, at napapakinggan ulit. */
function heardBox() {
  if (!project?.own || (!earKey() && !project.heard && !canHear)) return [];
  return [el('h3', { textContent: 'What your video says' }),
    ...(project.heard ? [el('textarea', { rows: 5, value: project.heard, maxLength: 6000, ariaLabel: 'What your video says', onchange: (e) => { project.heard = e.target.value.trim(); if (project.said) project.said = retime(project.said, project.heard); save(); player.draw(player.t); } }), el('p', { className: 'hint', textContent: 'Bitong wrote this down from the sound. Correct any wrong words, then tap Make a new one for a new caption.' })] : []),
    ...(earKey() ? [el('button', { className: 'btn alt wide', textContent: project.heard ? 'Listen again with Whisper (under $0.01 of OpenRouter credits)' : 'Listen to the video (free)', onclick: () => listenThen(Boolean(project.heard)) })] : canHear && !project.heard ? [el('button', { className: 'btn alt wide', textContent: hearing() ? 'Bitong is listening…' : 'Listen to the video (free, on this device)', disabled: Boolean(hears), onclick: () => autoHear(true) })] : [])];
}
function renderPack() {
  renderPost(); renderReport();
  const any = Boolean(project?.scenes.length);
  const p = project?.pack;
  if (!any || !p) {
    $('pack').replaceChildren(any ? el('button', { className: 'btn wide', textContent: 'Make a publishing pack', onclick: makePack }) : el('p', { className: 'hint', textContent: "Oreo, Tofu and Fluppy will make the thumbnail, captions and report once there's a video." }), ...heardBox());
    return;
  }
  const row = (text) => el('div', { className: 'copy' }, el('p', { textContent: text }), el('button', { className: 'btn alt', textContent: 'Copy', onclick: () => copy(text) }));
  const credits = creditsText(project, MODELS_3D);
  $('pack').replaceChildren(
    ...heardBox(), el('h3', { textContent: 'Title' }), ...p.titles.map(row),
    el('h3', { textContent: 'Description and hashtags' }), row([p.description, productText(project), p.hashtags.join(' ')].filter(Boolean).join('\n\n')),
    ...(credits ? [el('h3', { textContent: 'Credits (include in the description)' }), row(credits)] : []),
    el('h3', { textContent: "Tofu's tip" }), el('p', { textContent: p.tip }),
    ...(p.when ? [el('h3', { textContent: 'When to post' }), el('p', { textContent: p.when })] : []),
    el('button', { className: 'btn alt wide', textContent: 'Make a new one', onclick: makePack }));
}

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
  $('set-lang').value = settings.voiceLang; $('set-snaps').checked = settings.snaps; $('set-party').checked = settings.newYear; $('set-ask').checked = settings.askMe; $('set-reviews').value = settings.reviews; $('set-speak').checked = settings.speak; $('set-hands').checked = settings.handsFree; $('set-grafana').checked = settings.grafana;
  renderLog();
  $('settings').showModal();
};
$('settings').onsubmit = () => {
  if (!HOME) keepDraft();
  Object.assign(settings, draft, { pexelsKey: $('set-pexels').value.trim(), voiceLang: $('set-lang').value, snaps: $('set-snaps').checked, newYear: $('set-party').checked, askMe: $('set-ask').checked, reviews: $('set-reviews').value, speak: $('set-speak').checked, handsFree: $('set-hands').checked, grafana: $('set-grafana').checked });
  setGrafana(settings.grafana);
  noEar = false; minding();
  toast(saveSettings(settings) ? 'Saved.' : "This browser can't save settings; they last while the app is open.");
};
function renderLog() {
  const rows = readLog().reverse().slice(0, 50).map((e) => el('li', {
    className: e.level === 'error' ? 'bad' : '',
    textContent: logLine(e),
  }));
  $('log-list').replaceChildren(...(rows.length ? rows : [el('li', { textContent: 'No calls yet.' })]));
}
$('log-clear').onclick = () => { clearLog(); renderLog(); };

/* ---------- Mga account ---------- */
const phoneApp = window.AndroidOffice; // APK lang: may sariling address ng server
if ('officePass' in settings) { delete settings.officePass; saveSettings(settings); } // wala nang password
const STATUS = { connected: 'Connected', expired: 'Needs reconnecting' };
const connectError = (e) => {
  if (!(e instanceof ConnectError)) throw e;
  $('connect-msg').textContent = e.status === 401 ? 'The server is older than this app. Update the server, then try again.' : e.message;
};
const showAccounts = (state) => $('accounts').replaceChildren(...Object.entries(ACCOUNTS).map(([id, a]) => accountRow(id, a, state[id])));
/** Ang mga logo sa card ni Tofu ay kailangan ng totoong estado ng mga account. */
function chartAccounts() { if (awake && !HOME && settings.officeKey && !linked.length) loadAccounts(); }
async function loadAccounts() {
  $('connect-msg').textContent = '';
  if (!settings.officeKey) { showAccounts({}); return null; } // hindi pa nagko-connect ang phone na ito
  if (!$('accounts').children.length) showAccounts({});
  try {
    const state = await api(settings.officeKey);
    showAccounts(state);
    linked = Object.keys(ACCOUNTS).filter((id) => state[id] === 'connected');
    renderPost(); chartFacts(); loadLater();
    return state;
  } catch (e) { connectError(e); return null; }
}

/* Pag-post: hiwalay ang bawat account para hindi madamay ang iba kapag may pumalya. */
function renderPost() {
  const ready = Boolean(project?.scenes.length) && linked.length > 0;
  $('post').hidden = !ready;
  if (!ready) return;
  $('post-export').hidden = Boolean(finished); $('post-form').hidden = !finished;
  $('post-file').textContent = finished ? `${finished.name} (${(finished.blob.size / 1e6).toFixed(1)} MB)` : 'Export the video first. After you change it, export it again.';
  if (!finished) return;
  const p = project.pack; const credits = creditsText(project, MODELS_3D);
  if (finished.draft !== p) { // huwag burahin ang binago ng user hangga't hindi bago ang pack
    finished.draft = p;
    $('post-title').value = p?.titles[0] || project.title;
    $('post-text').value = [p?.description, productText(project), p?.hashtags.join(' '), credits].filter(Boolean).join('\n\n');
    setPostAt(p?.at && new Date(p.at) > new Date() ? p.at : '');
  }
  finished.sent ||= {};
  const picked = new Set([...$('post-to').querySelectorAll('input:checked')].map((x) => x.value));
  $('post-to').replaceChildren(...linked.map((id) => {
    const box = el('input', { type: 'checkbox', value: id, checked: (picked.has(id) || linked.length === 1 || (!picked.size && id === SHOPS[project.shop]?.app)) && !finished.sent[id], disabled: Boolean(finished.sent[id]) });
    return el('label', { className: 'check' }, box, `${ACCOUNTS[id].label}${finished.sent[id] ? finished.sent[id] === true ? ' (done)' : ' (scheduled)' : ''}`);
  }));
  pickPlaces();
}
const chosen = () => [...$('post-to').querySelectorAll('input:checked')].map((x) => x.value);
async function pickPlaces() {
  const to = chosen();
  $('post-privacy-box').hidden = !to.includes('youtube'); $('post-page-box').hidden = !to.includes('facebook'); $('post-go').disabled = !to.length;
  if (to.includes('facebook') && !pages) await loadPages();
}
async function loadPages() {
  try {
    pages = await api(settings.officeKey, '/facebook/pages');
    $('post-page').replaceChildren(...pages.map((x) => el('option', { value: x.id, textContent: x.name })));
    if (pages.some((x) => x.id === settings.fbPage)) $('post-page').value = settings.fbPage;
    if (!pages.length) toast("That Facebook account doesn't manage a Page.");
    return pages;
  } catch (e) { pages = null; if (!(e instanceof ConnectError)) throw e; toast(e.message); return null; }
}
$('post-to').onchange = pickPlaces;
function setPostAt(at) { $('post-at').value = at; $('post-at').min = localTime(new Date()); $('post-go').textContent = at ? 'Schedule' : 'Post'; }
$('post-at').onchange = () => setPostAt($('post-at').value);
/** Ang totoong lagay ng mga naka-schedule, galing sa server. Sinasabi rito kung alin ang natapos habang sarado ang app. */
async function loadLater() {
  if (HOME || !settings.officeKey) return;
  try { const got = await api(settings.officeKey, '/later'); laters = Array.isArray(got) ? got : []; } catch (e) { if (!(e instanceof ConnectError)) throw e; if (e.status === 404) laters = []; return; } // wala pa nito ang server
  const word = { waiting: 'waiting', posting: 'posting now', done: 'done', failed: 'not posted', unsure: 'not sure' };
  $('later').hidden = !laters.length;
  $('later-list').replaceChildren(...laters.map((j) => el('li', { className: 'line' }, el('span', {}, `${j.name || 'Video'} · ${nice(j.at)}`, ...j.posts.map((p) => el('small', { className: ['failed', 'unsure'].includes(p.state) ? 'doubt' : '', textContent: `${ACCOUNTS[p.app].label}: ${p.note || word[p.state]}` }))),
    el('button', { type: 'button', className: 'btn alt', textContent: j.done ? 'Remove' : 'Cancel', ariaLabel: `${j.done ? 'Remove' : 'Cancel'} the post of ${j.name || 'the video'}`, onclick: () => dropLater(j) }))));
  for (const j of laters.filter((x) => x.done && settings.laters.includes(x.id))) {
    settings.laters = settings.laters.filter((id) => id !== j.id); saveSettings(settings);
    const bad = j.posts.filter((p) => p.state !== 'done'); const ok = j.posts.filter((p) => p.state === 'done').map((p) => ACCOUNTS[p.app].label);
    if (project?.later?.includes(j.id)) { project.later = project.later.filter((id) => id !== j.id); for (const to of ok) (project.posts ||= []).push({ to, at: j.at }); save(); }
    if (ok.length) { say('tofu', `“${j.name}” went out on time: ${ok.join(', ')}.`, 'done'); toast(`“${j.name}” was posted: ${ok.join(', ')}.`); }
    if (bad.length) raise({ agent: 'tofu', type: 'notice', tone: 'red', text: `The scheduled post of “${j.name}” had a problem. ${bad.map((p) => `${ACCOUNTS[p.app].label}: ${p.note}`).join(' ')}` });
  }
}
async function dropLater(j) {
  if (!j.done && !confirm(`Cancel the post of “${j.name}” for ${nice(j.at)}?`)) return;
  try {
    await api(settings.officeKey, `/later/${j.id}`, 'DELETE');
    if (!j.done) { settings.laters = settings.laters.filter((id) => id !== j.id); saveSettings(settings); for (const [id, by] of Object.entries(finished?.sent || {})) if (by === j.id) delete finished.sent[id]; toast('The scheduled post is cancelled.'); renderPost(); }
  } catch (e) { if (!(e instanceof ConnectError)) throw e; toast(e.message); }
  await loadLater();
}
const choosePage = (id) => { settings.fbPage = id; saveSettings(settings); if (pages) $('post-page').value = id; };
$('post-page').onchange = () => choosePage($('post-page').value);
$('post-export').onclick = async () => { show('video'); await $('export').onclick(); if (finished) show('publish'); };
$('post').onsubmit = async (e) => {
  e.preventDefault();
  const to = chosen(); const video = finished;
  if (job || !video || !to.length) return;
  if (to.includes('facebook') && !$('post-page').value) return toast('Choose a Facebook Page.');
  const where = to.map((id) => `${ACCOUNTS[id].label}${id === 'youtube' ? ` (${$('post-privacy').value})` : id === 'facebook' ? ` (${$('post-page').selectedOptions[0].textContent})` : id === 'tiktok' ? ' (your inbox)' : ' (public Reel)'}`);
  const at = $('post-at').value; if (at && new Date(at) < Date.now() + 12e4) return toast('Choose a time at least two minutes from now, or empty it to post now.');
  if (!confirm(at ? `Schedule “${$('post-title').value || video.name}” for ${nice(at)} on:\n${where.join('\n')}\n\nThe video is uploaded now. It goes out at that time even when the app is closed.` : `Post “${$('post-title').value || video.name}” to:\n${where.join('\n')}`)) return;
  const details = { title: $('post-title').value, description: $('post-text').value, tags: project.pack?.hashtags || [], privacy: $('post-privacy').value, page: $('post-page').value };
  $('post-result').replaceChildren();
  const who = publisher();
  if (at) {
    await work(`${AGENTS[who].name}: Uploading your video for ${nice(at)}. Please stay on this screen.`, async () => {
      const p = project; const { id } = await postLater(settings.officeKey, video.blob, { at: new Date(at).getTime(), name: details.title || p.title, posts: to.map((app) => ({ app, ...details })) });
      for (const app of to) video.sent[app] = id;
      settings.laters = [...settings.laters, id]; saveSettings(settings); (p.later ||= []).push(id); if (p.pack) p.pack.at = ''; desk.resolve('publish'); save(); setPostAt('');
      const line = `Scheduled for ${nice(at)}: ${to.map((app) => ACCOUNTS[app].label).join(', ')}.`; say(who, `${line} You can close the app.`, 'done'); toast(`${line} You can close the app.`); $('post-result').replaceChildren(el('li', { textContent: line, className: 'on' }));
      await loadLater();
    }, (why) => { const old = why.includes('Not found') || why.includes("can't keep"); const a = desk.find('publish');
      if (old && a && project.pack) { project.pack.at = at; Object.assign(a, { approved: true, due: false, tone: 'yellow' }); desk.save(); save(); }
      $('post-result').replaceChildren(el('li', { className: 'bad', textContent: old ? `The server is older than this app, so it can't post by itself yet.${a ? ' Tofu will call you here at that time.' : ''}` : why })); });
    renderPost(); return;
  }
  await work(`${AGENTS[who].name}: Posting your video. Please stay on this screen.`, async (signal) => {
    for (const id of to) {
      if (signal.aborted) break; // natatapos muna ang kasalukuyang account
      say(who, `Posting to ${ACCOUNTS[id].label}…`, 'work');
      let line;
      try { line = await postVideo(settings.officeKey, id, video.blob, details); video.sent[id] = true; (project.posts ||= []).push({ to: ACCOUNTS[id].label, at: Date.now() }); save(); } catch (err) { if (!(err instanceof ConnectError)) throw err; line = err.message; }
      $('post-result').append(el('li', { textContent: `${ACCOUNTS[id].label}: ${line}`, className: video.sent[id] ? 'on' : 'bad' }));
    }
    const ok = to.filter((id) => video.sent[id]).length;
    say(who, ok === to.length ? project.shop === 'tiktok' && video.sent.tiktok ? `The video is in your TikTok inbox. Open it there, add “${project.product.name}” as the product, then post.` : 'Done. Your video is on its way.' : `${ok} of ${to.length} worked. The details are in the Publish tab.`, ok === to.length ? 'done' : 'warn');
    if (linked.every((id) => video.sent[id]) || ok === to.length) desk.resolve('publish');
  });
  renderPost();
};
function accountRow(id, a, status) {
  const on = status === 'connected';
  const btn = el('button', { className: `btn${on ? ' alt' : ''}`, textContent: on ? 'Disconnect' : `Connect ${a.label}`, ariaLabel: `${on ? 'Disconnect' : 'Connect'} ${a.label}` });
  btn.onclick = async () => {
    if (on && !confirm(`Disconnect ${a.label}?`)) return;
    btn.disabled = true;
    try {
      if (on) { await api(settings.officeKey, `/${id}`, 'DELETE'); pages = null; await loadAccounts(); return; }
      settings.officeKey ||= newKey(); settings.linking = id;
      if (!saveSettings(settings)) throw new ConnectError("This browser can't remember your connection. Turn off private browsing, then try again.");
      const { url } = await api(settings.officeKey, `/${id}/connect`, 'POST');
      if (!url?.startsWith('https://')) throw new ConnectError("Composio didn't return a login link.");
      btn.disabled = !phoneApp;
      location.href = url; // babalik dito na may ?connect=…
    } catch (e) { connectError(e); btn.disabled = false; }
  };
  const row = el('li');
  const icon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${a.icon}"/></svg>`;
  if (!on) { btn.classList.add('link'); btn.insertAdjacentHTML('afterbegin', icon); row.className = 'solo'; row.append(btn); const note = status === 'expired' ? STATUS.expired : a.note; if (note) row.append(el('small', { textContent: note })); return row; }
  // Nakakonekta: berde ang button. Sa Facebook, may arrow sa tabi para pumili ng Page.
  row.className = 'linked'; const state = el('div', { className: 'btn link green', role: 'status' }, el('span', { textContent: `${a.label} connected` })); state.insertAdjacentHTML('afterbegin', icon); row.append(state);
  if (id === 'facebook') {
    const list = el('div', { className: 'pages', role: 'group', ariaLabel: 'Facebook Pages', hidden: true });
    const arrow = el('button', { type: 'button', className: 'btn arrow', ariaLabel: 'Change the Facebook Page', ariaExpanded: 'false' }); arrow.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8.500h14L12 17z"/></svg>';
    const fill = () => list.replaceChildren(...(pages.length ? pages.map((x) => { const now = x.id === (settings.fbPage || pages[0].id); return el('button', { type: 'button', className: 'line', ariaPressed: String(now), onclick: () => { choosePage(x.id); fill(); toast(`Posts go to ${x.name}.`); } }, el('span', { textContent: x.name }), now ? el('span', { className: 'flag green', textContent: 'Selected ✓' }) : ''); }) : [el('p', { className: 'hint', textContent: "This Facebook account doesn't manage a Page." })]));
    arrow.onclick = async () => {
      list.hidden = !list.hidden; arrow.ariaExpanded = String(!list.hidden); if (list.hidden) return;
      if (!pages) { list.replaceChildren(el('p', { className: 'hint', textContent: 'Loading your Pages…' })); if (!await loadPages()) { list.hidden = true; arrow.ariaExpanded = 'false'; return; } }
      fill();
    };
    row.append(arrow, list);
  }
  btn.classList.add('off'); row.append(btn);
  return row;
}
window.addEventListener('pageshow', (e) => { if (e.persisted && !$('v-publish').hidden) loadAccounts(); });
// Sa APK, sa browser nagla-log in; pagbalik sa app, tingnan ulit.
if (phoneApp) document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('v-publish').hidden) loadAccounts(); });
async function backFromLogin() {
  const id = new URLSearchParams(location.search).get('connect');
  if (!Object.hasOwn(ACCOUNTS, id || '')) return;
  window.history.replaceState(null, '', location.pathname);
  const here = settings.linking === id; settings.linking = ''; saveSettings(settings);
  const state = await show('publish'); // ang server ang tinatanong, hindi ang laman ng link
  if (!here) { $('connect-msg').textContent = 'You can close this page and go back to the AI Office app.'; return; } // sa APK nagsimula
  if (state) toast(state[id] === 'connected' ? `${ACCOUNTS[id].label} is connected.` : `${ACCOUNTS[id].label} wasn't connected.`);
}

/* ---------- Google sign-in (website at APK) ---------- */
const mind = () => settings.ai === 'openrouter' && settings.freeKeys.openrouter;
async function signIn(kind) {
  if (job && kind === 'brain') { toast('Finish the current work first.'); return; }
  if (project) await saveProject(project).catch(() => {});
  location.href = await signInURL(kind); // sa APK, sa browser ito nagbubukas; babalik dito na may #signin
}
/** The models of OpenRouter as options, the free ones first. */
function brainList(also = '') {
  const ids = [...new Set([modelOf(settings), also, ...CLAUDES, ...settings.brains])].filter(Boolean); const claudes = ids.filter((id) => CLAUDES.includes(id));
  const name = (id) => id.split('/').pop().replace(':free', '').replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());
  const group = (label, list) => el('optgroup', { label }, ...list.map((value) => el('option', { value, textContent: name(value) })));
  return [group('Free', ids.filter((id) => !claudes.includes(id))), group('Uses OpenRouter credits', claudes)];
}
function showSignIn() {
  const on = Boolean(mind()); const heard = Boolean(settings.elevenAuth);
  $('brain-in').hidden = on; $('brain-out').hidden = $('brain-model-box').hidden = !on; $('voice-in').hidden = heard; $('voice-out').hidden = !heard;
  $('brain-note').textContent = !on ? 'Your ten workers think through OpenRouter. Free models cost nothing; Claude models use OpenRouter credits.' : CLAUDES.includes(modelOf(settings)) ? `Connected. The whole office thinks with ${modelOf(settings).split('/')[1].replace(/-/g, ' ')}. It uses the credits in your OpenRouter account${modelOf(settings).includes('opus') ? ': $4 per million tokens read and $20 per million written' : ''}.` : 'Connected. This model is free, about 50 calls a day.';
  $('voice-note').textContent = heard ? 'Connected. Bitong gives every character a voice in the Video tab.' : 'Real voices for your videos, a different one for each character. Uses the credits in your ElevenLabs account; you see the price first.';
  if (!on) return;
  $('brain-model').replaceChildren(...brainList());
  $('brain-model').value = modelOf(settings);
}
const oops = (e) => { const why = e instanceof SignInError || e instanceof eleven.VoiceError ? e.message : 'Something went wrong. Please try again.'; $('signin-msg').textContent = why; toast(why); };
$('brain-in').onclick = () => signIn('brain').catch(oops);
$('voice-in').onclick = () => signIn('voice').catch(oops);
$('brain-model').onchange = () => { settings.freeModels.openrouter = $('brain-model').value; saveSettings(settings); showSignIn(); };
$('brain-out').onclick = () => {
  if (!confirm('Disconnect the brain? You can also delete the “AI Office” key on openrouter.ai.')) return;
  delete settings.freeKeys.openrouter; settings.ai = 'claude'; saveSettings(settings); showSignIn();
};
$('voice-out').onclick = () => { if (!confirm('Disconnect ElevenLabs?')) return; forget(settings.elevenAuth); keepVoice(null); eleven.useSignIn(null, keepVoice); };
function keepVoice(auth) { settings.elevenAuth = auth; if (!auth) settings.elevenVoices = []; saveSettings(settings); showSignIn(); showEleven(); }
async function backFromSignIn() {
  if (HOME || !location.hash.startsWith('#signin?')) return;
  const query = location.hash.slice(8);
  window.history.replaceState(null, '', location.pathname + location.search);
  show('connect'); $('signin-msg').textContent = 'Connecting…';
  try {
    const got = await finishSignIn(query);
    $('signin-msg').textContent = '';
    if (!got) return;
    if (got.kind === 'brain') {
      settings.freeKeys.openrouter = got.key; settings.ai = 'openrouter';
      saveSettings(settings); showSignIn(); toast('The brain is connected. Tell Sachi what to make.');
      const { models, best } = await testKey('openrouter', got.key);
      settings.brains = models.map(([id]) => id);
      if (!settings.brains.includes(modelOf(settings))) settings.freeModels.openrouter = best;
      saveSettings(settings); showSignIn();
    } else {
      eleven.useSignIn(got.auth, keepVoice); keepVoice(got.auth);
      await connectEleven(); toast('ElevenLabs is connected. Add the voice in the Video tab.');
    }
  } catch (e) { oops(e instanceof SignInError || e instanceof eleven.VoiceError ? e : new SignInError(await explain(e))); }
}
eleven.useSignIn(settings.elevenAuth, keepVoice);
addEventListener('hashchange', backFromSignIn);

/* ---------- Simula ---------- */
$('brain-later').onclick = () => $('brain').close();
$('brain-allow').onclick = async () => {
  $('brain-allow').disabled = true; $('brain-msg').textContent = 'Waiting for your permission…';
  try { await allowClaude(); settings.brainOk = true; saveSettings(settings); $('brain-msg').textContent = ''; toast('Claude is connected. Tell Sachi what to make.'); office.chat(true); connected(); }
  catch (e) { $('brain-msg').textContent = e.message; $('brain-allow').disabled = false; }
};
$('eleven-allow').onclick = async () => {
  $('eleven-allow').disabled = true; $('brain-msg').textContent = 'Waiting for your ElevenLabs permission…';
  try { await connectEleven(); $('brain-msg').textContent = ''; toast('ElevenLabs is connected. Add the voice in the Video tab.'); connected(); }
  catch (e) { $('brain-msg').textContent = e.message; $('eleven-allow').disabled = false; }
};
/** Isinasara ang dialog kapag parehong konektado. */
function connected() {
  const mind = Boolean(settings.brainOk); const sound = settings.elevenVoices.length > 0;
  $('brain-allow').disabled = mind; $('brain-allow').textContent = mind ? 'Claude is connected' : 'Allow Claude';
  $('eleven-allow').disabled = false; $('eleven-allow').textContent = sound ? 'Reconnect ElevenLabs' : 'Connect ElevenLabs';
  $('brain-later').textContent = mind ? 'Start' : 'Not now';
  if (mind && sound) $('brain').close();
}
const openBrain = () => { connected(); $('brain-msg').textContent = ''; if (!$('brain').open) $('brain').showModal(); };
$('open-brain').onclick = () => { $('settings').close(); openBrain(); };
if (HOME) ready().then((ok) => { if (ok) { if (!settings.brainOk || location.hash === '#elevenlabs') openBrain(); } else bubble('sachi', "Claude isn't available here. Open this page in claude.ai while signed in.", { warn: true }); });
bubble('sachi', 'Hi! Say or type a title or topic, like “Make a video about Mayon Volcano.” Snap once to send us to our desks and start what you typed. Snap twice for a break.');
loadModelFile().then((m) => m && ownModel(m)).catch(() => {}).then(loadShelf).then(loadProject).then((p) => { if (p && !project) { project = p; render(); refresh(); } }).catch(() => {}).finally(async () => { await booted; wakeDesk(); autoHear(); });
render();
Promise.all(['800 40px Roboto', '900 40px Montserrat'].map((f) => document.fonts?.load(f))).then(() => project && !player.playing && player.draw(player.t)).catch(() => {});
backFromLogin();
if (!HOME) { showSignIn(); backFromSignIn(); }
// Hinihingi ang mic pagbukas ng app; sa claude.ai, sa unang pindot dahil iyon ang pinapayagan doon.
if (HOME) addEventListener('pointerdown', minding, { once: true }); else minding();
if (!HOME && 'serviceWorker' in navigator && !phoneApp) navigator.serviceWorker.register('sw.js').catch(() => {});
