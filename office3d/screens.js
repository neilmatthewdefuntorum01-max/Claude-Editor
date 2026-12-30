// The little games on the TV and the arcade cabinets, drawn in big pixels.
const screen = (w, h) => { const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }); return { canvas, g: canvas.getContext('2d') }; };
const start = (g, w, h, t) => { if (Math.floor(t * 1.5) % 2) return; g.font = `bold ${h / 5 | 0}px monospace`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('START', w / 2, h * 0.55); };

export function race() {
  const w = 96; const h = 54; const { canvas, g } = screen(w, h);
  return { canvas, draw(t, on) {
    const road = on ? t * 9 : 0; const bend = Math.sin(t * 0.8) * (on ? 16 : 5);
    g.fillStyle = '#ff8a5c'; g.fillRect(0, 0, w, 11); g.fillStyle = '#ffc46b'; g.fillRect(0, 11, w, 11); g.fillStyle = '#fff2b0'; g.fillRect(w / 2 - 6 - bend / 2, 12, 12, 10);
    for (let y = 22; y < h; y++) {
      const k = (y - 21) / (h - 21); const band = Math.floor(6 / k + road) % 2; const mid = w / 2 + bend * (1 - k) ** 2; const half = 4 + k * 38;
      g.fillStyle = band ? '#3fae5a' : '#36994e'; g.fillRect(0, y, w, 1); g.fillStyle = band ? '#fff' : '#e8412f'; g.fillRect(mid - half - 3 * k - 1, y, half * 2 + 6 * k + 2, 1);
      g.fillStyle = '#4a4d57'; g.fillRect(mid - half, y, half * 2, 1); if (band) { g.fillStyle = '#fff'; g.fillRect(mid - k * 1.5, y, k * 3 + 0.6, 1); }
    }
    const x = w / 2 + Math.sin(t * 1.7) * (on ? 13 : 0); g.fillStyle = '#111'; g.fillRect(x - 10, 46, 5, 5); g.fillRect(x + 5, 46, 5, 5); g.fillStyle = '#ff3fb4'; g.fillRect(x - 8, 42, 16, 7); g.fillStyle = '#bfe8ff'; g.fillRect(x - 5, 39, 10, 4);
    if (!on) start(g, w, h, t);
  } };
}

const BUG = ['..#..#..', '.######.', '##.##.##', '########', '.#.##.#.', '#.#..#.#'];
export function arcade(seed) {
  const w = 80; const h = 60; const { canvas, g } = screen(w, h); const colors = seed > 1 ? ['#ffcf3f', '#ff7a2f', '#e8629b'] : ['#6cff3a', '#2fe0f0', '#ff3fb4'];
  return { canvas, draw(t, on) {
    g.fillStyle = seed > 1 ? '#2a0f3d' : '#060a1c'; g.fillRect(0, 0, w, h);
    const step = Math.floor(t * (on ? 3 : 1)); const shift = Math.abs((step % 12) - 6) * 2; const me = w / 2 + Math.sin(t * 1.9 + seed) * (on ? 26 : 0);
    const shot = on ? 1 - ((t * 1.6) % 1) : -1; const hit = Math.floor(t * 1.6) % 12;
    for (let i = 0; i < 12; i++) {
      if (on && i === hit && shot < 0.35) continue;
      const x = 6 + (i % 4) * 16 + shift; const y = 6 + Math.floor(i / 4) * 11; g.fillStyle = colors[Math.floor(i / 4)];
      BUG.forEach((row, r) => [...row].forEach((c, k) => { if (c === '#') g.fillRect(x + (step % 2 ? k : 7 - k), y + r, 1, 1); }));
    }
    g.fillStyle = '#fff'; if (shot > 0) g.fillRect(me - 0.5, 8 + shot * 42, 1.5, 5); g.fillRect(me - 5, 54, 10, 3); g.fillRect(me - 1, 51, 2, 3);
    if (!on) start(g, w, h, t);
  } };
}
