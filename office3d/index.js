// The office in 3D: a floating island you can turn all the way around. Movement lives in docs/js/office.js; this only draws it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import LIT from './lights.json';
import PLAY from './games.json';
import EAST from './places.json';
import { footprint } from './walk.js';
import { fireworks } from './fireworks.js';
import { arcade, film, race, slides, whiteboard } from './screens.js';
import { BOX } from '../docs/js/party.js';
import { ledSign } from '../docs/js/sign.js';
import { MANAGER, officeOf, ROOMS } from '../docs/js/office-map.js';

const COLOR = { sachi: '#f2b632', nofie: '#4b86dc', cloud: '#8f5fd6', bruno: '#ee7343', oreo: '#e8629b', tofu: '#35a56c', bitong: '#17b3b8', casper: '#2f9df4', cooper: '#5b57d6', fluppy: '#86dcae', mijo: '#e03a45', bob: '#b4cf3a', owner: '#eef0f4' };
const FLOOR = 0.06;
const LEFT = MANAGER[0]; const MAP = [30.6 - LEFT, 51.8]; const TOP = -16.2; // metres, as built in tools/blender/office; the two affiliate offices stand furthest back
const HALF = [MAP[0] / 2 + 1.1, MAP[1] / 2 + 0.6]; // the island with its grass edge
const FOV = 30;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const toward = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function shade() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(96,126,255,.3)'); r.addColorStop(1, 'rgba(96,126,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m;
}

/** Every lamp head: x, height, z, how far it reaches, and the room that keeps its light in. */
function lamps() {
  const rad = Math.PI / 180; const { desk } = LIT; const list = [];
  for (const [id, [x, z]] of Object.entries(ROOMS)) list.push({ x: x + desk.at[0] + Math.sin(desk.turn * rad) * 0.36 * desk.scale, y: 1.36, z: z + desk.at[1] + Math.cos(desk.turn * rad) * 0.36 * desk.scale, reach: 4.6, size: 0.8, power: 1, room: officeOf(id) });
  for (const [x, z, turn, s] of LIT.posts) list.push({ x: x + Math.sin(turn * rad) * 0.27 * s, y: 3.4 * s, z: z + Math.cos(turn * rad) * 0.27 * s, reach: 3.9 * s, size: 1.5, power: 0.8, post: true });
  for (const [x, y, z] of LIT.bulbs) list.push({ x, y, z, reach: 1.8, size: 0.6, power: 0.4 });
  return list;
}

/** Paints whatever lies flat on the ground in the colour of its area. Tiles, planks and rugs stay visible as lighter and darker shades; grass stays grass. */
const FLOOR_PAINT = `#include <emissivemap_fragment>
        if (inverseTransformDirection(normal, viewMatrix).y > 0.9 && (diffuseColor.g < diffuseColor.r * 1.06 || diffuseColor.b > diffuseColor.g * 0.62)) {
          vec4 paint = texture2D(floorPlan, vec2((vFloor.x - LEFT_X + 1.5) / ACROSS_X, 1.0 - (vFloor.z - TOP_Z + 1.5) / ACROSS_Z));
          float flat0 = step(0.03, vFloor.y) * step(vFloor.y, 0.105); float deck = step(1.19, vFloor.y) * step(vFloor.y, 1.245) * step(17.0, vFloor.x) * step(14.0, vFloor.z) * step(vFloor.z, 20.0); float tier = step(0.27, vFloor.y) * step(vFloor.y, 0.42) * step(15.8, vFloor.x) * step(21.2, vFloor.z) * step(vFloor.z, 27.9);
          float on = step(0.5, paint.a) * max(flat0, max(deck, tier)); float shade = 0.72 + 0.42 * smoothstep(0.0, 0.75, dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)));
          diffuseColor.rgb = mix(diffuseColor.rgb, paint.rgb * shade, on); totalEmissiveRadiance += paint.rgb * shade * 0.26 * on;
        }`;

const EDGE = 1.5; const ACROSS = [MAP[0] + EDGE * 2, MAP[1] + EDGE * 2];
/** The light of all the lamps, painted once as a plan of the island. One look-up per pixel, however many lamps there are. */
function lightPlan(list) {
  const k = 32; const c = document.createElement('canvas'); c.width = ACROSS[0] * k; c.height = ACROSS[1] * k; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); g.translate(EDGE - LEFT, EDGE - TOP); g.globalCompositeOperation = 'lighter';
  for (const l of list) {
    const r = g.createRadialGradient(l.x, l.z, 0, l.x, l.z, l.reach);
    for (let i = 0; i <= 8; i++) { const f = l.power * 0.5 * (1 - (i / 8) ** 2) ** 2; r.addColorStop(i / 8, `rgb(${(l.tint || [255, 196, 120]).map((v) => v * f | 0).join()})`); }
    g.save(); if (l.room) { g.beginPath(); g.rect(l.room[0], l.room[1], l.room[2], l.room[3] + 0.7); g.clip(); }
    g.fillStyle = r; g.fillRect(l.x - l.reach, l.z - l.reach, l.reach * 2, l.reach * 2); g.restore();
  }
  return new THREE.CanvasTexture(c);
}

/** The colour of every floor: each room and area has its own, and the paths between them are gray. The ball court and the race track keep theirs. */
const FLOORS = { path: '#7f8591', sachi: '#ffc917', nofie: '#3b86ff', cloud: '#a259ff', bruno: '#ff8a1f', oreo: '#ff4f64', tofu: '#22c274', bitong: '#12c4cb', casper: '#38b6ff', cooper: '#7467ff', fluppy: '#8be04e', mijo: '#ff3b4a', bob: '#c6e02f', meet: '#2f9bff', cafe: '#ffb01f', film: '#e8365f', gym: '#19cdb4', ps: '#3d6dff', arcade: '#b445ff', roof: '#ffa63d' };
function floorPlan() {
  const k = 20; const c = document.createElement('canvas'); c.width = ACROSS[0] * k; c.height = ACROSS[1] * k; const g = c.getContext('2d'); g.scale(k, k); g.translate(EDGE - LEFT, EDGE - TOP);
  const fill = (id, x0, z0, x1, z1) => { g.fillStyle = FLOORS[id]; g.fillRect(x0, z0, x1 - x0, z1 - z0); };
  fill('path', LEFT - EDGE, TOP - EDGE, LEFT + MAP[0] + EDGE, MAP[1] + TOP + EDGE);
  for (const id of Object.keys(ROOMS)) { const [x, z, w, d] = officeOf(id); fill(id, x, z, x + w, z + d); }
  for (const [id, zone] of [...Object.entries(EAST.zones), ['ps', PLAY.zones.ps], ['arcade', PLAY.zones.arcade]]) fill(id, ...zone);
  for (const [x0, z0, x1, z1] of [[2, 10.95, 12.4, 15], [0, 17.43, 8, 19.6], [9.4, 17.43, 14.4, 19.6], PLAY.zones.rc]) g.clearRect(x0, z0, x1 - x0, z1 - z0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.magFilter = map.minFilter = THREE.NearestFilter; map.generateMipmaps = false; return map;
}

const glow = (size, stops) => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); for (const [at, color] of stops) r.addColorStop(at, color); g.fillStyle = r; g.fillRect(0, 0, size, size); return new THREE.CanvasTexture(c); };

function sky() {
  const at = []; const color = [];
  for (let i = 0; i < 3000; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(210); at.push(v.x, v.y, v.z); const b = 0.25 + Math.random() ** 3 * 0.75; color.push(b * 0.9, b * 0.95, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2 * Math.min(2, devicePixelRatio || 1), sizeAttenuation: false, map: glow(32, [[0, '#fff'], [0.4, '#fff'], [1, 'rgba(255,255,255,0)']]), vertexColors: true, transparent: true, depthWrite: false }));
}

export async function openOffice(host, glb, ids, circuit = null) {
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  const [{ scene: kit }, track] = await Promise.all([new GLTFLoader().parseAsync(glb, ''), circuit && new GLTFLoader().parseAsync(circuit, '').then((d) => d.scene, () => null)]);
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false; gl.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const canvas = gl.domElement; canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'The office in 3D. Drag or use the arrow keys to turn it, pinch to zoom.');
  host.prepend(canvas);

  const world = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 260);
  const island = new THREE.Group(); world.add(island);
  const hemi = new THREE.HemisphereLight('#93a8ee', '#3a3558', 0.8); world.add(hemi);
  const sun = new THREE.DirectionalLight('#a9bdff', 0.95); sun.position.set(-13, 27.6, 16.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -29, right: 29, top: 30, bottom: -30, near: 1, far: 90 }); island.add(sun, sun.target); // the light turns with nothing: only the camera moves
  const under = shade(); under.scale.set(38, 57, 1); under.position.y = -8.4; world.add(under);

  const part = Object.fromEntries(kit.children.map((o) => [o.name, o]));
  kit.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material.name === 'solid') o.material.vertexColors = true; } });
  const place = new THREE.Group(); place.position.set(-MAP[0] / 2 - LEFT, 0, -MAP[1] / 2 - TOP); island.add(place);
  const stars = sky(); world.add(stars);
  const { office, walls } = part; place.add(office, walls);
  const screens = {};
  for (const id of ids) { const s = part[`screen-${id}`]; s.castShadow = false; place.add(s); screens[id] = s.material; }

  const bots = {}; const dark = new THREE.MeshBasicMaterial({ map: glow(64, [[0, 'rgba(0,0,0,.62)'], [0.55, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false }); // the soft shadow under a floating robot
  /** The owner's robot is white, with a top hat nobody else wears. */
  const hat = () => {
    const g = new THREE.Group(); const top = new THREE.Box3().setFromObject(part.body).max.y; const black = new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.55 }); const gold = new THREE.MeshStandardMaterial({ color: '#f2b632', roughness: 0.35, metalness: 0.3 });
    for (const [r, h, y, m] of [[0.36, 0.04, 0.02, black], [0.23, 0.34, 0.2, black], [0.237, 0.07, 0.08, gold]]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28), m); o.position.y = top + y - 0.02; o.castShadow = true; g.add(o); }
    return g;
  };
  for (const id of [...ids, 'owner']) {
    const bot = new THREE.Group(); const body = new THREE.Group(); const arm = new THREE.Group(); const cup = part.cup.clone(); const paddle = part.paddle.clone(); const can = part.can.clone(); const pad = part.pad.clone(); const remote = part.remote.clone(); const held = Object.fromEntries(['snack', 'soda', 'popcorn', 'barbell'].map((n) => [n, part[n].clone()])); const skins = new Map();
    const add = (to, name) => { const o = part[name].clone(); to.add(o); return o; };
    add(body, 'body'); if (id === 'owner') body.add(hat()); else add(body, `top-${id}`);
    const moods = Object.fromEntries(['calm', 'happy', 'busy', 'shut'].map((m) => [m, add(body, `mood-${m}`)]));
    const hand = part.arm.clone(); arm.add(hand, paddle); arm.position.set(0.62, 0.86, 0.12); cup.position.set(0.62, 0.86 - 0.36 * Math.cos(1.25) + 0.1, 0.12 + 0.36 * Math.sin(1.25)); can.position.copy(cup.position).y -= 0.12; for (const o of [pad, remote]) o.position.set(0, 0.62, 0.74); body.add(arm, cup, can, pad, remote);
    // for the cafeteria, the cinema and the gym: a left arm, dumbbells and gloves on both hands, and what they eat or lift
    const left = new THREE.Group(); left.add(part.arm.clone()); left.position.set(-0.62, 0.86, 0.12);
    const pairs = Object.fromEntries(['weight', 'glove'].map((n) => [n, [arm, left].map((to) => { const o = part[n].clone(); o.position.set(0, -0.38, 0.02); if (n === 'glove') o.rotation.x = Math.PI / 2; to.add(o); return o; })]));
    for (const n of ['snack', 'soda']) { held[n].position.set(0, -0.44, 0.02); held[n].rotation.x = 1.25; arm.add(held[n]); }
    held.popcorn.position.set(0, 0.55, 0.72); held.barbell.position.set(0, 0.9, 0.7); body.add(left, held.popcorn, held.barbell);
    bot.add(body); bot.scale.setScalar(0.84);
    bot.traverse((o) => { if (o.isMesh && o.material.name === 'skin') { if (!skins.has(o.material)) { const m = o.material.clone(); m.color.set(COLOR[id]); skins.set(o.material, m); } o.material = skins.get(o.material); } });
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.62, 32), dark); spot.rotation.x = -Math.PI / 2; bot.add(spot);
    bot.visible = id !== 'owner'; place.add(bot); bots[id] = { bot, body, spot, left, pairs, held, arm, cup, can, pad, remote, paddle, moods, turn: 0 };
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshStandardMaterial({ color: '#e6ff3f', emissive: '#7d8c10', roughness: 0.6 })); ball.castShadow = true; place.add(ball);

  // The game zone: a TV and three cabinets with a game on, and two radio-controlled cars
  const big = PLAY.arcadeSize;
  const shows = [[race(), PLAY.tvSize[0], PLAY.tvSize[1], PLAY.tv[0], PLAY.tvSize[2], PLAY.tv[1] + 0.036, 0, 'ps'], ...PLAY.arcade.map(([x, z], i) => [i ? arcade(i) : race(), 0.66 * big, 0.5 * big, x, 0.04 + 1.26 * big, z + 0.372 * big, -0.227, `arc${i + 1}`])].map(([game, w, h, x, y, z, tilt, who], i) => {
    const map = new THREE.CanvasTexture(game.canvas); map.magFilter = THREE.NearestFilter; map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map })); m.position.set(x, y, z); m.rotation.x = tilt; place.add(m); return { game, map, who, mesh: m, next: i * 0.03 };
  });
  // The east side: slides, whiteboard, cinema, treadmill belts and the punching bag
  const sheet = (art, w, h, smooth) => { const map = new THREE.CanvasTexture(art.canvas); map.colorSpace = THREE.SRGBColorSpace; if (!smooth) map.magFilter = THREE.NearestFilter; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map })); return { art, map, m, next: 0 }; };
  const hang = (o, x, y, z) => { o.m.position.set(x, y, z); walls.add(o.m); return o; }; // on a wall, so it sinks with it
  const talk = hang(sheet(slides(), EAST.slides[2], EAST.slides[3], true), EAST.slides[0], EAST.slides[4], 0.175); talk.art.draw(null);
  const list1 = sheet(whiteboard(), 1.28, 0.9, true); list1.m.position.set(EAST.notes[0], 1.24, EAST.notes[1] + 0.006); place.add(list1.m); list1.art.draw([]);
  const movie = hang(sheet(film(), EAST.film[2], EAST.film[3]), EAST.film[0], EAST.film[4], EAST.film[1]); movie.art.draw(0, false);
  // The LED billboard on a back corner, where nothing hides behind it. It has a screen on both sides.
  const led = ledSign(); const ledMap = new THREE.CanvasTexture(led.canvas); ledMap.colorSpace = THREE.SRGBColorSpace; ledMap.anisotropy = 4;
  const sign = new THREE.Group(); const head = new THREE.Group(); sign.add(head); place.add(sign); const signs = [];
  const steel = new THREE.MeshStandardMaterial({ color: '#4b5262', roughness: 0.5, metalness: 0.5 }); const black = new THREE.MeshStandardMaterial({ color: '#14161c', roughness: 0.6 });
  const bar = (geometry, material, x, y, z) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; (y > 3 ? head : sign).add(m); return m; };
  const post = bar(new THREE.CylinderGeometry(0.17, 0.22, 3.8, 14).translate(0, 1.9, 0), steel, 0, 0, 0); bar(new THREE.CylinderGeometry(0.42, 0.5, 0.24, 18), steel, 0, 0.1, 0); bar(new THREE.BoxGeometry(5.4, 0.12, 0.5), steel, 0, 3.82, 0); bar(new THREE.BoxGeometry(6.9, 3.6, 0.3), black, 0, 5.7, 0);
  for (const back of [0, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 3.3), new THREE.MeshBasicMaterial({ map: ledMap })); m.position.set(0, 5.7, back ? -0.156 : 0.156); m.rotation.y = back * Math.PI; head.add(m); signs.push(m); }
  let signNext = 0; const stage = (wide) => { sign.position.set(wide ? 30.9 : 27.2, 0, wide ? 33.7 : -8.5); sign.rotation.y = wide ? -1.4 : -0.3; sign.scale.setScalar(wide ? 1.35 : 1.25); head.position.y = wide ? -2.5 : 0; post.scale.y = wide ? 0.34 : 1; };
  const tread = document.createElement('canvas'); tread.width = 8; tread.height = 64; const tg = tread.getContext('2d'); tg.fillStyle = '#20232b'; tg.fillRect(0, 0, 8, 64); tg.fillStyle = '#5b6270'; for (let i = 0; i < 4; i++) tg.fillRect(0, i * 16, 8, 3);
  const belts = EAST.belts.map(([x, z], i) => { const map = new THREE.CanvasTexture(tread); map.wrapT = THREE.RepeatWrapping; map.repeat.y = 2; const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.72), new THREE.MeshStandardMaterial({ map, roughness: 0.9 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.256, z + 0.02); m.receiveShadow = true; place.add(m); return { map, who: `gym${i + 1}` }; });
  const bag = new THREE.Group(); bag.add(part.bag); part.bag.position.set(0, 0, 0); bag.position.set(EAST.bag[0], 2.34, EAST.bag[1]); place.add(bag);
  const T = PLAY.track;
  const cars = ['#ff4a35', '#37c6ff'].map((c, i) => {
    const o = part.rc.clone(); const g = new THREE.Group(); g.add(o); g.scale.setScalar(1.02); o.traverse((n) => { if (n.isMesh && n.material.name === 'skin') { n.material = n.material.clone(); n.material.color.set(c); } }); place.add(g);
    return { g, u: Math.PI / 2 - 0.16 - i * 0.16, v: 0, side: i ? 0.21 : -0.21, driver: `rc${i + 1}`, pace: i ? 3.1 : 3.35 };
  });
  // The race track: two straights and two banked bends. u goes once around, 0 to 2π, clockwise from the right-hand end
  if (track) { track.position.set(T.x, 0, T.z); place.add(track); track.traverse((o) => { if (o.isMesh) { o.castShadow = o.material.name !== 'Emission'; o.receiveShadow = true; } }); }
  const bank = Math.atan2(T.rise, T.out - T.in); const BEND = Math.PI * T.mid; const LAP = 4 * T.half + 2 * BEND;
  const check = document.createElement('canvas'); check.width = 24; check.height = 64; const cg = check.getContext('2d'); for (let i = 0; i < 24; i++) { cg.fillStyle = (i % 3 + Math.floor(i / 3)) % 2 ? '#f4f4f4' : '#16171a'; cg.fillRect((i % 3) * 8, Math.floor(i / 3) * 8, 8, 8); }
  const finish = new THREE.Mesh(new THREE.PlaneGeometry(0.34, T.out - T.in), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(check), roughness: 0.8 })); finish.material.map.colorSpace = THREE.SRGBColorSpace; finish.rotation.x = -Math.PI / 2 - bank; finish.position.set(T.x, 0.06 + T.rise / 2, T.z + T.mid); finish.receiveShadow = true; place.add(finish);
  /** Where a lane is at u: position, heading, and whether it is a bend. */
  const lane = (u, side) => {
    const r = T.mid + side; let d = ((((u / (Math.PI * 2)) % 1) + 1) % 1) * LAP; // metres from the middle of the right-hand bend
    const turn = (x, a) => ({ x: T.x + x + r * Math.cos(a), z: T.z + r * Math.sin(a), face: Math.atan2(-Math.sin(a), Math.cos(a)), bend: true });
    if (d < BEND / 2) return turn(T.half, d / T.mid); d -= BEND / 2;
    if (d < 2 * T.half) return { x: T.x + T.half - d, z: T.z + r, face: -Math.PI / 2, bend: false }; d -= 2 * T.half;
    if (d < BEND) return turn(-T.half, Math.PI / 2 + d / T.mid); d -= BEND;
    if (d < 2 * T.half) return { x: T.x - T.half + d, z: T.z - r, face: Math.PI / 2, bend: false };
    return turn(T.half, Math.PI * 1.5 + (d - 2 * T.half) / T.mid);
  };
  const drive = (car, pace, dt) => {
    car.v += (pace - car.v) * (1 - Math.exp(-2.2 * dt)); const l = lane(car.u, car.side); car.u += ((car.v * dt * (l.bend ? T.mid / (T.mid + car.side) : 1)) / LAP) * Math.PI * 2;
    const at = lane(car.u, car.side); car.g.position.set(at.x, 0.06 + ((T.mid + car.side - T.in) / (T.out - T.in)) * T.rise, at.z); car.g.rotation.set(0, at.face, bank, 'YXZ');
  };

  /** A race with the owner: r.gas drives their car; too fast in a bend and it spins. */
  const compete = (r, dt) => cars.forEach((c, i) => {
    if (!r.lined) { c.u = Math.PI / 2 - 0.16; c.v = 0; if (i) r.lined = true; }
    const mine = i === r.mine; const from = c.u; if (mine && r.spun > 0) { r.spun -= dt; c.v = 0; } else if (mine && r.go && c.v > 4.1 && lane(c.u, c.side).bend) { r.spun = 1.2; c.v = 0; }
    drive(c, !r.go || (mine && r.spun > 0) ? 0 : mine ? (r.gas ? 5.6 : 1.8) : c.pace - 0.35, dt); r.laps[i] += (c.u - from) / (Math.PI * 2); if (mine && r.spun > 0) c.g.rotation.y += r.spun * 10;
  });
  const front = new THREE.Vector3();
  /** Puts the camera right in front of the screen being played, or over the race track. */
  const closeUp = (who) => {
    const half = Math.tan((camera.fov * Math.PI) / 360); const s = shows.find((o) => o.who === who); let d;
    if (s) { const { width, height } = s.mesh.geometry.parameters; aim.copy(s.mesh.position); front.set(0, 0, 1).applyEuler(s.mesh.rotation); d = Math.max(height / 0.7, width / (0.94 * camera.aspect)) / 2 / half; }
    else { aim.set(T.x, 0.2, T.z + 0.25); front.set(0, 0.93, 0.37); d = Math.max(3.1, 5 / camera.aspect) / half; }
    eye.copy(aim).addScaledVector(front, d); place.localToWorld(eye); place.localToWorld(aim); camera.position.copy(eye); camera.lookAt(aim);
  };

  // Night: lamp heads that glow, beams under the street lights, and the light they throw on everything
  const list = lamps(); const glows = [...PLAY.glow.map((g) => [g[0], g[2], g[3], g[4], g[1]]), ...EAST.glow].map(([x, z, reach, c, y = 1.5]) => ({ x, y, z, reach, power: 0.9, tint: c.split(',').map(Number) })); const night = { plan: { value: lightPlan([...list, ...glows]) }, bob: { value: 0 }, floors: { value: floorPlan() }, home: { value: new THREE.Matrix4() } };
  place.traverse((o) => {
    if (!o.isMesh || !o.material.isMeshStandardMaterial) return;
    o.material.onBeforeCompile = (s) => {
      s.uniforms.lampPlan = night.plan; s.uniforms.lampBob = night.bob; s.uniforms.floorPlan = night.floors; s.uniforms.floorHome = night.home;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLamp; varying vec3 vFloor; uniform mat4 floorHome;').replace('#include <project_vertex>', '#include <project_vertex>\nvLamp = (modelMatrix * vec4(transformed, 1.0)).xyz; vFloor = (floorHome * vec4(vLamp, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLamp; uniform sampler2D lampPlan; uniform float lampBob; varying vec3 vFloor; uniform sampler2D floorPlan;').replace('#include <emissivemap_fragment>', FLOOR_PAINT.replace('ACROSS_X', ACROSS[0].toFixed(2)).replace('ACROSS_Z', ACROSS[1].toFixed(2)).replace('LEFT_X', `(${LEFT.toFixed(2)})`).replace('TOP_Z', `(${TOP.toFixed(2)})`)).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec2 lampAt = (vLamp.xz + vec2(${(ACROSS[0] / 2).toFixed(2)}, ${(ACROSS[1] / 2).toFixed(2)})) / vec2(${ACROSS[0].toFixed(2)}, ${ACROSS[1].toFixed(2)});
        float lampUp = vLamp.y - lampBob;
        float lampFace = 0.62 + 0.38 * inverseTransformDirection(normal, viewMatrix).y;
        reflectedLight.directDiffuse += diffuseColor.rgb * (1.0 - exp(-1.7 * texture2D(lampPlan, vec2(lampAt.x, 1.0 - lampAt.y)).rgb)) * lampFace * (1.0 - 0.8 * smoothstep(1.3, 2.9, lampUp)) * smoothstep(-0.7, 0.0, lampUp) * 1.15;`);
    };
  });
  const dot = new THREE.Object3D(); const posts = list.filter((l) => l.post);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff0cf' }), list.length);
  const ray1 = document.createElement('canvas'); ray1.width = 4; ray1.height = 64; const rg = ray1.getContext('2d'); const fade = rg.createLinearGradient(0, 0, 0, 64); fade.addColorStop(0, 'rgba(255,214,140,.3)'); fade.addColorStop(1, 'rgba(255,214,140,0)'); rg.fillStyle = fade; rg.fillRect(0, 0, 4, 64);
  const beams = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.62, 1, 20, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ray1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), posts.length);
  list.forEach((l, i) => { dot.position.set(l.x, l.y, l.z); dot.scale.setScalar(l.post ? 0.1 : 0.065); dot.updateMatrix(); bulbs.setMatrixAt(i, dot.matrix); });
  posts.forEach((l, i) => { dot.position.set(l.x, l.y, l.z); dot.scale.set(l.y * 0.8, l.y - FLOOR, l.y * 0.8); dot.updateMatrix(); beams.setMatrixAt(i, dot.matrix); });
  const halo = glow(64, [[0, 'rgba(255,226,165,.85)'], [0.25, 'rgba(255,196,110,.32)'], [1, 'rgba(255,170,80,0)']]);
  for (const size of new Set(list.map((l) => l.size))) { // one draw for each size, not one for each lamp
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.filter((l) => l.size === size).flatMap((l) => [l.x, l.y, l.z]), 3));
    place.add(new THREE.Points(g, new THREE.PointsMaterial({ size, map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  }
  place.add(bulbs, beams);
  const show = fireworks(place, halo, BOX, [[1.4, 3.1, 27.75], [5, 3.1, 27.75], [9, 3.1, 27.75], [13.6, 3.1, 27.75]]);

  // Looking around
  const view = { yaw: -0.2, pitch: 0.92, zoom: 0.89, spin: 0, x: 0, y: 0, touched: false };
  let pov = null; let map = null; const eye = new THREE.Vector3(); const aim = new THREE.Vector3(); // walking as the owner
  const fingers = new Map(); let moved = 0; let gap = 0;
  const turn = (dx, dy) => { if (pov) { pov.yaw -= dx * 0.0062; pov.pitch = clamp(pov.pitch - dy * 0.005, -1.1, 0.9); return; } view.yaw -= dx * 0.0085; view.pitch = clamp(view.pitch + dy * 0.006, 0.12, 1.45); };
  const zoom = (k) => { if (pov) return; view.zoom = clamp(view.zoom * k, 0.11, 1.25); if (view.zoom >= 1) view.x = view.y = 0; view.goal = null; };
  const touched = () => { view.touched = true; host.classList.add('touched'); };
  host.addEventListener('pointerdown', () => { if (!fingers.size) moved = 0; }, true); // also for the buttons on top, which keep the press to themselves
  host.addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); view.spin = 0; view.goal = null; gap = 0; });
  addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    const dx = e.clientX - f[0]; const dy = e.clientY - f[1]; moved += Math.abs(dx) + Math.abs(dy); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (moved < 7) return;
    touched();
    if (pov) { turn(dx, dy); return; }
    if (fingers.size === 1) { turn(dx, dy); view.spin = clamp(-dx * 0.0085 * 60, -6, 6); return; }
    const [a, b] = [...fingers.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap && d) zoom(gap / d); gap = d;
    const s = (view.zoom * 29) / host.clientHeight; const reach = 24 * (1 - view.zoom); const up = -dy * s / Math.max(0.35, Math.sin(view.pitch)); // the ground follows the fingers
    view.x = clamp(view.x - dx * s * Math.cos(view.yaw) + up * Math.sin(view.yaw), -reach, reach); view.y = clamp(view.y + dx * s * Math.sin(view.yaw) + up * Math.cos(view.yaw), -reach, reach);
  });
  const lift = (e) => { fingers.delete(e.pointerId); gap = 0; };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  host.addEventListener('click', (e) => { if (moved >= 7 && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true); // a drag is not a tap
  host.addEventListener('wheel', (e) => { e.preventDefault(); touched(); zoom(1 + clamp(e.deltaY, -80, 80) * 0.002); }, { passive: false });
  canvas.addEventListener('keydown', (e) => { if (pov) return; const k = { ArrowLeft: [-22, 0], ArrowRight: [22, 0], ArrowUp: [0, 18], ArrowDown: [0, -18] }[e.key]; if (k) { e.preventDefault(); touched(); turn(...k); } else if (e.key === '+' || e.key === '-') { touched(); zoom(e.key === '+' ? 0.88 : 1.14); } });

  // A slow phone gets fewer pixels first, then shadows that stay still
  let slow = 0; let ease = 0; let frame = 0;
  const lighten = (dt) => { slow = dt > 0.06 ? slow + 1 : Math.max(0, slow - 1); if (slow < 15 || ease > 1) return; slow = 0; ease += 1; if (ease === 1) { gl.setPixelRatio(1); size(); } };
  let across = null; // on a wide screen the island lies across it, with the city behind
  const size = () => { const w = host.clientWidth; const h = host.clientHeight; if (w && h) { gl.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); const now = w > h; if (now !== across) { across = now; stage(now); Object.assign(view, now ? { yaw: -Math.PI / 2 + 0.16, pitch: 0.86, zoom: 0.92 } : { yaw: -0.2, pitch: 0.92, zoom: 0.89 }, { x: 0, y: 0, spin: 0, goal: null }); } } };
  new ResizeObserver(size).observe(host); size();
  const ray = new THREE.Raycaster(); const p = new THREE.Vector3(); const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  /** Read once, the first time the owner goes for a walk. */
  const ground = () => {
    if (map) return map;
    const { y } = walls.scale; const low = walls.position.y; walls.scale.y = 1; walls.position.y = 0; island.updateMatrixWorld(true); const back = place.matrixWorld.clone().invert(); const parts = [];
    for (const o of [office, walls]) o.traverse((mesh) => { if (mesh.isMesh && !mesh.material.map?.isCanvasTexture) parts.push({ mesh, matrix: back.clone().multiply(mesh.matrixWorld) }); });
    walls.scale.y = y; walls.position.y = low; map = footprint(parts, FLOOR, MAP, TOP, LEFT); return map;
  };
  return {
    view, film: null,
    /** While the owner plays: close = the screen (or 'rc') to look at, game = what draws on that screen, rc = the race. */
    close: null, game: null, rc: null,
    /** The owner's eyes: { x, y, h, yaw, pitch, third }, or null for the view from above. */
    pov(owner) { pov = owner; if (owner) ground(); fingers.clear(); view.spin = 0; camera.near = owner ? 0.08 : 1; camera.updateProjectionMatrix(); canvas.setAttribute('aria-label', owner ? 'The office through your eyes. Arrow keys to walk, drag to look around, Escape to leave.' : 'The office in 3D. Drag or use the arrow keys to turn it, pinch to zoom.'); },
    /** The floor height where someone can stand, or null. */
    stand(x, z, h) { return ground().stand(x, z, h); },
    /** Glides to a spot on the map, in metres. */
    look(x, z) { touched(); view.spin = 0; view.goal = [x - MAP[0] / 2 - LEFT, z - MAP[1] / 2 - TOP, 0.25]; },
    slide(meeting) { talk.art.draw(meeting); talk.map.needsUpdate = true; },
    notes(lines) { list1.art.draw(lines); list1.map.needsUpdate = true; },
    /** What the billboard says: { text, color, move }. */
    sign: null, post(message) { this.sign = message; signNext = 0; },
    /** New Year: the lights and the launch box, and one rocket. */
    festive(on) { show.show(Boolean(on)); }, rocket() { show.launch(); },
    /** True when a tap landed on the billboard. */
    onSign(clientX, clientY) { const r = host.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), camera); return ray.intersectObjects(signs).length > 0; },
    /** Where on the map a tap landed, in metres. */
    at(clientX, clientY) {
      const r = host.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), camera);
      return ray.ray.intersectPlane(plane, p) && [p.x + MAP[0] / 2 + LEFT, p.z + MAP[1] / 2 + TOP];
    },
    draw(agents, shot, t, dt, still) {
      lighten(dt);
      if (!fingers.size) { view.yaw += view.spin * dt; view.spin *= Math.exp(-3 * dt); }
      if (view.goal) { const k = still ? 1 : 1 - Math.exp(-3.2 * dt); const [x, y, z] = view.goal; view.x += (x - view.x) * k; view.y += (y - view.y) * k; view.zoom += (z - view.zoom) * k; if (Math.abs(z - view.zoom) + Math.hypot(x - view.x, y - view.y) < 0.02) view.goal = null; }
      const yaw = view.yaw + (view.touched || still ? 0 : Math.sin(t * 0.35) * (across ? 0.09 : 0.16));
      island.position.y = still ? 0 : Math.sin(t * 0.9) * 0.22; island.rotation.z = still ? 0 : Math.sin(t * 0.6) * 0.012; if (pov) { island.position.y = 0; island.rotation.z = 0; } under.material.opacity = 1 - island.position.y * 0.5;
      const half = Math.tan((FOV * Math.PI) / 360); const cp = Math.cos(view.pitch);
      // Stand just far enough back for the whole island, whichever side faces us
      const c = Math.abs(Math.cos(yaw)); const n = Math.abs(Math.sin(yaw)); const wide = HALF[0] * c + HALF[1] * n; const deep = HALF[0] * n + HALF[1] * c;
      const d = (Math.max(wide / camera.aspect, deep * Math.sin(view.pitch) + 2.2) / half + deep * cp * 0.62) * view.zoom * (across ? (camera.aspect < 1.5 ? 1.16 : 1.1) : 1.07); const look = [view.x, (across ? 2.4 * view.zoom : -0.6 * Math.min(1, view.zoom)) * cp, view.y];
      camera.position.set(look[0] + Math.sin(yaw) * cp * d, look[1] + Math.sin(view.pitch) * d, look[2] + Math.cos(yaw) * cp * d); camera.lookAt(...look);
      const wide2 = pov ? (camera.aspect < 1 ? 74 : 52) : FOV; if (camera.fov !== wide2) { camera.fov = wide2; camera.updateProjectionMatrix(); }
      if (pov) {
        const f = Math.cos(pov.pitch); aim.set(Math.sin(pov.yaw) * f, Math.sin(pov.pitch), Math.cos(pov.yaw) * f); eye.set(pov.x, FLOOR + pov.h + 1.32, pov.y);
        if (pov.third) { // behind the robot, but never through a wall
          eye.y += 0.45; let far = 0.6; const down = Math.min(aim.y, 0.25) - 0.2;
          while (far < 3.2 && !map.solid(eye.x - aim.x * (far + 0.25), eye.z - aim.z * (far + 0.25), eye.y - down * (far + 0.25) - FLOOR)) far += 0.1;
          aim.y = down; eye.addScaledVector(aim, -far);
        }
        place.localToWorld(eye); camera.position.copy(eye); camera.lookAt(eye.add(aim));
      }
      if (pov && this.close) closeUp(this.close);
      camera.updateMatrixWorld(); place.updateWorldMatrix(true, false); night.home.value.copy(place.matrixWorld).invert(); stars.position.copy(camera.position); night.bob.value = island.position.y;
      // Seen from behind, the tall walls sink so you still see inside
      const up = pov || Math.cos(yaw) > -0.12 ? 1 : 0.05; walls.scale.y += (up - walls.scale.y) * (still ? 1 : 1 - Math.exp(-9 * dt)); walls.position.y = FLOOR * (1 - walls.scale.y);
      island.updateMatrixWorld();
      for (const id of ids) bots[id].bot.visible = false; // the affiliate two are only here when their mode is on
      for (const a of agents) {
        const b = bots[a.id]; const far = pov ? Math.hypot(a.x - pov.x, a.y - pov.y) : 1; b.bot.visible = !pov || (a === pov ? pov.third : far > 0.5); // not from inside a robot
        b.turn = still ? a.face : toward(b.turn, a.face, 1 - Math.exp(-10 * dt));
        b.bot.position.set(a.x, FLOOR + a.h, a.y); b.bot.rotation.y = b.turn; const seated = ['sit', 'watch', 'eat', 'drink', 'rest'].includes(a.act);
        const up = (seated ? 0.3 : 0.36) + a.lift + (still ? 0 : Math.sin(t * 2.1 + a.phase) * (seated ? 0.012 : 0.07)); b.body.position.y = up; b.spot.position.y = 0.03; b.spot.scale.setScalar(1.18 - up * 0.5); b.body.rotation.x = a.lean;
        const shut = a.mood === 'calm' && !still && (t + a.x) % 4.4 < 0.13;
        for (const [m, o] of Object.entries(b.moods)) o.visible = m === (shut ? 'shut' : a.mood);
        const beat = a.beat ?? (still ? 0 : t + a.phase); const bite = a.act === 'eat' || a.act === 'drink' || a.act === 'vend' ? Math.max(0, Math.sin(beat * 1.5)) ** 3 : 0;
        const both = ['curl', 'box', 'ball', 'run', 'lead', 'cheer'].includes(a.act); b.left.visible = both;
        const has = { snack: a.act === 'eat' || (a.act === 'pick' && a.since > 2), soda: a.act === 'drink' || (a.act === 'vend' && a.since > 2), popcorn: a.act === 'watch', barbell: a.act === 'lift' };
        for (const [n, on] of Object.entries(has)) b.held[n].visible = on;
        for (const n of ['weight', 'glove']) for (const o of b.pairs[n]) o.visible = a.act === (n === 'weight' ? 'curl' : 'box');
        b.held.barbell.position.y = 0.95 + (Math.sin(beat * 2) + 1) * 0.42; b.held.popcorn.position.y = 0.55 + Math.max(0, Math.sin(beat * 1.1)) ** 6 * 0.1;
        b.arm.visible = both || has.snack || has.soda || a.act === 'vend' || a.act === 'pick' || a.act === 'gaze' || a.act === 'light' || a.court || a.cafe || a.garden || a.game === 'arc'; b.pad.visible = a.game === 'ps'; b.remote.visible = a.game === 'rc'; b.can.visible = a.garden; b.can.rotation.x = 0.35 + Math.sin(t * 2.2) * 0.3; b.paddle.visible = a.court; b.cup.visible = a.cafe; b.arm.rotation.x = a.court ? -1.25 - Math.sin(a.swing * Math.PI) * 1.5 : a.game === 'arc' && !still ? -1.35 + Math.sin(t * 14) * 0.12 : -1.25;
        if (a.act) {
          const [r1, l1] = { run: [Math.sin(beat * 11) * 0.9 - 0.4, -Math.sin(beat * 11) * 0.9 - 0.4], curl: [-1 - Math.sin(beat * 3) * 0.95, -1 + Math.sin(beat * 3) * 0.95], box: [-1.5 + Math.max(0, Math.sin(beat * 6)) * 0.55, -1.5 + Math.max(0, -Math.sin(beat * 6)) * 0.55], ball: [-2.7 + Math.sin(beat * 4) * 0.4, -2.7 - Math.sin(beat * 4) * 0.4], lead: [-1.75 + Math.sin(beat * 1.7) * 0.35, -0.5], gaze: [-2.3, 0], light: [-1.15 - Math.sin(a.swing * Math.PI) * 0.5, 0], cheer: [-2.75 + Math.sin(beat * 9) * 0.25, -2.75 - Math.sin(beat * 9) * 0.25] }[a.act] || [-1.3 - bite * 0.75, 0];
          b.arm.rotation.x = r1; b.left.rotation.x = l1;
        }
        b.arm.rotation.z = bite * -0.5; b.arm.position.z = a.act === 'box' && !still ? 0.12 + Math.max(0, Math.sin(beat * 6)) * 0.3 : 0.12; b.left.position.z = a.act === 'box' && !still ? 0.12 + Math.max(0, -Math.sin(beat * 6)) * 0.3 : 0.12;
        if (screens[a.id]) screens[a.id].emissiveIntensity = a.typing ? 1.25 : 0.45;
        p.set(a.x, 1.92 + a.h, a.y); place.localToWorld(p).project(camera); a.unseen = p.z > 1 || (pov && (a === pov ? !pov.third : far > 9));
        a.tag.style.transform = `translate(${(((p.x + 1) / 2) * host.clientWidth).toFixed(1)}px,${(((1 - p.y) / 2) * host.clientHeight).toFixed(1)}px) translate(-50%,-100%)`; a.tag.style.zIndex = Math.round((1 - p.z) * 1e4);
      }
      const busy = (at) => agents.some((a) => a.game && a.at.startsWith(at));
      for (const s of shows) { if (this.game && s.who === this.close) { this.game.draw(s.game.canvas.getContext('2d'), s.game.canvas.width, s.game.canvas.height); s.map.needsUpdate = true; continue; } const on = !still && busy(s.who); if (t >= s.next) { s.next = t + (on ? 0.07 : 0.4); s.game.draw(still ? 0 : t, on); s.map.needsUpdate = true; } }
      const at = (id) => { const a = !still && agents.find((o) => o.act && o.at === id); return a ? a.pace ?? 1 : 0; }; // the owner's own pace moves the belt
      for (const b of belts) b.map.offset.y += Math.min(dt || 0, 0.05) * 1.6 * at(b.who);
      bag.rotation.z += ((at('gym5') > 0.05 ? Math.sin(t * 6) * 0.13 - 0.05 : 0) - bag.rotation.z) * 0.3;
      if (t >= movie.next) { const seen = agents.some((a) => a.act === 'watch'); const shown = this.film?.(); movie.next = t + (shown || seen ? 0.09 : 1); movie.art.draw(still ? 0 : t, seen && !still, shown); movie.map.needsUpdate = true; }
      if (t >= signNext) { signNext = still ? Infinity : t + (this.sign?.move === 'scroll' ? 0.07 : 0.34); led.draw(this.sign, still ? 0 : t); ledMap.needsUpdate = true; }
      if (this.rc) compete(this.rc, Math.min(dt || 0, 0.05)); else for (const c of cars) drive(c, !still && busy(c.driver) ? c.pace : 0, Math.min(dt || 0, 0.05));
      const lit = agents.find((a) => a.act === 'light'); // the torch burns in the hand of whoever lights the rockets
      hemi.intensity = 0.8 + 0.5 * show.step(Math.min(dt || 0, 0.06), t, lit && [lit.x + Math.sin(lit.face) * 0.62, 1.05 + lit.lift, lit.y + Math.cos(lit.face) * 0.62], still);
      ball.visible = Boolean(shot); if (shot) ball.position.set(...shot);
      frame += 1; if (frame < 3 || (ease < 2 && frame % 2)) gl.shadowMap.needsUpdate = true; // every other frame is enough for shadows
      gl.render(world, camera);
    },
  };
}
