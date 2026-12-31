// Affiliate videos: the shops, and the motion graphics drawn on top of the video, so they are in the exported file too.
// The recipes and small pieces of code from other projects are named where they are used, and in the README.
import { shortCaption, tagsOf } from './brain.js';
import { shownAt } from './heard.js';
export const SHOPS = {
  tiktok: { name: 'TikTok Shop', agent: 'mijo', app: 'tiktok', color: '#fe2c55', cta: 'Tap the product link', sites: /(^|\.)tiktok\.com$/, tags: ['#TikTokShop', '#affiliate'] },
  shopee: { name: 'Shopee', agent: 'bob', app: 'facebook', color: '#ee4d2d', cta: 'Link in the caption', sites: /(^|\.)(shopee\.[a-z]{2,3}(\.[a-z]{2})?|shp\.ee)$/, tags: ['#Shopee', '#affiliate'] },
};
/** The link if it is a real https link of that shop, else ''. */
export function shopLink(shop, text) {
  try { const u = new URL(String(text).trim()); return u.protocol === 'https:' && SHOPS[shop].sites.test(u.hostname) ? u.href : ''; } catch { return ''; }
}
/** What goes under the post: the product, its link and an honest #affiliate. */
export function productText({ shop, product }) {
  if (!SHOPS[shop] || !product?.name) return '';
  return [`${product.name}${product.price ? ` · ${product.price}` : ''}`, product.link, SHOPS[shop].tags.join(' ')].filter(Boolean).join('\n');
}
/** A first caption for a video the user filmed. */
export const ownPack = ({ title, about, heard }) => ({ titles: [title], description: about || shortCaption(heard || '', 25) || title, hashtags: tagsOf(`${title} ${about || ''} ${heard || ''}`), tip: 'Reply to the first questions about the product.', when: '' });

/** What moves on screen and when. Only the title and what the user typed about the product, never an invented claim. Each one starts on a beat of the video's own sound when there is one close by. */
export function beats(total, { title, product, shop, beat } = {}) {
  const out = []; const last = product?.name && total >= 5 ? 2.6 : 0; const stop = total - last;
  const on = (t) => (beat?.at || []).reduce((best, x) => (x >= t - 0.1 && x <= t + 0.5 && x < stop - 2 && Math.abs(x - t) < Math.abs(best - t) ? x : best), Infinity);
  const near = (t) => { const x = on(t); return x === Infinity ? t : x; };
  const open = Math.min(2.2, total * 0.35); out.push({ kind: 'title', from: 0, to: open, text: title || '' });
  const queue = product?.name ? [{ kind: 'card' }, ...(product.points || []).map((text, n) => ({ kind: 'point', text, n }))] : [{ kind: 'sweep' }];
  for (let t = near(open + 0.4), k = 0; t + 2.2 <= stop; k++) {
    const b = queue[k % queue.length]; const long = b.kind === 'card' ? 3.4 : b.kind === 'point' ? 2.5 : 0.9; const ends = !queue[(k % queue.length) + 1];
    let to = Math.min(near(t + long), stop); if (!ends && to + 2.2 > stop) to = Math.min(to + 2.2, stop);
    const before = out.at(-1); const joined = before.to === t && before.kind !== 'title'; if (joined) before.stays = true;
    out.push({ ...b, from: t, to, ...(joined && { was: before }) }); t = ends ? near(to + (b.kind === 'sweep' ? 4.5 : 1.8)) : to;
  }
  if (last) out.push({ kind: 'end', from: stop, to: total, text: SHOPS[shop]?.cta || '' });
  return out;
}
let plan = {}; // the last answer of beats(), because it is needed for every frame
const beatsNow = (total, p) => { const key = JSON.stringify([total, p.title, p.product, p.shop, p.beat?.at.length, p.scenes?.map((s) => [s.trim, s.seconds])]); if (plan.key !== key || plan.beat !== p.beat) plan = { key, beat: p.beat, list: beats(total, { ...p, beat: p.beat && { at: shownAt(p, p.beat.at.map((x) => ['', x, x])).map((x) => x[1]) } }) }; return plan.list; };

/** The camera hits what appears: a small step back, a fast push in, then it settles. The first card gets the big one. Timing from the crash-zoom-punch card of video-shotcraft (Apache-2.0). */
export function punch(t, total, project) {
  const hits = beatsNow(total, project).filter((b) => b.kind === 'card' || b.kind === 'point' || b.kind === 'end'); const b = hits.find((x) => t >= x.from - 0.45 && t < x.from + 1.4); if (!b) return null;
  const big = b === hits[0] || b.kind === 'end' ? 0.16 : 0.06; const at = t - b.from;
  if (at < -0.2) return { k: 1 + 0.03 * Math.sin(Math.PI * clamp((at + 0.45) / 0.25)) * (big / 0.16), x: 0, y: 0 }; // stepping back would show the edge, so it leans in and out
  if (at < 0) return { k: 1 + big * clamp((at + 0.2) / 0.2) ** 3, x: 0, y: 0 };
  const shake = big > 0.1 ? 0.008 * Math.exp(-at / 0.07) : 0; return { k: 1 + big * (1 - 0.3 * spring(at)) * (1 - ease((at - 0.3) / 1.1)), x: Math.sin(at * 75) * shake, y: Math.cos(at * 61) * shake };
}
/** Where the sounds go: real recordings (docs/sfx), one for each thing that moves. [{ at, id, gain }] */
export function motionCues(total, project) {
  if (!project.motion || !project.own || !project.sound?.sfx) return [];
  let first = true;
  return beatsNow(total, project).flatMap((b) => {
    if (b.kind === 'title') return [{ id: 'whoosh', at: 0, gain: 0.3 }];
    if (b.kind === 'sweep') return [{ id: 'whoosh', at: b.from, gain: 0.25 }];
    if (b.kind === 'point') return [{ id: 'tick', at: b.from + 0.3, gain: 0.35 }];
    if (b.kind === 'end') return [{ id: 'riser', until: b.from, at: b.from, gain: 0.2 }, { id: 'impact', at: b.from, gain: 0.45 }, ...(b.text ? [{ id: 'click', at: b.from + 0.7, gain: 0.3 }] : [])];
    const out = first ? [{ id: 'whoosh', at: Math.max(0, b.from - 0.25), gain: 0.3 }, { id: 'impact', at: b.from, gain: 0.35 }] : [{ id: 'pop', at: b.from, gain: 0.3 }]; first = false; return out;
  });
}

const INK = '#120c1a'; const SUN = '#ffd84a';
const clamp = (x) => Math.min(1, Math.max(0, x));
const back = (x) => { const p = clamp(x) - 1; return 1 + 2.7 * p ** 3 + 1.7 * p ** 2; }; // shoots a little past, then settles
const ease = (x) => 1 - (1 - clamp(x)) ** 3;
/** A spring from 0 to 1, as in the motion-broll engine of Barty-Bart/motion-graphics (MIT, Copyright (c) 2026 Bart). */
const spring = (t, w = 15, z = 0.84) => { if (t <= 0) return 0; const d = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t)); };
function fit(g, text, size, max, weight = 900) { const font = (s) => { g.font = `${weight} ${s}px Montserrat, Roboto, system-ui, sans-serif`; }; font(size); const w = g.measureText(text).width; if (w > max) { size *= max / w; font(size); } return size; }
const pill = (g, x, y, w, h, color, r = h * 0.24) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
/** Splits a long name over two lines of about the same length. */
function halves(text) { const w = text.split(/\s+/); if (text.length < 16 || w.length < 2) return [text]; let best = 1; for (let i = 1; i < w.length; i++) if (Math.abs(w.slice(0, i).join(' ').length - text.length / 2) < Math.abs(w.slice(0, best).join(' ').length - text.length / 2)) best = i; return [w.slice(0, best).join(' '), w.slice(best).join(' ')]; }
/** Short lines that fly out of a point and shrink away, like Burst in mojs (MIT, Copyright (c) 2026 Oleg Solomka and others): the start of each line follows later than its end. */
function burst(g, x, y, r, p, colors) {
  if (p <= 0 || p >= 1) return; const out = Math.sin((p * Math.PI) / 2); const from = r * (0.45 + 0.55 * out * out); const to = r * (0.45 + 0.55 * Math.sin((Math.min(1, p * 1.6) * Math.PI) / 2));
  g.save(); g.lineCap = 'round'; for (let n = 0; n < 10; n++) { const a = (n / 10) * Math.PI * 2 + 0.3; g.strokeStyle = colors[n % colors.length]; g.lineWidth = r * 0.09 * (1 - p) + 0.5; g.beginPath(); g.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from); g.lineTo(x + Math.cos(a) * to, y + Math.sin(a) * to); g.stroke(); } g.restore();
}
/** A marker line drawn from left to right: thick in the middle, a little uphill. Recipe: marker-underline-title of video-shotcraft (Apache-2.0). */
function marker(g, x, y, w, size, p, color) {
  if (p <= 0) return; const N = 24; const n = Math.max(1, Math.round(N * ease(p))); const at = (i, side) => { const q = i / N; const thick = size * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, q * 1.1))) * (1 + 0.12 * Math.sin(i * 2.7 + side)); return [x + w * q, y - w * 0.025 * q + Math.sin(i * 1.3) * size * 0.06 + (side * thick) / 2]; };
  g.fillStyle = color; g.beginPath(); for (let i = 0; i <= n; i++) g.lineTo(...at(i, -1)); for (let i = n; i >= 0; i--) g.lineTo(...at(i, 1)); g.fill();
}
const mix = (a, b, k) => a + (b - a) * k;

/** The product's picture, filling a rounded square. */
function picture(g, pic, x, y, w, h, r) { g.save(); g.beginPath(); g.roundRect(x, y, w, h, r); g.clip(); g.fillStyle = '#fff'; g.fillRect(x, y, w, h); const k = Math.max(w / pic.width, h / pic.height); g.drawImage(pic, x + (w - pic.width * k) / 2, y + (h - pic.height * k) / 2, pic.width * k, pic.height * k); g.restore(); }

export function drawMotion(g, W, H, t, total, project, kit, photo) {
  const u = Math.min(W, H); const color = SHOPS[project.shop]?.color || SUN; const on = SHOPS[project.shop] ? '#fff' : INK; const { product } = project; const tall = H > W;
  /** The one shape of the card and the good points: its place and size for each of them. */
  const box = (b) => {
    if (b.kind === 'card') return { x: W * 0.06, y: H * (tall ? 0.17 : 0.1), w: Math.min(W * 0.8, u * 0.86), h: u * 0.2, r: u * 0.035, white: 1 };
    const size = fit(g, b.text, u * 0.07, W * 0.66); const w = g.measureText(b.text).width + size * 2.3; const h = size * 1.7; return { x: W * 0.06, y: H * (tall ? 0.17 : 0.1) + (b.n % 2 ? u * 0.05 : 0), w, h, r: h / 2, white: 0, size };
  };
  const inside = (b, s, at, alpha) => { // what is written on the shape
    if (alpha <= 0) return; g.save(); g.globalAlpha *= alpha; g.beginPath(); g.roundRect(s.x, s.y, s.w, s.h, s.r); g.clip(); g.textAlign = 'left'; const { x, y, w, h } = s;
    if (b.kind === 'card') {
      if (photo) picture(g, photo, x + u * 0.02, y + u * 0.02, h - u * 0.04, h - u * 0.04, u * 0.025); else pill(g, x + u * 0.02, y + u * 0.02, h - u * 0.04, h - u * 0.04, color, u * 0.025); if (!photo) bag(g, x + h / 2, y + h / 2, h * 0.3 * (1 + 0.06 * Math.sin(t * 7)), color);
      g.fillStyle = INK; const room = w - h - u * 0.05; fit(g, product.name, u * 0.062, room); g.fillText(product.name, x + h + u * 0.01, y + h * (product.price ? 0.33 : 0.5)); if (product.price) { fit(g, product.price, u * 0.07, room); g.fillStyle = color; g.fillText(product.price, x + h + u * 0.01, y + h * 0.7); }
    } else {
      const { size } = box(b); g.strokeStyle = INK; g.lineWidth = size * 0.17; g.lineCap = 'round'; const k = ease((at - 0.25) / 0.3); const my = y + h * 0.52; g.beginPath(); g.moveTo(x + size * 0.65, my); g.lineTo(x + size * 0.85, my + size * 0.22 * k); if (k > 0.5) g.lineTo(x + size * 0.85 + size * 0.45 * (k * 2 - 1), my + size * 0.22 - size * 0.5 * (k * 2 - 1)); g.stroke();
      fit(g, b.text, u * 0.07, W * 0.66); g.fillStyle = INK; g.fillText(b.text, x + size * 1.65, y + h * 0.53);
    }
    g.restore();
  };
  g.save(); g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, W, u * 0.014); g.fillStyle = color; g.fillRect(0, 0, W * clamp(t / total), u * 0.014); // how far the video is
  for (const b of beatsNow(total, project)) {
    const at = t - b.from; const left = b.stays ? 9 : b.to - t; if (at < 0 || t >= b.to) continue;
    g.save();
    if (b.kind === 'sweep' || (b.kind !== 'point' && at < 0.7)) { // two bars wipe across
      const p = at / (b.kind === 'sweep' ? 0.9 : 0.7); g.save(); g.transform(1, 0, -0.35, 1, H * 0.17, 0); for (const [n, c] of [[0, color], [1, '#fff']]) { g.fillStyle = c; g.globalAlpha = 0.9; g.fillRect(-W * 0.7 + p * W * 2.6 - n * W * 0.2, 0, W * (n ? 0.05 : 0.13), H); } g.restore();
    }
    if (b.kind === 'title') {
      const rows = halves(b.text.toUpperCase()); let low = 0; let wide = 0; rows.forEach((row, n) => {
        const k = Math.min(back((at - n * 0.16) / 0.42), ease(left / 0.25)); if (k <= 0) return;
        const size = fit(g, row, u * 0.12, W * 0.8); const w = g.measureText(row).width + size * 0.9; const h = size * 1.45; const y = H * 0.42 + (n - (rows.length - 1) / 2) * u * 0.19; low = y + h / 2; wide = w;
        g.save(); g.translate(W / 2 + (1 - k) * W * (n % 2 ? 1 : -1), y); g.rotate(n % 2 ? 0.02 : -0.025); pill(g, -w / 2 + size * 0.1, -h / 2 + size * 0.1, w, h, INK, size * 0.2); pill(g, -w / 2, -h / 2, w, h, n % 2 ? '#fff' : color, size * 0.2); g.textAlign = 'center'; g.fillStyle = n % 2 ? INK : on; g.fillText(row, 0, size * 0.05); g.restore();
      });
      g.globalAlpha = ease(left / 0.25); marker(g, W / 2 - wide * 0.42, low + u * 0.055, wide * 0.84, u * 0.026, (at - 0.8) / 0.33, color === SUN ? '#fff' : SUN);
    } else if (b.kind === 'card' || b.kind === 'point') {
      const s = box(b);
      if (b.was) { const from = box(b.was); const k = spring(at); for (const key of ['x', 'y', 'w', 'h', 'r', 'white']) s[key] = mix(from[key], s[key], k); } // it never leaves: the same shape becomes the next one
      else { const k = Math.min(spring(at), ease(left / 0.25)); s.x -= (1 - k) * (s.w + W * 0.1); }
      if (b.was) g.globalAlpha = ease(left / 0.25);
      s.r = Math.max(0, Math.min(s.r, s.h / 2)); const white = clamp(s.white); pill(g, s.x + u * 0.012, s.y + u * 0.012, s.w, s.h, INK, s.r); pill(g, s.x, s.y, s.w, s.h, `rgb(255,${Math.round(mix(216, 255, white))},${Math.round(mix(74, 255, white))})`, s.r);
      if (b.was) inside(b.was, s, 9, 1 - at / 0.12); inside(b, s, at, b.was ? ease((at - 0.07) / 0.26) : 1);
      if (b.kind === 'point') { const { size } = box(b); burst(g, s.x + size * 0.95, s.y + s.h * 0.5, size * 1.5, (at - 0.45) / 0.6, ['#fff', color, SUN]); }
      else if (product.price) burst(g, s.x + s.w, s.y, u * 0.11, (at - 0.35) / 0.6, [SUN, '#fff', color]);
    } else if (b.kind === 'end') {
      const k = Math.max(0, spring(at, 13, 0.62)); g.fillStyle = `rgba(0,0,0,${0.5 * ease(at / 0.3)})`; g.fillRect(0, 0, W, H); g.translate(W / 2, H * 0.47); const w = Math.min(W * 0.84, u * 0.9); const h = u * (photo ? 0.98 : 0.62); const low = photo ? u * 0.18 : 0; // room for the picture on top
      for (const side of [-1, 1]) burst(g, side * w * 0.46, -h * 0.5, u * 0.24, (at - 0.12) / 0.7, [SUN, '#fff', color]); g.scale(k, k);
      pill(g, -w / 2 + u * 0.015, -h / 2 + u * 0.015, w, h, INK, u * 0.05); pill(g, -w / 2, -h / 2, w, h, '#fff', u * 0.05); g.textAlign = 'center';
      const rows = halves(product.name); const py = low + u * ((photo ? -0.03 : 0) + (rows.length > 1 ? 0.056 : 0));
      if (photo) picture(g, photo, -u * 0.18, -h / 2 + u * 0.03, u * 0.36, u * 0.3, u * 0.035);
      if (product.price && kit) { const R = u * 0.17; g.save(); g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, u * 0.05); g.clip(); g.translate(0, py); g.rotate(at * 0.35); const grow = Math.max(0, spring(at - 0.2, 12, 0.6)); g.scale((grow * R) / 100, (grow * R) / 100); g.translate(-100, -100); g.fillStyle = SUN; g.fill(new Path2D((star ||= kit.makeStar({ points: 16, innerRadius: 80, outerRadius: 100 }).path))); g.restore(); }
      g.fillStyle = INK; rows.forEach((row, n) => { fit(g, row, u * 0.085, w * 0.86); g.fillText(row, 0, low - u * (photo ? 0.23 : 0.2) + n * u * 0.09); });
      if (product.price) { fit(g, product.price, u * 0.12, w * 0.8); g.lineWidth = u * 0.022; g.strokeStyle = '#fff'; g.strokeText(product.price, 0, py); g.fillStyle = color; g.fillText(product.price, 0, py); }
      if (b.text) { const beat = 1 + 0.035 * Math.sin(at * 8); g.translate(0, low + u * 0.217); g.scale(beat, beat); pill(g, -w * 0.42, -u * 0.06, w * 0.84, u * 0.12, color, u * 0.06); fit(g, b.text, u * 0.055, w * 0.74); g.fillStyle = '#fff'; g.fillText(b.text, 0, u * 0.004); }
    }
    g.restore();
  }
  g.restore();
}
let star = ''; // a price burst, from @remotion/shapes (MIT)
/** A shopping bag. */
function bag(g, x, y, r, color) { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - r, y - r * 0.55, r * 2, r * 1.7, r * 0.25); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = r * 0.24; g.beginPath(); g.arc(x, y - r * 0.55, r * 0.5, Math.PI, 0); g.stroke(); g.fillStyle = color; g.beginPath(); g.arc(x, y + r * 0.3, r * 0.32, 0, 7); g.fill(); }
