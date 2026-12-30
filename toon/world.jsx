// Mga lugar, sasakyan at effect para sa 2D na tauhan sa 3D na mundo. Metro ang sukat: 1.35 m ang tao, nasa z = 0 sila, at nakaharap sa +z ang camera.
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { lookToon } from './kit/look/look';
import { Banig, Basket, Dulang, Fence, Gasera, Grass, HutInterior, Palm, Papag, StiltHut, Clothesline } from './kit/kits/barrio/barrio';

const INK = '#241726';
const cache = new Map();
const once = (k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };
const col = (c) => once('c' + c, () => lookToon({ color: c, side: THREE.DoubleSide }));
const flat = (c) => once('f' + c, () => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, toneMapped: false }));
const ink = new THREE.LineBasicMaterial({ color: INK });
const canvas = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const painted = (k, w, h, draw, rep = [1, 1], o = {}) => once('p' + k + rep, () => { const map = canvas(w, h, draw); map.repeat.set(...rep); return lookToon({ map, side: THREE.DoubleSide, ...o }); });

const G = {
  box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 20), plane: new THREE.PlaneGeometry(1, 1), ball: new THREE.SphereGeometry(0.5, 20, 14),
  rock: new THREE.IcosahedronGeometry(0.5, 1), cone: new THREE.ConeGeometry(0.5, 1, 28, 1, true), tri: new THREE.ConeGeometry(0.5, 1, 5),
};
const edges = new THREE.EdgesGeometry(G.box);
const rims = new THREE.EdgesGeometry(G.cyl, 50);
const Box = ({ p, s, c, m, r = [0, 0, 0], line = true, shadow = true }) => (
  <group position={p} rotation={r} scale={s}>
    <mesh geometry={G.box} material={m || col(c)} castShadow={shadow} receiveShadow />
    {line && <lineSegments geometry={edges} material={ink} />}
  </group>);
const Cyl = ({ p, r, h, c, rot = [0, 0, 0], line = true }) => (
  <group position={p} rotation={rot} scale={[r * 2, h, r * 2]}>
    <mesh geometry={G.cyl} material={col(c)} castShadow receiveShadow />
    {line && <lineSegments geometry={rims} material={ink} />}
  </group>);
const Ball = ({ p, s, c, g = G.ball }) => <mesh geometry={g} material={col(c)} position={p} scale={s} castShadow />;
const Quad = ({ p, s, m, r = [0, 0, 0] }) => <mesh geometry={G.plane} material={m} position={p} rotation={r} scale={[s[0], s[1], 1]} receiveShadow />;
const Floor = ({ p, s, m }) => <Quad p={p} s={s} m={m} r={[-Math.PI / 2, 0, 0]} />;

const speckle = (base, dots, n, size) => (g, w, h) => {
  const rnd = rng(n + 3); g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { g.fillStyle = dots[i % dots.length]; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, size * (0.4 + rnd()), size * (0.2 + rnd() * 0.4), rnd() * 3, 0, 7); g.fill(); }
};
const ASPHALT = () => painted('asphalt', 256, 256, speckle('#565a70', ['#646980', '#4a4d62'], 260, 5), [20, 3]);
const CEMENT = () => painted('cement', 256, 256, speckle('#b7b3b4', ['#c6c2c2', '#a5a1a6'], 200, 7), [14, 1]);
const GRASS = () => painted('grass', 256, 256, speckle('#6aa83e', ['#7dbb48', '#5a9636', '#8cc252'], 420, 8), [24, 24]);
const EARTH = () => painted('earth', 256, 256, speckle('#c39a5f', ['#d1aa6e', '#b18a52'], 260, 9), [12, 6]);
const signFont = (px) => `900 ${px}px Montserrat, "Baloo 2", "Arial Black", system-ui, sans-serif`;
const board = (text, bg, fg = '#fff', w = 1024, h = 224) => painted(`sign${text}${bg}`, w, h, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.lineWidth = 12; g.strokeStyle = fg; g.strokeRect(16, 16, w - 32, h - 32);
  let px = h * 0.6; g.font = signFont(px); while (g.measureText(text).width > w - 90) g.font = signFont((px -= 4));
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 6);
});
const Sign = ({ p, s, text, bg, fg, r = [0, 0, 0] }) => (<group position={p} rotation={r}><Box p={[0, 0, 0]} s={[s[0] + 0.06, s[1] + 0.06, 0.08]} c={INK} /><Quad p={[0, 0, 0.046]} s={s} m={board(text, bg, fg)} /></group>);

/* ---------- langit ---------- */
const SKY = {
  day: { stops: ['#1f6fd6', '#5fb0f2', '#e6f4fb'], cloud: ['255,255,255', 0.95], hill: '#8fc3a8', far: '#a9cfe6' },
  sunset: { stops: ['#5d4a9c', '#e88aa0', '#ffd9a0'], cloud: ['255,205,190', 0.75], hill: '#a06a86', far: '#e6a083' },
  night: { stops: ['#0b1030', '#1d2754', '#3f4a80'], cloud: ['90,104,160', 0.4], hill: '#1f2c50', far: '#2a3764' },
  rain: { stops: ['#5f6878', '#8b94a3', '#c3cad2'], cloud: ['92,100,114', 0.75], hill: '#6f8a80', far: '#94a3a9' },
};
const skyMat = (kind) => once('sky' + kind, () => new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false, fog: false, depthWrite: false, map: canvas(2048, 1024, (g, w, h) => {
  const { stops, cloud } = SKY[kind]; const rnd = rng(77);
  const k = g.createLinearGradient(0, 0, 0, h * 0.52); k.addColorStop(0.1, stops[0]); k.addColorStop(0.68, stops[1]); k.addColorStop(1, stops[2]);
  g.fillStyle = k; g.fillRect(0, 0, w, h);
  if (kind === 'night') for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.7})`; g.beginPath(); g.arc(rnd() * w, rnd() * h * 0.47, 0.6 + rnd() * 1.4, 0, 7); g.fill(); }
  // Mga ulap na parang hagod ng brotsa: patong-patong na malalambot na ellipse, mas makapal sa gitna.
  for (let i = 0; i < 22; i++) {
    const x = rnd() * w; const y = h * (0.24 + rnd() * 0.22); const L = 60 + rnd() * 130; const tilt = (rnd() - 0.5) * 0.25;
    for (let j = 0; j < 60; j++) {
      const u = (rnd() + rnd() - 1); const rx = (1 - Math.abs(u) * 0.7) * (20 + rnd() * 34); const ry = rx * (0.3 + rnd() * 0.3); const cx = x + u * L; const cy = y + u * L * tilt - (1 - u * u) * rnd() * 20;
      for (const ox of [0, -w, w]) { if (cx + ox < -80 || cx + ox > w + 80) continue; g.save(); g.translate(cx + ox, cy); g.scale(1, ry / rx); const b = g.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx); b.addColorStop(0, `rgba(${cloud[0]},${cloud[1] * 0.26})`); b.addColorStop(1, `rgba(${cloud[0]},0)`); g.fillStyle = b; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore(); }
    }
  }
}) }));
const Sky = ({ kind }) => <mesh material={skyMat(kind)} position={[0, -1, 0]} rotation={[0, 0.6, 0]} scale={[180, 180, 180]} renderOrder={-10}><sphereGeometry args={[1, 40, 24]} /></mesh>;
const Hills = ({ kind, z = -70 }) => (<group>
  {[[-48, 30, 15], [-20, 38, 21], [14, 34, 17], [44, 42, 23]].map(([x, w, h]) => <mesh key={x} geometry={G.tri} material={flat(SKY[kind].far)} position={[x, h / 2 - 2, z - 14]} scale={[w * 1.5, h, 8]} />)}
  {[[-34, 40, 9], [2, 46, 11], [36, 40, 8]].map(([x, w, h]) => <mesh key={x} geometry={G.ball} material={flat(SKY[kind].hill)} position={[x, 0, z]} scale={[w, h * 2, 8]} />)}
</group>);

/* ---------- halaman at bahay ---------- */
const Tree = ({ p, k = 1 }) => (<group position={p} scale={k}>
  <Cyl p={[0, 0.8, 0]} r={0.12} h={1.6} c="#7a4a28" />
  {[[0, 2.2, 0, 1.7], [-0.6, 1.8, 0.1, 1.2], [0.65, 1.85, 0.1, 1.25], [0.1, 2.8, -0.1, 1.15]].map(([x, y, z, s], i) => <Ball key={i} g={G.rock} p={[x, y, z]} s={[s, s, s]} c={i % 2 ? '#3f8a3a' : '#4f9e40'} />)}
</group>);
const Tufts = ({ at, n = 26, w = 12, d = 2, seed = 5 }) => {
  const list = useMemo(() => { const r = rng(seed); return Array.from({ length: n }, () => [at[0] + (r() - 0.5) * w, at[2] + (r() - 0.5) * d, 0.16 + r() * 0.2, r() * 3]); });
  return <group>{list.map(([x, z, h, a], i) => <mesh key={i} geometry={G.tri} material={col(i % 3 ? '#5c9a38' : '#78b545')} position={[x, h / 2, z]} rotation={[0, a, 0.15]} scale={[0.09, h, 0.04]} />)}</group>;
};
const House = ({ p, w = 5, h = 2.5, wall = '#e8b06c', roof = '#c9362c', ry = 0, lit }) => (<group position={p} rotation={[0, ry, 0]}>
  <Box p={[0, h / 2, 0]} s={[w, h, 3]} c={wall} />
  <Box p={[0, h + 0.12, 0.35]} s={[w + 0.6, 0.16, 4.1]} c={roof} r={[0.09, 0, 0]} />
  <Box p={[-w * 0.24, 0.95, 1.52]} s={[0.85, 1.9, 0.06]} c="#7a3f22" />
  <Box p={[w * 0.2, 1.35, 1.52]} s={[1.5, 0.95, 0.06]} m={lit ? flat('#ffd27a') : col('#7ec3e6')} />
  <Box p={[w * 0.2, 1.35, 1.56]} s={[0.05, 0.95, 0.04]} c="#fff" /><Box p={[w * 0.2, 1.35, 1.56]} s={[1.5, 0.05, 0.04]} c="#fff" />
</group>);
const RoadStrip = ({ z = -2.7, w = 4.2 }) => (<group>
  <Floor p={[0, 0.005, z]} s={[160, w]} m={ASPHALT()} />
  <Floor p={[0, 0.012, z + w / 2 - 0.14]} s={[160, 0.07]} m={col('#f3f3ee')} /><Floor p={[0, 0.012, z - w / 2 + 0.14]} s={[160, 0.07]} m={col('#f3f3ee')} />
  {Array.from({ length: 15 }, (_, i) => <Floor key={i} p={[i * 2.6 - 18, 0.014, w > 5 ? z - 1.6 : z]} s={[1.3, 0.1]} m={col('#f2b51f')} />)}
</group>);
const Walk = ({ z = 0.35, d = 1.9 }) => <Box p={[0, -0.04, z]} s={[160, 0.14, d]} m={CEMENT()} shadow={false} />;
const Ground = ({ m }) => <Floor p={[0, -0.03, 0]} s={[260, 260]} m={m} />;
const Lamp = ({ p, on }) => (<group position={p}><Cyl p={[0, 2.1, 0]} r={0.05} h={4.2} c="#d6d9e2" /><Box p={[0.45, 4.2, 0]} s={[0.95, 0.07, 0.1]} c="#d6d9e2" /><Box p={[0.85, 4.14, 0]} s={[0.34, 0.07, 0.17]} m={flat(on ? '#fff1b8' : '#eef2f7')} /></group>);

/* ---------- mga lugar ---------- */
const Road = ({ sky }) => (<group>
  <Ground m={GRASS()} /><RoadStrip /><Walk /><RoadStrip z={5.4} w={8} />
  <Box p={[0, -0.02, -5.5]} s={[160, 0.12, 1.4]} m={CEMENT()} shadow={false} />
  <House p={[3.2, 0, -8.2]} w={6} wall="#eda765" lit={sky === 'night'} /><House p={[-5.8, 0, -8.6]} w={5} wall="#f0cf6b" roof="#2f7fb5" lit={sky === 'night'} /><House p={[11, 0, -8.6]} w={6} wall="#9ecfc0" roof="#7d4a9c" lit={sky === 'night'} />
  <Palm p={[-1.4, 0, -9.5]} h={5.6} lean={0.14} ry={0.6} /><Palm p={[7.4, 0, -11]} h={6.4} lean={0.2} ry={2.6} /><Tree p={[-10, 0, -8]} k={1.5} /><Tree p={[-2.6, 0, -12]} k={1.7} />
  <Cyl p={[-1.75, 1.35, -0.42]} r={0.045} h={2.7} c="#5a5f73" /><Sign p={[-1.75, 2.5, -0.4]} s={[1.15, 0.42]} text="KANTO" bg="#1c9a50" r={[0, 0.25, 0]} />
  <Lamp p={[4.4, 0, -0.4]} on={sky === 'night'} />
</group>);
const School = ({ sky }) => (<group>
  <Ground m={GRASS()} /><Floor p={[0, 0, -1]} s={[13, 7]} m={CEMENT()} />
  <Box p={[0, 1.5, -5.6]} s={[13, 3, 3]} c="#e9e0c4" /><Box p={[0, 0.35, -4.08]} s={[13.02, 0.7, 0.06]} c="#1f7a48" />
  <Box p={[0, 3.2, -5.1]} s={[13.8, 0.22, 4.6]} c="#1f8a4c" r={[0.12, 0, 0]} />
  <Box p={[0, 1.05, -4.06]} s={[1.2, 2.1, 0.08]} c="#1a6b3e" />
  {[-4.6, -2.3, 2.3, 4.6].map((x) => <group key={x}><Box p={[x, 1.65, -4.06]} s={[1.3, 0.95, 0.08]} m={sky === 'night' ? flat('#ffe08a') : col('#74bdea')} /><Box p={[x, 1.65, -4.0]} s={[0.05, 0.95, 0.04]} c="#fff" /><Box p={[x, 1.65, -4.0]} s={[1.3, 0.05, 0.04]} c="#fff" /></group>)}
  {[-1.75, 1.75].map((x) => <group key={x}><Box p={[x, 1.2, -2]} s={[0.32, 2.4, 0.32]} c="#d9cdb0" /><Box p={[x, 2.42, -2]} s={[0.46, 0.14, 0.46]} c="#d0392e" /></group>)}
  <Sign p={[0, 2.78, -1.95]} s={[4.1, 0.62]} text="PAARALAN" bg="#1f5fd0" />
  {[-1, 1].map((k) => <group key={k}><Box p={[k * 4.4, 0.45, -2]} s={[5, 0.9, 0.18]} c="#e9e0c4" /><Box p={[k * 4.4, 0.94, -2]} s={[5.05, 0.1, 0.28]} c="#d0392e" /></group>)}
  <Cyl p={[3.1, 2.4, -3.2]} r={0.035} h={4.8} c="#eef0f5" /><Palm p={[-4.6, 0, -3.3]} h={5.2} lean={0.12} ry={0.4} /><Palm p={[5.6, 0, -8.6]} h={6.4} lean={0.2} ry={2} /><Palm p={[-7, 0, -8.5]} h={6} lean={0.2} ry={1} />
</group>);
const Barrio = ({ sky, laundry = true }) => { const lit = sky === 'night' ? 0.9 : 0; return (<group>
  <Ground m={GRASS()} /><Floor p={[0, 0, 0.2]} s={[46, 5.4]} m={EARTH()} />
  <StiltHut p={[-3, 0, -5]} ry={0.3} lit={lit} /><StiltHut p={[3.4, 0, -6.4]} ry={-0.25} lit={lit * 0.8} /><StiltHut p={[8.5, 0, -4.5]} ry={-0.6} lit={lit} /><StiltHut p={[-9.5, 0, -6]} ry={0.6} lit={lit} />
  <Palm p={[0.4, 0, -8.2]} h={6.2} lean={0.2} ry={0.4} /><Palm p={[5.9, 0, -9]} h={5.6} lean={0.3} ry={2.4} /><Palm p={[-6.2, 0, -7.4]} h={6} lean={0.25} ry={1.2} /><Palm p={[-3.4, 0, -10]} h={7} lean={0.15} ry={3} />
  <Tree p={[1.6, 0, -11]} k={1.5} /><Tree p={[-7.5, 0, -11]} k={1.8} />
  <Fence a={[-5.4, 0, -2.6]} b={[-1.3, 0, -2.6]} n={14} /><Fence a={[1.3, 0, -2.6]} b={[5.4, 0, -2.6]} n={14} />
  {laundry && <Clothesline a={[-4.7, 1.5, -3.2]} b={[-1.2, 1.5, -3.2]} f={0} />}<Tufts at={[0, 0, -2.3]} />
</group>); };
const Volcano = ({ sky }) => (<group>
  <Barrio sky={sky} laundry={false} />
  <mesh geometry={once('kono', () => { // halos perpektong kono, papakurba pababa
    const pts = Array.from({ length: 15 }, (_, i) => { const u = i / 14; return new THREE.Vector2(1.7 + 25 * Math.pow(u, 1.75), 22 * (1 - u)); }); return new THREE.LatheGeometry(pts, 48); })}
    material={painted('kono', 512, 256, (g, w, h) => { const k = g.createLinearGradient(0, h, 0, 0); k.addColorStop(0, '#7d5a56'); k.addColorStop(0.22, '#7a6a72'); k.addColorStop(0.55, '#5f8a68'); k.addColorStop(1, '#5c9a4c'); g.fillStyle = k; g.fillRect(0, 0, w, h); const r = rng(8); g.strokeStyle = 'rgba(36,23,38,.3)'; for (let i = 0; i < 46; i++) { g.lineWidth = 1 + r() * 3; const x = r() * w; g.beginPath(); g.moveTo(x, h); g.lineTo(x + (r() - 0.5) * 16, h * (0.2 + r() * 0.5)); g.stroke(); } })} position={[0.5, -1, -46]} />
</group>);
const Smoke = ({ t, sky }) => (<group>
  <mesh geometry={G.ball} material={flat('#ff7a2a')} position={[0.5, 20.9, -46]} scale={[3.2, 0.7, 3.2]} />
  {Array.from({ length: 11 }, (_, i) => { const u = (t * 0.07 + i / 11) % 1; const s = 1.6 + u * 6; return <Ball key={i} g={G.rock} p={[0.5 + u * u * 9 + Math.sin(i * 2.4) * u * 2, 21 + u * 14, -46 + Math.cos(i) * u * 2]} s={[s * Math.min(1, (1 - u) * 5), s * 0.85 * Math.min(1, (1 - u) * 5), s]} c={sky === 'night' ? '#5a5870' : i % 2 ? '#d9d5da' : '#bfb9c2'} />; })}
</group>);
const Beach = () => (<group>
  <Ground m={painted('sand', 256, 256, speckle('#f2dba4', ['#f8e6b8', '#e4c98c'], 240, 7), [30, 30])} />
  <Floor p={[0, 0.02, -54]} s={[260, 100]} m={painted('sea', 256, 256, (g, w, h) => { g.fillStyle = '#2f9fd0'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 5; const r = rng(4); for (let i = 0; i < 12; i++) { const x = r() * w; const y = r() * h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 22, y - 9, x + 44, y); g.stroke(); } }, [40, 16])} />
  <Floor p={[0, 0.03, -4]} s={[260, 0.45]} m={col('#ffffff')} />
  <Palm p={[-2.7, 0, -2.4]} h={4.8} lean={0.24} ry={0.3} /><Palm p={[3.5, 0, -2.9]} h={5.6} lean={0.26} ry={2.7} /><Palm p={[6.5, 0, -1.5]} h={5} lean={0.2} ry={2.2} />
  <StiltHut p={[-7, 0, -2.2]} ry={0.5} />
</group>);
const Boat = ({ t }) => (<group position={[1.4, 0.16 + 0.05 * Math.sin(t * 1.8), -8]} rotation={[0.03 * Math.sin(t * 1.3), 0.35, 0.03 * Math.sin(t * 1.6)]}>
  <mesh geometry={G.ball} material={col('#f4f1ea')} scale={[5, 0.9, 0.9]} castShadow /><Box p={[0, 0.3, 0]} s={[3.6, 0.16, 0.78]} c="#d0392e" /><Box p={[0, 0.62, 0]} s={[1.5, 0.5, 0.66]} c="#2f7fd0" /><Box p={[0, 1.2, 0]} s={[1.9, 0.07, 1]} c="#f2b51f" />
  {[-0.7, 0.7].map((x) => <Cyl key={x} p={[x, 0.9, 0.3]} r={0.025} h={0.6} c="#7a4a28" />)}
  {[-1.4, 1.4].map((z) => <Cyl key={z} p={[0, 0.1, z]} r={0.05} h={4.2} c="#c9a45e" rot={[0, 0, Math.PI / 2]} />)}{[-1.1, 1.1].map((x) => <Cyl key={x} p={[x, 0.3, 0]} r={0.035} h={2.9} c="#c9a45e" rot={[Math.PI / 2, 0, 0]} />)}
</group>);
const stripes = (a, b) => painted(`st${a}${b}`, 256, 64, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 32, 0, 32, 64); } });
const Bunting = ({ y = 3.4, z = -1.4 }) => <group>{Array.from({ length: 19 }, (_, i) => { const u = i / 18; return <mesh key={i} geometry={G.tri} material={col(['#f2b51f', '#e2483a', '#3fae5a', '#d846a0', '#3a7fe0', '#f4f1ea'][i % 6])} position={[u * 9 - 4.5, y - Math.sin(u * Math.PI * 3) ** 2 * 0.28, z]} rotation={[Math.PI, 0, 0]} scale={[0.36, 0.38, 0.02]} />; })}</group>;
const Shop = ({ sky }) => (<group>
  <Ground m={GRASS()} /><Floor p={[0, 0, 0.6]} s={[40, 6]} m={EARTH()} />
  <Box p={[0, 1.4, -3.6]} s={[5.6, 2.8, 2.6]} m={painted('planks', 256, 256, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#d99a4a' : '#cf8d3f'; g.fillRect(i * 32, 0, 32, h); g.fillStyle = INK; g.fillRect(i * 32, 0, 1.5, h); } }, [2, 1])} />
  <Box p={[0, 1.5, -2.27]} s={[3, 1.2, 0.06]} m={sky === 'night' ? flat('#ffdf9a') : col('#4a2c1c')} />
  {[0, 1].map((r) => <group key={r}><Box p={[0, 1.02 + r * 0.55, -2.18]} s={[2.9, 0.05, 0.2]} c="#8a5a30" />{Array.from({ length: 11 }, (_, i) => <Box key={i} p={[i * 0.26 - 1.3, 1.17 + r * 0.55, -2.16]} s={[0.17, 0.25 - (i % 3) * 0.04, 0.12]} c={['#e2483a', '#f2b51f', '#3a7fe0', '#3fae5a', '#f4f1ea', '#d846a0'][(i * 5 + r) % 6]} />)}</group>)}
  <Box p={[0, 0.84, -2]} s={[3.3, 0.09, 0.6]} c="#a86a34" /><Box p={[0, 2.3, -1.85]} s={[4, 0.06, 1.1]} m={stripes('#e2483a', '#fff6e8')} r={[0.35, 0, 0]} />
  <Box p={[0, 2.88, -3.4]} s={[6.2, 0.14, 3.4]} c="#8f98a8" r={[0.06, 0, 0]} /><Sign p={[0, 3.25, -2]} s={[3.6, 0.55]} text="SARI-SARI STORE" bg="#e2483a" fg="#fff3c4" />
  <Bunting y={4.25} z={-1.7} /><Box p={[-2.15, 0.42, -1.1]} s={[1.2, 0.08, 0.36]} c="#a86a34" />{[-2.6, -1.7].map((x) => <Box key={x} p={[x, 0.2, -1.1]} s={[0.08, 0.4, 0.3]} c="#7a4a28" />)}
  <Tree p={[-4.6, 0, -5.6]} k={1.7} /><Tree p={[4.4, 0, -6]} k={1.9} /><Tree p={[0.5, 0, -8]} k={2.1} /><Palm p={[5.4, 0, -3.4]} h={5.4} lean={0.2} ry={2.4} /><Tufts at={[0, 0, -2]} w={14} d={1} />
</group>);
const Room = ({ wall, floor, w = 7.6, h = 3.4, ceil }) => (<group>
  <Floor p={[0, 0, 1]} s={[w, 9]} m={floor} /><Quad p={[0, h / 2, -2.8]} s={[w, h]} m={wall} /><Quad p={[-w / 2, h / 2, 1]} s={[9, h]} r={[0, Math.PI / 2, 0]} m={wall} /><Quad p={[w / 2, h / 2, 1]} s={[9, h]} r={[0, -Math.PI / 2, 0]} m={wall} />
  <Quad p={[0, h, 1]} s={[w, 9]} r={[Math.PI / 2, 0, 0]} m={col(ceil)} />
  <Box p={[0, 0.07, -2.77]} s={[w, 0.14, 0.05]} c="#5a4a55" /><Box p={[0, h - 0.04, -2.77]} s={[w, 0.08, 0.05]} c="#5a4a55" />
  {[-1, 1].map((k) => <Box key={k} p={[k * (w / 2 - 0.03), h / 2, -2.77]} s={[0.03, h, 0.03]} c={INK} />)}
</group>);
const HangLamp = ({ x = 0, y = 2.85, c = '#1f8a4c' }) => (<group position={[x, y, -0.9]}><Cyl p={[0, 0.4, 0]} r={0.012} h={0.8} c={INK} /><mesh geometry={G.cone} material={col(c)} scale={[0.7, 0.22, 0.7]} /><mesh geometry={G.ball} material={flat('#fff0b0')} position={[0, -0.1, 0]} scale={0.2} /></group>);
const Garage = () => (<group>
  <Room wall={painted('blocks', 512, 256, (g, w, h) => { const r = rng(6); for (let y = 0; y < 5; y++) for (let x = -1; x < 5; x++) { g.fillStyle = ['#a3a0bc', '#9996b3', '#aeabc6'][Math.floor(r() * 3)]; const X = x * 128 + (y % 2) * 64; g.fillRect(X, y * 51.2, 128, 51.2); g.lineWidth = 4; g.strokeStyle = '#6f6b8c'; g.strokeRect(X, y * 51.2, 128, 51.2); } }, [2, 2])} floor={CEMENT()} ceil="#b98548" />
  <Box p={[-1.3, 1.95, -2.7]} s={[2.5, 1.25, 0.08]} c="#d29a55" />
  {Array.from({ length: 9 }, (_, i) => <Box key={i} p={[-2.35 + i * 0.26, 2.12 - (i % 3) * 0.05, -2.62]} s={[0.06, 0.46 - (i % 3) * 0.1, 0.04]} c={['#e2483a', '#f2b51f', '#e6e9f0'][i % 3]} />)}
  {[0, 1, 2, 3].map((i) => <mesh key={i} material={col('#e6e9f0')} position={[-2.1 + i * 0.5, 1.6, -2.62]}><torusGeometry args={[0.09, 0.025, 8, 18]} /></mesh>)}
  <Box p={[2.1, 0.55, -2.35]} s={[1.05, 1.1, 0.6]} c="#d8392e" />{[0.2, 0.48, 0.76, 0.98].map((y) => <Box key={y} p={[2.1, y, -2.03]} s={[0.94, 0.04, 0.05]} c="#fff0e8" />)}
  <Sign p={[1.55, 2.55, -2.7]} s={[1.9, 0.42]} text="TALYER" bg="#1f5fd0" />
  {[0, 1, 2].map((i) => <mesh key={i} material={col('#33303f')} position={[-3.1, 0.13 + i * 0.24, -2.2]} rotation={[Math.PI / 2, 0, 0]} castShadow><torusGeometry args={[0.3, 0.12, 10, 24]} /></mesh>)}
  <HangLamp />
</group>);
const Home = ({ sky }) => (<group>
  <Room wall={painted('paper', 256, 256, (g, w, h) => { g.fillStyle = '#f3d9a8'; g.fillRect(0, 0, w, h); g.fillStyle = '#eccd95'; for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 28, h); }, [3, 1])} floor={painted('wood', 256, 256, (g, w, h) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#b8733a' : '#ad6a34'; g.fillRect(0, i * 43, w, 43); g.fillStyle = 'rgba(36,23,38,.5)'; g.fillRect(0, i * 43, w, 2); } }, [3, 4])} ceil="#e8d3b0" />
  <Box p={[-1.75, 1.85, -2.74]} s={[1.6, 1.2, 0.06]} m={flat({ day: '#8fd0f5', sunset: '#f5a98a', night: '#26346a', rain: '#a2adb8' }[sky])} /><Box p={[-1.75, 1.85, -2.7]} s={[0.05, 1.2, 0.04]} c="#fff" /><Box p={[-1.75, 1.85, -2.7]} s={[1.6, 0.05, 0.04]} c="#fff" />
  {[-1, 1].map((k) => <Box key={k} p={[-1.75 + k * 0.98, 1.8, -2.64]} s={[0.36, 1.6, 0.08]} c="#d8574a" />)}
  <Box p={[0.9, 0.36, -2.1]} s={[2.5, 0.5, 0.9]} c="#3a8f94" /><Box p={[0.9, 0.85, -2.46]} s={[2.5, 0.75, 0.22]} c="#46a3a8" />{[-1, 1].map((k) => <Box key={k} p={[0.9 + k * 1.3, 0.55, -2.1]} s={[0.24, 0.62, 0.95]} c="#2f7c81" />)}{[-0.6, 0.65].map((x) => <Box key={x} p={[0.9 + x, 0.75, -2.15]} s={[0.46, 0.4, 0.16]} c="#f2b51f" r={[-0.25, 0, 0.1]} />)}
  <Box p={[1.1, 2.15, -2.74]} s={[0.95, 0.72, 0.06]} c="#8a5a30" /><Quad p={[1.1, 2.15, -2.7]} s={[0.8, 0.57]} m={painted('litrato', 160, 114, (g) => { g.fillStyle = '#8fd0f5'; g.fillRect(0, 0, 160, 114); g.fillStyle = '#6ab04c'; g.fillRect(0, 78, 160, 36); g.fillStyle = '#7a8a9a'; g.beginPath(); g.moveTo(40, 80); g.lineTo(82, 22); g.lineTo(126, 80); g.fill(); g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(132, 26, 11, 0, 7); g.fill(); })} />
  <Floor p={[0.1, 0.01, 0.1]} s={[4, 1.9]} m={col('#c95a4a')} /><Floor p={[0.1, 0.015, 0.1]} s={[3.7, 1.6]} m={col('#f0c9a0')} />
  <Cyl p={[-3, 0.3, -2.2]} r={0.24} h={0.6} c="#d9763a" />{[0, 1, 2, 3, 4].map((i) => <mesh key={i} geometry={G.tri} material={col('#3f9a4a')} position={[-3 + Math.sin(i * 1.3) * 0.18, 1, -2.2 + Math.cos(i * 1.3) * 0.1]} rotation={[0, i, Math.sin(i * 1.3) * -0.4]} scale={[0.2, 0.95, 0.06]} />)}
  <HangLamp y={2.9} c="#e2483a" />
</group>);
const Hut = () => (<group>
  <HutInterior win="#8fd0f5" door="#e8d8b0" moon={0} night={0} /><Banig p={[0.1, 0, 0.1]} w={2.6} d={1.5} /><Papag p={[1.6, 0, -1.6]} w={1.3} d={0.7} /><Dulang p={[-1.5, 0, -1.55]} /><Basket p={[0.65, 0, -1.75]} r={0.26} h={0.3} laundry />
</group>);
const Highway = ({ sky }) => (<group>
  <Ground m={GRASS()} /><Floor p={[0, 0.004, -40]} s={[11, 110]} m={painted('asphalt2', 256, 256, speckle('#565a70', ['#646980', '#4a4d62'], 260, 5), [3, 30])} />
  {[-1.85, 1.85].map((x) => Array.from({ length: 14 }, (_, i) => <Floor key={x + '' + i} p={[x, 0.014, 4 - i * 4.4]} s={[0.13, 2.1]} m={col('#f3f3ee')} />))}{[-5.1, 5.1].map((x) => <Floor key={x} p={[x, 0.014, -40]} s={[0.13, 110]} m={col('#f2b51f')} />)}
  {[-5.6, 5.6].map((x) => <group key={x}><Box p={[x, 0.36, -40]} s={[0.24, 0.72, 110]} c="#e3e5ec" />{Array.from({ length: 9 }, (_, i) => <Box key={i} p={[x * 0.978, 0.5, 2 - i * 5]} s={[0.02, 0.16, 0.6]} c={i % 2 ? '#f2b51f' : '#33303f'} />)}</group>)}
  {[-1, 1].map((k) => [-4, -16, -28, -40].map((z) => <group key={k + '' + z} position={[k * 6, 0, z]} rotation={[0, k > 0 ? Math.PI : 0, 0]}><Lamp p={[0, 0, 0]} on={sky === 'night'} /></group>))}
  {[-5.7, 5.7].map((x) => <Cyl key={x} p={[x, 2.1, -9]} r={0.09} h={4.2} c="#c9cede" />)}<Box p={[0, 4.1, -9]} s={[11.6, 0.12, 0.12]} c="#c9cede" /><Sign p={[0.2, 3.85, -8.85]} s={[3.8, 1]} text="MAYNILA ↑" bg="#1c9a50" />
  {Array.from({ length: 15 }, (_, i) => { const h = 4 + ((i * 37) % 9); return <Box key={i} p={[(i - 7) * 4.6, h / 2, -62 - (i % 3) * 4]} s={[3.4, h, 3]} m={painted('gusali' + (sky === 'night'), 128, 256, (g) => { const r = rng(12); g.fillStyle = sky === 'night' ? '#222a50' : '#93a7c9'; g.fillRect(0, 0, 128, 256); for (let y = 8; y < 250; y += 20) for (let x = 8; x < 120; x += 20) { g.fillStyle = sky === 'night' ? (r() > 0.45 ? '#ffd98a' : '#2f3968') : '#c9dcf0'; g.fillRect(x, y, 11, 12); } })} shadow={false} />; })}
  {[-9, -14, -22].map((z, i) => <group key={z}><Tree p={[-8.4 - i, 0, z]} k={1.4} /><Tree p={[8.6 + i, 0, z - 3]} k={1.5} /></group>)}
</group>);
const Space = () => (<group>
  <Ground m={painted('moon', 512, 512, (g, w, h) => { speckle('#a9a7b8', ['#b8b6c6', '#9492a6'], 300, 10)(g, w, h); const r = rng(21); for (let i = 0; i < 16; i++) { const x = r() * w; const y = r() * h; const s = 9 + r() * 26; g.fillStyle = '#8886a0'; g.beginPath(); g.ellipse(x, y, s, s * 0.8, 0, 0, 7); g.fill(); g.strokeStyle = '#c4c2d2'; g.lineWidth = 3; g.stroke(); } }, [16, 16])} />
  <mesh geometry={G.ball} material={painted('mundo', 512, 256, (g, w, h) => { g.fillStyle = '#2f86dc'; g.fillRect(0, 0, w, h); const r = rng(31); g.fillStyle = '#58b05a'; for (let i = 0; i < 15; i++) { g.beginPath(); g.ellipse(r() * w, h * (0.2 + r() * 0.6), 18 + r() * 44, 12 + r() * 24, r() * 3, 0, 7); g.fill(); } g.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 16; i++) { g.beginPath(); g.ellipse(r() * w, r() * h, 16 + r() * 38, 5 + r() * 5, 0, 0, 7); g.fill(); } })} position={[-5, 14, -40]} rotation={[0.3, 1, 0]} scale={11} />
  {[[-3, -4, 1], [3.6, -5.5, 1.5], [-6, -8, 2.2], [1.2, -11, 1.2]].map(([x, z, s], i) => <Ball key={i} g={G.rock} p={[x, s * 0.15, z]} s={[s, s * 0.7, s]} c="#8f8da4" />)}
  <group position={[2.6, 0, -4.4]} scale={0.95}><Cyl p={[0, 1.9, 0]} r={0.55} h={2.4} c="#f4f1ea" /><mesh geometry={G.cone} material={col('#e2483a')} position={[0, 3.6, 0]} scale={[1.12, 1, 1.12]} /><mesh geometry={G.ball} material={col('#74bdea')} position={[0, 2.3, 0.5]} scale={[0.5, 0.5, 0.18]} />{[0, 1, 2].map((i) => <group key={i} rotation={[0, i * 2.1 + 0.4, 0]}><Box p={[0.68, 0.7, 0]} s={[0.36, 1.3, 0.09]} c="#e2483a" r={[0, 0, 0.25]} /></group>)}</group>
</group>);
const PLACE = { road: Road, school: School, barrio: Barrio, shop: Shop, garage: Garage, highway: Highway, home: Home, hut: Hut, volcano: Volcano, beach: Beach, space: Space };
export const INSIDE = ['garage', 'home', 'hut'];

/* ---------- mga sasakyan (nakaharap sa +x) ---------- */
const Wheel = ({ x, z, r = 0.4, spin }) => (<group position={[x, r, z]} rotation={[Math.PI / 2, 0, 0]}><Cyl p={[0, 0, 0]} r={r} h={0.26} c="#2b2836" /><Cyl p={[0, 0, 0]} r={r * 0.62} h={0.28} c="#e6e9f0" /><group rotation={[0, spin, 0]}>{[0, 1, 2].map((i) => <Box key={i} p={[0, 0, 0]} s={[r * 1.1, 0.3, 0.07]} c="#8f95a6" r={[0, i * 1.05, 0]} line={false} />)}</group></group>);
const JEEP_SIDE = () => painted('jeep', 1024, 420, (g, w, h) => {
  g.fillStyle = '#6a5fd0'; g.fillRect(0, 0, w, h); g.fillStyle = '#e2322c'; g.fillRect(0, h * 0.52, w, h * 0.48); g.fillStyle = '#ffd23a'; g.fillRect(0, h * 0.5, w, 16); g.fillRect(0, h * 0.95, w, 16);
  for (let i = 0; i < 5; i++) { g.fillStyle = '#2a2440'; g.fillRect(34 + i * 196, 40, 150, 146); g.fillStyle = '#7fc4ee'; g.fillRect(44 + i * 196, 50, 130, 60); g.lineWidth = 9; g.strokeStyle = '#f4f1ea'; g.strokeRect(34 + i * 196, 40, 150, 146); }
  g.save(); g.translate(180, h * 0.74); g.fillStyle = '#ffd23a'; for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(-12, 0); g.lineTo(0, -74); g.lineTo(12, 0); g.fill(); } g.beginPath(); g.arc(0, 0, 36, 0, 7); g.fill(); g.restore();
  g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 14; g.font = signFont(92); g.strokeText('PILIPINAS', 300, h * 0.82); g.fillText('PILIPINAS', 300, h * 0.82);
});
const Jeepney = ({ spin }) => (<group>
  <Box p={[-0.75, 1.32, 0]} s={[3.7, 1.52, 1.7]} c="#5f55c4" />{[-1, 1].map((k) => <Quad key={k} p={[-0.75, 1.32, k * 0.862]} s={[3.68, 1.5]} m={JEEP_SIDE()} r={[0, k > 0 ? 0 : Math.PI, 0]} />)}
  <Box p={[-0.65, 2.16, 0]} s={[4.1, 0.16, 1.86]} c="#2a8fe0" /><Box p={[1.75, 0.98, 0]} s={[1.4, 0.74, 1.3]} c="#dfe3ec" /><Box p={[2.47, 0.95, 0]} s={[0.08, 0.7, 1.1]} c="#8f95a6" />{[-0.36, -0.18, 0, 0.18, 0.36].map((z) => <Box key={z} p={[2.52, 0.95, z]} s={[0.04, 0.56, 0.06]} c="#f4f6fa" />)}
  <Box p={[1.13, 1.68, 0]} s={[0.07, 0.66, 1.5]} c="#a9dcf5" /><Box p={[1.2, 2.3, 0]} s={[0.12, 0.3, 1.5]} c="#ffd23a" /><Quad p={[1.27, 2.3, 0]} s={[1.46, 0.27]} m={board('BIYAHE', '#d8392e', '#ffe27a')} r={[0, Math.PI / 2, 0]} />
  {[-0.55, 0.55].map((z) => <mesh key={z} geometry={G.ball} material={flat('#fff3c0')} position={[2.5, 1.2, z]} scale={0.24} />)}<Box p={[2.6, 0.5, 0]} s={[0.12, 0.16, 1.7]} c="#f4f6fa" />
  {[-0.78, 0.78].map((z) => <Box key={z} p={[1.6, 0.92, z]} s={[1.05, 0.09, 0.3]} c="#e2322c" />)}{[-1.85, 1.6].map((x) => [-0.8, 0.8].map((z) => <Wheel key={x + '' + z} x={x} z={z} spin={spin} />))}
</group>);
/** Handa nang GLB: {root, wheels: [{node, r}], length, width, mixer}. Pinupuno ng loadModel sa index.jsx. */
export const LOADED = new Map();
const Model = ({ m, dist, t }) => {
  for (const { node, r, base } of m.wheels) node.rotation.z = base - dist / r;
  m.mixer?.setTime(t);
  return <primitive object={m.root} />;
};
/** Ang sasakyan ay dumarating sa unang segundo at humihinto sa likod ng mga tauhan; ang ibang model ay nakatayo lang. */
const Ride = ({ kind, set, t }) => {
  const m = LOADED.get(kind); if (!m && kind !== 'jeepney') return null;
  const length = m?.length ?? 4.4; const depth = m?.width ?? 1.8; const small = length < 2.8; const moves = !m || m.wheels.length > 0;
  const u = 1 - Math.min(1, t / 1.3); const away = INSIDE.includes(set) || !moves ? 0 : u * u * u * 9; const back = -0.75 - depth / 2;
  const spot = !moves ? [0.95, 0, back, 0] : set === 'highway' ? [1.1, 0, -2.2 - length / 2 - away * 1.6, -1.25] : INSIDE.includes(set) ? [1.05, 0, Math.max(-1.7, back - 0.2), 0.4]
    : [(small ? 0.95 : 0.5) - away, 0, set === 'road' ? Math.min(-2.2, back - 0.4) : back - (small ? 0.1 : 0.35), small ? -0.2 : length > 5 ? -0.12 : -0.28];
  return <group position={[spot[0], away > 0.01 ? 0.012 * Math.sin(t * 34) : 0, spot[2]]} rotation={[0, spot[3], 0]}>{m ? <Model m={m} dist={-away} t={t} /> : <Jeepney spin={away * 2.4} />}</group>;
};

/* ---------- effect ---------- */
const Rain = ({ t }) => { const g = useMemo(() => { const r = rng(9); const a = []; for (let i = 0; i < 420; i++) { const x = r() * 16 - 8; const y = r() * 8; const z = r() * 11 - 7; a.push(x, y, z, x - 0.05, y + 0.42, z); } return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); });
  const y = -((t * 11) % 8); return <group>{[y, y + 8].map((q, i) => <lineSegments key={i} geometry={g} material={once('ulan', () => new THREE.LineBasicMaterial({ color: '#e6eef8', transparent: true, opacity: 0.55 }))} position={[0, q, 0]} />)}</group>; };
const glyph = (k, draw) => once('glyph' + k, () => new THREE.MeshBasicMaterial({ map: canvas(128, 128, (g) => { g.translate(64, 64); g.lineWidth = 9; g.strokeStyle = INK; draw(g); g.stroke(); g.fill(); }), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, toneMapped: false }));
const GLYPHS = {
  sparkles: () => glyph('s', (g) => { g.fillStyle = '#fffbe8'; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 13 : 54; g.lineTo(Math.sin(i * Math.PI / 4) * r, -Math.cos(i * Math.PI / 4) * r); } g.closePath(); }),
  hearts: () => glyph('h', (g) => { g.fillStyle = '#f0344f'; g.beginPath(); g.moveTo(0, 46); g.bezierCurveTo(-78, -8, -38, -66, 0, -26); g.bezierCurveTo(38, -66, 78, -8, 0, 46); }),
  questions: () => glyph('q', (g) => { g.font = signFont(112); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffd23a'; g.lineWidth = 18; g.strokeText('?', 0, 6); g.fillText('?', 0, 6); g.beginPath(); }),
};
const Effect = ({ kind, t, yaw, head }) => {
  if (kind === 'confetti') return <group>{Array.from({ length: 54 }, (_, i) => { const r = rng(i * 91 + 7); r(); const x = r() * 4.6 - 2.3; const s = 0.7 + r() * 0.6; const z = r() * 2.2 - 0.9; const y = 3.6 - ((t * s + r() * 3.6) % 3.6); return <mesh key={i} geometry={G.plane} material={flat(['#f2b51f', '#e2483a', '#3fae5a', '#d846a0', '#3a7fe0', '#ffffff'][i % 6])} position={[x + Math.sin(t * 2 + i) * 0.1, y, z]} rotation={[t * 3 + i, t * 2 + i, i]} scale={[0.09, 0.055, 1]} />; })}</group>;
  const n = kind === 'questions' ? 3 : 7;
  return <group>{Array.from({ length: n }, (_, i) => {
    const u = (t * 0.45 + i / n) % 1; let p; let s;
    if (kind === 'questions') { p = [head[0] + (i - 1) * 0.36, head[1] + 0.52 + (i === 1 ? 0.12 : 0) + 0.03 * Math.sin(t * 4 + i), head[2]]; s = 0.32 * Math.min(1, Math.max(0, t * 4 - i * 0.8)); }
    else if (kind === 'hearts') { p = [head[0] + Math.sin(i * 2.4) * 0.75 + Math.sin(t * 3 + i) * 0.04, head[1] - 0.1 + u * 1.1, head[2] + 0.05]; s = 0.26 * Math.sin(u * Math.PI); }
    else { p = [head[0] + Math.sin(i * 2.1) * 0.85, head[1] + 0.1 + Math.cos(i * 1.7) * 0.6, head[2] + 0.05]; s = 0.3 * Math.max(0, Math.sin(t * 3.2 + i * 1.9)); }
    return <mesh key={i} geometry={G.plane} material={GLYPHS[kind]()} position={p} rotation={[0, yaw, 0]} scale={[s + 0.001, s + 0.001, 1]} />;
  })}</group>;
};
const photos = new WeakMap();
/** Larawang nakuha ni Bruno, parang polaroid sa likod ng mga tauhan. */
const Polaroid = ({ picture, t, yaw }) => {
  let m = photos.get(picture);
  if (!m) { const map = new THREE.Texture(picture); map.colorSpace = THREE.SRGBColorSpace; map.minFilter = THREE.LinearFilter; map.generateMipmaps = false; const w = picture.videoWidth || picture.naturalWidth; const h = picture.videoHeight || picture.naturalHeight; const k = 1.2 * h / w; map.repeat.set(Math.min(1, k), Math.min(1, 1 / k)); map.offset.set((1 - map.repeat.x) / 2, (1 - map.repeat.y) / 2); map.needsUpdate = true; m = new THREE.MeshBasicMaterial({ map, toneMapped: false }); photos.set(picture, m); }
  if (picture.tagName === 'VIDEO') m.map.needsUpdate = true;
  const u = Math.min(1, Math.max(0, (t - 0.25) * 3)); const k = u < 1 ? 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2 : 1;
  return <group position={[0, 2.13, -0.75]} rotation={[0, yaw, -0.05]} scale={Math.max(0.001, k)}><Box p={[0, 0, 0]} s={[1.72, 1.52, 0.04]} m={flat('#fffdf6')} /><Quad p={[0, 0.07, 0.03]} s={[1.56, 1.3]} m={m} /></group>;
};

const still = new Map(); // hindi gumagalaw na bahagi: iisang element para laktawan ng renderer
export function World({ shot, t, yaw, head, picture }) {
  const { set, sky } = shot; const k = set === 'space' ? 'night' : sky;
  if (!still.has(set + k)) { const Place = PLACE[set]; still.set(set + k, <group><Sky kind={k} />{!['space', 'highway', 'volcano', 'beach'].includes(set) && <Hills kind={k} />}<Place sky={k} /></group>); }
  return (<group>
    <group key={set + k}>{still.get(set + k)}</group>
    {set === 'volcano' && <Smoke t={t} sky={k} />}{set === 'beach' && <Boat t={t} />}{set === 'hut' && <Gasera p={[-1.5, 0.36, -1.5]} k={0.7} f={t * 30} cam={{ x: head[0], y: 1, z: 6 }} />}
    {shot.vehicle !== 'none' && <Ride key={'ride-' + shot.vehicle} kind={shot.vehicle} set={set} t={t} />}
    {sky === 'rain' && !INSIDE.includes(set) && set !== 'space' && <Rain t={t} />}{shot.effect !== 'none' && <Effect key={shot.effect} kind={shot.effect} t={t} yaw={yaw} head={head} />}
    {picture && <Polaroid picture={picture} t={t} yaw={yaw} />}
  </group>);
}
