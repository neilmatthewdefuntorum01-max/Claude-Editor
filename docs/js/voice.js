// Pakikinig at pagsasalita gamit ang built-in na speech ng phone.
import { HOME } from './account.js';
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = Boolean(SR);

const ERRORS = {
  'not-allowed': HOME ? "Voice isn't available here. If you're in the Claude app, open this page in Chrome, or type instead." : window.AndroidOffice ? "The microphone isn't allowed. Open phone Settings, Apps, AI Office, Permissions, and allow Microphone." : "The microphone isn't allowed. Open your browser's site settings and allow Microphone.",
  'no-recognizer': 'This phone has no speech recognition. Install or enable the Google app, or type instead.',
  'recognizer-permission': "The phone's speech service isn't allowed to use the microphone. Allow Microphone for the Google app in phone Settings, Apps.",
  'service-not-allowed': 'Speech recognition is off on this device. On iPhone: Settings, General, Keyboard, Enable Dictation.',
  'audio-capture': 'No microphone found.',
  network: 'Listening needs the internet. Check your connection.',
  'language-not-supported': "This phone doesn't support that language. Change it in Settings.",
};

let rec;
/** Nakikinig sa isang utos. Resolve: ang narinig ('' kung wala). Reject: may mababasang dahilan. */
export function listen(lang, onPartial) {
  hush();
  stopListening();
  return new Promise((ok, no) => {
    const r = (rec = new SR());
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    let heard = '';
    let fail = '';
    r.onresult = (e) => {
      heard = Array.from(e.results, (x) => x[0].transcript).join(' ').trim();
      onPartial(heard);
    };
    r.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') fail = ERRORS[e.error] || `Microphone problem: ${e.error}`; };
    r.onend = () => { if (rec === r) rec = null; fail ? no(new Error(fail)) : ok(r.cancelled ? '' : heard); };
    try { r.start(); } catch (e) { no(e); }
  });
}
export function stopListening(cancel = true) {
  if (!rec) return;
  rec.cancelled = cancel;
  cancel ? rec.abort() : rec.stop();
}

const synth = window.speechSynthesis;
export const hush = () => synth?.cancel();
// Kailangan ng iPhone na may unang salita mula mismo sa pindot.
export const unlock = () => { if (synth && !synth.speaking) synth.speak(new SpeechSynthesisUtterance('')); };

export function speak(text, lang, onWord, rate = 1.05) {
  if (!synth) return Promise.resolve();
  hush();
  return new Promise((ok) => {
    const u = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    const want = lang.startsWith('en') ? /^en/i : /^(fil|tl)/i;
    u.voice = voices.find((v) => want.test(v.lang)) || null;
    u.lang = u.voice?.lang || lang;
    u.rate = rate; if (onWord) u.onboundary = (e) => onWord(e.charIndex);
    // May mga phone na hindi nagpapadala ng "end"; huwag maipit.
    const t = setTimeout(ok, 4000 + text.length * 120);
    u.onend = u.onerror = () => { clearTimeout(t); ok(); };
    synth.speak(u);
  });
}

export async function recordVoice() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const mr = new MediaRecorder(stream);
  const parts = [];
  mr.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise((ok) => { mr.onstop = () => { stream.getTracks().forEach((t) => t.stop()); ok(new Blob(parts, { type: mr.mimeType })); }; });
  mr.start();
  return { stop: () => { if (mr.state !== 'inactive') mr.stop(); return done; } };
}
