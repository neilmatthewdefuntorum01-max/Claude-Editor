import { captionWindows, snapToSpeech } from './auto'
import { pcm16k } from './media'
import type { Media, Recipe, Word } from './types'

export const MODEL_MB = { tiny: 40, base: 76, small: 248 } as const
type Reply = { id: number; chunks?: { text: string; timestamp: [number, number | null] }[]; error?: string; download?: number; of?: number }
let worker: Worker | undefined
let next = 0

function ask(model: string, language: string, pcm: Float32Array, onDownload: (mb: number, of: number) => void) {
  worker ??= new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' })
  const w = worker, id = next++
  return new Promise<NonNullable<Reply['chunks']>>((resolve, reject) => {
    const done = () => { w.removeEventListener('message', on); w.removeEventListener('error', fail) }
    const on = ({ data }: MessageEvent<Reply>) => {
      if (data.id !== id) return
      if (data.of) return onDownload(data.download! / 1e6, data.of / 1e6)
      done()
      data.error ? reject(new Error(data.error)) : resolve(data.chunks!)
    }
    const fail = (e: ErrorEvent) => { done(); w.terminate(); worker = undefined; reject(new Error(e.message || 'Huminto ang caption engine')) }
    w.addEventListener('message', on)
    w.addEventListener('error', fail)
    w.postMessage({ id, model, language, pcm }, [pcm.buffer])
  })
}

/** Transcribes a file's speech into timed words, reporting the time it is listening to. */
export async function transcribe(m: Media, r: Recipe, status: (text: string, at: number) => void): Promise<Word[]> {
  const words: Word[] = []
  const windows = captionWindows(m.speech ?? [])
  for (const [i, [a, b]] of windows.entries()) {
    status(`Nakikinig ${i + 1}/${windows.length}`, a)
    const chunks = await ask(r.model, r.language, (await pcm16k(m, a, b)).slice(), (mb, of) => status(`Dina-download ang AI ${Math.round(mb)}/${Math.round(of)} MB`, a))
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
