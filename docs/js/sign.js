// The LED billboard: what it says and how the lights are drawn. The 3D office and the preview in the dialog use the same picture.
export const SIGN = { most: 80, w: 448, h: 224, colors: { yellow: '#ffd23f', red: '#ff4d3d', green: '#5cff5c', blue: '#4dd2ff', pink: '#ff6fcf', white: '#ffffff' }, moves: { still: 'Still', scroll: 'Moving', blink: 'Blinking' } };
/** A message that is safe to draw, whatever was saved. */
export function cleanSign(s) {
  const text = String(s?.text || '').replace(/\s+/g, ' ').trim();
  return { text: [...text].slice(0, SIGN.most).join(''), color: s?.color in SIGN.colors ? s.color : 'yellow', move: s?.move in SIGN.moves ? s.move : 'still' };
}
/** The biggest letters that fit, in up to four lines. size(n) sets the font and returns a way to measure words. */
export function fitSign(text, size, width, height) {
  for (let n = 96; n > 20; n -= 4) {
    const measure = size(n); const lines = ['']; let wide = false;
    for (const w of text.split(' ')) { const next = `${lines.at(-1)} ${w}`.trim(); if (measure(next) <= width || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(w); if (measure(w) > width) wide = true; }
    if (!wide && lines.length <= 4 && lines.length * n * 1.12 <= height) return { n, lines };
  }
  const measure = size(20); const lines = ['']; for (const c of text) { if (measure(lines.at(-1) + c) > width) lines.push(''); lines[lines.length - 1] += c; } // one very long word
  return { n: 20, lines: lines.slice(0, Math.floor(height / 22)) };
}

export function ledSign() {
  const { w, h } = SIGN; const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }); const g = canvas.getContext('2d');
  const cell = Object.assign(document.createElement('canvas'), { width: 4, height: 4 }); const c = cell.getContext('2d'); c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(3, 0, 1, 4); c.fillRect(0, 3, 4, 1); const dots = g.createPattern(cell, 'repeat');
  const size = (n) => { g.font = `900 ${n}px Roboto,system-ui,sans-serif`; return (t) => g.measureText(t).width; };
  return { canvas, draw(sign, t) {
    const s = cleanSign(sign); const mine = Boolean(s.text); const color = SIGN.colors[s.color]; const text = s.text || 'AI OFFICE';
    g.globalAlpha = 1; g.fillStyle = '#0b0d14'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.fillStyle = color;
    const lit = s.move !== 'blink' || t % 1.4 < 0.95 || t === 0; g.globalAlpha = lit ? 1 : 0.15;
    if (s.move === 'scroll' && t) { const wide = size(110)(text); g.textAlign = 'left'; g.fillText(text, w - ((t * 90) % (wide + w)), h / 2 + 4); } else {
      const { n, lines } = fitSign(text, size, w - 56, mine ? h - 52 : h - 100); size(n); g.textAlign = 'center'; const top = (mine ? h / 2 : h / 2 - 22) - ((lines.length - 1) * n * 1.12) / 2;
      lines.forEach((l, i) => g.fillText(l, w / 2, top + i * n * 1.12 + 3));
    }
    g.globalAlpha = 1; if (!mine) { g.fillStyle = '#fff'; size(30); g.textAlign = 'center'; g.fillText('Tap to write here', w / 2, h - 52); }
    // running lights around the edge
    const step = Math.floor(t * 3); const bulb = (x, y, i) => { g.fillStyle = (i + step) % 3 ? '#4a3512' : '#ffe9a8'; g.fillRect(x - 4, y - 4, 8, 8); };
    let i = 0; for (let x = 12; x < w - 12; x += 20) bulb(x, 10, i++); for (let y = 10; y < h - 10; y += 20) bulb(w - 10, y, i++); for (let x = w - 12; x > 12; x -= 20) bulb(x, h - 10, i++); for (let y = h - 10; y > 10; y -= 20) bulb(10, y, i++);
    g.fillStyle = dots; g.fillRect(0, 0, w, h);
  } };
}
