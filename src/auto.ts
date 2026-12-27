import { type Clip, type Look, MOVES, type Media, type Move, type Project, type Range, type Word, mediaOf, uid } from './types'

/** Envelope hops per second. */
export const HOPS = 100

const percentile = (sorted: ArrayLike<number>, p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]

/** Where someone is talking, from an envelope in dBFS. Adapts to how noisy the room is. */
export function findSpeech(db: Float32Array, minSilence: number, pad = 0.12): Range[] {
  const total = db.length / HOPS
  if (!db.length) return []
  const sorted = Float32Array.from(db).sort()
  const floor = Math.max(-70, percentile(sorted, 0.1))
  const loud = percentile(sorted, 0.95)
  if (loud < -55) return []
  if (loud - floor < 9) return [[0, total]] // no pauses to tell apart from the voice
  // Room hiss sits far under the voice, even when the file also has stretches of pure digital silence.
  const threshold = Math.max(floor + (loud - floor) * 0.4, loud - 24)
  const out: Range[] = []
  for (let i = 0; i < db.length; i++) {
    if (db[i] < threshold) continue
    const t = i / HOPS
    const last = out.at(-1)
    if (last && t - last[1] < minSilence) last[1] = t + 1 / HOPS
    else out.push([t, t + 1 / HOPS])
  }
  return out
    .filter(([a, b]) => b - a >= 0.12) // clicks and bumps
    .map(([a, b]) => [Math.max(0, a - pad), Math.min(total, b + pad)])
}

export function speechStats(db: Float32Array, speech: Range[]) {
  let sum = 0, n = 0
  for (const [a, b] of speech)
    for (let i = Math.floor(a * HOPS); i < Math.min(db.length, b * HOPS); i++) if (db[i] > -60) (sum += 10 ** (db[i] / 10)), n++
  return n ? 10 * Math.log10(sum / n) : -60
}

/** Gain that brings speech to a phone-friendly level without boosting noise endlessly. */
export const levelGain = (loudness: number) => (loudness <= -60 ? 1 : 10 ** (Math.max(-12, Math.min(14, -17 - loudness)) / 20))

/** Drops the pauses out of every video clip. A clip with no speech at all is left alone. */
export function cutSilence(clips: Clip[], speech: (media: string) => Range[] | undefined): Clip[] {
  return clips.flatMap(c => {
    const kept = (speech(c.media) ?? [])
      .map(([a, b]): Range => [Math.max(a, c.in), Math.min(b, c.out)])
      .filter(([a, b]) => b - a > 0.15)
    if (!kept.length || c.text !== undefined || c.muted) return [c]
    return kept.map(([a, b], i) => ({ ...c, id: i ? uid() : c.id, in: a, out: b }))
  })
}

/** Short moments spread over every clip, taking turns, each lasting `shot` seconds and without its own sound. */
export function montage(clips: Clip[], shot: number, isPicture: (media: string) => boolean): Clip[] {
  if (clips.some(c => c.text !== undefined)) return clips // a script already decides its scenes
  const shots = clips.map(c => {
    const length = c.out - c.in
    if (isPicture(c.media)) return [{ ...c, in: 0, out: shot, muted: true }]
    if (length <= shot) return [{ ...c, muted: true }]
    const n = Math.min(12, Math.max(1, Math.min(Math.round(length / 3), Math.floor(length / shot))))
    return Array.from({ length: n }, (_, i) => {
      const from = c.in + ((i + 0.5) * length) / n - shot / 2
      return { ...c, id: i ? uid() : c.id, in: from, out: from + shot, muted: true }
    })
  })
  return Array.from({ length: Math.max(0, ...shots.map(s => s.length)) }, (_, i) => shots.flatMap(s => s[i] ?? [])).flat()
}

/** Alternates wide and close so jump cuts look meant. */
export const punchIn = (clips: Clip[], amount: number) => clips.map((c, i) => ({ ...c, zoom: i % 2 ? amount : 0 }))

/** A transition only where the scene really changes: other media, or a big jump in the same one. */
export function placeTransitions(clips: Clip[], kind: Clip['transition']): Clip[] {
  return clips.map((c, i) => {
    const p = clips[i - 1]
    return { ...c, transition: p && (p.media !== c.media || Math.abs(c.in - p.out) > 2.5) ? kind : 'none' }
  })
}

/** Gentle correction from a frame's luma and saturation averages, all 0..1. */
export function autoLook(mean: number, spread: number, sat: number): Look {
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
  return {
    brightness: clamp(0.47 / Math.max(mean, 0.05), 0.9, 1.35),
    contrast: clamp(0.22 / Math.max(spread, 0.05), 0.97, 1.2),
    saturate: clamp(0.36 / Math.max(sat, 0.05), 0.95, 1.25),
  }
}

const STOP = new Set(
  ('ang ng mga sa na at ay si ni kay ko mo ka ako ikaw siya kami tayo kayo sila ito iyan iyon yung yun yan nang para pero kasi din rin lang naman ba po opo ' +
    'may mayroon meron wala hindi oo dito diyan doon kung kapag pag dahil namin natin ninyo nila niya kanya akin iyo ' +
    'the a an and or but of to in on at for with is are was were be been it this that these those i you he she we they my your his her our their ' +
    'so just very not no yes do does did have has had will would can could what when who how there here from as if then than').split(' '),
)

/** Marks the word worth shouting in each caption line: numbers first, then the longest real word. */
export function pickKeywords(words: Word[]): Word[] {
  const out = words.map(w => ({ ...w, key: false }))
  for (const line of groupLines(out)) {
    const score = (w: Word) => {
      const s = w.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
      return /\d/.test(s) ? 99 : STOP.has(s) || s.length < 4 ? 0 : s.length
    }
    const best = line.reduce((a, b) => (score(b) > score(a) ? b : a))
    if (score(best)) best.key = true
  }
  return out
}

/** Splits words into short lines at pauses, sentence ends and a readable length. */
export function groupLines(words: Word[], maxChars = 20, maxWords = 4): Word[][] {
  const lines: Word[][] = []
  let chars = 0
  for (const w of words) {
    const line = lines.at(-1)
    const prev = line?.at(-1)
    if (line && prev && w.t0 - prev.t1 < 0.6 && line.length < maxWords && chars + w.text.length + 1 <= maxChars && !/[.!?…]$/.test(prev.text)) {
      line.push(w)
      chars += w.text.length + 1
    } else {
      lines.push([w])
      chars = w.text.length
    }
  }
  return lines
}

/** Gives plain text word timings, longer words taking longer. */
export function spreadWords(text: string, t0: number, t1: number): Word[] {
  const parts = text.split(/\s+/).filter(Boolean)
  const total = parts.reduce((s, w) => s + w.length + 2, 0)
  let t = t0
  return parts.map(w => {
    const d = ((w.length + 2) / total) * (t1 - t0)
    return { t0: t, t1: (t += d), text: w }
  })
}

/** Replaces the words between two times with corrected text. */
export function replaceWords(words: Word[], t0: number, t1: number, text: string): Word[] {
  const inside = (w: Word) => w.t0 >= t0 - 1e-6 && w.t0 < t1 - 1e-6
  const old = words.filter(inside)
  const parts = text.split(/\s+/).filter(Boolean)
  const fresh = parts.length === old.length ? old.map((w, i) => ({ ...w, text: parts[i] })) : spreadWords(text, t0, t1)
  return [...words.filter(w => !inside(w)), ...fresh].sort((a, b) => a.t0 - b.t0)
}

export type Placed = { clip: Clip; start: number; end: number }

export function layout(clips: Clip[]): Placed[] {
  let t = 0
  return clips.map(clip => ({ clip, start: t, end: (t += clip.out - clip.in) }))
}
export const totalOf = (placed: Placed[]) => placed.at(-1)?.end ?? 0
/** Last clip whose start is at or before t. */
export function clipAt(placed: Placed[], t: number) {
  let lo = 0, hi = placed.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    placed[mid].start <= t + 1e-6 ? (lo = mid) : (hi = mid - 1)
  }
  return lo
}

export type Line = { t0: number; t1: number; words: Word[]; clip: string; src: Range }

/** Caption lines in timeline time. */
export function captionLines(p: Project, placed = layout(p.clips)): Line[] {
  const lines: Line[] = []
  for (const { clip, start, end } of placed) {
    const shift = start - clip.in
    const words = clip.text !== undefined
      ? spreadWords(clip.text, clip.in, clip.out)
      : clip.muted ? [] : (p.words[clip.media] ?? []).filter(w => { const mid = (w.t0 + w.t1) / 2; return mid >= clip.in && mid < clip.out })
    for (const g of groupLines(clip.text !== undefined ? pickKeywords(words) : words)) {
      lines.push({
        t0: Math.max(start, g[0].t0 + shift),
        t1: Math.min(end, g.at(-1)!.t1 + shift + 0.15),
        words: g.map(w => ({ ...w, t0: w.t0 + shift, t1: w.t1 + shift })),
        clip: clip.id,
        src: [g[0].t0, g.at(-1)!.t1],
      })
    }
  }
  for (let i = 1; i < lines.length; i++) lines[i - 1].t1 = Math.min(lines[i - 1].t1, lines[i].t0)
  return lines
}

/** Speech on the timeline, for ducking the music under it. */
export function timelineSpeech(p: Project, placed = layout(p.clips)): Range[] {
  if (p.voice) return mediaOf(p, p.voice).speech ?? []
  return placed.flatMap(({ clip, start }) =>
    clip.muted ? [] : (mediaOf(p, clip.media).speech ?? [])
      .map(([a, b]): Range => [Math.max(a, clip.in) - clip.in + start, Math.min(b, clip.out) - clip.in + start])
      .filter(([a, b]) => b > a),
  )
}

/** Music level at t: down while someone talks, easing over a third of a second. */
export function duck(speech: Range[], t: number) {
  let nearest = Infinity
  for (const [a, b] of speech) nearest = Math.min(nearest, t < a ? a - t : t > b ? t - b : 0)
  return 0.3 + 0.7 * Math.min(1, nearest / 0.35)
}

export const splitScript = (script: string) =>
  script.split(/\n+|(?<=[.!?…])\s+/).map(s => s.trim()).filter(Boolean)

/** Turns a script and a pile of media into scenes, timed to the voiceover if there is one. */
export function buildScenes(script: string, media: Media[], voice?: Media): Clip[] {
  const lines = splitScript(script)
  if (!lines.length || !media.length) return []
  const weight = lines.map(l => l.length + 6)
  const sum = weight.reduce((a, b) => a + b, 0)
  let ends: number[] = []
  if (voice) {
    // Snap each scene change to the nearest pause in the voice.
    const pauses = (voice.speech ?? []).slice(1).map(([a], i) => (a + voice.speech![i][1]) / 2)
    let acc = 0
    ends = weight.map(w => ((acc += w) / sum) * voice.duration)
    ends = ends.map((e, i) => {
      if (i === ends.length - 1) return voice.duration
      const near = pauses.reduce((b, p) => (Math.abs(p - e) < Math.abs(b - e) ? p : b), Infinity)
      return Math.abs(near - e) < 1.5 ? near : e
    })
    for (let i = 1; i < ends.length; i++) if (ends[i] - ends[i - 1] < 0.4) ends[i] = ends[i - 1] + 0.4
  } else {
    let acc = 0
    ends = lines.map(l => (acc += Math.max(1.8, l.split(/\s+/).length / 2.6 + 0.4)))
  }
  const used = new Map<string, number>()
  return lines.flatMap((text, i) => {
    const m = media[i % media.length]
    const dur = ends[i] - (ends[i - 1] ?? 0)
    const base = { media: m.id, zoom: 0, transition: 'none' as const, text, muted: true }
    if (m.kind === 'image') return [{ ...base, id: uid(), in: 0, out: dur }]
    // Carry on where this video was last used; loop pieces when it is too short.
    const pieces: Clip[] = []
    const words = text.split(/\s+/)
    let left = dur, at = used.get(m.id) ?? 0
    while (left > 0.02) {
      if (at > m.duration - 0.2) at = 0
      const take = Math.min(left, m.duration - at)
      pieces.push({ ...base, id: uid(), in: at, out: at + take })
      at += take
      left -= take
    }
    used.set(m.id, at)
    if (pieces.length > 1) {
      let w = 0, t = 0
      for (const p of pieces) {
        t += p.out - p.in
        const end = p === pieces.at(-1) ? words.length : Math.round((t / dur) * words.length)
        p.text = words.slice(w, end).join(' ')
        w = end
      }
    }
    return pieces
  })
}

/** The model's timings can stray into a pause; pull such words back so cutting the pause never loses them. */
export function snapToSpeech(words: Word[], speech: Range[]): Word[] {
  if (!speech.length) return words
  return words.map(w => {
    const mid = (w.t0 + w.t1) / 2
    const away = ([a, b]: Range) => Math.max(a - mid, mid - b, 0)
    const [a, b] = speech.reduce((x, y) => (away(y) < away(x) ? y : x))
    if (mid > b) return { ...w, t0: Math.min(w.t0, b - 0.15), t1: b }
    if (mid < a) return { ...w, t0: a, t1: Math.max(w.t1, a + 0.15) }
    return w
  })
}

/** Slices speech into windows short enough for one pass of the caption model. */
export function captionWindows(speech: Range[], max = 28): Range[] {
  const out: Range[] = []
  for (let [a, b] of speech) {
    const last = out.at(-1)
    if (last && b - last[0] <= max) { last[1] = b; continue }
    for (; b - a > max; a += max) out.push([a, a + max])
    out.push([a, b])
  }
  return out
}

/** Where the camera stands: right, up and forward from where the photo was taken. `lens` 1 keeps the subject the same size. */
export type Camera = { x: number; y: number; z: number; lens: number }
export function camera(move: Move, since: number, length: number): Camera {
  const u = Math.min(1, Math.max(0, since / Math.max(0.1, length)))
  const s = u * u * (3 - 2 * u)
  const at = (x: number, y: number, z: number, lens = 0) => ({ x, y, z, lens })
  switch (move) {
    case 'push': return at(0, 0, 0.4 * u)
    case 'pull': return at(0, 0, 0.4 * (1 - u))
    case 'crash': return at(0, 0, 0.42 * (1 - (1 - Math.min(1, since / 0.7)) ** 4) + 0.06 * u)
    case 'orbit': return at(0.08 * (2 * s - 1), 0, 0.1)
    case 'crane': return at(0, 0.075 * (1 - 2 * s), 0.06 + 0.1 * u)
    case 'dolly': return at(0, 0, 0.42 * s, 1)
  }
}
/** Gives picture clips a camera move; 'mixed' takes the moves in turn. */
export function moveCamera(clips: Clip[], isPicture: (media: string) => boolean, move: Move | 'none' | 'mixed'): Clip[] {
  let n = 0
  return clips.map(c => (isPicture(c.media) ? { ...c, move: move === 'none' ? undefined : move === 'mixed' ? MOVES[n++ % MOVES.length] : move } : c))
}

/** Grows whatever is near by a few pixels, so hair and soft edges travel with their owner and not with the background. */
export function widen(d: Uint8Array, w: number, h: number, by: number) {
  const pass = (from: Uint8Array, step: number, place: (i: number) => number, size: number) => from.map((_, i) => {
    let max = 0
    for (let k = -by; k <= by; k++) { const at = place(i) + k; if (at >= 0 && at < size) max = Math.max(max, from[i + k * step]) }
    return max
  })
  return pass(pass(d, 1, i => i % w, w), w, i => Math.floor(i / w), h)
}

/** Puts an AI video where its picture was. Undefined if the picture is gone, or a script scene lasts longer than the video. */
export function swapPicture(clips: Clip[], id: string | undefined, picture: string, video: string, duration: number): Clip[] | undefined {
  const c = clips.find(x => x.id === id && x.media === picture)
  if (!c) return
  const length = c.out - c.in
  if (c.text !== undefined && duration < length - 0.15) return
  const { move: _, ...rest } = c
  return clips.map(x => (x === c ? { ...rest, media: video, in: 0, out: c.text === undefined ? duration : Math.min(length, duration) } : x))
}
