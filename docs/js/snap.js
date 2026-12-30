// Nakikinig sa pitik ng daliri. Sa phone lang ito tumatakbo: walang nire-record at walang ipinapadala.
const HOP = 128;

/** Pitik = biglang matinis na tunog pagkatapos ng katahimikan, at wala na agad. Ibinabalik kung ilan ang narinig sa piraso. */
export class SnapDetector {
  constructor(rate) {
    this.a = Math.exp((-2 * Math.PI * 1500) / rate); // hiwalay ang tunog na lampas 1.5 kHz
    this.hops = (ms) => Math.round((ms / 1000) * (rate / HOP));
    Object.assign(this, { x: 0, y: 0, n: 0, hi: 0, all: 0, floor: 0.002, quiet: 0, wait: 0, on: null });
  }

  push(samples) {
    let snaps = 0;
    for (const x of samples) {
      this.y = this.a * (this.y + x - this.x); this.x = x;
      this.hi += this.y * this.y; this.all += x * x;
      if (++this.n < HOP) continue;
      snaps += this.hop(Math.sqrt(this.hi / HOP), Math.sqrt(this.all / HOP));
      this.n = this.hi = this.all = 0;
    }
    return snaps;
  }

  hop(hi, all) {
    const loud = Math.max(0.02, this.floor * 8);
    if (this.wait > 0) this.wait--;
    if (this.on) {
      const o = this.on;
      o.k++;
      if (hi > o.peak) { o.peak = hi; o.all = all; o.at = o.k; }
      if (o.k > this.hops(70)) { o.tail += hi; o.tails++; }
      if (o.k < this.hops(120)) return 0;
      this.on = null; this.quiet = 0;
      const yes = o.at <= this.hops(25) && o.peak > loud && o.peak / o.all > 0.5 && o.tail / o.tails < o.peak * 0.12;
      if (yes) this.wait = this.hops(60); // maikli, para marinig ang kasunod na pitik
      return yes ? 1 : 0;
    }
    if (hi > loud && this.quiet >= this.hops(40) && !this.wait) this.on = { k: 0, peak: hi, all, at: 0, tail: 0, tails: 0 };
    else if (hi > loud) this.quiet = 0;
    else this.quiet++;
    this.floor += (Math.min(hi, 0.05) - this.floor) * 0.01;
    return 0;
  }
}

/** Binibilang ang magkakasunod na pitik at sinasabi ang bilang kapag tumahimik na. */
export function countSnaps(done, gap = 700) {
  let n = 0; let timer;
  return () => { n++; clearTimeout(timer); timer = setTimeout(() => { const k = n; n = 0; done(k); }, gap); };
}

/** @returns {Promise<{stop: () => void}>} Hihingi ng pahintulot sa mic kung wala pa. */
export async function listenForSnaps(onSnap) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ac = new AudioContext();
  const src = ac.createMediaStreamSource(stream);
  let tap;
  try {
    await ac.audioWorklet.addModule(new URL('./ear.js', import.meta.url));
    tap = new AudioWorkletNode(ac, 'snap-ear'); tap.port.onmessage = () => onSnap();
  } catch { // walang worklet dito: sa mismong page makikinig
    const ear = new SnapDetector(ac.sampleRate); ear.wait = ear.hops(1000);
    tap = ac.createScriptProcessor(1024, 1, 1); tap.onaudioprocess = (e) => { if (ear.push(e.inputBuffer.getChannelData(0))) onSnap(); };
  }
  src.connect(tap); tap.connect(ac.destination); // tahimik ang labas; kailangan lang para umandar
  const wake = () => ac.resume();
  wake().catch(() => {});
  addEventListener('pointerdown', wake); // may mga browser na naghihintay ng unang pindot
  return { stop() { removeEventListener('pointerdown', wake); tap.disconnect(); if (tap.port) tap.port.onmessage = null; tap.onaudioprocess = null; stream.getTracks().forEach((t) => t.stop()); ac.close().catch(() => {}); } };
}
