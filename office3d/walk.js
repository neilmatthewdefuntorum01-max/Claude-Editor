// Where a visitor can stand. Read from the finished model itself, so walls, desks, stairs and new furniture always count.
import * as THREE from 'three';

const CELL = 0.1; const STEP = 3; const HEAD = [4, 13]; const BODY = 0.27; // slices are 10 cm: step up to 30 cm, and keep 0.4 to 1.3 m free
/** 32 height slices for every 10 cm square of the island. */
export function footprint(parts, floor, [w, d], top = 0, left = 0, edge = 1.5) {
  const nx = Math.ceil((w + edge * 2) / CELL); const nz = Math.ceil((d + edge * 2) / CELL); const map = new Uint32Array(nx * nz);
  const [a, b, c, u, v] = Array.from({ length: 5 }, () => new THREE.Vector3());
  for (const { mesh, matrix } of parts) {
    const at = mesh.geometry.attributes.position; const { index } = mesh.geometry; const n = index ? index.count : at.count; const i3 = (i) => (index ? index.getX(i) : i);
    for (let i = 0; i < n; i += 3) {
      [a, b, c].forEach((p, k) => p.fromBufferAttribute(at, i3(i + k)).applyMatrix4(matrix));
      if (Math.min(a.y, b.y, c.y) > floor + 3.1 || Math.max(a.y, b.y, c.y) < floor - 0.12) continue;
      u.subVectors(b, a); v.subVectors(c, a); const m = Math.max(1, Math.ceil(Math.max(u.length(), v.length(), b.distanceTo(c)) / 0.07));
      for (let j = 0; j <= m; j++) for (let k = 0; k <= m - j; k++) {
        const x = Math.floor((a.x + (u.x * j + v.x * k) / m + edge - left) / CELL); const z = Math.floor((a.z + (u.z * j + v.z * k) / m + edge - top) / CELL); const s = Math.floor((a.y + (u.y * j + v.y * k) / m - floor + 0.05) / CELL);
        if (x >= 0 && z >= 0 && x < nx && z < nz && s >= -1 && s < 32) map[z * nx + x] |= (1 << Math.max(0, s)) >>> 0;
      }
    }
  }
  const cell = (x, z) => { const i = Math.floor((x + edge - left) / CELL); const j = Math.floor((z + edge - top) / CELL); return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : map[j * nx + i]; };
  const clash = (bits, g, from = HEAD[0]) => { for (let s = g + from; s <= g + HEAD[1] && s < 32; s++) if (bits & (1 << s)) return true; return false; };
  /** The floor height at a point for someone standing at height h, or null when they can't stand there. Nothing above the roof deck (1.2 m) is a floor. */
  const stand = (x, z, h) => {
    const from = Math.round(h / CELL); const bits = cell(x, z); let g = -1;
    for (let s = Math.min(31, from + STEP); s >= Math.max(0, from - STEP - 1); s--) if (bits & (1 << s)) { g = s; break; }
    if (g < 0 || g > 13 || clash(bits, g)) return null;
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; if (clash(cell(x + Math.sin(t) * BODY, z + Math.cos(t) * BODY), g, 7)) return null; } // the next stair is not a wall
    return g * CELL;
  };
  return { stand, solid: (x, z, y) => Boolean(cell(x, z) & (1 << Math.max(0, Math.min(31, Math.floor(y / CELL))))) };
}
