import { duck, layout, timelineSpeech } from './auto'
import { audioRange } from './media'
import { song } from './music'
import { type Project, mediaOf } from './types'

export const RATE = 48000

// Straight up to 0.8, then bends towards 1. Memoryless, so chunk edges never click.
const softClip = Float32Array.from({ length: 4097 }, (_, i) => {
  const x = (i / 2048 - 1) * 4, a = Math.abs(x)
  return Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19))
})

/** The finished soundtrack for [t0, t0 + dur). Preview and export both play exactly this. */
export async function mix(p: Project, t0: number, dur: number): Promise<AudioBuffer> {
  const length = Math.max(1, Math.round(dur * RATE))
  const ctx = new OfflineAudioContext(2, length, RATE)
  const bus = new GainNode(ctx, { gain: 0.25 })
  bus.connect(new WaveShaperNode(ctx, { curve: softClip })).connect(ctx.destination)
  const placed = layout(p.clips)

  const place = async (media: string, src: number, start: number, end: number) => {
    const m = mediaOf(p, media)
    const a = Math.max(start, t0), b = Math.min(end, t0 + dur)
    if (b <= a) return
    const from = src + a - start
    const r = await audioRange(m, from, from + b - a)
    if (!r) return
    const level = p.recipe.jobs.level ? (m.gain ?? 1) : 1
    const g = new GainNode(ctx, { gain: level })
    // A few milliseconds of fade hides the click at a cut.
    const fade = Math.min(0.008, (end - start) / 4)
    if (a === start) { g.gain.setValueAtTime(0, a - t0); g.gain.linearRampToValueAtTime(level, a - t0 + fade) }
    if (b === end) { g.gain.setValueAtTime(level, Math.max(0, b - t0 - fade)); g.gain.linearRampToValueAtTime(0, b - t0) }
    const s = new AudioBufferSourceNode(ctx, { buffer: r.buffer })
    s.connect(g).connect(bus)
    const late = Math.max(0, r.start - from)
    s.start(a - t0 + late, Math.max(0, from - r.start), Math.max(0, b - a - late))
  }
  const jobs = placed.filter(x => !x.clip.muted && mediaOf(p, x.clip.media).hasAudio).map(x => place(x.clip.media, x.clip.in, x.start, x.end))
  const total = placed.at(-1)?.end ?? 0
  if (p.voice) jobs.push(place(p.voice, 0, 0, Math.min(total, mediaOf(p, p.voice).duration)))
  await Promise.all(jobs)

  if (p.recipe.jobs.music) {
    const own = p.recipe.music === 'sarili'
    const buffer = own ? p.music && (await ownMusic(p)) : await song(p.recipe.music as 'lakad')
    if (buffer) {
      const speech = timelineSpeech(p, placed)
      const steps = Math.max(2, Math.ceil(dur * 20) + 1)
      const curve = Float32Array.from({ length: steps }, (_, i) => {
        const t = t0 + (i / (steps - 1)) * dur
        return p.recipe.musicVolume * duck(speech, t) * Math.min(1, Math.max(0, (total - t) / 1.2)) // fades out at the end
      })
      const g = new GainNode(ctx)
      g.gain.setValueCurveAtTime(curve, 0, length / RATE)
      const s = new AudioBufferSourceNode(ctx, { buffer, loop: true })
      s.connect(g).connect(bus)
      s.start(0, t0 % buffer.duration)
    }
  }
  return ctx.startRendering()
}

let own: { id: string; buffer: Promise<AudioBuffer | undefined> } | undefined
function ownMusic(p: Project) {
  const m = mediaOf(p, p.music!)
  // shortcut: the whole song is held decoded (~23 MB a minute), so only its first five minutes are used.
  if (own?.id !== m.id) own = { id: m.id, buffer: audioRange(m, 0, Math.min(300, m.duration)).then(r => r?.buffer) }
  return own.buffer
}
