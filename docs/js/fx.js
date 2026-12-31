// Pixel art effects over the picture. The effects come from pixelfx (MIT, Copyright (c) 2026 Patch, and Hugo Duprez); see motion/index.js.
let kit;
/** The effects and shapes, fetched once and only when a video needs them. */
export const motionKit = () => (kit ||= import('../vendor/motion.js').catch((e) => { kit = null; throw e; }));

/** wide: how much of the shorter side it fills; y: where its ground is; peak: its best moment, for the thumbnail. */
export const PX = {
  confetti: { name: 'Confetti', wide: 1, y: 0.62, peak: 1.1, said: /panalo|nanalo|congrat|birthday|kaarawan|fiesta|pista|celebrat|party|\bwon\b|winner/i },
  fireworks: { name: 'Fireworks', wide: 1, y: 0.3, peak: 0.9, said: /fireworks?|paputok|bagong taon|new year/i },
  coins: { name: 'Coins', wide: 0.95, y: 0.6, peak: 1.2, said: /\bpera\b|\bpiso|₱|\bmoney\b|\bcoins?\b|\bbarya\b|\bpesos?\b|\bsweldo\b|\bsale\b/i },
  hearts: { name: 'Hearts', wide: 0.42, y: 0.52, peak: 1, said: /\bpuso\b|pag-?ibig|\blove[ds]?\b|\bhearts?\b/i },
  sparkle: { name: 'Sparkle', wide: 0.9, y: 0.5, peak: 0.3, said: /shiny|sparkl|kumikinang|kintab|spotless|brand.new/i },
  fire: { name: 'Fire', wide: 0.7, y: 0.64, peak: 1, said: /\bapoy\b|\bfire\b|campfire|nasusunog|\bflames?\b/i },
  explosion: { name: 'Explosion', wide: 1.2, y: 0.64, peak: 0.9, said: /sumabog|pagsabog|explo[ds]|eruption|erupt/i },
  pow: { name: 'Pow', wide: 0.7, y: 0.34, peak: 0.5, said: /suntok|sapak|\bpunch/i },
  lightning: { name: 'Lightning', wide: 0.95, y: 0.62, peak: 1, said: /kidlat|lightning|\bkuryente|electric/i },
  splash: { name: 'Splash', wide: 0.9, y: 0.62, peak: 0.45, said: /splash|lumangoy|tumalon sa|\bswim/i },
  smoke: { name: 'Smoke', wide: 0.6, y: 0.58, peak: 0.4, said: /naglaho|nawala|vanish|disappear/i },
  star: { name: 'Star', wide: 0.4, y: 0.44, peak: 0.6, said: /pinakamagaling|\bbest\b|\bstars?\b|bituin/i },
  level: { name: 'Level up', wide: 0.8, y: 0.6, peak: 1.3, said: /level.?up|upgrade|\brecord\b|umangat/i },
  alert: { name: 'Exclamation', wide: 0.36, y: 0.42, peak: 0.5, said: /\bingat\b|babala|warning|delikado|\bdanger/i },
  portal: { name: 'Portal', wide: 0.6, y: 0.62, peak: 1, said: /\bportal\b|time travel/i },
  sun: { name: 'Sunburst', wide: 0.6, y: 0.34, peak: 1, said: /sunrise|pagsikat ng araw/i },
};
const SAD = /namatay|patay|pinatay|libing|\bdied?\b|\bdead\b|\bdeath|\bkilled|funeral|giyera|digmaan|\bwar\b|tragedy|trahedya|massacre/i; // no cartoon effects on a sad line
const HOLD = 3; // seconds a looping effect stays
/** The effect that fits a line, or ''. */
export const pxFor = (text) => (SAD.test(text) ? '' : Object.keys(PX).find((k) => PX[k].said.test(text)) || '');
/** The effect the user names, or ''. */
export const pxNamed = (note) => Object.keys(PX).find((k) => new RegExp(`\\b(?:${k}|${PX[k].name})s?\\b`, 'i').test(note)) || '';

const live = new Map(); // scene -> { id, fx, t }
/** Draws a scene's effect at a moment. The canvas decides nothing: the same moment always looks the same. */
export function drawPx(g, W, H, m, scene, local) {
  const p = PX[scene.px]; const mod = m?.EFFECTS[scene.px]; const t = local - 0.3; if (!p || !mod || t < 0) return;
  const { size: [w, h], origin: [ox, oy], duration, loop } = mod.meta; const end = loop ? HOLD : duration; if (t >= end) return;
  let now = live.get(scene);
  if (!now || now.id !== scene.px || t < now.t) { if (live.size > 8) live.clear(); live.set(scene, (now = { id: scene.px, t: 0, fx: m.createFx(mod, { x: 0, y: 0 }), frame: m.createFrame(w, h, -ox, -oy), art: Object.assign(document.createElement('canvas'), { width: w, height: h }) })); now.g = now.art.getContext('2d'); now.px = now.g.createImageData(w, h); }
  if (t > now.t) { now.fx.update(t - now.t); now.t = t; }
  m.clearFrame(now.frame); now.fx.draw(now.frame); m.composite(now.frame, now.px.data, null); now.g.putImageData(now.px, 0, 0);
  const k = (Math.min(W, H) * p.wide) / w;
  g.save(); g.imageSmoothingEnabled = false; if (loop) g.globalAlpha = Math.min(1, (end - t) / 0.4); g.drawImage(now.art, W / 2 - ox * k, H * p.y - oy * k, w * k, h * k); g.restore();
}
