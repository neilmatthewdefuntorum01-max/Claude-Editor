import { type AutomaticSpeechRecognitionPipeline, env, pipeline } from '@huggingface/transformers'
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'

// The runtime ships inside the app; only the model itself is downloaded, once.
env.allowLocalModels = false
env.backends.onnx.wasm!.wasmPaths = { mjs: new URL(mjs, location.origin).href, wasm: new URL(wasm, location.origin).href }

let loaded: { model: string; pipe: AutomaticSpeechRecognitionPipeline } | undefined

onmessage = async ({ data }: MessageEvent<{ id: number; model: string; language: string; pcm: Float32Array }>) => {
  try {
    if (loaded?.model !== data.model) {
      await loaded?.pipe.dispose()
      loaded = undefined
      const files = new Map<string, [number, number]>()
      const pipe = await pipeline('automatic-speech-recognition', `onnx-community/whisper-${data.model}_timestamped`, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: e => {
          if (e.status !== 'progress') return
          files.set(e.file, [e.loaded, e.total])
          let done = 0, all = 0
          for (const [l, t] of files.values()) (done += l), (all += t)
          postMessage({ id: data.id, download: done, of: all })
        },
      })
      loaded = { model: data.model, pipe: pipe as AutomaticSpeechRecognitionPipeline }
    }
    const r = await loaded.pipe(data.pcm, { language: data.language, task: 'transcribe', return_timestamps: 'word' })
    const chunks = (Array.isArray(r) ? r[0] : r).chunks ?? []
    postMessage({ id: data.id, chunks })
  } catch (e) {
    postMessage({ id: data.id, error: String((e as Error)?.message ?? e) })
  }
}
