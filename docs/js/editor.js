// Video engine: iginuguhit ang mga scene sa canvas, pinaghahalo ang tunog, at nire-record sa MP4/WebM.
import { totalSeconds } from './brain.js';
import { FADE, motion } from './cuts.js';
import { leadOf, saidNow, talking, turnAt } from './dialogue.js';
import { isKeyWord, labelOf } from './director.js';
import { cut, FINISH, finish } from './finish.js';
import { MODELS } from './models.js';
import { drawPx, motionKit, PX } from './fx.js';
import { phraseAt } from './heard.js';
import { drawMotion, motionCues, punch } from './motion.js';
import { cell, pixelText } from './pixel.js';
import { cues, effect, music, RATE } from './sound.js';
import { hush, STEP, talkIn } from './timing.js';

export const RATIOS = { '9:16': [720, 1280], '1:1': [1080, 1080], '16:9': [1280, 720] };
const LIKE = { whoosh: 'whoosh', riser: 'whoosh', impact: 'hit', pop: 'pop', tick: 'pop', click: 'pop' }; // for a phone that can't open .ogg
let engine; // Three.js, kinukuha lang kapag may 2D animation
export const toon = () => (engine ||= import('../vendor/toon.js').catch((e) => { engine = null; throw e; }));

export function wrap(ctx, text, max) {
  const lines = [];
  let line = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > max) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const once = (el, ok, ms = 12000) => new Promise((res, no) => {
  const t = setTimeout(() => no(new Error('The media took too long to load')), ms);
  const end = (f, v) => { clearTimeout(t); el.removeEventListener(ok, good); el.removeEventListener('error', bad); f(v); };
  const good = () => end(res, el);
  const bad = () => end(no, new Error("This phone can't open that file"));
  el.addEventListener(ok, good);
  el.addEventListener('error', bad);
});

export class Player {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.els = new Map(); // scene -> {blob, el, url}
    this.project = null;
    this.t = 0;
    this.playing = false;
    this.quality = 1; // binababaan kapag hindi kaya ng phone ang 2D animation
    this.kits = {}; // the recorded sound effects
    this.onTick = this.onScene = this.onEnd = () => {};
  }

  get duration() { return this.project ? totalSeconds(this.project.scenes) : 0; }

  startOf(i) { return totalSeconds(this.project.scenes.slice(0, i)); }

  sceneAt(t) {
    let at = 0;
    const s = this.project.scenes;
    for (let i = 0; i < s.length; i++) {
      if (t < at + s[i].seconds || i === s.length - 1) return { i, local: t - at };
      at += s[i].seconds;
    }
    return { i: 0, local: 0 };
  }

  /** Naglo-load ng bagong media at nagbibitaw ng hindi na gamit. Ibinabalik ang mga hindi mabuksan. */
  async setProject(project) {
    this.project = project;
    const [w, h] = RATIOS[project.ratio];
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    for (const [scene, e] of this.els) {
      if (!project.scenes.includes(scene) || scene.media?.blob !== e.blob) { URL.revokeObjectURL(e.url); e.el.src = ''; this.els.delete(scene); }
    }
    for (const s of project.scenes) if (s.voice && !s.quiet) s.quiet = (await listen(s.voice).catch(() => null))?.quiet || null; // voices from before 1.27
    const bad = []; this.photo = project.product && project.photo ? await createImageBitmap(project.photo).catch(() => null) : null; this.best = project.frame ? await createImageBitmap(project.frame).catch(() => null) : null;
    if (project.format === '2d') await this.prepare(project, bad);
    if (project.motion || project.subs || project.scenes.some((s) => s.px)) this.kit = await motionKit().catch((e) => { bad.push([0, `The pixel effects and motion graphics couldn't load (${e.message}).`]); return null; });
    await Promise.all(project.scenes.map(async (scene, i) => {
      const { media } = scene;
      if (!media?.blob || this.els.has(scene)) return;
      const url = URL.createObjectURL(media.blob);
      const el = media.kind === 'video' ? document.createElement('video') : new Image();
      this.els.set(scene, { blob: media.blob, el, url });
      if (media.kind === 'video') Object.assign(el, { muted: true, playsInline: true, loop: true, preload: 'auto' });
      const ready = once(el, media.kind === 'video' ? 'loadeddata' : 'load');
      el.src = url;
      try {
        await ready;
        if (media.kind === 'video') el.currentTime = scene.trim || 0.01;
      } catch (e) { bad.push([i, e.message]); }
    }));
    if (this.project === project && !this.playing) { this.draw(Math.min(this.t, this.duration)); setTimeout(() => !this.playing && this.draw(this.t), 250); }
    return bad;
  }

  /** Inihahanda ang 2D animation engine at ang mga GLB na ginagamit ng kuwento. */
  async prepare(project, bad) {
    let mod;
    try { mod = await toon(); this.toon = mod.getToon(); } catch (e) { this.toon = null; bad.push([0, `The 2D animation engine couldn't start (${e.message}).`]); return; }
    for (const id of new Set(project.scenes.map((s) => s.shot?.vehicle))) {
      const m = MODELS[id];
      if (!m || mod.hasModel(id)) continue;
      try {
        const r = m.blob ? new Response(m.blob) : await fetch(`models/${m.file}.glb`);
        if (!r.ok) throw new Error(`error ${r.status}`);
        await mod.loadModel(id, await r.arrayBuffer(), m);
      } catch (e) { bad.push([project.scenes.findIndex((s) => s.shot?.vehicle === id), `${m.name} didn't load (${e.message}).`]); }
    }
  }

  /** Opens the user's GLB right away, so a file that can't be used is known before the video is made. */
  async tryModel(m) { const mod = await toon(); mod.getToon(); await mod.loadModel('mine', await m.blob.arrayBuffer(), m); }

  picture(scene) {
    const el = scene.shot?.board && this.els.get(scene)?.el;
    return el && (el.videoWidth || el.naturalWidth) ? el : null;
  }

  /** Maliit na larawan ng scene para sa listahan. */
  thumb(scene) {
    if (!this.toon || !scene.shot) return '';
    const c = document.createElement('canvas'); c.width = 168; c.height = 224;
    c.getContext('2d').drawImage(this.toon.draw(scene.shot, { t: 1.5, seconds: Math.max(3, scene.seconds), w: 168, h: 224, picture: this.picture(scene) }), 0, 0);
    return c.toDataURL('image/jpeg', 0.8);
  }

  /** Ang thumbnail ni Oreo: isang scene, walang caption, malaking pamagat. Ibinabalik ang canvas. */
  cover({ scene: n, headline }) {
    const { project } = this; const scene = project.scenes[n] || project.scenes[0];
    const c = document.createElement('canvas'); const { width: W, height: H } = this.canvas; Object.assign(c, { width: W, height: H });
    const g = c.getContext('2d'); const u = Math.min(W, H);
    const live = this.g; this.g = g;
    const pic = !n && this.best; // the best frame of the user's own video
    try { if (pic) { const k = Math.max(W / pic.width, H / pic.height); g.drawImage(pic, (W - pic.width * k) / 2, (H - pic.height * k) / 2, pic.width * k, pic.height * k); } else if (project.format === '2d') { this.drawToon(scene, Math.min(1.5, scene.seconds / 2)); if (project.look === 'auto' && !this.skin.pixel) finish(g, W, H, project.style, 1.5); } else this.drawMedia(scene, scene.seconds / 2, 0); drawPx(g, W, H, this.kit, scene, 0.3 + (PX[scene.px]?.peak || 0)); } finally { this.g = live; }
    const shade = g.createLinearGradient(0, H * 0.45, 0, H); shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.82)'); g.fillStyle = shade; g.fillRect(0, 0, W, H);
    if (this.skin.pixel) { finish(g, W, H, project.style, 1.5); const words = headline.split(/\s+/); pixelText(g, W, H, words.map((t, n) => ({ t, color: n === words.length - 1 ? '#ffc93c' : '#ffffff' })), H * 0.8, { size: 4, most: 3 }); }
    let size = u * 0.17; let lines;
    do { g.font = `900 ${size}px Montserrat, Roboto, system-ui, sans-serif`; lines = wrap(g, headline.toUpperCase(), W * 0.88); size *= 0.92; } while (size > u * 0.05 && (lines.length > 3 || lines.some((l) => g.measureText(l).width > W * 0.9)));
    size /= 0.92; const lh = size * 1.06;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.24; g.strokeStyle = '#120c1a';
    if (!this.skin.pixel) lines.forEach((l, k) => { const y = H * 0.9 - (lines.length - 0.5 - k) * lh; g.strokeText(l, W / 2, y); g.fillStyle = k === lines.length - 1 ? '#ffd84a' : '#fff'; g.fillText(l, W / 2, y); });
    const m = scene.media;
    if (m && m.source !== 'Phone' && (project.format !== '2d' || this.picture(scene))) { g.font = `500 ${u * 0.022}px system-ui, sans-serif`; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(`${m.author || m.source} · ${m.license}`.slice(0, 70), W / 2, H * 0.975); }
    return c;
  }

  /** Ang istilo ng 2D animation; wala kapag ibang look ang pinili. */
  get skin() { const p = this.project; return (p?.format === '2d' && p.look === 'auto' && FINISH[p.style]) || {}; }

  drawToon(scene, local) {
    const { g, skin } = this; let q = this.quality;
    const { width: W, height: H } = this.canvas;
    if (skin.pixel) q = Math.min(1, 2 / cell(W, H)); // doble lang ng grid: mas mabilis pa
    const turn = this.project && talking(this.project) ? turnAt(this.project, scene, local) : null; const speaker = turn ? (local >= turn.from && local < turn.to ? turn.who : '') : undefined; // only the one who speaks moves their lips
    if (skin.fps) local = Math.floor(local * skin.fps + 1e-6) / skin.fps;
    if (this.toon && scene.shot) { g.drawImage(this.toon.draw(scene.shot, { speaker, look: skin.look, t: Math.max(0, local), seconds: scene.seconds, w: Math.round(W * q), h: Math.round(H * q), picture: this.picture(scene) }), 0, 0, W, H); return; }
    g.fillStyle = '#5b2a86'; g.fillRect(0, 0, W, H);
  }

  /** Salita-salitang caption gaya ng mga animated short: puti, dilaw ang mabibigat na salita. */
  drawWords(scene, local, i) {
    const { g } = this;
    const { width: W, height: H } = this.canvas;
    const u = Math.min(W, H);
    if (scene.pop) this.drawPop(scene.pop, local, i);
    if (this.skin.pixel) {
      const label = labelOf(scene.caption); if (label && (i === 0 || local < 2.4)) pixelText(g, W, H, label.split(' ').map((t) => ({ t, color: '#ffc93c' })), H * (H > W ? 0.12 : 0.1), { size: 1, most: 2, box: '#17101f' });
      const { text: said } = this.now(scene, local); if (said) pixelText(g, W, H, said.split(' ').map((t, n) => ({ t, color: isKeyWord(t, n) ? '#ffc93c' : '#ffffff' })), H * (H > W ? 0.73 : 0.82), { size: 3, most: 2 });
      return;
    }
    g.save();
    g.textBaseline = 'middle'; g.lineJoin = 'round';
    const label = labelOf(scene.caption);
    if (label && (i === 0 || local < 2.4)) {
      let size = u * 0.058;
      g.font = `900 ${size}px Montserrat, Roboto, system-ui, sans-serif`;
      const fit = Math.min(1, (W * 0.8) / g.measureText(label.toUpperCase()).width); size *= fit;
      g.font = `900 ${size}px Montserrat, Roboto, system-ui, sans-serif`;
      const w = g.measureText(label.toUpperCase()).width + size * 1.3; const y = H * (H > W ? 0.12 : 0.1);
      g.fillStyle = 'rgba(22,16,34,.92)'; g.beginPath(); g.roundRect((W - w) / 2, y - size, w, size * 2, size * 0.4); g.fill();
      g.fillStyle = '#ffd84a'; g.textAlign = 'center'; g.fillText(label.toUpperCase(), W / 2, y + size * 0.06);
    }
    const { text, age } = this.now(scene, local); if (text) this.drawPhrase(text.split(' '), age, isKeyWord);
    g.restore();
  }

  /** One phrase of the subtitles; `bright` picks the yellow words. */
  drawPhrase(words, age, bright) {
    const { g } = this; const { width: W, height: H } = this.canvas; const u = Math.min(W, H); const text = words.join(' ');
    g.save(); g.textBaseline = 'middle'; g.lineJoin = 'round';
    {
      let size = u * 0.082;
      const font = () => { g.font = `900 ${size}px Montserrat, Roboto, system-ui, sans-serif`; };
      font(); const wide = g.measureText(text).width; if (wide > W * 0.9) { size *= (W * 0.9) / wide; font(); }
      const gap = g.measureText(' ').width; const widths = words.map((w) => g.measureText(w).width);
      let x = (W - widths.reduce((a, b) => a + b, gap * (words.length - 1))) / 2; const y = H * (H > W ? 0.73 : 0.86);
      const pop = 1 + 0.14 * Math.max(0, 1 - age / 0.12); g.translate(W / 2, y); g.scale(pop, pop); g.translate(-W / 2, -y); // each phrase lands with its word
      g.textAlign = 'left'; g.lineWidth = size * 0.26; g.strokeStyle = '#120c1a';
      const at = words.map((w, n) => { const p = x; x += widths[n] + gap; return p; });
      words.forEach((w, n) => g.strokeText(w, at[n], y));
      words.forEach((w, n) => { g.fillStyle = bright(w, n) ? '#ffd84a' : '#fff'; g.fillText(w, at[n], y); });
    }
    g.restore();
  }

  now(scene, local) { return saidNow(this.project, scene, local, this.char?.[0] === scene ? this.char[1] : null); }

  /** A sound written as a word, like in a comic: it jumps in, shakes a little and is gone. */
  drawPop(pop, local, i) {
    const t = local - 0.3; if (t < 0 || t > 1.3) return;
    const { g } = this; const { width: W, height: H } = this.canvas; const text = pop.toUpperCase().slice(0, 24); let size = Math.min(W, H) * 0.15;
    g.save(); g.font = `900 ${size}px Montserrat, Roboto, system-ui, sans-serif`; size *= Math.min(1, (W * 0.8) / g.measureText(text).width); g.font = `900 ${size}px Montserrat, Roboto, system-ui, sans-serif`;
    const grow = t < 0.12 ? 0.3 + (t / 0.12) * 0.95 : 1.25 - 0.25 * Math.min(1, (t - 0.12) / 0.12);
    g.globalAlpha = Math.min(1, (1.3 - t) / 0.2); g.translate(W / 2 + Math.sin(t * 40) * size * 0.03, H * 0.27); g.rotate(i % 2 ? 0.1 : -0.1); g.scale(grow, grow);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.34; g.strokeStyle = '#120c1a'; g.strokeText(text, 0, 0); g.lineWidth = size * 0.16; g.strokeStyle = '#fff'; g.strokeText(text, 0, 0); g.fillStyle = '#e8372c'; g.fillText(text, 0, 0); g.restore();
  }

  drawMedia(scene, local, i) {
    const { g } = this;
    const { width: W, height: H } = this.canvas;
    const el = this.els.get(scene)?.el;
    const w = el?.videoWidth || el?.naturalWidth;
    const h = el?.videoHeight || el?.naturalHeight;
    if (!w) {
      g.fillStyle = ['#5b2a86', '#c8371f', '#146b6b', '#8a5a00'][i % 4];
      g.fillRect(0, 0, W, H);
      return;
    }
    const p = Math.min(1, Math.max(0, local / scene.seconds));
    const zoom = scene.media.kind === 'image' ? 1.04 + 0.12 * (i % 2 ? 1 - p : p) : 1;
    const k = Math.max(W / w, H / h) * zoom;
    const pan = scene.media.kind === 'image' ? (p - 0.5) * W * 0.03 * (i % 2 ? -1 : 1) : 0;
    g.drawImage(el, (W - w * k) / 2 + pan, (H - h * k) / 2, w * k, h * k);
  }

  draw(t) {
    if (!this.project?.scenes.length) return;
    this.t = t;
    const { g, project } = this;
    const { width: W, height: H } = this.canvas;
    const { i, local } = this.sceneAt(t);
    const scene = project.scenes[i];
    g.globalAlpha = 1;
    const flat = project.format === '2d';
    const move = motion(scene.fx, local, scene.seconds); const e = i && local < FADE ? 1 - Math.max(0, local) / FADE : 0; // e: 1 at the cut, 0 when it is over
    if (!flat && e && (scene.cut || 'fade') !== 'cut' && scene.cut !== 'flash') {
      const prev = project.scenes[i - 1];
      g.save(); if (scene.cut === 'slide') g.translate(-W * (1 - e * e), 0); this.drawMedia(prev, prev.seconds, i - 1); g.restore();
      if (scene.cut !== 'slide') g.globalAlpha = 1 - e;
    }
    g.save();
    if (!flat && e && scene.cut === 'slide') g.translate(W * e * e, 0);
    if (move) { g.translate(W / 2 + move.x * W, H / 2 + move.y * W); g.scale(move.k, move.k); g.translate(-W / 2, -H / 2); }
    const hit = project.own && project.motion && punch(t, this.duration, project); if (hit) { g.translate(W / 2 + hit.x * W, H / 2 + hit.y * W); g.scale(hit.k, hit.k); g.translate(-W / 2, -H / 2); }
    if (flat) this.drawToon(scene, local); else this.drawMedia(scene, local, i);
    g.restore(); g.globalAlpha = 1; drawPx(g, W, H, this.kit, scene, local);
    if (!flat && e && scene.cut === 'flash') { g.fillStyle = `rgba(255,255,255,${(e * 0.85).toFixed(3)})`; g.fillRect(0, 0, W, H); }

    if (project.look === 'vintage') {
      g.globalCompositeOperation = 'color'; g.fillStyle = 'rgba(150,96,40,.55)'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
    } else if (project.look === 'cinema') {
      g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(0,40,70,.6)'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000';
      const bar = H * 0.07; g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar);
    }
    if (flat && project.look === 'auto') { finish(g, W, H, project.style, t); cut(g, W, H, project.style, local, scene.seconds, i === 0, i === project.scenes.length - 1); }
    if (flat) this.drawWords(scene, local, i);
    const talks = !flat && Boolean(scene.voice && scene.quiet && scene.narration?.trim()); // photos and clips with a voice get the same word-by-word subtitles
    const shade = g.createLinearGradient(0, H * 0.5, 0, H);
    shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.6)');
    if (!flat) { g.fillStyle = shade; g.fillRect(0, H * 0.5, W, H * 0.5); }

    const u = Math.min(W, H);
    if (talks) this.drawWords(scene, local, i);
    else if (scene.caption && !flat) {
      const size = u * (i === 0 ? 0.115 : 0.085);
      const pop = 1 + 0.12 * Math.max(0, 1 - local / 0.2) * (this.playing ? 1 : 0);
      g.save();
      g.font = `800 ${size}px Roboto, system-ui, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const lines = wrap(g, scene.caption, W * 0.86);
      const lh = size * 1.08;
      g.translate(W / 2, H * 0.76 - ((lines.length - 1) * lh) / 2);
      g.scale(pop, pop);
      lines.forEach((l, n) => {
        g.lineWidth = size * 0.2; g.strokeStyle = '#160a26'; g.strokeText(l, 0, n * lh);
        g.fillStyle = i === 0 ? '#ffc42e' : '#fff'; g.fillText(l, 0, n * lh);
      });
      g.restore();
    }
    if (project.subs && project.said?.length && this.kit) { const p = phraseAt(this.kit, project.said, (scene.trim || 0) + local); if (p) this.drawPhrase(p.words, p.age, (w, n) => n === p.now); } // the word being said is yellow
    const m = scene.media;
    if (m && m.source !== 'Phone' && (!flat || this.picture(scene))) {
      g.font = `500 ${u * 0.022}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(255,255,255,.8)';
      g.fillText(`${m.author || m.source} · ${m.license}`.slice(0, 70), W / 2, H * 0.985);
    }
    if (project.motion) drawMotion(g, W, H, t, this.duration, project, this.kit, this.photo);
  }

  /** Jumps to a moment; a clip shows its own frame there. */
  seek(t) {
    this.draw(t); const { i, local } = this.sceneAt(t); const s = this.project?.scenes[i]; const e = this.els.get(s)?.el; if (e?.tagName !== 'VIDEO') return;
    e.onseeked = () => { e.onseeked = null; if (!this.playing) this.draw(this.t); }; e.currentTime = (s.trim || 0) + Math.min(local, s.seconds);
  }

  async audio(record) {
    const ac = (this.ac ||= new (window.AudioContext || window.webkitAudioContext)());
    await ac.resume();
    const out = record ? ac.createMediaStreamDestination() : ac.destination;
    const plan = [];
    const decode = async (blob) => ac.decodeAudioData(await blob.arrayBuffer());
    for (const [i, s] of this.project.scenes.entries()) {
      if (s.voice) { const buffer = await decode(s.voice); plan.push({ buffer, at: this.startOf(i), gain: level(buffer, s.quiet), skip: leadOf(s) }); }
      else if (s.media?.sound) { const buffer = await decode(s.media.blob).catch(() => null); if (buffer) plan.push({ buffer, at: this.startOf(i), gain: 1, skip: s.trim || 0, most: s.seconds }); } // the sound of the user's own video; a silent clip has none
    }
    const made = (samples) => { const b = ac.createBuffer(1, samples.length, RATE); b.copyToChannel(samples, 0); return b; };
    const { sound } = this.project; const said = plan.map((p) => [p.at, p.at + p.buffer.duration - (p.skip || 0)]);
    if (this.project.music) plan.push({ buffer: await decode(this.project.music), at: 0, gain: this.project.musicVolume, loop: true });
    else if (sound?.music) plan.push({ buffer: made(music(sound.music)), at: 0, gain: this.project.musicVolume, loop: true, under: said });
    const moves = motionCues(this.duration, this.project);
    for (const c of moves) { const buffer = await (this.kits[c.id] ||= fetch(`sfx/${c.id}.ogg`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b)).catch(() => made(effect(LIKE[c.id])))); plan.push({ buffer, at: c.until ? Math.max(0, c.until - buffer.duration) : c.at, gain: c.gain }); }
    if (!moves.length) for (const c of cues(this.project)) plan.push({ buffer: made(effect(c.id)), at: c.at, gain: c.gain });
    return { ac, out, plan };
  }

  async play({ from = 0, record = false } = {}) {
    this.stop();
    const run = (this.run = {});
    const { ac, out, plan } = await this.audio(record);
    if (this.run !== run) return;
    for (const [s, e] of this.els) if (e.el.tagName === 'VIDEO') { const i = this.project.scenes.indexOf(s); e.el.currentTime = (s.trim || 0) + (this.sceneAt(from).i === i ? Math.max(0, from - this.startOf(i)) : 0); }
    this.playing = true;
    const t0 = ac.currentTime + 0.08 - from; const lag = record ? 0 : Math.min(0.5, ac.outputLatency || ac.baseLatency || 0); // Bluetooth speakers play late: the picture waits for them
    this.nodes = plan.filter((p) => p.loop || p.at + (p.most || p.buffer.duration - (p.skip || 0)) > from).map((p) => {
      const n = ac.createBufferSource(); const v = ac.createGain();
      n.buffer = p.buffer; n.loop = Boolean(p.loop); v.gain.value = p.gain;
      for (const [a, b] of p.under || []) if (b > from) { v.gain.setTargetAtTime(p.gain * 0.45, Math.max(ac.currentTime, t0 + a - 0.1), 0.12); v.gain.setTargetAtTime(p.gain, t0 + b, 0.3); } // quieter under the voice
      if (p.loop) { const end = t0 + this.duration; v.gain.setValueAtTime(p.gain, Math.max(ac.currentTime, end - 1.2)); v.gain.linearRampToValueAtTime(0, end); }
      n.connect(v).connect(out);
      const late = Math.max(0, from - p.at); n.start(Math.max(ac.currentTime, t0 + p.at), p.loop ? from % p.buffer.duration : (p.skip || 0) + late, ...(p.most ? [p.most - late] : []));
      return n;
    });
    let last = -1;
    let before = 0; let slow = 0;
    const frame = (now = 0) => {
      if (this.run !== run) return;
      if (this.project.format === '2d' && before) {
        slow = now - before > 50 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > 6 && this.quality > 0.5) { this.quality = Math.max(0.5, this.quality - 0.2); slow = 0; }
      }
      before = now;
      const t = Math.max(from, ac.currentTime - t0 - lag);
      if (t >= this.duration) { this.draw(this.duration - 0.01); this.stop(); this.t = 0; this.onTick(0); this.onEnd(); return; }
      const { i } = this.sceneAt(t);
      if (i !== last) {
        for (const [s, e] of this.els) if (e.el.tagName === 'VIDEO') s === this.project.scenes[i] ? e.el.play().catch(() => {}) : e.el.pause();
        last = i;
        this.onScene(i);
      }
      this.draw(t);
      this.onTick(t);
      requestAnimationFrame(frame);
    };
    frame();
    return out;
  }

  stop() {
    this.run = this.char = null;
    this.playing = false;
    for (const n of this.nodes || []) { try { n.stop(); } catch { /* tapos na */ } }
    this.nodes = [];
    for (const { el } of this.els.values()) if (el.tagName === 'VIDEO') el.pause();
  }

  /** Real-time ang export: kasinghaba ng video ang paghihintay. */
  async export(onProgress, signal) {
    if (!window.MediaRecorder || !this.canvas.captureStream) throw new Error("This browser can't export. Use a recent Chrome or Safari.");
    const mime = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
    const saved = [this.onTick, this.onScene, this.onEnd];
    let lock;
    let cancel;
    const hidden = () => document.hidden && cancel(new Error('The export stopped because you left the app. Keep the screen on and try again.'));
    const abort = () => cancel(new DOMException('Itinigil', 'AbortError'));
    try {
      lock = await navigator.wakeLock?.request('screen').catch(() => null);
      const cancelled = new Promise((_, no) => { cancel = no; });
      cancelled.catch(() => {});
      document.addEventListener('visibilitychange', hidden);
      signal?.addEventListener('abort', abort);
      this.onScene = () => {};
      this.onTick = (t) => t && onProgress(t / this.duration);
      const ended = new Promise((ok) => { this.onEnd = ok; });
      this.draw(0);
      const out = await this.play({ record: true });
      if (!out) throw new DOMException('Itinigil', 'AbortError');
      const stream = this.canvas.captureStream(30);
      for (const track of out.stream.getAudioTracks()) stream.addTrack(track);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6e6, audioBitsPerSecond: 128e3 });
      const parts = [];
      rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
      const flushed = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = (e) => no(e.error || new Error('The recorder failed')); });
      flushed.catch(() => {});
      rec.start(1000);
      try { await Promise.race([ended, cancelled, flushed]); } finally { if (rec.state !== 'inactive') rec.stop(); }
      await flushed;
      stream.getTracks().forEach((t) => t.stop());
      const type = mime.split(';')[0];
      return new Blob(parts, { type });
    } finally {
      this.stop();
      [this.onTick, this.onScene, this.onEnd] = saved;
      document.removeEventListener('visibilitychange', hidden);
      signal?.removeEventListener('abort', abort);
      lock?.release();
    }
  }
}

/** Joins the turns of a scene into one recording, with a short breath between them. Returns { blob, marks: [[from, to]] }. */
export async function joinTurns(blobs, rate = 24000, breath = 0.18) {
  const ac = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, rate); const parts = [];
  for (const b of blobs) parts.push((await ac.decodeAudioData(await b.arrayBuffer())).getChannelData(0));
  const gap = Math.round(breath * rate); const size = parts.reduce((n, p) => n + p.length, gap * (parts.length - 1)); const v = new DataView(new ArrayBuffer(44 + size * 2)); const marks = []; let at = 0;
  [[0, 'RIFF'], [8, 'WAVE'], [12, 'fmt '], [36, 'data']].forEach(([o, t]) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))));
  v.setUint32(4, 36 + size * 2, true); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); v.setUint32(40, size * 2, true);
  for (const p of parts) { marks.push([at / rate, (at + p.length) / rate]); for (let i = 0; i < p.length; i++) v.setInt16(44 + (at + i) * 2, Math.max(-1, Math.min(1, p[i])) * 32767, true); at += p.length + gap; }
  return { blob: new Blob([v], { type: 'audio/wav' }), marks };
}

/** The sound of a file as plain samples. */
export const samplesOf = async (blob, rate) => (await new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, rate).decodeAudioData(await blob.arrayBuffer())).getChannelData(0);

/** Listens to a recording on the phone itself: how long it is, and where it is silent. */
export async function listen(blob) {
  const ac = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 24000); const b = await ac.decodeAudioData(await blob.arrayBuffer());
  const quiet = hush(b.getChannelData(0), b.sampleRate); return { quiet, seconds: b.duration, talk: talkIn(quiet) || [0, b.duration] };
}

/** Brings every voice to the same loudness, without clipping. */
export function level(buffer, quiet) {
  if (!quiet?.length) return 1;
  const x = buffer.getChannelData(0); let sum = 0; let n = 0; let peak = 0;
  for (let i = 0; i < x.length; i += 4) { const v = Math.abs(x[i]); if (v > peak) peak = v; if (quiet[Math.floor(i / buffer.sampleRate / STEP)] < 0.5) { sum += v * v; n += 1; } }
  return n ? Math.min(3, Math.max(0.4, 0.14 / Math.sqrt(sum / n)), 0.97 / peak) : 1;
}
