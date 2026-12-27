import { cutSilence, montage, moveCamera, pickKeywords, placeTransitions, punchIn } from './auto'
import { makeDepth } from './depth'
import { analyseAudio, analyseLook } from './media'
import { song } from './music'
import { ASPECTS, BPM, type Aspect, type Job, type Project, many, mediaOf } from './types'
import { transcribe } from './whisper'

export const CURSORS: Record<Job, { name: string; does: string; color: string }> = {
  cut: { name: 'Cut', does: 'Removes the silent parts', color: '#FF6B5E' },
  caption: { name: 'Caption', does: 'Writes down what is said', color: '#FFC21A' },
  highlight: { name: 'Highlight', does: 'Colors the important words', color: '#7CF5C4' },
  zoom: { name: 'Zoom', does: 'Moves closer at each cut, and in 3D through pictures', color: '#5FC3FF' },
  frame: { name: 'Frame', does: 'Shapes the video for phones', color: '#C79BFF' },
  transition: { name: 'Transition', does: 'Smooths the change between scenes', color: '#FF8FC7' },
  color: { name: 'Color', does: 'Improves light and color', color: '#FF9D42' },
  music: { name: 'Music', does: 'Adds music that gets quieter under speech', color: '#B6E34A' },
  level: { name: 'Volume', does: 'Evens out the voice', color: '#F4EDE2' },
}
export type State = 'waiting' | 'working' | 'done' | 'failed' | 'off'
export type Report = (job: Job, state: State, text: string) => void

/** The output shape closest to the first picture, for when Frame is off. */
function nearestAspect(p: Project): Aspect {
  const m = p.clips[0] && mediaOf(p, p.clips[0].media)
  const off = (a: Aspect) => Math.abs(Math.log((ASPECTS[a][0] / ASPECTS[a][1]) / (m.w / m.h)))
  return m ? (Object.keys(ASPECTS) as Aspect[]).reduce((a, b) => (off(b) < off(a) ? b : a)) : p.recipe.aspect
}

const nap = (ms: number) => new Promise(r => setTimeout(r, ms))

/**
 * Nine workers on one project at once. Each waits only for what it truly needs,
 * and one failing never undoes the others.
 */
export async function autoEdit(p: Project, report: Report, changed: () => void, signal: AbortSignal, pace = 0) {
  const { jobs } = p.recipe
  if (!jobs.frame) p.recipe.aspect = nearestAspect(p)
  const used = p.media.filter(m => m.id === p.voice || p.clips.some(c => c.media === m.id))
  const heard = (async () => {
    for (const m of used) {
      signal.throwIfAborted()
      await analyseAudio(m, p.recipe.minSilence, f => report('cut', 'working', `Listening ${Math.round(f * 100)}%`))
    }
  })()
  const spoken = used.filter(m => m.kind === 'video' && p.clips.some(c => c.media === m.id && !c.muted && c.text === undefined))

  const start = (job: Job, i: number, work: () => Promise<string>) => (async () => {
    if (!jobs[job]) return report(job, 'off', 'Off')
    report(job, 'waiting', 'Waiting')
    await nap(i * pace * 0.2)
    try {
      report(job, 'working', 'Starting')
      const [text] = await Promise.all([work(), nap(pace)])
      signal.throwIfAborted()
      changed()
      report(job, 'done', text)
    } catch (e) {
      if (signal.aborted) return
      console.error(job, e)
      report(job, 'failed', e instanceof Error ? e.message : String(e))
    }
  })()

  const cut = start('cut', 0, async () => {
    const { beats, music } = p.recipe
    if (beats && !p.clips.some(c => c.text !== undefined)) {
      p.clips = montage(p.clips, (beats * 60) / BPM[music], id => mediaOf(p, id).kind === 'image')
      return `${many(p.clips.length, 'shot')} on the beat`
    }
    await heard
    const before = p.clips.reduce((s, c) => s + c.out - c.in, 0)
    p.clips = cutSilence(p.clips, id => mediaOf(p, id).speech)
    const saved = before - p.clips.reduce((s, c) => s + c.out - c.in, 0)
    return saved > 0.05 ? `${saved.toFixed(1)}s of silence removed` : 'No silence to remove'
  })
  const captioned = start('caption', 1, async () => {
    await heard
    let n = 0, voices = 0
    for (const m of spoken) {
      if (!m.speech?.length) continue
      voices++
      const words = await transcribe(m, p.recipe, text => { signal.throwIfAborted(); report('caption', 'working', text) }).catch(e => {
        throw /fetch|network|load/i.test(String(e?.message)) ? new Error('The caption AI needs internet to download the first time.') : e
      })
      signal.throwIfAborted()
      p.words[m.id] = words
      n += words.length
      changed()
    }
    if (p.clips.some(c => c.text)) return 'Captions come from the script'
    return !voices ? 'Nobody is talking' : n ? many(n, 'word') : 'No words understood'
  })
  await Promise.all([
    cut,
    captioned,
    start('highlight', 2, async () => {
      await captioned
      let n = 0
      for (const m of spoken) if (p.words[m.id]) n += (p.words[m.id] = pickKeywords(p.words[m.id])).filter(w => w.key).length
      return n ? `${many(n, 'word')} highlighted` : 'Highlight ready'
    }),
    start('zoom', 3, async () => { 
      await cut
      p.clips = punchIn(p.clips, p.recipe.zoom)
      const { move = 'none' } = p.recipe
      const pictures = p.media.filter(m => m.kind === 'image' && p.clips.some(c => c.media === m.id))
      if (pictures.length && move !== 'none') {
        changed()
        try {
          for (const [i, m] of pictures.entries()) await makeDepth(m, text => { if (!signal.aborted) report('zoom', 'working', pictures.length > 1 ? `${text} (${i + 1} of ${pictures.length})` : text) })
        } catch (e) {
          console.warn(e, (e as Error).cause)
          return `Flat zoom. ${e instanceof Error ? e.message : ''}`
        }
        signal.throwIfAborted()
        p.clips = moveCamera(p.clips, id => mediaOf(p, id).kind === 'image', move)
        return many(p.clips.filter(c => c.move).length, '3D move')
      }
      return p.clips.length > 1 ? many(Math.floor(p.clips.length / 2), 'zoom') : 'Slow zoom in'
    }),
    start('frame', 4, async () => `${p.recipe.aspect}, ${p.recipe.fit === 'blur' ? 'blurred background' : 'fills the screen'}`),
    start('transition', 5, async () => {
      await cut
      p.clips = placeTransitions(p.clips, p.recipe.transition)
      const n = p.clips.filter(c => c.transition !== 'none').length
      return n ? many(n, 'transition') : 'No scene changes'
    }),
    start('color', 6, async () => {
      for (const m of used) if (m.kind !== 'audio') m.look = await analyseLook(m)
      return 'Color corrected'
    }),
    start('music', 7, async () => {
      if (p.recipe.music !== 'sarili') await song(p.recipe.music)
      else if (!p.music) throw new Error('Choose your own music in Sound first.')
      return 'Music added'
    }),
    start('level', 8, async () => { await heard; return 'Voice evened out' }),
  ])
}
