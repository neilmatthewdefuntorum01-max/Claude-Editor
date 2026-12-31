// Writes down what a video says on this phone: no account and no credits. The work is in docs/vendor/hear.js, a worker that is closed after each video to give its memory back.
import { HOME } from './account.js';

export const HEAR_MB = 240;
/** False in the claude.ai edition, which can't download the model, and on phones with too little memory. */
export const canHear = !HOME && 'Worker' in globalThis && 'WebAssembly' in globalThis && (globalThis.navigator?.deviceMemory ?? 8) >= 4;
const TRIES = 'ai-office-hear'; // counted before the work and cleared after it, so a phone that keeps closing the app is noticed
export const tooHeavy = () => Number(localStorage.getItem(TRIES)) >= 2;
export const tryAgain = () => localStorage.removeItem(TRIES);
/** Is the model on this phone already? */
export const haveEar = async () => { try { return (await (await caches.open('transformers-cache')).keys()).filter((r) => r.url.includes('whisper-small') && r.url.endsWith('.onnx')).length >= 2; } catch { return false; } };

function ask(message, onStep, signal) {
  return new Promise((ok, no) => {
    const w = new Worker(new URL('../vendor/hear.js', import.meta.url), { type: 'module' }); const end = (f, x) => { w.terminate(); signal?.removeEventListener('abort', stop); f(x); }; const stop = () => end(no, new DOMException('Stopped', 'AbortError'));
    if (signal?.aborted) { stop(); return; }
    signal?.addEventListener('abort', stop); w.onerror = (e) => end(no, new Error(e.message || 'The listening part could not start.'));
    w.onmessage = ({ data }) => { if (data.error) end(no, new Error(data.error)); else if (data.words || data.load === 1) end(ok, data); else onStep(data.load ?? data.part); };
    w.postMessage(message, message.samples ? [message.samples.buffer] : []);
  });
}
export const getEar = async (onStep, signal) => { await navigator.storage?.persist?.().catch(() => {}); await ask({ load: true }, onStep, signal); };
/** The words of 16 kHz sound as [[word, from, to]]; pieces are [from, to] in seconds. */
export async function hearWords(samples, pieces, onStep, signal) {
  localStorage.setItem(TRIES, Number(localStorage.getItem(TRIES)) + 1);
  try { return real((await ask({ samples, pieces }, onStep, signal)).words); } finally { tryAgain(); }
}
/** Without the tags and the endless repeats Whisper writes over music. */
export function real(words) {
  const plain = words.filter(([w]) => /[\p{L}\p{N}]/u.test(w) && !/^[[(♪]/.test(w)).map(([w, a, b]) => [w, Math.round(a * 100) / 100, Math.round(Math.max(a, b) * 100) / 100]); const key = (w) => w[0].toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return plain.filter((w, i) => !(i > 1 && key(w) === key(plain[i - 1]) && key(w) === key(plain[i - 2])));
}
