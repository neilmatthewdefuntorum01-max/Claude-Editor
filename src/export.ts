import { AudioBufferSource, CanvasSource, Mp4OutputFormat, Output, StreamTarget, canEncodeAudio, getFirstEncodableVideoCodec } from 'mediabunny'
import { captionLines, layout, totalOf } from './auto'
import { mix } from './mix'
import { FPS, draw, frames } from './render'
import { createFile, readFile, removeFile } from './store'
import { ASPECTS, type Project } from './types'

export type Quality = 720 | 1080

/** Renders the project to an MP4 in the app's storage and returns it. */
export async function exportVideo(p: Project, quality: Quality, progress: (f: number) => void, signal: AbortSignal): Promise<File> {
  const placed = layout(p.clips), lines = captionLines(p, placed)
  const total = totalOf(placed)
  if (total < 0.1) throw new Error('There are no clips on the timeline.')
  const scale = quality / 1080
  const [W, H] = ASPECTS[p.recipe.aspect].map(v => Math.round((v * scale) / 2) * 2)
  const bitrate = quality === 1080 ? 9e6 : 4.5e6
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: W, height: H, bitrate })
  if (!codec) throw new Error('This phone has no usable video encoder. Update Android System WebView.')
  if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000 }))) (await import('@mediabunny/aac-encoder')).registerAacEncoder()

  const name = `${p.id}.mp4`
  await removeFile('exports', name)
  const stream = await (await createFile('exports', name)).createWritable()
  const out = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new StreamTarget(stream, { chunked: true }) })
  const canvas = new OffscreenCanvas(W, H)
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  const video = new CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2 })
  const audio = new AudioBufferSource({ codec: 'aac', bitrate: 160e3 })
  out.addVideoTrack(video, { frameRate: FPS })
  out.addAudioTrack(audio)
  const CHUNK = 5
  try {
    await out.start()
    const count = Math.max(1, Math.round(total * FPS))
    let sound = 0
    for await (const { n, frame } of frames(p, placed, 0, scale)) {
      signal.throwIfAborted()
      if (n >= sound * FPS && sound < count / FPS) {
        await audio.add(await mix(p, sound, Math.min(CHUNK, count / FPS - sound)))
        sound += CHUNK
      }
      draw(ctx, p, placed, lines, n / FPS, frame)
      await video.add(n / FPS, 1 / FPS)
      if (n % 10 === 0) progress(n / count)
    }
    signal.throwIfAborted()
    await out.finalize()
  } catch (e) {
    await out.cancel().catch(() => {})
    await removeFile('exports', name)
    throw e
  }
  progress(1)
  return readFile('exports', name)
}
