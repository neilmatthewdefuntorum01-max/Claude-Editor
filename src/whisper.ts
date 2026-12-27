import { captionWindows, snapToSpeech } from './auto'
import { pcm16k } from './media'
import type { Media, Recipe, Word } from './types'

export const MODEL_MB = { tiny: 40, base: 76, small: 248 } as const
export type Request = { model: string; language: string; pcm: Float32Array } | { picture: { data: Uint8ClampedArray; width: number; height: number } }
type Reply = { id: number; chunks?: { text: string; timestamp: [number, number | null] }[]; depth?: Uint8Array; error?: string; download?: number; of?: number }
let worker: Worker | undefined
let next = 0, busy = 0

type Progress = (mb: number, of: number) => void
/** Hands work to the AI worker, which captions share with depth. A cut download gets one more try. */
export const ask = (request: Request, onDownload: Progress) => tell(request, onDownload).catch(async e => {
  console.warn('AI engine, trying again:', e)
  await new Promise(r => setTimeout(r, 1500))
  return tell(request, onDownload)
})
function tell(request: Request, onDownload: Progress) {
  worker ??= new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' })
  const w = worker, id = next++
  busy++
  return new Promise<Reply>((resolve, reject) => {
    const done = () => { busy--; w.removeEventListener('message', on); w.removeEventListener('error', fail) }
    const on = ({ data }: MessageEvent<Reply>) => {
      if (data.id !== id) return
      if (data.of) return onDownload(data.download! / 1e6, data.of / 1e6)
      done()
      // A runtime that failed to start stays broken, so the next request gets a new one.
      if (data.error && !busy && worker === w) { w.terminate(); worker = undefined }
      data.error ? reject(new Error(data.error)) : resolve(data)
    }
    const fail = (e: ErrorEvent) => { done(); w.terminate(); if (worker === w) worker = undefined; reject(new Error(e.message || 'The AI engine stopped')) }
    w.addEventListener('message', on)
    w.addEventListener('error', fail)
    w.postMessage({ id, request })
  })
}

/** Transcribes a file's speech into timed words, reporting the time it is listening to. */
export async function transcribe(m: Media, r: Recipe, status: (text: string, at: number) => void): Promise<Word[]> {
  const words: Word[] = []
  const windows = captionWindows(m.speech ?? [])
  for (const [i, [a, b]] of windows.entries()) {
    status(`Listening ${i + 1}/${windows.length}`, a)
    const pcm = (await pcm16k(m, a, b)).slice()
    const { chunks = [] } = await ask({ model: r.model, language: r.language, pcm }, (mb, of) => status(`Downloading AI ${Math.round(mb)}/${Math.round(of)} MB`, a))
    for (const c of chunks) {
      const text = c.text.trim()
      const t0 = Math.min(b, a + c.timestamp[0])
      const t1 = Math.min(b + 0.2, a + (c.timestamp[1] ?? c.timestamp[0] + 0.4))
      // The model describes noises as [Music] or (applause); those are not speech.
      if (text && !/^[[(♪*]|[\])♪*]$/.test(text)) words.push({ t0, t1: Math.max(t1, t0 + 0.05), text })
    }
  }
  return snapToSpeech(words, m.speech ?? [])
}
