import { type AutomaticSpeechRecognitionPipeline, type DepthEstimationPipeline, RawImage, env, pipeline } from '@huggingface/transformers'
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'
import type { Request } from './whisper'

// The runtime ships inside the app; only the models themselves are downloaded, once.
env.allowLocalModels = false
env.backends.onnx.wasm!.wasmPaths = { mjs: new URL(mjs, location.origin).href, wasm: new URL(wasm, location.origin).href }

let ears: { model: string; pipe: AutomaticSpeechRecognitionPipeline } | undefined
let eyes: DepthEstimationPipeline | undefined

function load(id: number, task: 'automatic-speech-recognition' | 'depth-estimation', model: string) {
  const files = new Map<string, [number, number]>()
  return pipeline(task, `onnx-community/${model}`, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: e => {
      if (e.status !== 'progress') return
      files.set(e.file, [e.loaded, e.total])
      let done = 0, all = 0
      for (const [l, t] of files.values()) (done += l), (all += t)
      postMessage({ id, download: done, of: all })
    },
  })
}

async function answer(id: number, r: Request) {
  if ('picture' in r) {
    eyes ??= (await load(id, 'depth-estimation', 'depth-anything-v2-small')) as DepthEstimationPipeline
    const out = await eyes(new RawImage(r.picture.data, r.picture.width, r.picture.height, 4).rgb())
    const { depth } = Array.isArray(out) ? out[0] : out
    return { depth: (await depth.resize(r.picture.width, r.picture.height)).data }
  }
  if (ears?.model !== r.model) {
    await ears?.pipe.dispose()
    ears = undefined
    ears = { model: r.model, pipe: (await load(id, 'automatic-speech-recognition', `whisper-${r.model}_timestamped`)) as AutomaticSpeechRecognitionPipeline }
  }
  const out = await ears.pipe(r.pcm, { language: r.language, task: 'transcribe', return_timestamps: 'word' })
  return { chunks: (Array.isArray(out) ? out[0] : out).chunks ?? [] }
}

// One at a time: captions and depth can be asked for together, and the engine is not reentrant.
let turn: Promise<unknown> = Promise.resolve()
onmessage = ({ data: { id, request } }: MessageEvent<{ id: number; request: Request }>) => {
  turn = turn.then(() => answer(id, request)).then(r => postMessage({ id, ...r }), e => postMessage({ id, error: String((e as Error)?.message ?? e) }))
}
