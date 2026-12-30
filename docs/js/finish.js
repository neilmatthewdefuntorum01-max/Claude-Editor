// Ang tapos na itsura ng 2D animation ayon sa istilong pinili ni Bruno sa Lemo-Opuscar library. Sariling guhit ito ng app, hindi kinopyang code.
import { blocks, pixelate } from './pixel.js';
const INK = '#17101f';
// paper: butil ng papel; tint: [kulay, lakas]; edge: dilim sa gilid; shift: bahagyang sablay na print; glow, lines: lumang TV; film: gasgas at kisap; cut: paglipat ng scene
// look: dagdag na guhit ng engine (line: kapal ng tinta sa mundo, blur: labo ng likuran; bahagi ng maikling gilid); pixel: malalaking tuldok; fps: hakbang ng galaw
export const FINISH = {
  'midcentury-toon': { paper: 0.5, tint: ['#f3c98b', 0.16], edge: 0.2, shift: 0.0022, cut: 'slide', color: '#e9b44c' },
  'paper-popup': { paper: 0.8, tint: ['#ffcf8a', 0.22], edge: 0.34, cut: 'slide', color: '#f3e6cc' },
  'crayon-book': { paper: 1, tint: ['#fff0cf', 0.24], edge: 0.1, shift: 0.003, cut: 'iris', color: '#f4efe3' },
  'cel-anime-80s': { tint: ['#5a3fd0', 0.12], edge: 0.3, glow: 0.26, lines: 0.1, cut: 'flash', color: '#fff4ff' },
  'scifi-toon': { tint: ['#22c0c8', 0.14], edge: 0.24, glow: 0.14, cut: 'iris', color: INK },
  'cartoon-3d-short': { look: { line: 0.0042, blur: 0.045 }, cut: 'flash', color: '#fffdf6' },
  'pinoy-short': { edge: 0.12, tint: ['#ffcf8a', 0.08], cut: 'slide', color: '#f2b51f' },
  'pixel-rpg': { pixel: true, fps: 12, look: { line: 0.0055, blur: 0 }, cut: 'blocks', color: INK },
  'rubber-hose': { mono: true, paper: 0.5, edge: 0.5, film: true, cut: 'iris', color: INK },
};
FINISH['stick-explainer'] = FINISH['midcentury-toon'];
FINISH['isometric-picture-book'] = FINISH['crayon-world'] = FINISH['crayon-book'];

/** Kapag walang AI: istilo ayon sa pamagat. Itim at puti lang kapag hiningi mismo. */
const HINTS = [
  ['pixel-rpg', /\b(pixel(?:s|ated)?|8-?bit|16-?bit|retro game|arcade|video ?games?)\b/i],
  ['cartoon-3d-short', /\b(2d cartoon|cartoon 3d|3d cartoon|cartoon short|ink outlines?)\b/i],
  ['pinoy-short', /\b(pinoy (?:animated|short|cartoon|style)|nipa hut|bahay kubo|barrio)\b/i],
  ['rubber-hose', /\b(black and white|rubber hose|silent film|itim at puti)\b/i],
  ['scifi-toon', /\b(space|planets?|robots?|future|aliens?|science|kalawakan|planeta|rockets?)\b/i],
  ['cel-anime-80s', /\b(night|neon|race|racing|cars?|motorcycles?|supra|r1m?|basketball|boxing|gabi|kotse|karera|music|anime)\b/i],
  ['crayon-book', /\b(child(?:ren)?|kids?|bata|fairy|legend|alamat|animals?|dogs?|cats?|aso|pusa|mother|nanay|lola|christmas|pasko)\b/i],
  ['paper-popup', /\b(history|kasaysayan|war|hero|bayani|ancient|first|inventor|invented|1[5-9]\d\d)\b/i],
];
const NAMED = [...HINTS.slice(0, 4), ['crayon-book', /\bcrayons?\b/i], ['paper-popup', /\b(paper|papel|pop-?up)\b/i], ['cel-anime-80s', /\banime\b/i], ['scifi-toon', /\bsci-?fi\b/i], ['midcentury-toon', /\b(classic|vintage cartoon|mid-?century)\b/i]];
/** “Gawin mong pixel”: palitan ang istilo ng bukas na video. Wala kapag bagong video ang hinihingi. */
export const styleAsked = (text) => (/\b(style|istilo|estilo|gawin(?:g)?|gawing|palitan|change|switch|make (?:it|this)|turn|use|gamitin)\b/i.test(text) && !/\b(about|tungkol|make an?|gumawa|gawan|gawa)\b/i.test(text) && text.split(/\s+/).length <= 9 && NAMED.find(([, re]) => re.test(text))?.[0]) || '';
/** The style the user named in the request, if any. */
export const styleNamed = (text) => NAMED.find(([, re]) => re.test(text))?.[0] || '';
export const finishFor = (text) => HINTS.find(([, re]) => re.test(text))?.[0] || 'midcentury-toon';

let grain;
function paper() {
  if (grain) return grain;
  grain = document.createElement('canvas'); grain.width = grain.height = 256;
  const g = grain.getContext('2d'); const d = g.createImageData(256, 256); let s = 7;
  for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = 226 + (s % 30); d.data.set([v, v - 2, v - 7, 255], i); }
  g.putImageData(d, 0, 0);
  g.strokeStyle = 'rgba(120,100,70,.10)';
  for (let i = 0; i < 70; i++) { s = (s * 16807) % 2147483647; const x = s % 256; const y = (s >> 8) % 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 14, y + (s % 7) - 3); g.stroke(); }
  return grain;
}

/** Pinapatong sa larawan, bago ang mga caption. */
export function finish(g, W, H, style, t) {
  const f = FINISH[style] || FINISH['midcentury-toon'];
  if (f.pixel) return pixelate(g, W, H);
  const c = g.canvas; const u = Math.min(W, H);
  g.save();
  if (f.shift) { g.globalAlpha = 0.28; g.globalCompositeOperation = 'darken'; g.drawImage(c, u * f.shift, u * f.shift); }
  if (f.glow) { g.globalAlpha = f.glow; g.globalCompositeOperation = 'screen'; const k = 12; small.width = Math.ceil(W / k); small.height = Math.ceil(H / k); small.getContext('2d').drawImage(c, 0, 0, small.width, small.height); g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, W, H); }
  g.globalAlpha = 1;
  if (f.mono) { g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, W, H); }
  if (f.tint) { g.globalCompositeOperation = 'soft-light'; g.globalAlpha = f.tint[1] * 2; g.fillStyle = f.tint[0]; g.fillRect(0, 0, W, H); }
  if (f.paper) { g.globalCompositeOperation = 'multiply'; g.globalAlpha = f.paper; g.fillStyle = g.createPattern(paper(), 'repeat'); g.fillRect(0, 0, W, H); }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  if (f.lines) { g.fillStyle = `rgba(10,4,30,${f.lines})`; const step = Math.max(3, Math.round(H / 320)); for (let y = 0; y < H; y += step) g.fillRect(0, y, W, step / 3); }
  if (f.film) {
    const n = Math.floor(t * 12); const r = (k) => { const x = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    g.fillStyle = `rgba(0,0,0,${0.07 * r(1)})`; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.3)'; if (r(2) > 0.5) g.fillRect(W * r(3), 0, Math.max(1, u * 0.0015), H);
    for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.5)' : 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(W * r(10 + i), H * r(20 + i), u * 0.003 * (0.5 + r(30 + i)), 0, 7); g.fill(); }
  }
  if (f.edge) { const v = g.createRadialGradient(W / 2, H * 0.46, u * 0.42, W / 2, H * 0.5, Math.hypot(W, H) * 0.56); v.addColorStop(0, 'rgba(20,8,24,0)'); v.addColorStop(1, `rgba(20,8,24,${f.edge})`); g.fillStyle = v; g.fillRect(0, 0, W, H); }
  g.restore();
}
const small = globalThis.document?.createElement('canvas');

const CUT = 0.2;
/** Paglipat ng scene: natatakpan sa huling sandali ng una at bumubukas sa simula ng susunod. */
export function cut(g, W, H, style, local, seconds, first, last) {
  const f = FINISH[style] || FINISH['midcentury-toon'];
  const out = !last && local > seconds - CUT ? 1 - (seconds - local) / CUT : 0; const into = !first && local < CUT ? 1 - local / CUT : 0;
  const p = Math.min(1, Math.max(out, into)); if (p <= 0) return;
  g.save(); g.fillStyle = f.color;
  if (f.cut === 'blocks') blocks(g, W, H, p * 1.1, f.color); else if (f.cut === 'flash') { g.globalAlpha = p * p; g.fillRect(0, 0, W, H); } else if (f.cut === 'iris') { g.beginPath(); g.rect(0, 0, W, H); g.arc(W / 2, H * 0.45, Math.hypot(W, H) * 0.6 * (1 - p), 0, 7, true); g.fill('evenodd'); } else { const w = W * p; g.fillRect(into ? W - w : 0, 0, w, H); g.fillStyle = INK; g.fillRect(into ? W - w : w - W * 0.012, 0, W * 0.012, H); }
  g.restore();
}
