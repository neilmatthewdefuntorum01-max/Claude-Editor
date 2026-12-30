// Para sa Blender (tools/blender/cast.mjs): ang lugar bilang GLB, ang mga tauhan bilang sprite sheet, at ang galaw ng camera.
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { getToon, loadModel, SPOTS, THREE } from './index.jsx';

const b64 = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); });
export { loadModel };
export async function pack(shot, seconds, fps, aspect) {
  const T = getToon(); const still = { ...shot, effect: 'none', board: false };
  const sky = shot.sky === 'rain' ? { ...still, sky: 'rain' } : still;
  T.stage.visible = true; // itinatago ito ng sheet() ng naunang scene
  T.pose(sky, Math.min(2, seconds / 2), seconds, aspect, null);
  T.stage.updateMatrixWorld(true);
  // Ang ulan ay LineSegments na may transparency; hindi ito kailangan sa Blender.
  const lines = []; T.stage.traverse((o) => { if (o.isLine) { lines.push([o, o.parent]); } }); lines.forEach(([o]) => o.removeFromParent());
  const glb = await new GLTFExporter().parseAsync(T.stage, { binary: true, onlyVisible: true, maxTextureSize: 1024 });
  lines.forEach(([o, p]) => p.add(o));
  const cast = [];
  for (const [i, c] of shot.cast.entries()) {
    const sheet = T.sheet(c, i, shot.cast.length);
    cast.push({ at: SPOTS[shot.cast.length][i], png: await b64(await new Promise((ok) => sheet.toBlob(ok, 'image/png'))) });
  }
  const camera = [];
  for (let f = 0; f < Math.round(seconds * fps); f++) { T.pose(still, f / fps, seconds, aspect, null); camera.push([...T.camera.position.toArray(), ...T.camera.quaternion.toArray()].map((n) => Math.round(n * 1e5) / 1e5)); }
  const sun = T.scene.children.find((o) => o.isDirectionalLight); const hemi = T.scene.children.find((o) => o.isHemisphereLight);
  return { glb: await b64(new Blob([glb])), cast, camera, fov: T.FOV, sun: { at: sun.position.toArray(), color: sun.color.toArray(), power: sun.intensity }, fill: { color: hemi.color.toArray(), power: hemi.intensity } };
}
