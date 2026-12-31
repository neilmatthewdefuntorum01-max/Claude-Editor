// Affiliate videos: the shops, and the motion graphics drawn on top of the video, so they are in the exported file too.
import { shortCaption, tagsOf } from './brain.js';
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

/** What moves on screen and when. Only the title and what the user typed about the product, never an invented claim. */
export function beats(total, { title, product, shop } = {}) {
  const out = []; const open = Math.min(2.2, total * 0.35); const last = product?.name && total >= 5 ? 2.6 : 0;
  out.push({ kind: 'title', from: 0, to: open, text: title || '' });
  const queue = product?.name ? [{ kind: 'card' }, ...(product.points || []).map((text, n) => ({ kind: 'point', text, n }))] : [{ kind: 'sweep' }];
  for (let t = open + 0.4, k = 0; t + 2.2 <= total - last; k++) { const b = queue[k % queue.length]; const long = b.kind === 'card' ? 3.6 : b.kind === 'point' ? 2.6 : 0.9; const to = Math.min(t + long, total - last); out.push({ ...b, from: t, to }); t = to + (b.kind === 'sweep' ? 4.5 : 0.7); }
  if (last) out.push({ kind: 'end', from: total - last, to: total, text: SHOPS[shop]?.cta || '' });
  return out;
}

const INK = '#120c1a'; const SUN = '#ffd84a';
const clamp = (x) => Math.min(1, Math.max(0, x));
const back = (x) => { const p = clamp(x) - 1; return 1 + 2.7 * p ** 3 + 1.7 * p ** 2; }; // shoots a little past, then settles
const ease = (x) => 1 - (1 - clamp(x)) ** 3;
function fit(g, text, size, max, weight = 900) { const font = (s) => { g.font = `${weight} ${s}px Montserrat, Roboto, system-ui, sans-serif`; }; font(size); const w = g.measureText(text).width; if (w > max) { size *= max / w; font(size); } return size; }
const pill = (g, x, y, w, h, color, r = h * 0.24) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
/** Splits a long name over two lines of about the same length. */
function halves(text) { const w = text.split(/\s+/); if (text.length < 16 || w.length < 2) return [text]; let best = 1; for (let i = 1; i < w.length; i++) if (Math.abs(w.slice(0, i).join(' ').length - text.length / 2) < Math.abs(w.slice(0, best).join(' ').length - text.length / 2)) best = i; return [w.slice(0, best).join(' '), w.slice(best).join(' ')]; }

export function drawMotion(g, W, H, t, total, project) {
  const u = Math.min(W, H); const color = SHOPS[project.shop]?.color || SUN; const on = SHOPS[project.shop] ? '#fff' : INK; const { product } = project; const tall = H > W;
  g.save(); g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, W, u * 0.014); g.fillStyle = color; g.fillRect(0, 0, W * clamp(t / total), u * 0.014); // how far the video is
  for (const b of beats(total, project)) {
    const at = t - b.from; const left = b.to - t; if (at < 0 || left <= 0) continue;
    const go = Math.min(back(at / 0.45), ease(left / 0.25)); // in with a bounce, out quickly
    g.save();
    if (b.kind === 'sweep' || (b.kind !== 'point' && at < 0.7)) { // two bars wipe across
      const p = at / (b.kind === 'sweep' ? 0.9 : 0.7); g.save(); g.transform(1, 0, -0.35, 1, H * 0.17, 0); for (const [n, c] of [[0, color], [1, '#fff']]) { g.fillStyle = c; g.globalAlpha = 0.9; g.fillRect(-W * 0.7 + p * W * 2.6 - n * W * 0.2, 0, W * (n ? 0.05 : 0.13), H); } g.restore();
    }
    if (b.kind === 'title') {
      const rows = halves(b.text.toUpperCase()); rows.forEach((row, n) => {
        const k = Math.min(back((at - n * 0.16) / 0.42), ease(left / 0.25)); if (k <= 0) return;
        const size = fit(g, row, u * 0.12, W * 0.8); const w = g.measureText(row).width + size * 0.9; const h = size * 1.45; const y = H * 0.42 + (n - (rows.length - 1) / 2) * u * 0.19;
        g.save(); g.translate(W / 2 + (1 - k) * W * (n % 2 ? 1 : -1), y); g.rotate(n % 2 ? 0.02 : -0.025); pill(g, -w / 2 + size * 0.1, -h / 2 + size * 0.1, w, h, INK, size * 0.2); pill(g, -w / 2, -h / 2, w, h, n % 2 ? '#fff' : color, size * 0.2); g.textAlign = 'center'; g.fillStyle = n % 2 ? INK : on; g.fillText(row, 0, size * 0.05); g.restore();
      });
    } else if (b.kind === 'card') {
      const w = Math.min(W * 0.8, u * 0.86); const h = u * 0.2; const x = W * 0.06 - (1 - go) * (w + W * 0.1); const y = H * (tall ? 0.17 : 0.1);
      pill(g, x + u * 0.012, y + u * 0.012, w, h, INK, u * 0.035); pill(g, x, y, w, h, '#fff', u * 0.035); pill(g, x + u * 0.02, y + u * 0.02, h - u * 0.04, h - u * 0.04, color, u * 0.025); bag(g, x + h / 2, y + h / 2, h * 0.3 * (1 + 0.06 * Math.sin(t * 7)), color);
      g.textAlign = 'left'; g.fillStyle = INK; const room = w - h - u * 0.05; fit(g, product.name, u * 0.062, room); g.fillText(product.name, x + h + u * 0.01, y + h * (product.price ? 0.33 : 0.5)); if (product.price) { fit(g, product.price, u * 0.07, room); g.fillStyle = color; g.fillText(product.price, x + h + u * 0.01, y + h * 0.7); }
    } else if (b.kind === 'point') {
      const side = b.n % 2 ? 1 : -1; const size = fit(g, b.text, u * 0.07, W * 0.66); const w = g.measureText(b.text).width + size * 2.3; const h = size * 1.7; const x = side < 0 ? W * 0.05 - (1 - go) * W : W * 0.95 - w + (1 - go) * W; const y = H * (tall ? 0.3 : 0.2) + b.n * h * 0.25;
      pill(g, x + size * 0.1, y + size * 0.1, w, h, INK, h / 2); pill(g, x, y, w, h, SUN, h / 2); g.strokeStyle = INK; g.lineWidth = size * 0.17; g.lineCap = 'round'; const k = ease((at - 0.25) / 0.3); g.beginPath(); g.moveTo(x + size * 0.65, y + h * 0.52); g.lineTo(x + size * 0.85, y + h * 0.52 + size * 0.22 * k); if (k > 0.5) g.lineTo(x + size * 0.85 + size * 0.45 * (k * 2 - 1), y + h * 0.52 + size * 0.22 - size * 0.5 * (k * 2 - 1)); g.stroke();
      g.textAlign = 'left'; g.fillStyle = INK; g.fillText(b.text, x + size * 1.65, y + h * 0.53);
    } else if (b.kind === 'end') {
      const k = Math.max(0, back(at / 0.45)); g.fillStyle = `rgba(0,0,0,${0.5 * ease(at / 0.3)})`; g.fillRect(0, 0, W, H); g.translate(W / 2, H * 0.47); g.scale(k, k); const w = Math.min(W * 0.84, u * 0.9); const h = u * 0.62;
      pill(g, -w / 2 + u * 0.015, -h / 2 + u * 0.015, w, h, INK, u * 0.05); pill(g, -w / 2, -h / 2, w, h, '#fff', u * 0.05); g.textAlign = 'center'; g.fillStyle = INK;
      const rows = halves(product.name); rows.forEach((row, n) => { fit(g, row, u * 0.085, w * 0.86); g.fillText(row, 0, -h * 0.3 + n * u * 0.095); });
      if (product.price) { fit(g, product.price, u * 0.13, w * 0.8); g.fillStyle = color; g.fillText(product.price, 0, h * (rows.length > 1 ? 0.09 : 0)); }
      if (b.text) { const beat = 1 + 0.035 * Math.sin(at * 8); g.translate(0, h * 0.33); g.scale(beat, beat); pill(g, -w * 0.42, -u * 0.065, w * 0.84, u * 0.13, color, u * 0.065); fit(g, b.text, u * 0.058, w * 0.74); g.fillStyle = '#fff'; g.fillText(b.text, 0, u * 0.004); }
    }
    g.restore();
  }
  g.restore();
}
/** A shopping bag. */
function bag(g, x, y, r, color) { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - r, y - r * 0.55, r * 2, r * 1.7, r * 0.25); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = r * 0.24; g.beginPath(); g.arc(x, y - r * 0.55, r * 0.5, Math.PI, 0); g.stroke(); g.fillStyle = color; g.beginPath(); g.arc(x, y + r * 0.3, r * 0.32, 0, 7); g.fill(); }
