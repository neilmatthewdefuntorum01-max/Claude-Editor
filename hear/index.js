// Writes down what a video says, on the phone itself: Whisper small in a worker, so the office keeps moving. Bundled by `npm run vendor:hear`.
// In: { load: true } or { samples: Float32Array at 16 kHz, pieces: [[from, to]] in seconds }. Out: { load: 0..1 }, { part: 0..1 }, { words, language }, { error }.
// shortcut: one thread and no GPU, because an Android WebView has neither; use WebGPU when phones' WebViews have it.
import { env, pipeline, Tensor } from '@huggingface/transformers';

const MODEL = 'onnx-community/whisper-small_timestamped';
env.allowLocalModels = false; env.backends.onnx.wasm.numThreads = 1; env.backends.onnx.wasm.wasmPaths = { wasm: new URL('./hear.wasm', self.location.href).href };
let ready = null;
const load = () => (ready ||= (() => {
  const files = {}; const all = 25e7; // about what the two parts of the model weigh
  return pipeline('automatic-speech-recognition', MODEL, { revision: '65caa70f294b46e1c33ff820aae6b16d048ab818', device: 'wasm', dtype: 'q8', progress_callback: (p) => { if (p.status !== 'progress') return; files[p.file] = p.loaded; postMessage({ load: Math.min(0.99, Object.values(files).reduce((a, b) => a + b, 0) / all) }); } });
})().catch((e) => { ready = null; throw e; }));

/** Without this Whisper answers in English, even for Tagalog. Its close relatives are taken as Tagalog: Whisper mixes them up. */
async function languageOf(p, samples) {
  const { input_features } = await p.processor(samples); const { logits } = await p.model({ input_features, decoder_input_ids: new Tensor('int64', [50258n], [1, 1]) }); const at = (id) => logits.data[id];
  const best = Object.entries(p.model.generation_config.lang_to_id).reduce((a, b) => (at(b[1]) > at(a[1]) ? b : a))[0].slice(2, -2); return ['id', 'ms', 'jw', 'su', 'haw', 'mi'].includes(best) ? 'tl' : best;
}

self.onmessage = async ({ data }) => {
  try {
    const p = await load(); if (data.load) { postMessage({ load: 1 }); return; }
    const { samples, pieces } = data; const cut = ([a, b]) => samples.subarray(Math.round(a * 16000), Math.round(b * 16000)); const loud = (x) => { let s = 0; for (const v of x) s += v * v; return s / x.length; };
    const language = await languageOf(p, cut(pieces.reduce((a, b) => (loud(cut(b)) > loud(cut(a)) ? b : a)))); const words = [];
    for (const [i, piece] of pieces.entries()) {
      const r = await p(cut(piece), { language, task: 'transcribe', return_timestamps: 'word', no_repeat_ngram_size: 6 });
      for (const { text, timestamp: [a, b] } of r.chunks) if (text.trim() && Number.isFinite(a)) words.push([text.trim(), piece[0] + a, Math.min(piece[1], piece[0] + (b ?? a + 0.3))]);
      postMessage({ part: (i + 1) / pieces.length });
    }
    postMessage({ words, language });
  } catch (e) { postMessage({ error: String(e?.message || e) }); }
};
