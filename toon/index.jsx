// Three.js na makina ni Bruno: isang shot + oras -> isang frame. Walang tinatandaang galaw, kaya pareho ang preview, export at Blender.
import React from 'react';
import * as THREE from 'three';
import { render } from './react.js';
import './cast.js';
import { LOOKS, SK } from './kit/chars/charparts';
import { Character, seq, setCharTint } from './kit/chars/rig';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { INSIDE, LOADED, World } from './world.jsx';
import LIGHT_MAP from './light.jpg';
import { makeInk } from './ink.js';

const FOV = 38;
const LIGHT = {
  day: { amb: ['#ffffff', 0.45], hemi: ['#bcd6ff', '#cfae84', 1.2], sun: ['#fff1da', 3.2, 4, 9, 8], tint: '#ffffff' },
  sunset: { amb: ['#ffdcd0', 0.45], hemi: ['#b99ae0', '#c98a6a', 1.15], sun: ['#ffc07a', 2.9, -7, 5.5, 6], tint: '#fff0e2' },
  night: { amb: ['#8c9be0', 0.75], hemi: ['#7384cc', '#3f3a60', 1.3], sun: ['#c3d0ff', 1.3, -4, 9, 7], tint: '#d3daf6' },
  rain: { amb: ['#dfe6f0', 0.6], hemi: ['#b4c0d0', '#8f938f', 1.35], sun: ['#e6edf8', 1.3, 2, 10, 6], tint: '#e8edf5' },
  inside: { amb: ['#fff0da', 0.7], hemi: ['#ffe6c0', '#b08a70', 1.2], sun: ['#ffe2b0', 2.1, 2, 6, 8], tint: '#fff8ec' },
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** Mabagal ang simula, pinakamabilis sa ~40%, mahaba ang pagtigil. */
const ease = (u) => { const v = clamp(u) ** 0.8; return v * v * (3 - 2 * v); };
const SPOTS = { 1: [[0, 0]], 2: [[-0.5, 0], [0.5, 0.05]], 3: [[-0.72, 0.12], [0.72, 0.12], [0, -0.42]] };
const headOf = (c, [x, z]) => { const k = (LOOKS[c.who].scale ?? 1); return [x, (SK.T + SK.S + SK.FH + SK.NECK + SK.HC) * k, z]; };

/** Mga hintuan ng camera sa isang shot: [tinitingnan, taas ng view, lapad ng view, ikot]. */
function stops(shot, heads, seconds) {
  const wideX = heads.length > 1 ? 2.1 : 1.75;
  const wide = (az) => (shot.board ? { at: [0, 1.38, -0.2], h: 3.1, w: 2.2, az } : shot.vehicle !== 'none' ? { at: [0.1, 1.05, -0.6], h: 3.7, w: (LOADED.get(shot.vehicle)?.length ?? 4.4) < 2.8 ? 2.5 : 3.5, az } : { at: [0, 0.92, 0], h: 2.7, w: wideX, az });
  const on = (i, size, az) => { const [x, y, z] = heads[i % heads.length]; return size === 'close' ? { at: [x, y - 0.13, z], h: 1.36, w: 0.8, az } : { at: [x, y - 0.24, z], h: 1.95, w: 1.05, az }; };
  const two = heads.length > 1;
  const list = {
    push: [wide(0.1), on(0, 'close', -0.06), two ? on(1, 'mid', 0.12) : wide(-0.12)], pull: [on(0, 'close', 0.12), wide(-0.1), on(two ? 1 : 0, 'close', 0.05)],
    arc: [wide(-0.36), two ? wide(0.3) : on(0, 'mid', 0.32), on(0, 'close', 0.06)], travel: [on(0, 'mid', -0.12), two ? on(1, 'close', 0.12) : on(0, 'close', 0.1), wide(0)],
  }[shot.camera];
  if (shot.board) list.sort((a, b) => b.h - a.h); // makita muna ang larawan
  return list.slice(0, clamp(Math.round(seconds / 1.7), 2, 3));
}
export function cameraAt(shot, heads, t, seconds, aspect) {
  const list = stops(shot, heads, seconds); const each = seconds / list.length; const i = Math.min(list.length - 1, Math.floor(t / each));
  const u = i ? ease((t - i * each) / Math.min(0.95, each * 0.7)) : 1; const a = list[Math.max(0, i - 1)]; const b = list[i];
  const mix = (p, q) => p + (q - p) * u; const half = Math.tan((FOV * Math.PI) / 360);
  const dist = (s) => Math.max(s.h, s.w / aspect) / (2 * half);
  const d = mix(dist(a), dist(b)) * (1 - 0.022 * (t - i * each)); const az = mix(a.az, b.az) + 0.012 * t; // laging may bahagyang galaw
  const at = b.at.map((v, n) => mix(a.at[n], v)); at[1] += d * half * 2 * -0.015;
  const max = INSIDE.includes(shot.set) ? 5.3 : 40; const D = Math.min(d, max);
  return { at, az, pos: [at[0] + Math.sin(az) * D, Math.max(0.35, at[1] + D * 0.035), at[2] + Math.cos(az) * D] };
}
const people = (shot, t, speaker) => {
  const n = shot.cast.length; const f = Math.round(t * 30);
  return shot.cast.map((c, i) => {
    const [x, z] = SPOTS[n][i]; const other = SPOTS[n][i ? 0 : 1];
    // Ang nagsasalita ay nagpapalit-palit ng kilos; ang iba ay tuloy-tuloy sa sarili nilang kilos.
    const acts = c.act === 'talk' ? [[0, 'talk', c.mood], [75, 'present', c.mood], [135, 'talk', c.mood]] : [[0, 'idle', c.mood], [5 + i * 5, c.act, c.mood]];
    return { who: c.who, p: [x, 0, z], ...seq(f, acts), talk: speaker !== undefined ? c.who === speaker : c.act === 'talk' || (i === 0 && ['present', 'point', 'wave'].includes(c.act)), view: 'front', seed: i * 3.7 + c.who.length, sweat: c.act === 'tired' || c.mood === 'worried', gaze: i === 0 && ['talk', 'wave', 'present'].includes(c.act) || !other ? 'cam' : [other[0], 1, other[1]] };
  });
};

/** Binubuksan ang GLB at inaayos: nasa lupa, nasa gitna, `size` metro ang pinakamahabang gilid, at nakahiwalay ang mga gulong. */
export async function loadModel(id, data, { size, turn = 0 } = {}) {
  getToon(); await lit;
  const gltf = await new GLTFLoader().parseAsync(data, '');
  const inner = new THREE.Group(); inner.add(gltf.scene); inner.rotation.y = turn === 'auto' ? 0 : (turn * Math.PI) / 180; const root = new THREE.Group(); root.add(inner); root.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(root); if (turn === 'auto' && box.max.z - box.min.z > box.max.x - box.min.x) { inner.rotation.y = Math.PI / 2; root.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(root); } // nakatagilid sa camera gaya ng ibang sasakyan
  const s = box.getSize(new THREE.Vector3()); const long = Math.max(s.x, s.y, s.z);
  if (!(long > 0) || !Number.isFinite(long)) throw new Error('That GLB has nothing to show.');
  const k = (size || (long > 0.3 && long < 12 ? long : 2)) / long; const c = box.getCenter(new THREE.Vector3());
  inner.scale.setScalar(k); inner.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  gltf.scene.traverse((o) => {
    if (o.isLight || o.isCamera) o.visible = false;
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true; o.frustumCulled = !o.isSkinnedMesh;
    for (const m of [o.material].flat()) if (m.isMeshStandardMaterial) { m.metalness = Math.min(m.metalness, 0.15); m.roughness = Math.min(0.6, Math.max(m.roughness, 0.3)); m.metalnessMap = null; m.side = THREE.DoubleSide; m.envMap = light; shiny.push(m); }
  });
  root.updateMatrixWorld(true);
  const wheels = [];
  gltf.scene.traverse((o) => { if (/^(w\d+|[fr]w)$/.test(o.name)) { const b = new THREE.Box3().setFromObject(o); wheels.push({ node: o, r: (b.max.y - b.min.y) / 2, base: o.rotation.z }); } });
  const mixer = gltf.animations.length ? new THREE.AnimationMixer(gltf.scene) : null; mixer?.clipAction(gltf.animations[0]).play();
  LOADED.set(id, { root, wheels, mixer, length: s.x * k, width: s.z * k, height: s.y * k });
  return { size: Math.round(long * k * 100) / 100 };
}
export const hasModel = (id) => LOADED.has(id);

let engine;
// Ang ilaw at repleksiyon ng mga sasakyan ay ni-render sa Blender (tools/blender/light.py).
let light = null; let lit; const shiny = []; const SHINE = { day: 0.75, sunset: 0.6, night: 0.22, rain: 0.45, inside: 0.4 };
export function getToon() { return (engine ||= make()); }
function make() {
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12;
  lit = new THREE.TextureLoader().loadAsync(LIGHT_MAP).then((map) => { map.mapping = THREE.EquirectangularReflectionMapping; map.colorSpace = THREE.SRGBColorSpace; const pm = new THREE.PMREMGenerator(gl); light = pm.fromEquirectangular(map).texture; map.dispose(); pm.dispose(); }).catch(() => {}); // kung hindi mabuksan, karaniwang ilaw lang
  const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 420); camera.layers.enableAll();
  const amb = new THREE.AmbientLight(); const hemi = new THREE.HemisphereLight(); const sun = new THREE.DirectionalLight(); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.5, far: 34 }); scene.add(amb, hemi, sun, sun.target); sun.target.position.set(0, 0, -1.5);
  const stage = new THREE.Group(); const actors = new THREE.Group(); scene.add(stage, actors);
  const nodes = [new Map(), new Map()]; const v = new THREE.Vector3(); const tint = new THREE.Color(); const aim = new THREE.Vector3(); let ink = null;

  function pose(shot, t, seconds, aspect, picture, speaker) {
    const spots = SPOTS[shot.cast.length]; const heads = shot.cast.map((c, i) => headOf(c, spots[i]));
    const cam = cameraAt(picture ? shot : { ...shot, board: false }, heads, t, seconds, aspect);
    const mode = INSIDE.includes(shot.set) && shot.sky !== 'night' ? 'inside' : shot.set === 'space' ? 'night' : shot.sky; const L = LIGHT[mode]; for (const m of shiny) m.envMapIntensity = SHINE[mode];
    amb.color.set(L.amb[0]); amb.intensity = L.amb[1]; hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2]; sun.color.set(L.sun[0]); sun.intensity = L.sun[1]; sun.position.set(...L.sun.slice(2));
    setCharTint(tint.set(L.tint)); v.set(...cam.pos); camera.position.copy(v); camera.aspect = aspect; camera.updateProjectionMatrix(); camera.lookAt(...cam.at);
    const yaw = Math.atan2(v.x, v.z);
    render(stage, nodes[0], [<World shot={shot} t={t} yaw={yaw} head={heads[0]} picture={picture} />]);
    render(actors, nodes[1], people(shot, t, speaker).map((c, i) => <Character key={i + c.who} c={c} f={Math.round(t * 30)} cam={v} vel={null} />));
    return cam;
  }
  return {
    gl, scene, stage, actors, camera, pose, cameraAt, FOV,
    /** Iginuguhit ang shot at ibinabalik ang canvas. */
    draw(shot, { t, seconds, w, h, picture = null, look = null, speaker }) {
      const size = gl.getSize(new THREE.Vector2()); if (size.x !== w || size.y !== h) gl.setSize(w, h, false);
      stage.visible = actors.visible = true; const cam = pose(shot, t, seconds, w / h, picture, speaker);
      if (look?.blur) camera.rotateZ(cam.az * -0.12); // bahagyang tagilid, gaya ng mga cartoon short
      gl.render(scene, camera);
      if (look) (ink ||= makeInk(gl, scene, stage, actors, camera))({ ...look, focus: v.set(...cam.pos).distanceTo(aim.set(...cam.at)), models: [...LOADED.values()] });
      return gl.domElement;
    },
    /** Isang tauhan sa transparent na likuran, `n` na frame ng galaw nito; para sa Blender. */
    sheet(c, i, count, n = 12, W = 320, H = 400) {
      const out = document.createElement('canvas'); out.width = W * n; out.height = H; const g = out.getContext('2d'); const ortho = new THREE.OrthographicCamera(-0.8, 0.8, 1.9, -0.1, 0.1, 20); ortho.layers.enableAll(); ortho.position.set(0, 0, 8);
      stage.visible = false; actors.visible = true; gl.setSize(W, H, false); setCharTint(tint.set('#ffffff'));
      for (let k = 0; k < n; k++) { const p = people({ cast: Array.from({ length: count }, (_, j) => (j === i ? c : { ...c })) }, 0.7 + k / 10)[i]; render(actors, nodes[1], [<Character key="solo" c={{ ...p, p: [0, 0, 0] }} f={21 + k * 3} cam={new THREE.Vector3(0, 1, 8)} vel={null} />]); gl.render(scene, ortho); g.drawImage(gl.domElement, k * W, 0); }
      return out;
    },
  };
}
export { THREE, SPOTS };
