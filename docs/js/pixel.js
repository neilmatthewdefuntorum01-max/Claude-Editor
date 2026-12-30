// Pixel na istilo: malalaking tuldok, limitadong kulay, at sariling 5x7 na letra. Sariling guhit, walang font na dina-download.
const ROWS = {
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F', F: '1F10101E101010', G: '0E11101711110F', H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C', K: '11121418141211', L: '1010101010101F', M: '111B1515111111',
  N: '11111915131111', O: '0E11111111110E', P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E', V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111', Y: '11110A04040404', Z: '1F01020408101F',
  0: '0E11131519110E', 1: '040C040404040E', 2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202', 5: '1F101E0101110E', 6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E', 9: '0E11110F01020C',
  '.': '00000000000C0C', ',': '000000000C0408', '!': '04040404040004', '?': '0E110102040004', "'": '0C040800000000', '"': '0A0A0A00000000', '-': '0000001F000000', ':': '000C0C000C0C00', ';': '000C0C000C0408', '(': '02040808080402', ')': '08040202020408',
  '/': '00010204081000', '%': '18190204081303', '&': '0C12140815120D', '+': '0004041F040400', '=': '00001F001F0000', '#': '0A0A1F0A1F0A0A', $: '040F140E051E04', '₱': '1E1F111F1E1010', '°': '0C12120C000000', '\u0303': '0D12',
};
const GLYPH = Object.fromEntries(Object.entries(ROWS).map(([c, hex]) => [c, hex.match(/../g).flatMap((r, y) => { const n = parseInt(r, 16); return [0, 1, 2, 3, 4].filter((x) => (n >> (4 - x)) & 1).map((x) => [x, y]); })]));
/** Mga letrang kaya ng pixel font; Ñ lang ang may marka, ang ibang tuldik ay inaalis. */
export const letters = (t) => [...String(t).toUpperCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').normalize('NFD')].filter((c, i, a) => c === ' ' || (c === '\u0303' ? a[i - 1] === 'N' : c in GLYPH));
const wide = (cs) => cs.filter((c) => c !== '\u0303').length * 6 - 1;

/** Hinahati ang mga salita sa linya; `size` ang laki ng isang tuldok ng letra sa grid. */
export function layout(words, cells, size, most) {
  const list = words.map((w) => ({ ...w, cs: letters(w.t) })).filter((w) => w.cs.length);
  for (let s = size; ; s--) {
    const lines = []; let at = 0;
    for (const w of list) { const n = wide(w.cs); if (!lines.length || (at + 6 + n) * s > cells) { lines.push([]); at = n; } else at += 6 + n; lines.at(-1).push(w); }
    const over = list.some((w) => wide(w.cs) * s > cells);
    if (s <= 1 || (!over && lines.length <= most)) return { s, lines };
  }
}
export const cell = (W, H) => Math.max(1, Math.round(Math.min(W, H) / 180));

/** Pixel na letra, nasa gitna. `y` ang gitna ng buong bloke. Ibinabalik ang sukat para sa kahon sa likod. */
export function pixelText(g, W, H, words, y, { size = 2, most = 3, box = '' } = {}) {
  const k = cell(W, H); const { s, lines } = layout(words, W / k - 12, size, most); if (!lines.length) return;
  const step = 10 * s; const top = Math.round(y / k - (lines.length * step - 3 * s) / 2); const put = (x, yy, n) => g.fillRect(x * k, yy * k, n * k, n * k);
  g.save();
  if (box) { const w = Math.max(...lines.map((l) => wide(l.flatMap((q, i) => [...(i ? [' '] : []), ...q.cs])))) * s + 12; g.fillStyle = box; g.fillRect(Math.round((W / k - w) / 2) * k, (top - 5) * k, w * k, (lines.length * step + 7) * k); }
  const dots = [];
  lines.forEach((l, n) => {
    let x = Math.round((W / k - wide(l.flatMap((q, i) => [...(i ? [' '] : []), ...q.cs])) * s) / 2);
    for (const w of l) { for (const c of w.cs) { if (c === '\u0303') { for (const [a, b] of GLYPH[c]) dots.push([x + (a - 6) * s, top + n * step + (b - 3) * s, w.color]); continue; } for (const [a, b] of GLYPH[c] || []) dots.push([x + a * s, top + n * step + b * s, w.color]); x += 6 * s; } x += 6 * s; }
  });
  if (!box) { g.fillStyle = '#17101f'; const e = Math.max(1, s - 1); for (const [x, yy] of dots) g.fillRect((x - e) * k, (yy - e) * k, (s + e * 2) * k, (s + e * 3) * k); }
  for (const [x, yy, color] of dots) { g.fillStyle = color; put(x, yy, s); }
  g.restore();
}

export const PALETTE = ['17101f', '2b1d3a', '4a2c4f', '3b3f58', '5a6080', '8b91ad', 'c3c8d8', 'f6f3ea', 'ffffff', '6b1d2e', 'b3242f', 'e2483a', 'ff7a5c', 'b03a74', 'f06a9a', 'ffb3c4', '4a2a1c', '33201c', '7a4528', 'a8683a', 'd0945a', 'eec08a', 'ffe2bc', 'd86a1c', 'f59a2a', 'ffc93c', 'fff08a', '16402f', '1f6b3a', '3a9a3f', '74c442', 'b8e65a', '0f4a5a', '1c8a8c', '4cc8b4', '17265c', '2348a8', '2f7fe0', '5cb4f5', 'a4dcfb', 'dff3ff', '3a2a7a', '6a4bc0', 'a68af0']
  .map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)));
let table;
/** Pinakamalapit na kulay sa palette, naka-table para mabilis sa phone. */
function near() {
  if (table) return table; table = new Uint8Array(32768 * 3);
  for (let i = 0; i < 32768; i++) {
    const r = (i >> 10) * 8.226; const g = ((i >> 5) & 31) * 8.226; const b = (i & 31) * 8.226; let best; let low = Infinity;
    for (const p of PALETTE) { const m = (r + p[0]) / 512; const d = (2 + m) * (r - p[0]) ** 2 + 4 * (g - p[1]) ** 2 + (3 - m) * (b - p[2]) ** 2; if (d < low) { low = d; best = p; } }
    table.set(best, i * 3);
  }
  return table;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n / 15 - 0.5) * 20);
let grid;
export function pixelate(g, W, H) {
  const k = cell(W, H); const w = Math.ceil(W / k); const h = Math.ceil(H / k);
  grid ||= document.createElement('canvas'); if (grid.width !== w || grid.height !== h) { grid.width = w; grid.height = h; }
  const s = grid.getContext('2d', { willReadFrequently: true }); s.imageSmoothingEnabled = true; s.imageSmoothingQuality = 'high'; s.drawImage(g.canvas, 0, 0, W, H, 0, 0, W / k, H / k);
  const im = s.getImageData(0, 0, w, h); const d = im.data; const t = near(); const five = (v) => (v < 0 ? 0 : v > 255 ? 31 : v >> 3);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const b = BAYER[(y & 3) * 4 + (x & 3)]; const n = ((five(d[i] + b) << 10) | (five(d[i + 1] + b) << 5) | five(d[i + 2] + b)) * 3; d[i] = t[n]; d[i + 1] = t[n + 1]; d[i + 2] = t[n + 2]; d[i + 3] = 255; }
  s.putImageData(im, 0, 0);
  g.save(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.imageSmoothingEnabled = false; g.drawImage(grid, 0, 0, w * k, h * k); g.restore();
}
/** Paglipat ng scene: mga bloke na sunod-sunod na natatakpan. */
export function blocks(g, W, H, p, color) {
  const n = cell(W, H) * 20; g.fillStyle = color;
  for (let y = 0; y * n < H; y++) for (let x = 0; x * n < W; x++) if (((x * 7 + y * 13 + x * y * 5) % 16) / 16 < p) g.fillRect(x * n, y * n, n, n);
}
