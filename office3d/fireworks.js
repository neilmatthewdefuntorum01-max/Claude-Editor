// New Year: the rockets a robot lights, their bursts, the box they stand in and a string of coloured lights. One draw for all the sparks.
import * as THREE from 'three';

/** A hard white core with a soft edge, so a spark still shows from far away. */
const star = () => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); for (const [at, a] of [[0, 1], [0.22, 1], [0.4, 0.4], [1, 0]]) r.addColorStop(at, `rgba(255,255,255,${a})`); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); };
const SHELLS = 7; const EACH = 120; const TAIL = 14; // sparks in one burst, and how many of them trail the rocket on its way up
const PAINT = ['#ff4d5e', '#ffd23f', '#4dd2ff', '#7dff7a', '#ff7ad9', '#ffffff', '#ffae42'];

/** at = [x, z] of the launch box; rope = [[x, y, z], …] the ends of the string of lights. */
export function fireworks(place, map, at, rope) {
  const n = SHELLS * EACH; const pos = new Float32Array(n * 3).fill(-99); const col = new Float32Array(n * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.9, map: star(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sparks.frustumCulled = false; sparks.visible = false;
  const set = new THREE.Group(); set.position.set(at[0], 0, at[1]); set.visible = false;
  const red = new THREE.MeshStandardMaterial({ color: '#c8323c', roughness: 0.7 }); const gold = new THREE.MeshStandardMaterial({ color: '#f2c33a', roughness: 0.5 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 0.34, 0.6), red); box.position.y = 0.23; const band = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.07, 0.62), gold); band.position.y = 0.3; set.add(box, band);
  for (let i = 0; i < 6; i++) { const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 10), i % 2 ? gold : red); tube.position.set((i % 3 - 1) * 0.3, 0.54, i < 3 ? -0.14 : 0.14); set.add(tube); }
  // The torch in the hand of whoever lights them
  const torch = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)), new THREE.PointsMaterial({ size: 0.9, map, color: '#ffb347', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); torch.visible = false;
  // String of lights
  const bulbs = []; const tint = new THREE.Color(); const hues = [];
  for (let i = 1; i < rope.length; i++) { const [a, b] = [rope[i - 1], rope[i]]; const long = Math.hypot(b[0] - a[0], b[2] - a[2]); const many = Math.round(long / 0.42); for (let k = 0; k < many; k++) { const f = k / many; bulbs.push(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * 0.45, a[2] + (b[2] - a[2]) * f); hues.push(...tint.set(PAINT[bulbs.length / 3 % PAINT.length]).toArray()); } }
  const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3)); g2.setAttribute('color', new THREE.Float32BufferAttribute(hues, 3));
  const lights = new THREE.Points(g2, new THREE.PointsMaterial({ size: 0.42, map, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); lights.visible = false;
  place.add(sparks, set, torch, lights);

  const shells = Array.from({ length: SHELLS }, () => ({ age: Infinity, dirs: new Float32Array(EACH * 3) })); let next = 0; const c = new THREE.Color(); const c2 = new THREE.Color();
  const launch = () => {
    const s = shells[next]; next = (next + 1) % SHELLS; const kind = ['ball', 'ring', 'willow', 'two'][Math.floor(Math.random() * 4)];
    Object.assign(s, { age: 0, kind, rise: 1.15 + Math.random() * 0.25, top: [at[0] - 6 + Math.random() * 8, 9.5 + Math.random() * 5, at[1] - 13 + Math.random() * 13], from: [at[0] + (Math.random() - 0.5) * 0.6, 0.75, at[1]], a: kind === 'willow' ? '#ffc65a' : PAINT[Math.floor(Math.random() * PAINT.length)], b: PAINT[Math.floor(Math.random() * PAINT.length)], life: kind === 'willow' ? 2.5 : 1.9 });
    const tilt = Math.random() * 1.2;
    for (let i = 0; i < EACH; i++) {
      let x; let y; let z; let v;
      if (kind === 'ring') { const a = (i / EACH) * Math.PI * 2; x = Math.cos(a); y = Math.sin(a) * Math.sin(tilt); z = Math.sin(a) * Math.cos(tilt); v = 8.6; } else { y = 1 - (2 * (i + 0.5)) / EACH; const r = Math.sqrt(1 - y * y); const a = i * 2.39996; x = Math.cos(a) * r; z = Math.sin(a) * r; v = kind === 'two' && i % 2 ? 4.4 : 7.8 + Math.random() * 1.4; }
      s.dirs.set([x * v, y * v, z * v], i * 3);
    }
  };
  return {
    show(on) { set.visible = lights.visible = on; if (!on) torch.visible = false; },
    /** calm: one burst that simply hangs there, for people who asked for less motion. */
    launch(calm) { if (!calm) { launch(); return; } if (shells[0].calm && shells[0].age !== Infinity) return; next = 0; launch(); shells[0].calm = true; shells[0].age = shells[0].rise + 0.7; },
    /** hand = where the torch is, or null. Returns how bright the sky is, 0 to 1. */
    step(dt, t, hand, still) {
      torch.visible = Boolean(hand); if (hand) { torch.position.set(...hand); torch.material.size = still ? 0.9 : 0.8 + Math.sin(t * 31) * 0.18; }
      if (lights.visible) lights.material.opacity = still ? 0.9 : 0.78 + Math.sin(t * 3) * 0.2;
      let bright = 0; let any = false;
      for (const [k, s] of shells.entries()) {
        const o = k * EACH * 3; if (s.age === Infinity) continue; if (!(still && s.calm)) s.age += dt; const u = s.age - s.rise;
        if (u > s.life) { s.age = Infinity; pos.fill(-99, o, o + EACH * 3); any = true; continue; }
        any = true; c.set(s.a); c2.set(s.b); if (u >= 0) bright = Math.max(bright, 1 - u * 2.2);
        const drag = u > 0 ? (1 - Math.exp(-1.7 * u)) / 1.7 : 0; const fall = (s.kind === 'willow' ? 2 : 1) * Math.max(0, u) ** 2; const fade = u > 0 ? Math.max(0, 1 - u / s.life) ** 1.3 : 1;
        for (let i = 0; i < EACH; i++) {
          const j = o + i * 3;
          if (u < 0) { // on the way up, with a short tail
            if (i >= TAIL) { pos[j + 1] = -99; continue; } const f = Math.max(0, Math.min(1, s.age / s.rise - i * 0.018)); const e = 1 - (1 - f) ** 1.8; for (let q = 0; q < 3; q++) pos[j + q] = s.from[q] + (s.top[q] - s.from[q]) * e; const m = 0.8 * (1 - i / TAIL); col[j] = m; col[j + 1] = m * 0.75; col[j + 2] = m * 0.35; continue;
          }
          pos[j] = s.top[0] + s.dirs[i * 3] * drag; pos[j + 1] = s.top[1] + s.dirs[i * 3 + 1] * drag - fall; pos[j + 2] = s.top[2] + s.dirs[i * 3 + 2] * drag;
          const p = s.kind === 'two' && i % 2 ? c2 : c; const m = fade * (u > s.life * 0.55 && !still ? 0.45 + 0.55 * Math.abs(Math.sin(t * 24 + i * 1.7)) : 1) + Math.max(0, 0.5 - u * 3); col[j] = p.r * m; col[j + 1] = p.g * m; col[j + 2] = p.b * m;
        }
      }
      sparks.visible = shells.some((s) => s.age !== Infinity); if (any) { geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; }
      return Math.max(0, bright);
    },
  };
}
