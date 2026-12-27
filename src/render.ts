import { type Line, type Placed, camera, clipAt, totalOf } from './auto'
import { depthOf, firstPicture, frameSink, open } from './media'
import { parallax } from './parallax'
import { stylize } from './style'
import { ASPECTS, type Media, type Project, mediaOf } from './types'

export const FPS = 30
export type Frame = { image: CanvasImageSource; w: number; h: number; depth?: ImageBitmap }

export async function picture(m: Media): Promise<Frame> {
  return { image: (await open(m)).image!, w: m.w, h: m.h, depth: await depthOf(m) }
}

/** Width to decode a clip at: enough for the output, never more than the file has. */
export function decodeWidth(p: Project, mediaId: string, scale: number) {
  const m = mediaOf(p, mediaId)
  const [W, H] = ASPECTS[p.recipe.aspect]
  const cover = Math.max(W / m.w, H / m.h), contain = Math.min(W / m.w, H / m.h)
  return Math.min(1, (p.recipe.fit === 'cover' || cover / contain < 1.1 ? cover : contain) * scale * 1.1) * m.w
}

/** Decoded pictures on the output's frame grid, from frame `first` to the end. */
export async function* frames(p: Project, placed: Placed[], first: number, scale: number): AsyncGenerator<{ n: number; frame: Frame | null }> {
  const total = Math.max(1, Math.round(totalOf(placed) * FPS))
  type Run = { media: string; ns: number[]; at: number[] }
  const runs: Run[] = []
  // Neighbouring cuts of one file decode in a single pass, which is what makes jump cuts smooth.
  for (let n = first; n < total; n++) {
    const { clip, start } = placed[clipAt(placed, n / FPS)]
    const at = clip.in + n / FPS - start
    const last = runs.at(-1)
    if (last && last.media === clip.media && at >= last.at.at(-1)!) last.ns.push(n), last.at.push(at)
    else runs.push({ media: clip.media, ns: [n], at: [at] })
  }
  async function* play(r: Run) {
    const m = mediaOf(p, r.media)
    if (m.kind === 'image') {
      const frame = await picture(m)
      for (const n of r.ns) yield { n, frame }
      return
    }
    const sink = await frameSink(m, decodeWidth(p, r.media, scale))
    const first = await firstPicture(m)
    let i = 0
    for await (const f of sink.canvasesAtTimestamps(r.at.map(t => Math.max(t, first)))) yield { n: r.ns[i++], frame: f && { image: f.canvas, w: f.canvas.width, h: f.canvas.height } }
  }
  const iters = runs.map(play)
  const heads: (ReturnType<(typeof iters)[number]['next']> | undefined)[] = []
  try {
    for (let i = 0; i < iters.length; i++) {
      heads[i + 1] = iters[i + 1]?.next() // warm up the next file before it is needed
      heads[i + 1]?.catch(() => {})
      let r = await (heads[i] ?? iters[i].next())
      while (!r.done) { yield r.value; r = await iters[i].next() }
    }
  } finally {
    for (const it of iters) void it.return(undefined)
  }
}

const tiny = new OffscreenCanvas(24, 24)
const tinyCtx = tiny.getContext('2d')!
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** Paints one moment of the film. The context is already scaled to output pixels. */
export function draw(ctx: Ctx, p: Project, placed: Placed[], lines: Line[], t: number, frame: Frame | null) {
  const [W, H] = ASPECTS[p.recipe.aspect]
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)
  const here = placed[clipAt(placed, t)]
  if (!here) return
  const { clip, start, end } = here
  const { jobs, fit } = p.recipe
  const m = mediaOf(p, clip.media)
  const since = t - start, trans = jobs.transition ? clip.transition : 'none'
  if (frame) {
    const cover = Math.max(W / frame.w, H / frame.h), contain = Math.min(W / frame.w, H / frame.h)
    const near = cover / contain < 1.1
    if (jobs.color && m.look) ctx.filter = `brightness(${m.look.brightness}) contrast(${m.look.contrast}) saturate(${m.look.saturate})`
    if (fit === 'blur' && !near) {
      // Shrinking to a few pixels and stretching back is a blur every phone can afford.
      const s = Math.max(24 / frame.w, 24 / frame.h)
      tinyCtx.drawImage(frame.image, (24 - frame.w * s) / 2, (24 - frame.h * s) / 2, frame.w * s, frame.h * s)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.globalAlpha = 0.55
      const b = Math.max(W, H) * 1.1
      ctx.drawImage(tiny, (W - b) / 2, (H - b) / 2, b, b)
      ctx.globalAlpha = 1
    }
    let z = 1
    const deep = clip.move && frame.depth
    if (jobs.zoom && !deep) z += clip.zoom + (m.kind === 'image' ? 0.1 : 0.03) * (since / Math.max(0.1, end - start))
    if (trans === 'pop') z *= 1 + 0.18 * (1 - ease(since / 0.28))
    const s = (fit === 'cover' || near ? cover : contain) * z
    // Faces sit above centre, so zoom around there.
    const w = frame.w * s, h = frame.h * s, x = (W - w) / 2, y = (H - h) * (fit === 'cover' || near ? 0.42 : 0.5)
    if (deep) {
      // Only the part on screen is worth drawing.
      const left = Math.max(0, x), top = Math.max(0, y), wide = Math.min(W, x + w) - left, high = Math.min(H, y + h) - top
      const k = ctx.canvas.width / W
      const seen = parallax(frame.image as ImageBitmap, deep, camera(clip.move!, since, end - start), [(left - x) / w, 1 - (top + high - y) / h, wide / w, high / h], Math.round(wide * k), Math.round(high * k))
      ctx.drawImage(seen, left, top, wide, high)
    } else ctx.drawImage(frame.image, x, y, w, h)
    ctx.filter = 'none'
    const { style } = p.recipe
    if (style && style !== 'none') ctx.drawImage(stylize(ctx.canvas, style, Math.round(t * FPS), ctx.canvas.width / W), 0, 0, W, H)
  }
  const next = placed[placed.indexOf(here) + 1]
  if (trans === 'flash') veil(ctx, W, H, '#fff', 1 - since / 0.22)
  if (trans === 'dip') veil(ctx, W, H, '#000', 1 - since / 0.25)
  if (jobs.transition && next?.clip.transition === 'dip') veil(ctx, W, H, '#000', 1 - (end - t) / 0.25)
  words(ctx, p, t, placed.at(-1)!.end, W, H)
  if (jobs.caption) {
    const line = lines.find(l => t >= l.t0 && t < l.t1)
    if (line) caption(ctx, p, line, t, W, H)
  }
}

/** The opening title, the label that stays, and the ending. */
function words(ctx: Ctx, p: Project, t: number, total: number, W: number, H: number) {
  const { title, label, ending } = p.recipe, unit = Math.min(W, H) / 1080, edge = W * 0.06
  const font = (weight: number, size: number, text: string, max: number) => {
    ctx.font = `${weight} ${size}px "Figtree Variable"`
    const wide = ctx.measureText(text).width
    if (wide > max) ctx.font = `${weight} ${(size *= max / wide)}px "Figtree Variable"`
    return [size, Math.min(wide, max)]
  }
  ctx.save()
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  if (label) {
    const [size, wide] = font(700, 50 * unit, label, W * 0.6)
    ctx.fillStyle = 'rgba(0,0,0,.6)'
    box(ctx, edge, H * 0.09, wide + size, size * 1.7, size * 0.4)
    ctx.fillStyle = '#fff'
    ctx.fillText(label, edge + size / 2, H * 0.09 + size * 0.88)
  }
  const opening = Math.min(4, total / 2), closing = Math.min(3, total / 2)
  if (title && t < opening) {
    ctx.globalAlpha = Math.min(ease(t / 0.6), ease((opening - t) / 0.5))
    const [size] = font(800, 84 * unit, title, W * 0.8)
    const y = H * 0.3
    ctx.fillStyle = '#FFC21A'
    ctx.fillRect(edge, y - size * 0.6, size * 0.12 * ease(t / 0.4), size * 1.2)
    ctx.shadowColor = 'rgba(0,0,0,.8)'
    ctx.shadowBlur = size * 0.3
    ctx.fillStyle = '#fff'
    ctx.fillText(title, edge + size * 0.4, y)
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
  }
  if (ending && t >= total - closing) {
    const [size, wide] = font(800, 72 * unit, ending, W * 0.76)
    const pop = ease((t - total + closing) / 0.3)
    ctx.translate(W / 2, H * 0.24)
    ctx.scale(pop, pop)
    ctx.fillStyle = '#FFC21A'
    box(ctx, -wide / 2 - size * 0.6, -size * 0.9, wide + size * 1.2, size * 1.8, size * 0.5)
    ctx.fillStyle = '#1c1400'
    ctx.fillText(ending, -wide / 2, size * 0.04)
  }
  ctx.restore()
}

const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3
function veil(ctx: Ctx, W: number, H: number, color: string, a: number) {
  if (a <= 0) return
  ctx.globalAlpha = Math.min(1, a)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, W, H)
  ctx.globalAlpha = 1
}

function caption(ctx: Ctx, p: Project, line: Line, t: number, W: number, H: number) {
  const { captionStyle: style, captionY, jobs } = p.recipe
  const upper = style !== 'simple'
  const unit = Math.min(W, H) / 1080
  let size = (style === 'bida' ? 104 : style === 'kahon' ? 78 : 54) * unit
  const words = line.words.map(w => ({ ...w, text: upper ? w.text.toUpperCase() : w.text }))
  const font = () => (ctx.font = style === 'bida' ? `${size}px Anton` : `${style === 'kahon' ? 800 : 600} ${size}px "Figtree Variable"`)
  const max = W * 0.86
  font()
  const widest = Math.max(...words.map(w => ctx.measureText(w.text).width))
  if (widest > max) { size *= max / widest; font() }
  const space = size * 0.26
  const rows: { words: { w: (typeof words)[number]; x: number; width: number }[]; width: number }[] = []
  for (const w of words) {
    const width = ctx.measureText(w.text).width
    let row = rows.at(-1)
    if (!row || row.width + space + width > max) rows.push((row = { words: [], width: 0 }))
    const x = row.width ? row.width + space : 0
    row.words.push({ w, x, width })
    row.width = x + width
  }
  const lead = size * 1.22
  const pop = style === 'simple' ? 1 : 0.86 + 0.14 * ease((t - line.t0) / 0.12)
  ctx.save()
  ctx.translate(W / 2, H * captionY)
  ctx.scale(pop, pop)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.lineJoin = 'round'
  rows.forEach((row, r) => {
    const y = (r - (rows.length - 1) / 2) * lead
    if (style === 'simple') {
      ctx.fillStyle = 'rgba(0,0,0,.66)'
      box(ctx, -row.width / 2 - size * 0.35, y - lead / 2, row.width + size * 0.7, lead, size * 0.16)
    }
    for (const { w, x, width } of row.words) {
      const left = x - row.width / 2
      const active = jobs.highlight && t >= w.t0 && t < w.t1
      if (style === 'kahon' && active) {
        ctx.fillStyle = '#E4572E'
        box(ctx, left - size * 0.16, y - lead * 0.47, width + size * 0.32, lead * 0.94, size * 0.2)
      }
      if (style !== 'simple') {
        ctx.strokeStyle = '#000'
        ctx.lineWidth = size * (style === 'bida' ? 0.17 : 0.11)
        if (!(style === 'kahon' && active)) ctx.strokeText(w.text, left, y)
      }
      ctx.fillStyle = jobs.highlight && style !== 'kahon' && (active || w.key) ? (active ? '#FFC21A' : '#7CF5C4') : '#fff'
      ctx.fillText(w.text, left, y)
    }
  })
  ctx.restore()
}
function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}
