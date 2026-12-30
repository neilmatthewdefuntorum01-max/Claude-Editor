// The office in 3D: a floating island you can turn all the way around. Movement lives in docs/js/office.js; this only draws it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const COLOR = { sachi: '#e8412f', nofie: '#12a594', cloud: '#8a55e0', bruno: '#2456e6', oreo: '#ffb81c' };
const FLOOR = 0.06;
const MAP = [14.4, 19.6]; // metres, as built in tools/blender/office
const FOV = 30;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const toward = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function shade() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.24)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m;
}

export async function openOffice(host, glb, ids) {
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  const { scene: kit } = await new GLTFLoader().parseAsync(glb, '');
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const canvas = gl.domElement; canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'The office in 3D. Drag or use the arrow keys to turn it, pinch to zoom.');
  host.prepend(canvas);

  const world = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 120);
  const island = new THREE.Group(); world.add(island);
  world.add(new THREE.HemisphereLight('#ffffff', '#c9b8a2', 2.1));
  const sun = new THREE.DirectionalLight('#fff4e0', 2.3); sun.position.set(-8, 17, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -13.5, right: 13.5, top: 13, bottom: -13, near: 1, far: 40 }); island.add(sun, sun.target); // the light turns with nothing: only the camera moves
  const under = shade(); under.scale.set(20, 22, 1); under.position.y = -8.4; world.add(under);

  const part = Object.fromEntries(kit.children.map((o) => [o.name, o]));
  kit.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material.name === 'solid') o.material.vertexColors = true; } });
  const place = new THREE.Group(); place.position.set(-MAP[0] / 2, 0, -MAP[1] / 2); island.add(place); // the map starts at its back left corner
  const { office, walls } = part; place.add(office, walls);
  const screens = {};
  for (const id of ids) { const s = part[`screen-${id}`]; s.castShadow = false; place.add(s); screens[id] = s.material; }

  const bots = {};
  for (const id of ids) {
    const bot = new THREE.Group(); const body = new THREE.Group(); const arm = new THREE.Group(); const cup = part.cup.clone(); const paddle = part.paddle.clone(); const can = part.can.clone(); const skins = new Map();
    const add = (to, name) => { const o = part[name].clone(); to.add(o); return o; };
    add(body, 'body'); add(body, `top-${id}`);
    const wheels = ['wheel-00', 'wheel-01', 'wheel-10', 'wheel-11'].map((w) => add(bot, w));
    const moods = Object.fromEntries(['calm', 'happy', 'busy', 'shut'].map((m) => [m, add(body, `mood-${m}`)]));
    const hand = part.arm.clone(); arm.add(hand, paddle); arm.position.set(0.62, 0.86, 0.12); cup.position.set(0.62, 0.86 - 0.36 * Math.cos(1.25) + 0.1, 0.12 + 0.36 * Math.sin(1.25)); can.position.copy(cup.position).y -= 0.12; body.add(arm, cup, can);
    bot.add(body); bot.scale.setScalar(0.84);
    bot.traverse((o) => { if (o.isMesh && o.material.name === 'skin') { if (!skins.has(o.material)) { const m = o.material.clone(); m.color.set(COLOR[id]); skins.set(o.material, m); } o.material = skins.get(o.material); } });
    place.add(bot); bots[id] = { bot, body, arm, cup, can, paddle, wheels, moods, turn: 0 };
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshStandardMaterial({ color: '#e6ff3f', emissive: '#7d8c10', roughness: 0.6 })); ball.castShadow = true; place.add(ball);

  // Looking around
  const view = { yaw: -0.2, pitch: 0.8, zoom: 0.95, spin: 0, x: 0, y: 0, touched: false };
  const fingers = new Map(); let moved = 0; let gap = 0;
  const turn = (dx, dy) => { view.yaw -= dx * 0.0085; view.pitch = clamp(view.pitch + dy * 0.006, 0.12, 1.45); };
  const zoom = (k) => { view.zoom = clamp(view.zoom * k, 0.24, 1.25); if (view.zoom >= 1) view.x = view.y = 0; };
  const touched = () => { view.touched = true; host.classList.add('touched'); };
  host.addEventListener('pointerdown', (e) => { if (!fingers.size) moved = 0; fingers.set(e.pointerId, [e.clientX, e.clientY]); view.spin = 0; gap = 0; });
  addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    const dx = e.clientX - f[0]; const dy = e.clientY - f[1]; moved += Math.abs(dx) + Math.abs(dy); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (moved < 7) return;
    touched();
    if (fingers.size === 1) { turn(dx, dy); view.spin = clamp(-dx * 0.0085 * 60, -6, 6); return; }
    const [a, b] = [...fingers.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap && d) zoom(gap / d); gap = d;
    const s = (view.zoom * 14) / host.clientHeight; const reach = 10 * (1 - view.zoom); view.x = clamp(view.x - dx * s, -reach, reach); view.y = clamp(view.y + dy * s, -reach, reach);
  });
  const lift = (e) => { fingers.delete(e.pointerId); gap = 0; };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  host.addEventListener('click', (e) => { if (moved >= 7 && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true); // a drag is not a tap
  host.addEventListener('wheel', (e) => { e.preventDefault(); touched(); zoom(1 + clamp(e.deltaY, -80, 80) * 0.002); }, { passive: false });
  canvas.addEventListener('keydown', (e) => { const k = { ArrowLeft: [-22, 0], ArrowRight: [22, 0], ArrowUp: [0, 18], ArrowDown: [0, -18] }[e.key]; if (k) { e.preventDefault(); touched(); turn(...k); } else if (e.key === '+' || e.key === '-') { touched(); zoom(e.key === '+' ? 0.88 : 1.14); } });

  // A slow phone gets fewer pixels first, then shadows that stay still
  let slow = 0; let ease = 0;
  const lighten = (dt) => { slow = dt > 0.06 ? slow + 1 : Math.max(0, slow - 1); if (slow < 15 || ease > 1) return; slow = 0; ease += 1; if (ease === 1) { gl.setPixelRatio(1); size(); } else { gl.shadowMap.autoUpdate = false; } };
  const size = () => { const w = host.clientWidth; const h = host.clientHeight; if (w && h) { gl.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); } };
  new ResizeObserver(size).observe(host); size();
  const ray = new THREE.Raycaster(); const p = new THREE.Vector3(); const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  return {
    view,
    /** Where on the map a tap landed, in metres. */
    at(clientX, clientY) {
      const r = host.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), camera);
      return ray.ray.intersectPlane(plane, p) && [p.x + MAP[0] / 2, p.z + MAP[1] / 2];
    },
    draw(agents, shot, t, dt, still) {
      lighten(dt);
      if (!fingers.size) { view.yaw += view.spin * dt; view.spin *= Math.exp(-3 * dt); }
      const yaw = view.yaw + (view.touched || still ? 0 : Math.sin(t * 0.35) * 0.16);
      island.position.y = still ? 0 : Math.sin(t * 0.9) * 0.22; island.rotation.z = still ? 0 : Math.sin(t * 0.6) * 0.012; under.material.opacity = 1 - island.position.y * 0.5;
      const half = Math.tan((FOV * Math.PI) / 360); const cp = Math.cos(view.pitch);
      // Stand just far enough back for the whole island, whichever side faces us
      const c = Math.abs(Math.cos(yaw)); const n = Math.abs(Math.sin(yaw)); const wide = 7.9 * c + 10.4 * n; const deep = 7.9 * n + 10.4 * c;
      const d = (Math.max(wide / camera.aspect, deep * Math.sin(view.pitch) + 2.2) / half + deep * cp * 0.62) * view.zoom; const look = [view.x * Math.cos(yaw), -0.6 * Math.min(1, view.zoom) * cp + view.y, -view.x * Math.sin(yaw)];
      camera.position.set(look[0] + Math.sin(yaw) * cp * d, look[1] + Math.sin(view.pitch) * d, look[2] + Math.cos(yaw) * cp * d); camera.lookAt(...look); camera.updateMatrixWorld();
      // Seen from behind, the tall walls sink so you still see inside
      const up = Math.cos(yaw) > -0.12 ? 1 : 0.05; walls.scale.y += (up - walls.scale.y) * (still ? 1 : 1 - Math.exp(-9 * dt)); walls.position.y = FLOOR * (1 - walls.scale.y);
      island.updateMatrixWorld();
      for (const a of agents) {
        const b = bots[a.id]; b.turn = still ? a.face : toward(b.turn, a.face, 1 - Math.exp(-10 * dt));
        b.bot.position.set(a.x, FLOOR, a.y); b.bot.rotation.y = b.turn; b.body.position.y = a.lift; b.body.rotation.x = a.lean;
        for (const w of b.wheels) w.rotation.x = a.roll;
        const shut = a.mood === 'calm' && !still && (t + a.x) % 4.4 < 0.13;
        for (const [m, o] of Object.entries(b.moods)) o.visible = m === (shut ? 'shut' : a.mood);
        b.arm.visible = a.court || a.cafe || a.garden; b.can.visible = a.garden; b.can.rotation.x = 0.35 + Math.sin(t * 2.2) * 0.3; b.paddle.visible = a.court; b.cup.visible = a.cafe; b.arm.rotation.x = a.court ? -1.25 - Math.sin(a.swing * Math.PI) * 1.5 : -1.25;
        screens[a.id].emissiveIntensity = a.typing ? 1.25 : 0.3;
        p.set(a.x, 1.62, a.y); place.localToWorld(p).project(camera);
        a.tag.style.transform = `translate(${(((p.x + 1) / 2) * host.clientWidth).toFixed(1)}px,${(((1 - p.y) / 2) * host.clientHeight).toFixed(1)}px) translate(-50%,-100%)`; a.tag.style.zIndex = Math.round((1 - p.z) * 1e4);
      }
      ball.visible = Boolean(shot); if (shot) ball.position.set(...shot);
      gl.render(world, camera);
    },
  };
}
