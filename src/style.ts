// Shaders adapted from Lemo-Opuscar (https://github.com/lemomo-ai/lemo-opuscar), MIT, see public/lemo-opuscar-license.txt:
// VHS from core/post/crt.js, Thermal from styles/thermal-camera, 1-bit from styles/one-bit-dither, Comic from styles/halftone-dossier.
import type { Style } from './types'

const MODES: Style[] = ['vhs', 'thermal', 'onebit', 'comic']
const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0, 1); }`
const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D scene; uniform vec2 res; uniform float k, frame; uniform int mode;
float h1(float n){ return fract(sin(n*127.1+311.7)*43758.5453); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 at(vec2 px){ return texture(scene, px/res).rgb; }
float lum(vec3 c){ return dot(c, vec3(.299,.587,.114)); }
float cell(float n){ return max(1., floor(n*k+.5)); } // whole pixels at every export size

vec3 vhs(vec2 P){
  float band = smoothstep(.05, 0., abs(P.y/res.y - fract(h1(floor(frame/45.))*.7 + .15)));
  P.x += (h1(floor(P.y/cell(4.))*.13 + frame*7.1) - .5) * k * (2. + band*26.);
  vec3 c = at(P); float cb = 0., cr = 0.;
  for (int i=-4; i<=4; i++) { // tape keeps far less color detail than brightness, and red drifts right
    vec3 a = at(P + vec2(float(i)*3.*k, 0)), b = at(P + vec2(float(i)*3.*k - 6.*k, 0));
    cb += (a.b - lum(a))*.564/9.; cr += (b.r - lum(b))*.713/9.;
  }
  float Y = lum(c);
  c = vec3(Y + 1.403*cr, Y - .344*cb - .714*cr, Y + 1.773*cb) * 1.06;
  c = mix(c, vec3(.16,.08,.22), .05) + (h2(gl_FragCoord.xy + frame*17.) - .5) * (.07 + band*.3);
  c *= 1. - .2 * (.5 - .5*cos(6.2831853*gl_FragCoord.y/cell(6.))) * (1. - .6*lum(clamp(c,0.,1.)));
  vec2 u = gl_FragCoord.xy/res*2. - 1.;
  return c * (1. - .28*(u.x*u.x*u.y*u.y*2. + .25*dot(u,u)));
}
vec3 iron(float v){
  v = clamp(v,0.,1.);
  vec3 c0=vec3(0,0,.03), c1=vec3(.07,.02,.33), c2=vec3(.30,.03,.58), c3=vec3(.60,.07,.58), c4=vec3(.86,.20,.32), c5=vec3(.98,.47,.07), c6=vec3(1,.75,.13), c7=vec3(1,.98,.86);
  if(v<.10) return mix(c0,c1,v/.10);
  if(v<.25) return mix(c1,c2,(v-.10)/.15);
  if(v<.40) return mix(c2,c3,(v-.25)/.15);
  if(v<.55) return mix(c3,c4,(v-.40)/.15);
  if(v<.70) return mix(c4,c5,(v-.55)/.15);
  if(v<.86) return mix(c5,c6,(v-.70)/.16);
  return mix(c6,c7,(v-.86)/.14);
}
vec3 thermal(vec2 P){
  float T = 0., w = 0.;
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 d=vec2(x,y); float g=exp(-dot(d,d)/4.); T+=lum(at(P+d*4.*k))*g; w+=g; }
  T /= w;
  T += .45*(lum(at(P)) - T) + (h2(floor(P/cell(4.)) + frame*3.17) - .5)*.035;
  return iron(T*.95 + .04);
}
float bayer(vec2 p){
  int x=int(mod(p.x,8.)), y=int(mod(p.y,8.));
  int M[64] = int[64](0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21);
  return (float(M[y*8+x])+.5)/64.;
}
vec3 onebit(vec2 P){
  float s = cell(4.); vec2 c = floor(P/s);
  return smoothstep(.08,.88,lum(at((c+.5)*s))) < bayer(c) ? vec3(.086,.086,.102) : vec3(.914,.902,.839);
}
vec3 comic(vec2 P){
  float s = 15.*k; mat2 r = mat2(.9659,.2588,-.2588,.9659); // 15 degrees
  vec2 g = r*P/s, c = floor(g)+.5;
  vec3 a = at(P); float l = lum(a);
  vec3 flat_ = clamp(mix(vec3(l), a, 1.45), 0., 1.);
  flat_ = mix(floor(flat_*4.+.5)/4., vec3(1.,.98,.93), .22);
  float d = clamp(1.05 - lum(at(transpose(r)*c*s))*1.25, 0., 1.)*.72;
  float ink = 1. - smoothstep(d-.07, d+.07, length(g-c));
  float e = 2.*k, gx = lum(at(P+vec2(e,0)))-lum(at(P-vec2(e,0))), gy = lum(at(P+vec2(0,e)))-lum(at(P-vec2(0,e)));
  return mix(flat_, vec3(.09,.10,.22), max(ink*step(.05,d)*.85, smoothstep(.22,.42,length(vec2(gx,gy)))));
}
void main(){
  vec2 P = gl_FragCoord.xy;
  o = vec4(clamp(mode==0 ? vhs(P) : mode==1 ? thermal(P) : mode==2 ? onebit(P) : comic(P), 0., 1.), 1);
}`

let made: { gl: WebGL2RenderingContext; set: Record<'res' | 'k' | 'frame' | 'mode', WebGLUniformLocation | null> } | undefined

function setUp() {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2', { antialias: false, alpha: false })
  if (!gl) throw new Error("This phone can't draw styles. Set Style to None in Look.")
  const program = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, source)
    gl.compileShader(s)
    gl.attachShader(program, s)
  }
  gl.bindAttribLocation(program, 0, 'p')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("This phone can't draw styles. Set Style to None in Look.")
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  const u = (n: string) => gl.getUniformLocation(program, n)
  return { gl, set: { res: u('res'), k: u('k'), frame: u('frame'), mode: u('mode') } }
}

/** Redraws a picture in a style. The result is valid until the next call. */
export function stylize(source: HTMLCanvasElement | OffscreenCanvas, style: Style, frame: number, scale: number): OffscreenCanvas {
  if (!made || made.gl.isContextLost()) made = setUp()
  const { gl, set } = made
  const { width, height } = source
  if (gl.canvas.width !== width || gl.canvas.height !== height) Object.assign(gl.canvas, { width, height })
  gl.viewport(0, 0, width, height)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  gl.uniform2f(set.res, width, height)
  gl.uniform1f(set.k, scale)
  gl.uniform1f(set.frame, frame)
  gl.uniform1i(set.mode, MODES.indexOf(style))
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  return gl.canvas as OffscreenCanvas
}
