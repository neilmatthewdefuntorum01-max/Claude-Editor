import type { Camera } from './auto'
import { type Gl, paint, painter, texture } from './gl'

// Each output pixel walks a ray from the moved camera until it meets the surface that the depth map describes.
const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D photo, depth; uniform vec2 size; uniform vec4 part; uniform vec4 cam; uniform float aspect;
const float FAR = 2.6, ROOM = .9;
float z(vec2 uv){ return 1./mix(1./FAR, 1., texture(depth, uv).r); }
void main(){
  vec2 frame = vec2(aspect, 1.) / max(aspect, 1.);
  vec2 q = (part.xy + part.zw*gl_FragCoord.xy/size - .5) * frame * ROOM;
  // The subject, near the middle, is what the camera circles.
  float zp = 1./((1./z(vec2(.5,.5)) + 1./z(vec2(.42,.45)) + 1./z(vec2(.58,.45)) + 1./z(vec2(.5,.35)) + 1./z(vec2(.5,.62)))/5.);
  float lens = mix(1., zp/(zp - cam.z), cam.w);
  vec2 dir = q*lens - cam.xy/(zp - cam.z);
  #define ALONG(Z) ((cam.xy + ((Z) - cam.z)*dir)/(Z)/frame + .5)
  float a = max(1., cam.z + .02), b = a;
  for (int i = 1; i <= 32; i++) {
    b = max(1./mix(1., 1./(FAR+.05), float(i)/32.), cam.z + .02);
    if (z(ALONG(b)) <= b) break;
    a = b;
  }
  for (int i = 0; i < 6; i++) { float m = (a+b)*.5; if (z(ALONG(m)) <= m) b = m; else a = m; }
  vec2 uv = ALONG(b), way = ALONG(b*1.02) - uv;
  if (length(way) > 1e-6) {
    // Landing on a cliff in the depth means looking at something the photo never saw: mirror the background beside it.
    way = normalize(way);
    float back = z(uv - way*.022);
    if (back > z(uv + way*.012)*1.4) {
      vec2 edge = uv - way*.022, other = 2.*uv - ALONG(back) - way*.022;
      // Another thing in the way must not be copied in; a soft smear of the edge draws less attention.
      float clear = smoothstep(.72, .9, z(other)/back) * smoothstep(.72, .9, z(mix(edge, other, .5))/back);
      vec3 soft = textureLod(photo, edge, 5.).rgb;
      o = vec4(mix(soft, texture(photo, other).rgb, clear), 1);
      return;
    }
  }
  o = vec4(texture(photo, uv).rgb, 1);
}`

let made: Gl | undefined
let shown: CanvasImageSource | undefined, measured: ImageBitmap | undefined
const MAX = 2560

/** The photo seen from a moved camera. `part` is the piece of it to draw: left, bottom, width, height, all 0 to 1. */
export function parallax(photo: ImageBitmap, depth: ImageBitmap, cam: Camera, part: [number, number, number, number], width: number, height: number) {
  if (!made || made.gl.isContextLost()) {
    made = painter(FS)
    texture(made.gl, 0, true)
    texture(made.gl, 1)
    made.gl.uniform1i(made.at('photo'), 0)
    made.gl.uniform1i(made.at('depth'), 1)
    shown = measured = undefined
  }
  const { gl, at } = made
  if (shown !== photo) {
    const s = Math.min(1, MAX / Math.max(photo.width, photo.height))
    const c = new OffscreenCanvas(Math.round(photo.width * s), Math.round(photo.height * s))
    c.getContext('2d')!.drawImage(photo, 0, 0, c.width, c.height)
    gl.activeTexture(gl.TEXTURE0)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
    gl.generateMipmap(gl.TEXTURE_2D)
    shown = photo
  }
  if (measured !== depth) {
    // An ImageBitmap ignores the flip setting, a canvas does not.
    const c = new OffscreenCanvas(depth.width, depth.height)
    c.getContext('2d')!.drawImage(depth, 0, 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
    measured = depth
  }
  gl.uniform2f(at('size'), width, height)
  gl.uniform4f(at('part'), ...part)
  gl.uniform4f(at('cam'), cam.x, cam.y, cam.z, cam.lens)
  gl.uniform1f(at('aspect'), photo.width / photo.height)
  return paint(made, width, height)
}
