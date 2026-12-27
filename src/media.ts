import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input, type InputAudioTrack, type InputVideoTrack } from 'mediabunny'
import { HOPS, autoLook, findSpeech, levelGain, speechStats } from './auto'
import { readFile, writeFile } from './store'
import { type Look, type Media, uid } from './types'

type Opened = { video: InputVideoTrack | null; audio: InputAudioTrack | null; image?: ImageBitmap; sink?: AudioBufferSink }
const opened = new Map<string, Promise<Opened>>()

async function openBlob(blob: Blob): Promise<Opened & { input: Input }> {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS })
  const video = await input.getPrimaryVideoTrack()
  const audio = await input.getPrimaryAudioTrack()
  return { input, video, audio, sink: audio ? new AudioBufferSink(audio) : undefined }
}

export function open(m: Media): Promise<Opened> {
  let o = opened.get(m.id)
  if (!o) {
    o = readFile('media', m.id).then(async f => (m.kind === 'image' ? { video: null, audio: null, image: await createImageBitmap(f) } : openBlob(f)))
    opened.set(m.id, o)
    o.catch(() => opened.delete(m.id))
  }
  return o
}
export function closeAll() {
  for (const o of opened.values()) o.then(x => x.image?.close()).catch(() => {})
  opened.clear()
  thumbs.clear()
  for (const d of depths.values()) d.then(x => x?.close()).catch(() => {})
  depths.clear()
}

const depths = new Map<string, Promise<ImageBitmap | undefined>>()
/** How near each part of a picture is, bright being near, if it was ever measured. */
export function depthOf(m: Media) {
  let d = depths.get(m.id)
  if (!d) depths.set(m.id, (d = readFile('media', `${m.id}.depth`).then(createImageBitmap).catch(() => undefined)))
  return d
}
export async function saveDepth(m: Media, map: Blob) {
  await writeFile('media', `${m.id}.depth`, map)
  depths.delete(m.id)
}

/** Checks a picked file is something this phone can decode, then copies it into the app. */
export async function importFile(file: File): Promise<Media> {
  const m: Media = { id: uid(), name: file.name.replace(/\.[^.]+$/, ''), kind: 'video', duration: 0, w: 0, h: 0, hasAudio: false }
  if (file.type.startsWith('image/')) {
    const img = await createImageBitmap(file).catch(() => { throw new Error(`Can't open the picture "${file.name}".`) })
    Object.assign(m, { kind: 'image', w: img.width, h: img.height, duration: 3 })
    img.close()
  } else {
    const o = await openBlob(file).catch(() => { throw new Error(`"${file.name}" is not a supported file.`) })
    if (o.video && !(await o.video.canDecode())) throw new Error(`This phone can't read the video codec of "${file.name}".`)
    if (!o.video && !o.audio) throw new Error(`"${file.name}" has no video or sound.`)
    m.kind = o.video ? 'video' : 'audio'
    m.hasAudio = !!o.audio && (await o.audio.canDecode())
    if (!o.video && !m.hasAudio) throw new Error(`Can't read the sound of "${file.name}".`)
    m.duration = await (o.video ?? o.audio)!.computeDuration()
    m.w = o.video ? await o.video.getDisplayWidth() : 0
    m.h = o.video ? await o.video.getDisplayHeight() : 0
    if (!(m.duration > 0)) throw new Error(`"${file.name}" is empty.`)
  }
  await writeFile('media', m.id, file).catch(e => {
    throw new Error(e?.name === 'QuotaExceededError' ? "The phone's storage is full." : `Couldn't save "${file.name}".`)
  })
  return m
}

export async function frameSink(m: Media, width: number, poolSize = 12) {
  const { video } = await open(m)
  return new CanvasSink(video!, { width: Math.max(16, Math.round(width / 2) * 2), poolSize })
}

/** Phones often record the first picture a moment after the first sound; before it there is nothing to show. */
export const firstPicture = async (m: Media) => (await open(m)).video!.getFirstTimestamp()

/** Decoded audio covering at least [a, b), as one buffer that starts at `start`. */
export async function audioRange(m: Media, a: number, b: number): Promise<{ buffer: AudioBuffer; start: number } | null> {
  const { sink } = await open(m)
  if (!sink || !m.hasAudio) return null
  const parts: { buffer: AudioBuffer; timestamp: number }[] = []
  for await (const p of sink.buffers(Math.max(0, a - 0.05), b + 0.05)) parts.push(p)
  if (!parts.length) return null
  const { sampleRate } = parts[0].buffer
  const channels = Math.min(2, parts[0].buffer.numberOfChannels)
  const start = parts[0].timestamp
  const last = parts.at(-1)!
  const buffer = new AudioBuffer({ numberOfChannels: channels, sampleRate, length: Math.round((last.timestamp - start) * sampleRate) + last.buffer.length })
  for (const p of parts)
    for (let c = 0; c < channels; c++) buffer.copyToChannel(p.buffer.getChannelData(c), c, Math.round((p.timestamp - start) * sampleRate))
  return { buffer, start }
}

/** 16 kHz mono, as the caption model wants it. */
export async function pcm16k(m: Media, a: number, b: number): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, Math.ceil((b - a) * 16000), 16000)
  const r = await audioRange(m, a, b)
  if (r) {
    const s = new AudioBufferSourceNode(ctx, { buffer: r.buffer })
    s.connect(ctx.destination)
    s.start(Math.max(0, r.start - a), Math.max(0, a - r.start))
  }
  return (await ctx.startRendering()).getChannelData(0)
}

/** Listens through a file once: where the speech is and how loud. */
export async function analyseAudio(m: Media, minSilence: number, progress: (f: number) => void) {
  if (!m.hasAudio) return void Object.assign(m, { speech: [], loudness: -60, peak: 0, gain: 1 })
  const { sink } = await open(m)
  const hops = Math.ceil(m.duration * HOPS)
  const energy = new Float64Array(hops), count = new Uint32Array(hops)
  let peak = 0, reported = 0
  for await (const { buffer, timestamp } of sink!.buffers()) {
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) {
      const h = Math.floor((timestamp + i / buffer.sampleRate) * HOPS)
      if (h < 0 || h >= hops) continue
      energy[h] += data[i] * data[i]
      count[h]++
      peak = Math.max(peak, Math.abs(data[i]))
    }
    if (timestamp - reported > 2) {
      progress((reported = timestamp) / m.duration)
      await new Promise(r => setTimeout(r)) // let the screen breathe
    }
  }
  const db = Float32Array.from(energy, (e, i) => (count[i] ? Math.max(-90, 10 * Math.log10(e / count[i] + 1e-9)) : -90))
  m.speech = findSpeech(db, minSilence)
  m.loudness = speechStats(db, m.speech)
  m.peak = peak
  m.gain = levelGain(m.loudness)
}

/** Averages a few frames to work out a gentle colour correction. */
export async function analyseLook(m: Media): Promise<Look> {
  const c = new OffscreenCanvas(48, 48)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  let sum = 0, sq = 0, sat = 0, n = 0
  const add = (img: CanvasImageSource) => {
    ctx.drawImage(img, 0, 0, 48, 48)
    const d = ctx.getImageData(0, 0, 48, 48).data
    for (let i = 0; i < d.length; i += 4) {
      const y = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255
      const hi = Math.max(d[i], d[i + 1], d[i + 2])
      sum += y; sq += y * y; n++
      sat += hi ? (hi - Math.min(d[i], d[i + 1], d[i + 2])) / hi : 0
    }
  }
  const o = await open(m)
  if (o.image) add(o.image)
  else for await (const f of (await frameSink(m, 96)).canvasesAtTimestamps([0.1, 0.3, 0.5, 0.7, 0.9].map(f => f * m.duration))) f && add(f.canvas)
  if (!n) return { brightness: 1, contrast: 1, saturate: 1 }
  const mean = sum / n
  return autoLook(mean, Math.sqrt(Math.max(0, sq / n - mean * mean)), sat / n)
}

/** Small stills for the timeline, `step` seconds apart. */
const thumbs = new Map<string, Promise<{ step: number; urls: string[] }>>()
export function thumbnails(m: Media) {
  let t = thumbs.get(m.id)
  if (!t) thumbs.set(m.id, (t = makeThumbs(m)))
  return t
}
async function makeThumbs(m: Media) {
  const urls: string[] = []
  const c = document.createElement('canvas')
  c.height = 88
  c.width = Math.max(1, Math.round((88 * m.w) / m.h))
  const ctx = c.getContext('2d')!
  const snap = (img: CanvasImageSource) => { ctx.drawImage(img, 0, 0, c.width, c.height); urls.push(c.toDataURL('image/jpeg', 0.6)) }
  if (m.kind === 'image') { snap((await open(m)).image!); return { step: Infinity, urls } }
  const n = Math.min(40, Math.max(1, Math.ceil(m.duration)))
  const step = m.duration / n
  for await (const f of (await frameSink(m, c.width)).canvasesAtTimestamps(Array.from({ length: n }, (_, i) => (i + 0.5) * step)))
    f ? snap(f.canvas) : urls.push(urls.at(-1) ?? '')
  return { step, urls }
}
