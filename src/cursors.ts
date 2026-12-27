import { cutSilence, pickKeywords, placeTransitions, punchIn } from './auto'
import { analyseAudio, analyseLook } from './media'
import { song } from './music'
import { ASPECTS, type Aspect, type Job, type Project, mediaOf } from './types'
import { transcribe } from './whisper'

export const CURSORS: Record<Job, { name: string; does: string; color: string }> = {
  cut: { name: 'Putol', does: 'Tinatanggal ang mga tahimik na parte', color: '#FF6B5E' },
  caption: { name: 'Caption', does: 'Isinusulat ang sinasabi sa video', color: '#FFC21A' },
  highlight: { name: 'Diin', does: 'Kinukulayan ang mahahalagang salita', color: '#7CF5C4' },
  zoom: { name: 'Zoom', does: 'Lumalapit sa bawat putol', color: '#5FC3FF' },
  frame: { name: 'Kwadro', does: 'Inaayos ang hugis para sa phone', color: '#C79BFF' },
  transition: { name: 'Lipat', does: 'Nilalagyan ng transition ang palit ng eksena', color: '#FF8FC7' },
  color: { name: 'Kulay', does: 'Pinagaganda ang liwanag at kulay', color: '#FF9D42' },
  music: { name: 'Musika', does: 'Naglalagay ng tugtog na humihina kapag may nagsasalita', color: '#B6E34A' },
  level: { name: 'Lakas', does: 'Pinapantay ang lakas ng boses', color: '#F4EDE2' },
}
export type State = 'waiting' | 'working' | 'done' | 'failed' | 'off'
export type Report = (job: Job, state: State, text: string) => void

/** The output shape closest to the first picture, for when Kwadro is off. */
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
      await analyseAudio(m, p.recipe.minSilence, f => report('cut', 'working', `Nakikinig ${Math.round(f * 100)}%`))
    }
  })()
  const spoken = used.filter(m => m.kind === 'video' && p.clips.some(c => c.media === m.id && !c.muted && c.text === undefined))

  const start = (job: Job, i: number, work: () => Promise<string>) => (async () => {
    if (!jobs[job]) return report(job, 'off', 'Naka-off')
    report(job, 'waiting', 'Naghihintay')
    await nap(i * pace * 0.2)
    try {
      report(job, 'working', 'Sinisimulan')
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
    await heard
    const before = p.clips.reduce((s, c) => s + c.out - c.in, 0)
    p.clips = cutSilence(p.clips, id => mediaOf(p, id).speech)
    const saved = before - p.clips.reduce((s, c) => s + c.out - c.in, 0)
    return saved > 0.05 ? `${saved.toFixed(1)}s na tahimik ang natanggal` : 'Walang tahimik na natanggal'
  })
  const captioned = start('caption', 1, async () => {
    await heard
    let n = 0, voices = 0
    for (const m of spoken) {
      if (!m.speech?.length) continue
      voices++
      const words = await transcribe(m, p.recipe, text => { signal.throwIfAborted(); report('caption', 'working', text) }).catch(e => {
        throw /fetch|network|load/i.test(String(e?.message)) ? new Error('Kailangan ng internet para i-download ang caption AI sa unang gamit.') : e
      })
      signal.throwIfAborted()
      p.words[m.id] = words
      n += words.length
      changed()
    }
    if (p.clips.some(c => c.text)) return 'Galing sa script ang caption'
    return !voices ? 'Walang nagsasalita' : n ? `${n} salita` : 'Walang naintindihang salita'
  })
  await Promise.all([
    cut,
    captioned,
    start('highlight', 2, async () => {
      await captioned
      let n = 0
      for (const m of spoken) if (p.words[m.id]) n += (p.words[m.id] = pickKeywords(p.words[m.id])).filter(w => w.key).length
      return n ? `${n} salitang may diin` : 'Handa ang highlight'
    }),
    start('zoom', 3, async () => { await cut; p.clips = punchIn(p.clips, p.recipe.zoom); return p.clips.length > 1 ? `${Math.floor(p.clips.length / 2)} lapit` : 'Dahan-dahang lapit' }),
    start('frame', 4, async () => `${p.recipe.aspect}, ${p.recipe.fit === 'blur' ? 'malabong likod' : 'puno ang screen'}`),
    start('transition', 5, async () => {
      await cut
      p.clips = placeTransitions(p.clips, p.recipe.transition)
      const n = p.clips.filter(c => c.transition !== 'none').length
      return n ? `${n} transition` : 'Walang palit ng eksena'
    }),
    start('color', 6, async () => {
      for (const m of used) if (m.kind !== 'audio') m.look = await analyseLook(m)
      return 'Naayos ang kulay'
    }),
    start('music', 7, async () => {
      if (p.recipe.music !== 'sarili') await song(p.recipe.music)
      else if (!p.music) throw new Error('Pumili muna ng sariling music sa Tunog.')
      return 'May tugtog na'
    }),
    start('level', 8, async () => { await heard; return 'Pantay na ang boses' }),
  ])
}
