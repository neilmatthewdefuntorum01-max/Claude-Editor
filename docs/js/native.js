// Only in the Android app (android/): fills in the browser features its WebView doesn't have.
(() => {
  const app = window.AndroidOffice;
  if (!app) return;
  const give = (obj, name, value) => Object.defineProperty(obj, name, { value, configurable: true, writable: true });

  let ear = null;
  let turn = 0;
  give(window, 'SpeechRecognition', class {
    start() { ear = this; this.id = ++turn; app.listen(this.lang, this.id); }
    stop() { app.stopListening(false); }
    abort() { app.stopListening(true); this.finish(); }
    finish(error) {
      if (ear !== this) return;
      ear = null;
      if (error) this.onerror?.({ error });
      this.onend?.();
    }
  });

  const said = new Map();
  let n = 0;
  give(window, 'SpeechSynthesisUtterance', class { constructor(text) { this.text = text; } });
  give(window, 'speechSynthesis', {
    get speaking() { return said.size > 0; },
    getVoices: () => [],
    cancel() { app.hush(); const all = [...said.values()]; said.clear(); all.forEach((u) => u.onend?.()); },
    speak(u) { if (!u.text) return; const id = String(++n); said.set(id, u); app.speak(u.text, u.lang || 'en-US', id, String(u.rate || 1.05)); },
  });

  // A WebView sees no microphone at all until the app itself has the permission.
  let micAnswer = null;
  const media = navigator.mediaDevices;
  const record = media?.getUserMedia.bind(media);
  if (media) give(media, 'getUserMedia', async (what) => {
    const yes = await new Promise((ok) => { micAnswer?.(false); micAnswer = ok; app.askMic(); });
    if (!yes) throw new DOMException("The microphone isn't allowed.", 'NotAllowedError');
    return record(what);
  });

  let list = null;
  /** The videos on the phone: { access: 'all' | 'some' | 'no' | 'error', videos: [[id, name, seconds, bytes]] }. */
  window.officeGallery = (ask) => new Promise((done) => { list?.({ access: 'no', videos: [] }); list = done; app.gallery(ask); });

  window.officeEvent = (name, [id, value, last]) => {
    if (name === 'gallery') { list?.({ access: id, videos: value }); list = null; return; }
    if (name === 'mic') { micAnswer?.(id); micAnswer = null; return; }
    if (name === 'said') { const u = said.get(id); said.delete(id); u?.onend?.(); return; }
    if (name === 'word') { said.get(id)?.onboundary?.({ charIndex: value }); return; }
    if (!ear || ear.id !== id) return;
    if (name === 'hearError') { ear.finish(value); return; }
    if (value) ear.onresult?.({ results: [[{ transcript: value }]] });
    if (last) ear.finish();
  };

  give(navigator, 'clipboard', { writeText: async (text) => app.copy(text) });
  give(navigator, 'wakeLock', { request: async () => { app.awake(true); return { release: () => app.awake(false) }; } });

  const ok = (error) => { if (error) throw new Error(error); };
  const base64 = (blob) => new Promise((yes, no) => {
    const r = new FileReader();
    r.onload = () => yes(r.result.slice(r.result.indexOf(',') + 1));
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
  give(navigator, 'canShare', () => true);
  give(navigator, 'share', async ({ files: [file] }) => {
    const STEP = 3 * 256 * 1024; // a multiple of 3, so the pieces join cleanly
    ok(app.saveStart(file.name, file.type));
    for (let i = 0; i < file.size; i += STEP) ok(app.savePart(await base64(file.slice(i, i + STEP))));
    ok(app.saveEnd(file.type));
  });

  window.officeBody = async (blob) => {
    const STEP = 3 * 256 * 1024;
    ok(app.bodyStart());
    for (let i = 0; i < blob.size; i += STEP) ok(app.bodyPart(await base64(blob.slice(i, i + STEP))));
    return '1';
  };

  window.officeBack = () => {
    const box = document.querySelector('dialog[open]');
    if (box) { box.close(); return true; }
    const gal = document.querySelector('#gallery:not([hidden]) .gal-x');
    if (gal) { gal.click(); return true; }
    if (!document.getElementById('talk').hidden) { document.getElementById('talk-end').click(); return true; }
    const home = document.querySelector('.tabs [data-v=office]');
    if (home.hasAttribute('aria-current')) return false;
    home.click();
    return true;
  };
})();
