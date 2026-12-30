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

/* ---------- The meeting room and the cinema ---------- */
const wrap = (g, text, width, most) => {
  const lines = ['']; for (const w of String(text).split(/\s+/)) { const next = `${lines.at(-1)} ${w}`.trim(); if (g.measureText(next).width <= width || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(w); }
  if (lines.length > most) { lines.length = most; lines[most - 1] = `${lines[most - 1].replace(/[\s.,]+$/, '')}…`; } return lines;
};
/** The presentation: who is reporting, and what they say. */
export function slides() {
  const w = 512; const h = 288; const { canvas, g } = screen(w, h);
  return { canvas, draw(m) {
    g.fillStyle = m ? '#ffffff' : '#16181d'; g.fillRect(0, 0, w, h); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    if (!m) { g.fillStyle = '#fff'; g.font = '800 46px "Baloo 2",system-ui,sans-serif'; g.fillText('AI Office', 36, 140); g.fillStyle = '#9aa0ab'; g.font = '600 25px system-ui,sans-serif'; g.fillText('No meeting right now', 36, 184); return; }
    g.fillStyle = '#111'; g.fillRect(0, 0, w, 62); g.fillStyle = '#fff'; g.font = '800 28px "Baloo 2",system-ui,sans-serif'; g.fillText(wrap(g, m.title, w - 50, 1)[0], 24, 42);
    const now = m.notes[m.i];
    if (!now) { g.fillStyle = '#111'; g.font = '700 27px system-ui,sans-serif'; m.notes.forEach(([name], i) => g.fillText(`${i + 1}. ${name}`, 34 + (i > 2) * 230, 118 + (i % 3) * 52)); return; }
    g.fillStyle = '#111'; g.font = '800 38px "Baloo 2",system-ui,sans-serif'; g.fillText(now[0], 24, 114); g.font = '600 27px system-ui,sans-serif'; wrap(g, now[1], w - 50, 4).forEach((l, i) => g.fillText(l, 24, 156 + i * 34));
    m.notes.forEach((_, i) => { g.fillStyle = i <= m.i ? '#111' : '#cfd3da'; g.fillRect(24 + i * 40, h - 16, 32, 6); });
  } };
}
/** The whiteboard: what still waits for the user. */
export function whiteboard() {
  const w = 256; const h = 192; const { canvas, g } = screen(w, h);
  return { canvas, draw(lines) {
    g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, w, h); g.fillStyle = '#2456e6'; g.font = '800 26px "Comic Sans MS","Baloo 2",system-ui,sans-serif'; g.fillText('TO DO', 14, 32); g.fillRect(14, 39, 82, 3);
    g.font = '700 19px "Comic Sans MS","Baloo 2",system-ui,sans-serif'; g.fillStyle = '#e8412f'; let y = 66;
    for (const line of lines.length ? lines : ['Nothing pending']) for (const l of wrap(g, `• ${line}`, w - 26, 2)) { if (y < h) g.fillText(l, 14, y); y += 24; }
  } };
}
/** The cinema: the user's own video while it plays, or a little cartoon of its own. */
export function film() {
  const w = 192; const h = 108; const { canvas, g } = screen(w, h); const R = (c, ...r) => { g.fillStyle = c; g.fillRect(...r.map(Math.round)); };
  const words = (t, y, size, c = '#fff') => { g.font = `900 ${size}px "Baloo 2",system-ui,sans-serif`; g.textAlign = 'center'; g.fillStyle = c; g.fillText(t, w / 2, y); };
  const bot = (x, y, c, t) => { const b = Math.sin(t * 5) * 1.5; R(c, x - 8, y - 16 + b, 16, 14); R('#111', x - 6, y - 13 + b, 12, 7); R('#6cff3a', x - 4, y - 11 + b, 2, 3); R('#6cff3a', x + 2, y - 11 + b, 2, 3); };
  const acts = [
    (t) => { R('#e8e2d0', 0, 0, w, h); g.strokeStyle = '#333'; g.lineWidth = 2; g.beginPath(); g.arc(w / 2, h / 2, 34, 0, 7); g.stroke(); g.beginPath(); g.moveTo(w / 2, h / 2); g.arc(w / 2, h / 2, 34, -1.57, -1.57 + (t % 1) * 6.28); g.fillStyle = 'rgba(0,0,0,.18)'; g.fill(); words(String(Math.max(1, 3 - Math.floor(t))), h / 2 + 14, 40, '#222'); },
    (t) => { for (let y = 0; y < 7; y++) R(['#3b2a6b', '#6b3a83', '#a94d86', '#e06a6f', '#ff9560', '#ffbf6b', '#ffe08f'][y], 0, y * 9, w, 9); R('#fff2c4', w / 2 - 14, 34 + t * 2, 28, 28); R('#25507e', 0, 63, w, 45); for (let i = 0; i < 12; i++) R('#ffcf8a', w / 2 - 14 + Math.sin(i * 2 + t * 3) * 6, 66 + i * 4, 28 - i, 1); const x = -20 + t * 26; R('#7a4a2a', x - 14, 68, 28, 6); R('#fff', x - 1, 42, 14, 22); R('#5a3a22', x - 2, 40, 2, 28); bot(x - 8, 70, '#f2b632', t); },
    (t) => { R('#101632', 0, 0, w, h); for (let i = 0; i < 26; i++) R('#fff', (i * 53) % w, (i * 31) % 50, 1, 1); for (let l = 0; l < 2; l++) for (let i = -1; i < 9; i++) { const bh = 26 + ((i + 20) * 17 % 5) * (l ? 9 : 6); const x = i * 28 - (t * (l ? 30 : 12)) % 28; R(l ? '#232b52' : '#1a2145', x, 84 - bh, 24, bh); for (let q = 0; q < 6; q++) R('#ffd98a', x + 4 + (q % 2) * 10, 88 - bh + (q >> 1) * 10, 4, 4); } R('#2b2e38', 0, 84, w, 24); for (let i = -1; i < 8; i++) R('#ffcf3f', i * 30 - (t * 90) % 30, 95, 16, 2); const c = 70 + Math.sin(t) * 22; R('#ff3fb4', c - 18, 80, 36, 9); R('#bfe8ff', c - 9, 73, 18, 7); R('#111', c - 13, 87, 7, 6); R('#111', c + 7, 87, 7, 6); bot(c + 1, 80, '#4b86dc', 0); },
    (t) => { R('#bfe8ff', 0, 0, w, 70); R('#7dbb5c', 0, 70, w, 38); ['#f2b632', '#4b86dc', '#8f5fd6', '#ee7343', '#e8629b', '#35a56c'].forEach((c, i) => bot(26 + i * 28, 84 - Math.abs(Math.sin(t * 4 + i)) * 12, c, t + i)); for (let i = 0; i < 30; i++) R(['#e8412f', '#ffcf3f', '#8f5fd6', '#2fe0f0'][i % 4], (i * 37) % w, (i * 23 + t * 40) % h, 3, 3); },
    () => { R('#111', 0, 0, w, h); words('THE END', h / 2 + 10, 32); },
  ];
  const last = [3, 7, 7, 6, 3]; const all = last.reduce((a, b) => a + b, 0);
  return { canvas, draw(t, on, shown) {
    if (shown?.width) { g.imageSmoothingEnabled = true; R('#000', 0, 0, w, h); const k = Math.min(w / shown.width, h / shown.height); g.drawImage(shown, (w - shown.width * k) / 2, (h - shown.height * k) / 2, shown.width * k, shown.height * k); return; }
    if (!on) { R('#0c0d11', 0, 0, w, h); words('NOW SHOWING', 50, 20); words('AI Office: The Movie', 74, 13, '#ffcf3f'); return; }
    let at = t % all; let i = 0; while (at >= last[i]) { at -= last[i]; i += 1; } acts[i](at);
  } };
}
