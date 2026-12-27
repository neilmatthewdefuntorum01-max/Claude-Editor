import { type Line, type Placed, captionLines, clipAt, layout, totalOf } from './auto'
import { firstPicture, frameSink, open } from './media'
import { mix } from './mix'
import { FPS, type Frame, decodeWidth, draw, frames } from './render'
import { ASPECTS, type Project, mediaOf } from './types'

const SCALE = 0.5

/** Plays a project on a canvas. Sound is the clock; pictures that come late are dropped. */
export class Player {
  time = 0
  playing = false
  placed: Placed[] = []
  lines: Line[] = []
  total = 0
  private p!: Project
  private ctx: CanvasRenderingContext2D
  private audio?: AudioContext
  private run = 0
  private still: { key: string; frame: Frame | null } | undefined
  private wanted = false
  private busy = false

  constructor(readonly canvas: HTMLCanvasElement, private onTime: () => void, private onError: (e: unknown) => void) {
    this.ctx = canvas.getContext('2d')!
  }

  /** Call after any change to the project. */
  refresh(p: Project) {
    this.p = p
    this.placed = layout(p.clips)
    this.lines = captionLines(p, this.placed)
    this.total = totalOf(this.placed)
    const [W, H] = ASPECTS[p.recipe.aspect]
    if (this.canvas.width !== W * SCALE || this.canvas.height !== H * SCALE) Object.assign(this.canvas, { width: W * SCALE, height: H * SCALE })
    this.pause()
    this.seek(this.time)
  }

  seek(t: number) {
    this.time = Math.min(Math.max(0, t), Math.max(0, this.total - 1 / FPS))
    this.onTime()
    this.wanted = true
    if (!this.busy) void this.showStill()
  }

  private async showStill() {
    this.busy = true
    try {
      while (this.wanted && !this.playing) {
        this.wanted = false
        const t = this.time, here = this.placed[clipAt(this.placed, t)]
        if (!here) { this.paint(null); continue }
        const m = mediaOf(this.p, here.clip.media)
        const at = here.clip.in + t - here.start
        const key = `${m.id} ${at.toFixed(3)} ${this.p.recipe.aspect} ${this.p.recipe.fit}`
        if (this.still?.key !== key) {
          let frame: Frame | null = null
          if (m.kind === 'image') frame = { image: (await open(m)).image!, w: m.w, h: m.h }
          else {
            const f = await (await frameSink(m, decodeWidth(this.p, m.id, SCALE), 0)).getCanvas(Math.max(at, await firstPicture(m)))
            if (f) frame = { image: f.canvas, w: f.canvas.width, h: f.canvas.height }
          }
          this.still = { key, frame }
        }
        if (!this.playing) this.paint(this.still.frame)
      }
    } catch (e) { this.onError(e) } finally { this.busy = false }
  }

  private paint(frame: Frame | null) {
    this.ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
    draw(this.ctx, this.p, this.placed, this.lines, this.time, frame)
  }

  pause() {
    this.run++
    if (!this.playing) return
    this.playing = false
    void this.audio?.close()
    this.audio = undefined
    this.seek(this.time)
  }

  async play() {
    if (this.playing || !this.total) return
    const run = ++this.run
    const alive = () => this.run === run
    this.playing = true
    if (this.time >= this.total - 0.1) this.time = 0
    this.onTime()
    const audio = (this.audio = new AudioContext({ sampleRate: 48000 }))
    const from = this.time, first = Math.floor(from * FPS)
    const queue: { n: number; frame: Frame | null }[] = []
    const it = frames(this.p, this.placed, first, SCALE)
    try {
      const CHUNK = 1
      const [head, sound] = await Promise.all([it.next(), mix(this.p, from, CHUNK)])
      if (!alive()) return
      if (!head.done) queue.push(head.value)
      const zero = audio.currentTime + 0.06
      const schedule = (buffer: AudioBuffer, i: number) => {
        const s = new AudioBufferSourceNode(audio, { buffer })
        s.connect(audio.destination)
        const when = zero + i * CHUNK, late = Math.max(0, audio.currentTime - when)
        if (late < CHUNK) s.start(when + late, late)
      }
      schedule(sound, 0)
      const now = () => from + Math.max(0, audio.currentTime - zero)
      const pause = (ms: number) => new Promise(r => setTimeout(r, ms))

      const sounds = async () => {
        for (let i = 1; from + i * CHUNK < this.total && alive(); i++) {
          const b = await mix(this.p, from + i * CHUNK, CHUNK)
          if (!alive()) return
          schedule(b, i)
          while (alive() && now() < from + (i - 2) * CHUNK) await pause(50)
        }
      }
      const pictures = async () => {
        while (alive()) {
          if (queue.length >= 6) { await pause(8); continue }
          const r = await it.next()
          if (r.done) return
          queue.push(r.value)
        }
      }
      const fail = (e: unknown) => { if (alive()) { this.pause(); this.onError(e) } }
      sounds().catch(fail)
      pictures().catch(fail)

      let shown = queue[0]?.frame ?? null
      const tick = () => {
        if (!alive()) return
        this.time = now()
        if (this.time >= this.total) { this.time = 0; return this.pause() }
        while (queue.length && queue[0].n <= this.time * FPS + 0.5) shown = queue.shift()!.frame ?? shown
        this.paint(shown)
        this.onTime()
        requestAnimationFrame(tick)
      }
      tick()
      while (alive()) await pause(100)
    } catch (e) {
      if (alive()) { this.pause(); this.onError(e) }
    } finally { void it.return(undefined) }
  }
}
