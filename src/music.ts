import { BPM, type Recipe } from './types'

// Original loops made from oscillators and noise, so exports carry no copyright claims.
const RATE = 48000
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
type Song = { bpm: number; chords: number[][]; bass: string; kick: string; snare: string; hat: string; lead: string; wave: OscillatorType; pad: number }

// Patterns are sixteen steps per bar.
const SONGS: Record<Exclude<Recipe['music'], 'sarili'>, Song> = {
  lakad: { bpm: BPM.lakad, chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], bass: 'x..x..x...x.x...', kick: 'x...x...x...x...', snare: '....x.......x..x', hat: '..x...x...x...xx', lead: '0.1.2.1.0.2.1...', wave: 'triangle', pad: 0.035 },
  lambing: { bpm: BPM.lambing, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], bass: 'x.......x.......', kick: 'x.........x.....', snare: '........x.......', hat: '....x.......x...', lead: '0...2...1...3...', wave: 'sine', pad: 0.06 },
  kaba: { bpm: BPM.kaba, chords: [[50, 53, 57], [50, 53, 57], [46, 50, 53], [49, 52, 57]], bass: 'x.x.x.x.x.x.x.x.', kick: 'x.......x..x....', snare: '............x...', hat: 'x.x.x.x.x.x.x.x.', lead: '0.......2.......', wave: 'sawtooth', pad: 0.045 },
}

const cache = new Map<string, Promise<AudioBuffer>>()
export function song(name: keyof typeof SONGS) {
  let s = cache.get(name)
  if (!s) cache.set(name, (s = render(SONGS[name])))
  return s
}

async function render(s: Song) {
  const step = 60 / s.bpm / 4
  const bars = s.chords.length
  const len = Math.round(bars * 16 * step * RATE)
  // Played twice; the second pass already has the first one's tails, so it loops cleanly.
  const ctx = new OfflineAudioContext(2, len * 2, RATE)
  const noise = new AudioBuffer({ length: RATE, sampleRate: RATE })
  const nd = noise.getChannelData(0)
  let seed = 9
  for (let i = 0; i < nd.length; i++) nd[i] = ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1

  const env = (t: number, peak: number, dur: number, attack = 0.004) => {
    const g = new GainNode(ctx, { gain: 0 })
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    g.connect(ctx.destination)
    return g
  }
  const tone = (t: number, f: number, type: OscillatorType, peak: number, dur: number, attack?: number, cutoff = 1800) => {
    const o = new OscillatorNode(ctx, { type, frequency: f })
    o.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: cutoff })).connect(env(t, peak, dur, attack))
    o.start(t)
    o.stop(t + dur)
    return o
  }
  const hiss = (t: number, freq: number, peak: number, dur: number) => {
    const n = new AudioBufferSourceNode(ctx, { buffer: noise })
    n.connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: freq })).connect(env(t, peak, dur))
    n.start(t, (t * 7) % 0.5, dur)
  }
  for (let i = 0; i < bars * 32; i++) {
    const t = i * step, k = i % 16
    const chord = s.chords[Math.floor(i / 16) % bars]
    if (k === 0) for (const n of chord) tone(t, hz(n), 'sawtooth', s.pad, step * 17, step * 3, 700)
    if (s.bass[k] === 'x') tone(t, hz(chord[0] - 24), 'triangle', 0.32, step * 2.4)
    if (s.kick[k] === 'x') tone(t, 130, 'sine', 0.7, 0.24).frequency.exponentialRampToValueAtTime(42, t + 0.13)
    if (s.snare[k] === 'x') hiss(t, 1500, 0.2, 0.15)
    if (s.hat[k] === 'x') hiss(t, 7500, 0.09, 0.05)
    const d = parseInt(s.lead[k])
    if (d >= 0) tone(t, hz(chord[d % chord.length] + 12), s.wave, 0.12, step * 5)
  }
  const full = await ctx.startRendering()
  const out = new AudioBuffer({ numberOfChannels: 2, length: len, sampleRate: RATE })
  for (let c = 0; c < 2; c++) out.copyToChannel(full.getChannelData(c).subarray(len), c)
  return out
}
