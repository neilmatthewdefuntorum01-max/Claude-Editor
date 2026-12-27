import { widen } from './auto'
import { depthOf, open, saveDepth } from './media'
import type { Media } from './types'
import { ask } from './whisper'

/** Measures how far everything in a picture is, once, so the camera can move through it. */
export async function makeDepth(m: Media, status: (text: string) => void) {
  if (await depthOf(m)) return
  const image = (await open(m)).image!
  const s = Math.min(1, 518 / Math.min(m.w, m.h))
  const c = new OffscreenCanvas(Math.round(m.w * s), Math.round(m.h * s))
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0, c.width, c.height)
  const pixels = ctx.getImageData(0, 0, c.width, c.height)
  status('Measuring depth')
  const { depth } = await ask({ picture: { data: pixels.data, width: pixels.width, height: pixels.height } }, (mb, of) => status(`Downloading AI ${Math.round(mb)}/${Math.round(of)} MB`))
    .catch(e => { throw /fetch|network|load/i.test(String(e?.message)) ? new Error('3D moves need internet the first time.', { cause: e }) : e })
  const near = widen(depth!, c.width, c.height, 4)
  ctx.putImageData(new ImageData(Uint8ClampedArray.from({ length: near.length * 4 }, (_, i) => (i % 4 === 3 ? 255 : near[i >> 2])), c.width), 0, 0)
  await saveDepth(m, await c.convertToBlob())
}
