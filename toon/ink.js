// Dagdag na itsura ng frame: itim na guhit sa mga gilid ng 3D na mundo, malabong likuran, at mas matingkad na kulay.
// Hindi ginuguhitan ang mga tauhan: may sarili na silang tinta. Ang mundo lang ang inirerender ulit para sa lalim at normal.
import * as THREE from 'three';

const NORMAL = {
  vertexShader: `#include <common>
uniform mat3 uvm; varying vec3 vN; varying vec3 vV; varying vec2 vU;
void main(){ vU=(uvm*vec3(uv,1.)).xy;
#include <beginnormal_vertex>
#include <defaultnormal_vertex>
vN=transformedNormal;
#include <begin_vertex>
#include <project_vertex>
vV=mvPosition.xyz; }`,
  fragmentShader: `uniform sampler2D map; uniform float cutoff; uniform float kind; varying vec3 vN; varying vec3 vV; varying vec2 vU;
void main(){ if(cutoff>0.&&texture2D(map,vU).a<cutoff) discard;
vec3 n=dot(vN,vN)<1e-8?normalize(cross(dFdx(vV),dFdy(vV))):normalize(vN)*(gl_FrontFacing?1.:-1.); gl_FragColor=vec4(n*.5+.5,kind); }`,
};
const HEAD = `uniform sampler2D tC; uniform sampler2D tN; uniform sampler2D tD; uniform sampler2D tA; uniform sampler2D tAD; uniform vec2 px; uniform float near; uniform float far; varying vec2 vU;
float z(sampler2D t, vec2 u){ float d=texture2D(t,u).x; return near*far/(far-d*(far-near)); }
bool actor(vec2 u, float lim){ return texture2D(tA,u).a>lim && z(tAD,u)<z(tD,u); }`;
const INK = `${HEAD}
uniform float wide;
void main(){ vec4 c=texture2D(tC,vU); vec4 n=texture2D(tN,vU); float e=0.;
if(n.a>.4 && !actor(vU,.4)){ float d=z(tD,vU); float W=1./d; vec3 N=n.xyz*2.-1.; float w=wide*mix(1.,.6,clamp(log(d/4.)/2.7,0.,1.));
 for(int i=0;i<4;i++){ float a=float(i)*.785398; vec2 o=vec2(cos(a),sin(a))*px;
  for(int r=1;r<=2;r++){ vec2 s=o*w*(float(r)*.5); float zp=z(tD,vU+s); float zq=z(tD,vU-s);
   e=max(e,smoothstep(.02,.05,(2.*W-1./zp-1./zq)/W)); // gilid na mas malapit kaysa sa kasunod nito
   if(n.a>.8 && r==1){ vec4 p=texture2D(tN,vU+s); vec4 q=texture2D(tN,vU-s);
    if(p.a>.8&&abs(zp-d)<d*.04) e=max(e,(1.-smoothstep(.62,.8,dot(N,p.xyz*2.-1.)))*.9); if(q.a>.8&&abs(zq-d)<d*.04) e=max(e,(1.-smoothstep(.62,.8,dot(N,q.xyz*2.-1.)))*.9); } } }
 e*=1.-smoothstep(45.,130.,d); }
gl_FragColor=vec4(mix(c.rgb,vec3(.045,.03,.06),e),1.); }`;
const LENS = `${HEAD}
uniform float focus; uniform float blur;
float soft(float d){ return blur/focus*max(0.,d-focus-.5)/d; }
void main(){ vec3 c=texture2D(tC,vU).rgb; float r=soft(z(tD,vU));
if(r>.6 && !actor(vU,.04)){ vec3 sum=c; float n=1.; float turn=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)*.9;
 for(int i=1;i<=28;i++){ float k=sqrt(float(i)/28.)*r; float a=float(i)*2.39996+turn; vec2 u=vU+vec2(cos(a),sin(a))*k*px; if(actor(u,.04)||soft(z(tD,u))<k*.55) continue; sum+=texture2D(tC,u).rgb; n+=1.; } c=sum/n; }
float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,1.16); c=mix(c+vec3(.012,-.006,.05)*(1.-l),c,smoothstep(.15,.6,l)); c=clamp(c,0.,1.); c=mix(c,c*c*(3.-2.*c),.35);
gl_FragColor=vec4(c,1.); }`;

export function makeInk(gl, scene, stage, actors, camera) {
  const depth = () => { const t = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType); return t; };
  const opt = () => ({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth() });
  const world = new THREE.WebGLRenderTarget(1, 1, opt()); const cast = new THREE.WebGLRenderTarget(1, 1, opt());
  let copy = null; const none = new THREE.Texture(); const mats = new Map(); const px = new THREE.Vector2();
  const u = { tC: { value: null }, tN: { value: world.texture }, tD: { value: world.depthTexture }, tA: { value: cast.texture }, tAD: { value: cast.depthTexture }, px: { value: px }, near: { value: camera.near }, far: { value: camera.far }, wide: { value: 3 }, focus: { value: 4 }, blur: { value: 0 } };
  const pass = (fragmentShader) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
  const ink = pass(INK); const lens = pass(LENS); const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ink); quad.frustumCulled = false; const flat = new THREE.Scene(); flat.add(quad);
  const full = (m) => { quad.material = m; gl.render(flat, camera); };
  const bare = (m, kind) => { const key = m.alphaTest > 0 && m.map ? m.map.uuid + kind : kind; if (!mats.has(key)) mats.set(key, new THREE.ShaderMaterial({ ...NORMAL, side: THREE.DoubleSide, uniforms: { map: { value: m.map || none }, uvm: { value: m.map?.matrix || new THREE.Matrix3() }, cutoff: { value: m.alphaTest > 0 && m.map ? m.alphaTest : 0 }, kind: { value: kind } } })); return mats.get(key); };
  const grab = () => { gl.state.activeTexture(gl.getContext().TEXTURE0); gl.copyFramebufferToTexture(copy); }; // kung hindi, sa ibang texture mapupunta ang ikalawang kopya

  /** Tawagin pagkatapos iguhit ang buong eksena sa canvas. `line` at `blur` ay bahagi ng maikling gilid ng larawan. */
  return ({ line, blur, focus, models }) => {
    const { width: w, height: h } = gl.domElement; const side = Math.min(w, h);
    if (copy?.image.width !== w || copy.image.height !== h) { copy?.dispose(); copy = new THREE.FramebufferTexture(w, h); copy.minFilter = copy.magFilter = THREE.LinearFilter; world.setSize(w, h); cast.setSize(w, h); }
    px.set(1 / w, 1 / h); u.tC.value = copy; u.wide.value = Math.max(1, line * side); u.focus.value = focus; u.blur.value = blur * side; grab();
    const back = []; const smooth = new Set(); for (const m of models) m.root.traverse((o) => smooth.add(o)); // sa mga sasakyan, hugis lang ang ginuguhitan
    stage.traverse((o) => {
      if (o.isLine || o.isSprite) { if (o.visible) { back.push([o, 'visible', true]); o.visible = false; } return; }
      if (!o.isMesh) return; const m = Array.isArray(o.material) ? o.material[0] : o.material;
      const card = m.transparent && m.alphaTest > 0; // lumulutang na effect: walang guhit sa ibabaw nito
      if (o.renderOrder === -10 /* langit */ || (m.transparent && !card)) { if (o.visible) { back.push([o, 'visible', true]); o.visible = false; } return; }
      back.push([o, 'material', o.material]); o.material = bare(m, card || (m.alphaTest > 0 && m.map) ? 0.25 : smooth.has(o) ? 0.6 : 1);
    });
    const shadows = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; const was = actors.visible;
    const color = gl.getClearColor(new THREE.Color()); const alpha = gl.getClearAlpha(); gl.setClearColor(0, 0);
    actors.visible = false; gl.setRenderTarget(world); gl.render(scene, camera); for (const [o, k, v] of back) o[k] = v;
    actors.visible = was; stage.visible = false; gl.setRenderTarget(cast); gl.render(scene, camera); stage.visible = true;
    gl.setRenderTarget(null); gl.setClearColor(color, alpha); full(ink);
    if (blur) { grab(); full(lens); }
    gl.shadowMap.autoUpdate = shadows;
  };
}
