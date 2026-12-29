// Video engine: iginuguhit ang mga scene sa canvas, pinaghahalo ang tunog, at nire-record sa MP4/WebM.
import { totalSeconds } from './brain.js';

export const RATIOS = { '9:16': [720, 1280], '1:1': [1080, 1080], '16:9': [1280, 720] };
const FADE = 0.35;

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
  const t = setTimeout(() => no(new Error('Matagal mag-load ang media')), ms);
  const end = (f, v) => { clearTimeout(t); el.removeEventListener(ok, good); el.removeEventListener('error', bad); f(v); };
  const good = () => end(res, el);
  const bad = () => end(no, new Error('Hindi mabuksan ng phone ang file na ito'));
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
    const bad = [];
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
    if (i && local < FADE) {
      const prev = project.scenes[i - 1];
      this.drawMedia(prev, prev.seconds, i - 1);
      g.globalAlpha = Math.max(0, local / FADE);
    }
    this.drawMedia(scene, local, i);
    g.globalAlpha = 1;

    if (project.look === 'vintage') {
      g.globalCompositeOperation = 'color'; g.fillStyle = 'rgba(150,96,40,.55)'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
    } else if (project.look === 'cinema') {
      g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(0,40,70,.6)'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000';
      const bar = H * 0.07; g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar);
    }
    const shade = g.createLinearGradient(0, H * 0.5, 0, H);
    shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.6)');
    g.fillStyle = shade; g.fillRect(0, H * 0.5, W, H * 0.5);

    const u = Math.min(W, H);
    if (scene.caption) {
      const size = u * (i === 0 ? 0.115 : 0.085);
      const pop = 1 + 0.12 * Math.max(0, 1 - local / 0.2) * (this.playing ? 1 : 0);
      g.save();
      g.font = `800 ${size}px "Baloo 2", system-ui, sans-serif`;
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
    const m = scene.media;
    if (m && m.source !== 'Phone') {
      g.font = `500 ${u * 0.022}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(255,255,255,.8)';
      g.fillText(`${m.author || m.source} · ${m.license}`.slice(0, 70), W / 2, H * 0.985);
    }
  }

  async audio(record) {
    const ac = (this.ac ||= new (window.AudioContext || window.webkitAudioContext)());
    await ac.resume();
    const out = record ? ac.createMediaStreamDestination() : ac.destination;
    const plan = [];
    const decode = async (blob) => ac.decodeAudioData(await blob.arrayBuffer());
    for (const [i, s] of this.project.scenes.entries()) {
      if (s.voice) plan.push({ buffer: await decode(s.voice), at: this.startOf(i), gain: 1 });
    }
    if (this.project.music) plan.push({ buffer: await decode(this.project.music), at: 0, gain: this.project.musicVolume, loop: true });
    return { ac, out, plan };
  }

  async play({ from = 0, record = false } = {}) {
    this.stop();
    const run = (this.run = {});
    const { ac, out, plan } = await this.audio(record);
    if (this.run !== run) return;
    for (const [s, e] of this.els) if (e.el.tagName === 'VIDEO') e.el.currentTime = s.trim || 0;
    this.playing = true;
    const t0 = ac.currentTime + 0.08 - from;
    this.nodes = plan.filter((p) => p.loop || p.at + p.buffer.duration > from).map((p) => {
      const n = ac.createBufferSource(); const v = ac.createGain();
      n.buffer = p.buffer; n.loop = Boolean(p.loop); v.gain.value = p.gain;
      if (p.loop) { const end = t0 + this.duration; v.gain.setValueAtTime(p.gain, Math.max(ac.currentTime, end - 1.2)); v.gain.linearRampToValueAtTime(0, end); }
      n.connect(v).connect(out);
      n.start(Math.max(ac.currentTime, t0 + p.at), p.loop ? from % p.buffer.duration : Math.max(0, from - p.at));
      return n;
    });
    let last = -1;
    const frame = () => {
      if (this.run !== run) return;
      const t = Math.max(from, ac.currentTime - t0);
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
    this.run = null;
    this.playing = false;
    for (const n of this.nodes || []) { try { n.stop(); } catch { /* tapos na */ } }
    this.nodes = [];
    for (const { el } of this.els.values()) if (el.tagName === 'VIDEO') el.pause();
  }

  /** Real-time ang export: kasinghaba ng video ang paghihintay. */
  async export(onProgress, signal) {
    if (!window.MediaRecorder || !this.canvas.captureStream) throw new Error('Hindi kaya ng browser na ito ang mag-export. Gumamit ng bagong Chrome o Safari.');
    const mime = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
    const saved = [this.onTick, this.onScene, this.onEnd];
    let lock;
    let cancel;
    const hidden = () => document.hidden && cancel(new Error('Huminto ang export dahil umalis ka sa app. Panatilihing bukas ang screen at subukan ulit.'));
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
      const flushed = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = (e) => no(e.error || new Error('Pumalya ang recorder')); });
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

export async function audioSeconds(blob) {
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  try { return (await ac.decodeAudioData(await blob.arrayBuffer())).duration; } finally { ac.close(); }
}
