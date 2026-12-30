// Nakikinig sa sariling audio thread, para walang mamiss na pitik kahit abala ang screen.
import { SnapDetector } from './snap.js';

registerProcessor('snap-ear', class extends AudioWorkletProcessor {
  constructor() { super(); this.ear = new SnapDetector(sampleRate); this.ear.wait = this.ear.hops(1000); } // may lagutok ang ibang mic pagbukas
  process([[samples]]) { if (samples && this.ear.push(samples)) this.port.postMessage(1); return true; }
});
