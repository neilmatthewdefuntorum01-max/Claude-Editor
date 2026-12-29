// Pakikinig at pagsasalita gamit ang built-in na speech ng phone.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = Boolean(SR);

const ERRORS = {
  'not-allowed': 'Hindi pinayagan ang microphone. Buksan ang site settings ng browser at payagan ang Microphone.',
  'service-not-allowed': 'Naka-off ang speech recognition ng phone. Sa iPhone: Settings, General, Keyboard, Enable Dictation.',
  'audio-capture': 'Walang makitang microphone.',
  network: 'Kailangan ng internet ang pakikinig. Tingnan ang connection.',
  'language-not-supported': 'Hindi suportado ng phone ang wikang ito. Palitan sa Settings.',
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
    r.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') fail = ERRORS[e.error] || `Problema sa mic: ${e.error}`; };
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

export function speak(text, lang) {
  if (!synth) return Promise.resolve();
  hush();
  return new Promise((ok) => {
    const u = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    const want = lang.startsWith('en') ? /^en/i : /^(fil|tl)/i;
    u.voice = voices.find((v) => want.test(v.lang)) || null;
    u.lang = u.voice?.lang || lang;
    u.rate = 1.05;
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
