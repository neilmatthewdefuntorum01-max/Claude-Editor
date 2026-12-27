export type Gl = { gl: WebGL2RenderingContext; canvas: OffscreenCanvas; at: (name: string) => WebGLUniformLocation | null }

/** A canvas whose every pixel is drawn by one fragment shader. */
export function painter(fragment: string): Gl {
  const canvas = new OffscreenCanvas(1, 1)
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false })
  const fail = () => new Error("This phone can't draw styles or 3D moves. Set both to None in Look.")
  if (!gl) throw fail()
  const program = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main(){ gl_Position = vec4(p, 0, 1); }'], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, source)
    gl.compileShader(s)
    gl.attachShader(program, s)
  }
  gl.bindAttribLocation(program, 0, 'p')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(program)); throw fail() }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  const known = new Map<string, WebGLUniformLocation | null>()
  return { gl, canvas, at: n => { if (!known.has(n)) known.set(n, gl.getUniformLocation(program, n)); return known.get(n)! } }
}
export function texture(gl: WebGL2RenderingContext, unit: number, shrink = false) {
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, shrink ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
}
export function paint({ gl, canvas }: Gl, width: number, height: number) {
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
  gl.viewport(0, 0, width, height)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  return canvas
}
