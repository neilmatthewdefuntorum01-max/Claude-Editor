import '@fontsource/anton'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/figtree'
import './style.css'
import { buildScenes, layout, pickKeywords, replaceWords, splitScript, spreadWords, totalOf } from './auto'
import { CURSORS, type State, autoEdit } from './cursors'
import { type Quality, exportVideo } from './export'
import { analyseAudio, closeAll, importFile, thumbnails } from './media'
import { keepAwake, saveVideo } from './native'
import { Player } from './player'
import { type Template, deleteProject, listProjects, loadTemplates, saveProject, saveTemplates } from './store'
import { DEFAULT_RECIPE, JOBS, type Job, type Media, type Project, type Recipe, mediaOf, uid } from './types'
import { arrow, chooseFiles, clock, h, icon, pick, problem, sheet, slider, toast } from './ui'
import { MODEL_MB } from './whisper'

const app = document.getElementById('app')!
const PPS = 60 // timeline pixels per second
const clone = <T>(v: T): T => structuredClone(v)
let leave: (() => void) | undefined

/** One history entry per screen, so the phone's Back button works. */
function screen(el: HTMLElement, onLeave?: () => void) {
  leave?.()
  leave = onLeave
  document.querySelectorAll('dialog').forEach(d => d.close())
  app.replaceChildren(el)
}
addEventListener('popstate', () => {
  const open = [...document.querySelectorAll('dialog')].at(-1)
  if (open) { history.pushState({}, ''); open.dispatchEvent(new Event('cancel', { cancelable: true })) && open.close() }
  else void home()
})

// ---------------------------------------------------------------- Home

async function home() {
  const list = h('div')
  screen(h('div', { className: 'home' },
    h('div', { className: 'brand display' }, h('img', { src: '/icon.svg', alt: '' }), 'Siyam'),
    h('h1', {}, 'Siyam na cursor ang ', h('span', { className: 'nowrap' }, 'mag-e-edit'), ' para sa iyo.'),
    h('div', { className: 'starts' },
      h('button', { className: 'start main', onclick: () => startAuto().catch(problem) }, h('b', {}, 'Auto Edit'), h('span', {}, 'Pumili ng video. Putol, caption, zoom, kulay at tugtog, sabay-sabay.')),
      h('button', { className: 'start', onclick: () => scriptSheet() }, h('b', {}, 'Script'), h('span', {}, 'Teksto at larawan, gagawing video')),
      h('button', { className: 'start', onclick: () => batchSheet() }, h('b', {}, 'Batch'), h('span', {}, 'Isang template sa maraming video'))),
    list))
  const projects = await listProjects()
  if (!projects.length) return
  list.append(h('h2', {}, 'Mga project'), ...projects.map(p =>
    h('div', { className: 'project' },
      h('button', { onclick: () => editor(p) }, h('div', { className: 'cut-text' }, p.name), h('small', {}, `${clock(totalOf(layout(p.clips)))} · ${new Date(p.updated).toLocaleDateString('fil-PH', { month: 'short', day: 'numeric' })}`)),
      h('button', {
        className: 'plain bad', ariaLabel: `Burahin ang ${p.name}`,
        onclick: async () => { if (confirm(`Burahin ang "${p.name}"? Hindi na ito maibabalik.`)) { await deleteProject(p); void home() } },
      }, icon('trash')))))
}

const newProject = (name: string, media: Media[], recipe: Recipe): Project => ({ id: uid(), name, updated: Date.now(), recipe: clone(recipe), media, clips: [], words: {} })
const clipOf = (m: Media) => ({ id: uid(), media: m.id, in: 0, out: m.duration, zoom: 0, transition: 'none' as const })
const lastRecipe = (): Recipe => {
  const saved = JSON.parse(localStorage.getItem('recipe') ?? '{}')
  const r = { ...clone(DEFAULT_RECIPE), ...saved, jobs: { ...DEFAULT_RECIPE.jobs, ...saved.jobs } }
  return r.music === 'sarili' ? { ...r, music: 'lakad' } : r // imported music belongs to its own project
}

/** Imports what it can and names what it can't. */
async function importAll(files: File[]): Promise<Media[]> {
  const out: Media[] = []
  for (const [i, f] of files.entries()) {
    toast(`Kinokopya ang ${i + 1} sa ${files.length}…`)
    await importFile(f).then(m => out.push(m), problem)
  }
  return out
}

async function startAuto() {
  const media = await importAll(await chooseFiles('video/*,image/*'))
  if (!media.length) return
  const p = newProject(media[0].name, media, lastRecipe())
  p.clips = media.map(clipOf)
  await saveProject(p)
  editor(p).cursorSheet()
}

// ---------------------------------------------------------------- Script to video

function scriptSheet() {
  history.pushState({}, '')
  let files: File[] = [], voice: File | undefined, rec: MediaRecorder | undefined
  const text = h('textarea', { placeholder: 'Isang eksena bawat pangungusap.\nHalimbawa: Alam mo ba kung bakit maalat ang dagat?', ariaLabel: 'Script' })
  const count = h('p', { className: 'dim small', style: 'margin:0' })
  const pickMedia = h('button', { onclick: async () => { const f = await chooseFiles('video/*,image/*'); if (f.length) files = f; update() } })
  const pickVoice = h('button', { className: 'grow', onclick: async () => { voice = (await chooseFiles('audio/*,video/*', false))[0] ?? voice; update() } }, 'Pumili ng audio')
  const record = h('button', { className: 'grow', onclick: () => toggleRecord().catch(() => toast('Payagan ang mikropono para makapag-record.')) })
  const voiceNote = h('p', { className: 'dim small', style: 'margin:6px 0 0' })
  const go = h('button', { className: 'main', onclick: () => build().catch(e => { problem(e); update() }) }, 'Buuin ang video')
  const update = () => {
    const n = splitScript(text.value).length
    count.textContent = n ? `${n} eksena` : 'Ang bawat linya o pangungusap ay magiging isang eksena.'
    pickMedia.textContent = files.length ? `${files.length} file ang napili. Palitan` : 'Pumili ng mga larawan o video'
    record.textContent = rec ? 'Itigil ang record' : 'I-record ang boses'
    record.classList.toggle('bad', !!rec)
    voiceNote.textContent = voice ? `Boses: ${voice.name}. Susunod ang mga eksena sa haba nito.` : 'Opsyonal. Kung wala, sa bilis ng pagbasa ibabase ang haba.'
    go.disabled = !n || !files.length || !!rec
  }
  async function toggleRecord() {
    if (rec) return rec.stop()
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const parts: Blob[] = []
    rec = new MediaRecorder(stream)
    rec.ondataavailable = e => parts.push(e.data)
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop())
      voice = new File(parts, 'Record', { type: rec!.mimeType })
      rec = undefined
      update()
    }
    rec.start()
    update()
  }
  async function build() {
    go.disabled = true
    const media = await importAll(files)
    if (!media.length) return update()
    const p = newProject(splitScript(text.value)[0].slice(0, 40), media, lastRecipe())
    let v: Media | undefined
    if (voice) {
      v = await importFile(voice)
      if (!v.hasAudio) throw new Error('Walang tunog ang napiling boses.')
      await analyseAudio(v, 0.3, () => {})
      p.media.push(v)
      p.voice = v.id
    }
    p.clips = buildScenes(text.value, media.filter(m => m.kind !== 'audio'), v)
    if (!p.clips.length) throw new Error('Pumili ng kahit isang larawan o video.')
    p.recipe.jobs.caption = true
    await saveProject(p)
    editor(p).run()
  }
  text.oninput = update
  update()
  sheet('Script to video', h('div', {},
    h('div', {}, text, count),
    pickMedia,
    h('div', { className: 'field' }, h('span', {}, 'Boses'), h('div', { className: 'row' }, record, pickVoice), voiceNote),
  ), { footer: h('footer', {}, go), onClose: () => rec?.stop() })
}

// ---------------------------------------------------------------- Batch

function templatePicker(onPick: (r: Recipe) => void) {
  const all: Template[] = [{ name: 'Huling ginamit', recipe: lastRecipe() }, ...loadTemplates()]
  return pick<string>('Template', '0', Object.fromEntries(all.map((t, i) => [String(i), t.name])), i => onPick(clone(all[+i].recipe)))
}

function batchSheet() {
  history.pushState({}, '')
  let recipe = lastRecipe(), files: File[] = [], stop: AbortController | undefined
  const list = h('div', { style: 'display:grid;gap:10px' })
  const choose = h('button', { onclick: async () => { const f = await chooseFiles('video/*'); if (f.length) files = f; show() } })
  const go = h('button', { className: 'main', onclick: () => (stop ? stop.abort() : run()) })
  const show = () => {
    choose.textContent = files.length ? `${files.length} video ang napili. Palitan` : 'Pumili ng mga video'
    go.textContent = stop ? 'Itigil' : 'I-edit at i-save lahat'
    go.disabled = !files.length
    choose.disabled = !!stop
    if (!stop) list.replaceChildren(...files.map(f => h('div', {}, h('div', { className: 'cut-text' }, f.name), h('small', { className: 'dim' }, 'Nakapila'), h('progress', { max: 1, value: 0 }))))
  }
  async function run() {
    const { signal } = (stop = new AbortController())
    show()
    keepAwake(true)
    let ok = 0
    const rows = [...list.children], queue = files, r = clone(recipe)
    for (const [i, file] of queue.entries()) {
      if (signal.aborted) break
      const note = rows[i].querySelector('small')!, bar = rows[i].querySelector('progress')!
      try {
        note.textContent = 'Kinokopya'
        const m = await importFile(file)
        const p = newProject(m.name, [m], r)
        p.clips = [clipOf(m)]
        await saveProject(p)
        const failed: string[] = []
        const done = new Set<Job>()
        await autoEdit(p, (job, state, text) => {
          if (state === 'done' || state === 'off' || state === 'failed') done.add(job)
          if (state === 'failed') failed.push(CURSORS[job].name)
          if (state === 'working') note.textContent = `${CURSORS[job].name}: ${text}`
          bar.value = (done.size / 9) * 0.4
        }, () => {}, signal)
        signal.throwIfAborted()
        await saveProject(p)
        note.textContent = 'Ine-export'
        const out = await exportVideo(p, 1080, f => (bar.value = 0.4 + f * 0.6), signal)
        await saveVideo(out, p.name)
        note.textContent = failed.length ? `Na-save, pero hindi nagawa: ${failed.join(', ')}` : 'Na-save na'
        ok++
      } catch (e) {
        if (!signal.aborted) console.error(e)
        note.textContent = signal.aborted ? 'Itinigil' : e instanceof Error ? e.message : 'Hindi natapos'
      }
      closeAll()
    }
    keepAwake(false)
    stop = undefined
    go.textContent = 'I-edit at i-save lahat'
    choose.disabled = false
    toast(`${ok} sa ${queue.length} video ang na-save. Nasa Mga project din ang mga ito.`)
  }
  show()
  const d = sheet('Batch', h('div', {}, templatePicker(r => (recipe = r)), choose, list), {
    footer: h('footer', {}, go),
    onClose: () => { stop?.abort(); void home() },
  })
  d.oncancel = e => { if (stop && !confirm('Itigil ang batch?')) e.preventDefault() }
}

// ---------------------------------------------------------------- Editor

function editor(p: Project) {
  history.pushState({}, '')
  let selected: string | undefined
  let undo: string[] = [], redo: string[] = []
  let working: AbortController | undefined

  const canvas = h('canvas', { ariaLabel: 'Preview' })
  const now = h('span'), length = h('span', { className: 'dim' })
  const playButton = h('button', { className: 'plain', onclick: () => (player.playing ? player.pause() : void player.play()) })
  const track = h('div', { className: 'track' })
  const scroller = h('div', { className: 'scroller', onscroll: onScroll, onpointerdown: () => player.pause() }, track)
  const undoButton = h('button', { className: 'plain', ariaLabel: 'I-undo', onclick: () => travel(undo, redo) }, icon('undo'))
  const redoButton = h('button', { className: 'plain', ariaLabel: 'I-redo', onclick: () => travel(redo, undo) }, icon('redo'))
  const name = h('input', { type: 'text', value: p.name, ariaLabel: 'Pangalan ng project', onchange: () => { p.name = name.value.trim() || p.name; name.value = p.name; save() } })

  const tool = (text: string, fn: () => void) => h('button', { onclick: fn }, text)
  const tools = h('div', { className: 'tools' },
    tool('Hatiin', split), tool('Burahin', removeClip), tool('Putol sa kaliwa', () => trim('in')), tool('Putol sa kanan', () => trim('out')),
    tool('Iurong pakaliwa', () => move(-1)), tool('Iurong pakanan', () => move(1)))
  const tab = (text: string, i: Parameters<typeof icon>[0], fn: () => void, main = false) => h('button', { className: main ? 'main' : '', onclick: () => { player.pause(); fn() } }, icon(i), text)
  const tabs = h('nav', { className: 'tabs' },
    tab('9 Cursor', 'cursor', cursorSheet, true), tab('Caption', 'text', captionSheet), tab('Itsura', 'look', lookSheet), tab('Tunog', 'sound', soundSheet),
    tab('Dagdag', 'add', () => addMedia().catch(problem)))
  const crew = h('div', { className: 'crew', hidden: true })
  const bar = h('div', { className: 'bar' },
    h('button', { className: 'plain', ariaLabel: 'Bumalik', onclick: () => history.back() }, icon('back')), name, undoButton, redoButton,
    h('button', { className: 'main', onclick: () => exportSheet() }, 'I-export'))

  const player = new Player(canvas, onTime, problem)
  const view = h('div', { className: 'editor' }, bar, h('div', { className: 'stage' }, canvas),
    h('div', { className: 'transport' }, now, playButton, length),
    h('div', { className: 'timeline' }, scroller, h('div', { className: 'needle' })), tools, tabs, crew)

  function onTime() {
    now.textContent = clock(player.time)
    const label = player.playing ? 'Ihinto' : 'I-play'
    if (playButton.ariaLabel !== label) { playButton.ariaLabel = label; playButton.replaceChildren(icon(player.playing ? 'pause' : 'play')) }
    const x = player.time * PPS
    if (Math.abs(scroller.scrollLeft - x) > 1.5) scroller.scrollLeft = x
  }
  function onScroll() {
    if (!player.playing && Math.abs(scroller.scrollLeft - player.time * PPS) > 1.5) player.seek(scroller.scrollLeft / PPS)
  }
  const save = () => void saveProject(p).catch(() => toast('Hindi na-save. Baka puno na ang storage.'))

  function refresh() {
    player.refresh(p)
    length.textContent = clock(player.total)
    undoButton.disabled = !undo.length
    redoButton.disabled = !redo.length
    const at = (el: HTMLElement, a: number, b: number) => { el.style.left = `${a * PPS}px`; el.style.width = `${Math.max(3, (b - a) * PPS)}px`; return el }
    const { jobs } = p.recipe
    track.style.width = `${player.total * PPS}px`
    track.replaceChildren(
      h('div', { className: 'lane caps' }, ...(jobs.caption ? player.lines : []).map(l => at(h('button', { className: 'cap', onclick: () => player.seek(l.t0) }, l.words.map(w => w.text).join(' ')), l.t0, l.t1))),
      h('div', { className: 'lane clips' }, ...player.placed.map(({ clip, start, end }, i) => {
        const el = at(h('button', { className: 'clip', ariaPressed: String(clip.id === selected), ariaLabel: `Clip ${i + 1}`, onclick: () => { selected = selected === clip.id ? undefined : clip.id; refresh() } }), start, end)
        void thumbnails(mediaOf(p, clip.media)).then(({ step, urls }) => {
          for (let x = 0; x < (end - start) * PPS; x += 48)
            el.append(h('i', { style: `background-image:url(${urls[Math.min(urls.length - 1, Math.floor((clip.in + x / PPS) / step))]})` }))
          if (clip.transition !== 'none' && jobs.transition) el.append(h('em'))
        }).catch(() => {})
        return el
      })),
      h('div', { className: 'lane sounds' },
        ...(p.voice ? [at(h('div', { className: 'sound voice' }, 'Boses'), 0, Math.min(player.total, mediaOf(p, p.voice).duration))]
          : jobs.music ? [at(h('div', { className: 'sound' }, MUSIC[p.recipe.music]), 0, player.total)] : [])))
  }

  const snapshot = () => { const { clips, words, recipe, media, voice, music } = p; return JSON.stringify({ clips, words, recipe, media, voice, music }) }
  const mark = () => { undo.push(snapshot()); undo = undo.slice(-60); redo.length = 0 }
  function edit(change: () => void) { mark(); change(); localStorage.setItem('recipe', JSON.stringify(p.recipe)); refresh(); save() }
  function travel(from: string[], to: string[]) {
    const s = from.pop()
    if (!s) return
    to.push(snapshot())
    // Files stay on disk until the project is deleted, so undo can always bring them back.
    delete p.voice; delete p.music
    const known = p.media
    Object.assign(p, JSON.parse(s))
    for (const m of known) if (!p.media.some(x => x.id === m.id)) p.media.push(m)
    refresh()
    save()
  }

  /** The tapped clip, or else the one under the playhead. */
  function current() {
    const i = p.clips.findIndex(c => c.id === selected)
    const under = player.placed.findLastIndex(x => x.start <= player.time + 1e-6)
    return i >= 0 ? i : Math.max(0, under)
  }
  function split() {
    const i = player.placed.findIndex(x => player.time > x.start + 0.1 && player.time < x.end - 0.1)
    if (i < 0) return toast('Ilipat ang linya sa loob ng clip bago hatiin.')
    edit(() => {
      const { clip, start } = player.placed[i], at = clip.in + player.time - start
      let left = clip.text, right = clip.text
      if (clip.text !== undefined) {
        const w = spreadWords(clip.text, clip.in, clip.out)
        left = w.filter(x => x.t0 < at).map(x => x.text).join(' ')
        right = w.filter(x => x.t0 >= at).map(x => x.text).join(' ')
      }
      p.clips.splice(i, 1, { ...clip, out: at, text: left }, { ...clip, id: uid(), in: at, transition: 'none', text: right })
    })
  }
  function removeClip() {
    if (p.clips.length < 2) return toast('Ito na lang ang natitirang clip.')
    edit(() => { p.clips.splice(current(), 1); selected = undefined })
  }
  function trim(side: 'in' | 'out') {
    const i = player.placed.findIndex(x => player.time > x.start + 0.05 && player.time < x.end - 0.05)
    if (i < 0) return toast('Ilipat ang linya sa loob ng clip bago putulin.')
    edit(() => {
      const { clip, start } = player.placed[i]
      p.clips[i] = { ...clip, [side]: clip.in + player.time - start }
      if (side === 'in') player.time = start
    })
  }
  function move(by: number) {
    const i = current(), j = i + by
    if (j < 0 || j >= p.clips.length) return
    edit(() => { const [c] = p.clips.splice(i, 1); p.clips.splice(j, 0, c); selected = c.id })
    player.seek(player.placed[j].start)
  }
  async function addMedia() {
    const media = (await importAll(await chooseFiles('video/*,image/*'))).filter(m => m.kind !== 'audio')
    if (media.length) edit(() => { p.media.push(...media); p.clips.push(...media.map(clipOf)) })
  }

  // ---- The nine cursors

  function cursorSheet() {
    const body = h('div')
    const render = () => {
      const r = p.recipe
      const set = (change: () => void) => { change(); save(); localStorage.setItem('recipe', JSON.stringify(r)) }
      const templates = loadTemplates()
      body.replaceChildren(
        h('div', {}, ...JOBS.map(j => h('label', { className: 'job' }, arrow(CURSORS[j].color), h('div', {}, h('b', {}, CURSORS[j].name), h('small', {}, CURSORS[j].does)),
          h('input', { type: 'checkbox', role: 'switch', checked: r.jobs[j], onchange: (e: Event) => set(() => (r.jobs[j] = (e.target as HTMLInputElement).checked)) })))),
        slider('Haba ng tahimik na puputulin', r.minSilence, [0.2, 1.5, 0.1], v => `${v.toFixed(1)}s pataas`, v => set(() => (r.minSilence = v))),
        ...languagePicks(r, set),
        h('div', { className: 'field' }, h('span', {}, 'Mga template'),
          h('div', { className: 'pick' },
            ...templates.map((t, i) => h('div', { className: 'row', style: 'gap:2px' },
              h('button', { onclick: () => { edit(() => (p.recipe = { ...clone(t.recipe), music: t.recipe.music === 'sarili' && !p.music ? 'lakad' : t.recipe.music })); render(); toast(`Ginamit ang "${t.name}"`) } }, t.name),
              h('button', { className: 'plain bad', ariaLabel: `Burahin ang template na ${t.name}`, onclick: () => { saveTemplates(templates.filter((_, k) => k !== i)); render() } }, icon('trash')))),
            h('button', { onclick: () => {
              const n = prompt('Pangalan ng template')?.trim()
              if (!n) return
              saveTemplates([...templates.filter(t => t.name !== n), { name: n, recipe: clone(r) }])
              render()
              toast('Na-save. Magagamit din ito sa Batch.')
            } }, 'I-save ang settings bilang template'))))
    }
    render()
    const d = sheet('Auto Edit gamit ang 9 cursor', body, { footer: h('footer', {}, h('button', { className: 'main', onclick: () => { d.close(); void run() } }, 'Simulan')) })
  }

  async function run() {
    if (working) return
    working = new AbortController()
    const { signal } = working
    player.pause()
    document.getElementById('toast')!.classList.remove('on')
    mark()
    const before = snapshot()
    keepAwake(true)
    bar.inert = true
    tools.hidden = tabs.hidden = true
    crew.hidden = false
    const layer = document.getElementById('cursors')!
    const state = {} as Record<Job, State>
    const cards = {} as Record<Job, HTMLElement>, arrows = {} as Record<Job, HTMLElement>
    const list = h('ul', {}, ...JOBS.map(j => (cards[j] = h('li', { style: `--c:${CURSORS[j].color}` }, h('b', {}, CURSORS[j].name), h('div')))))
    const end = h('button', { style: 'width:100%', onclick: () => working?.abort() }, 'Itigil')
    crew.replaceChildren(list, end)
    for (const j of JOBS) layer.append((arrows[j] = h('div', { className: 'cursor', style: `--c:${CURSORS[j].color};opacity:0` }, arrow(CURSORS[j].color), h('span', {}, CURSORS[j].name))))

    // Each cursor roams the part of the screen its job is changing.
    const area: Record<Job, string> = { cut: '.clips', caption: '.caps', highlight: '.caps', zoom: 'canvas', frame: 'canvas', transition: '.clips', color: 'canvas', music: '.sounds', level: '.sounds' }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const place = (j: Job) => {
      const busy = state[j] === 'working'
      const target = busy ? view.querySelector(area[j]) : cards[j]
      if (!target) return
      const r = target.getBoundingClientRect()
      const left = Math.max(r.left, 8), right = Math.min(r.right, innerWidth - 70)
      const x = busy ? left + Math.random() * Math.max(0, right - left) : r.right - 26
      const y = busy ? r.top + Math.random() * r.height * 0.8 : r.bottom - 24
      arrows[j].style.transform = `translate(${x}px, ${y}px)`
      arrows[j].style.opacity = state[j] === 'off' || state[j] === 'failed' ? '0' : '1'
      arrows[j].querySelector('span')!.hidden = !busy
    }
    const roam = still ? 0 : setInterval(() => { for (const j of JOBS) if (state[j] === 'working') place(j) }, 800)
    const stopped = new Promise<void>(ok => signal.addEventListener('abort', () => ok()))
    await Promise.race([stopped, autoEdit(p, (job, s, text) => {
      if (signal.aborted) return
      const fresh = state[job] !== s
      state[job] = s
      cards[job].dataset.state = s
      cards[job].lastElementChild!.textContent = text
      if (fresh) place(job)
    }, () => { if (!signal.aborted) refresh() }, signal, still ? 0 : 1600).catch(problem)])
    clearInterval(roam)
    keepAwake(false)
    layer.replaceChildren()
    const finish = () => { crew.hidden = true; tools.hidden = tabs.hidden = false; bar.inert = false; working = undefined; refresh() }
    if (signal.aborted) {
      // Late results go to an abandoned copy, never into the open project.
      p = Object.assign(clone(p), JSON.parse(before))
      undo.pop()
      save()
      return finish()
    }
    save()
    refresh()
    player.seek(0)
    end.textContent = 'Panoorin'
    end.className = 'main'
    end.onclick = () => { finish(); void player.play() }
  }

  // ---- Sheets

  function languagePicks(r: Recipe, set: (f: () => void) => void) {
    return [
      pick('Wika sa video', r.language, { tagalog: 'Tagalog / Taglish', english: 'English' }, v => set(() => (r.language = v))),
      pick('Caption AI', r.model, { tiny: `Mabilis (${MODEL_MB.tiny} MB)`, base: `Balanse (${MODEL_MB.base} MB)`, small: `Pinakatumpak (${MODEL_MB.small} MB)` }, v => set(() => (r.model = v))),
      h('p', { className: 'dim small', style: 'margin:-8px 0 0' }, 'Isang beses lang ida-download. Pagkatapos, gumagana kahit walang internet.'),
    ]
  }

  function captionSheet() {
    const list = h('div', { style: 'display:grid;gap:8px' })
    const setLine = (i: number, text: string) => {
      const l = player.lines[i], c = p.clips.find(x => x.id === l.clip)!
      edit(() => {
        if (c.text !== undefined) c.text = replaceWords(spreadWords(c.text, c.in, c.out), l.src[0], l.src[1], text).map(w => w.text).join(' ')
        else p.words[c.media] = pickKeywords(replaceWords(p.words[c.media], l.src[0], l.src[1], text))
      })
      show()
    }
    const show = () => list.replaceChildren(...player.lines.map((l, i) => {
      const input = h('input', { type: 'text', value: l.words.map(w => w.text).join(' '), ariaLabel: `Caption sa ${clock(l.t0)}`, onchange: () => setLine(i, input.value) })
      return h('div', { className: 'line' }, h('button', { onclick: () => player.seek(l.t0 + 0.05) }, clock(l.t0)), input)
    }))
    const add = () => {
      const here = player.placed.findLast(x => x.start <= player.time + 1e-6)
      const text = here && prompt('Ano ang nakasulat?')?.trim()
      if (!here || !text) return
      edit(() => {
        const { clip, start, end } = here
        if (clip.text !== undefined || clip.muted) return void (clip.text = `${clip.text ?? ''} ${text}`.trim())
        const t = clip.in + player.time - start
        p.words[clip.media] = [...(p.words[clip.media] ?? []), ...spreadWords(text, t, Math.min(t + 0.6 + text.length * 0.07, clip.in + end - start))].sort((a, b) => a.t0 - b.t0)
      })
      show()
    }
    show()
    const r = () => p.recipe
    sheet('Caption', h('div', {},
      pick('Ipakita', r().jobs.caption ? 'on' : 'off', { on: 'Oo', off: 'Hindi' }, v => edit(() => (r().jobs.caption = v === 'on'))),
      pick('Estilo', r().captionStyle, { bida: 'Bida', kahon: 'Kahon', simple: 'Simple' }, v => edit(() => (r().captionStyle = v))),
      slider('Taas ng caption', 1 - r().captionY, [0.1, 0.9, 0.02], v => `${Math.round(v * 100)}%`, v => edit(() => (r().captionY = 1 - v))),
      h('div', { className: 'field' }, h('span', {}, 'Mga salita'), h('p', { className: 'dim small', style: 'margin:0 0 8px' }, 'I-tap para itama. Burahin ang laman para alisin.'), list),
      h('button', { onclick: add }, 'Magdagdag ng caption sa oras na ito')), { half: true })
  }

  function lookSheet() {
    const r = () => p.recipe
    sheet('Itsura', h('div', {},
      pick('Hugis', r().aspect, { '9:16': '9:16', '4:5': '4:5', '1:1': '1:1', '16:9': '16:9' }, v => edit(() => (r().aspect = v))),
      pick('Kapag hindi sakto', r().fit, { blur: 'Malabong likod', cover: 'Punuin ang screen' }, v => edit(() => (r().fit = v))),
      pick('Transition', r().transition, { pop: 'Pop', flash: 'Flash', dip: 'Dilim', none: 'Wala' }, v => edit(() => {
        r().transition = v
        r().jobs.transition = v !== 'none'
        p.clips = p.clips.map((c, i) => ({ ...c, transition: i && (c.transition !== 'none' || p.clips[i - 1].media !== c.media) ? v : 'none' }))
      })),
      slider('Lapit ng zoom', r().zoom, [0, 0.3, 0.02], v => (v ? `${Math.round(v * 100)}%` : 'Wala'), v => edit(() => {
        r().zoom = v
        r().jobs.zoom = v > 0
        p.clips = p.clips.map((c, i) => ({ ...c, zoom: i % 2 ? v : 0 }))
      })),
      pick('Auto kulay', r().jobs.color ? 'on' : 'off', { on: 'Oo', off: 'Hindi' }, v => edit(() => (r().jobs.color = v === 'on')))), { half: true })
  }

  function soundSheet() {
    const r = () => p.recipe
    const body = h('div')
    const show = () => body.replaceChildren(
      pick('Tugtog', r().jobs.music ? r().music : 'wala', { wala: 'Wala', ...MUSIC, sarili: p.music ? mediaOf(p, p.music).name : 'Sariling music' }, async v => {
        if (v !== 'sarili') return edit(() => { r().jobs.music = v !== 'wala'; if (v !== 'wala') r().music = v })
        const [f] = await chooseFiles('audio/*', false)
        const m = f && (await importFile(f).catch(problem))
        if (m && !m.hasAudio) toast('Walang tunog ang file na iyan.')
        else if (m) edit(() => { p.media.push(m); p.music = m.id; r().music = 'sarili'; r().jobs.music = true })
        show()
      }),
      slider('Lakas ng tugtog', r().musicVolume, [0, 1, 0.05], v => `${Math.round(v * 100)}%`, v => edit(() => (r().musicVolume = v))),
      pick('Pantayin ang lakas ng boses', r().jobs.level ? 'on' : 'off', { on: 'Oo', off: 'Hindi' }, v => edit(() => (r().jobs.level = v === 'on'))),
      h('p', { className: 'dim small', style: 'margin:0' }, 'Kusang humihina ang tugtog kapag may nagsasalita. Gawa ng app ang mga kasamang tugtog, kaya walang copyright claim.'))
    show()
    sheet('Tunog', body, { half: true })
  }

  function exportSheet() {
    player.pause()
    let quality: Quality = 1080, stop: AbortController | undefined
    const note = h('p', { style: 'margin:0' }, `${clock(player.total)} na video, MP4, walang watermark.`)
    const progress = h('progress', { max: 1, value: 0, hidden: true })
    const go = h('button', { className: 'main', onclick: () => (stop ? stop.abort() : work()) }, 'I-export')
    const picks = pick<string>('Linaw', '1080', { 720: '720p, mas mabilis', 1080: '1080p' }, v => (quality = +v as Quality))
    async function work() {
      stop = new AbortController()
      picks.inert = true
      progress.hidden = false
      go.textContent = 'Itigil'
      keepAwake(true)
      const began = performance.now()
      try {
        const file = await exportVideo(p, quality, f => {
          progress.value = f
          const left = f > 0.05 ? ((performance.now() - began) / f) * (1 - f) / 1000 : 0
          note.textContent = `${Math.round(f * 100)}%${left > 3 ? `, mga ${left > 90 ? `${Math.round(left / 60)} minuto` : `${Math.round(left)} segundo`} pa` : ''}. Huwag isara ang app.`
        }, stop.signal)
        note.textContent = 'Sine-save…'
        const { share } = await saveVideo(file, p.name)
        note.textContent = 'Tapos na. Nasa gallery na ang video, sa album na Siyam.'
        if (share) picks.replaceWith(h('button', { onclick: () => share().catch(problem) }, 'I-share'))
      } catch (e) {
        note.textContent = stop.signal.aborted ? 'Itinigil ang export.' : 'Hindi natapos ang export.'
        progress.hidden = true
        if (!stop.signal.aborted) problem(e)
      }
      keepAwake(false)
      stop = undefined
      picks.inert = false
      go.textContent = 'I-export ulit'
    }
    const d = sheet('I-export', h('div', {}, picks, note, progress), { footer: h('footer', {}, go), onClose: () => stop?.abort() })
    d.oncancel = e => { if (stop && !confirm('Itigil ang export?')) e.preventDefault() }
  }

  screen(view, () => {
    working?.abort()
    keepAwake(false)
    document.getElementById('cursors')!.replaceChildren()
    player.pause()
    save()
    closeAll()
  })
  refresh()
  return { cursorSheet, run }
}

const MUSIC = { lakad: 'Lakad', lambing: 'Lambing', kaba: 'Kaba', sarili: 'Sariling music' }

if (!('VideoEncoder' in window)) document.body.textContent = 'Kailangan ng mas bagong Android System WebView o Chrome para sa Siyam. I-update ito sa Play Store.'
else {
  // Canvas text needs the fonts loaded before the first frame.
  void Promise.all([document.fonts.load('40px Anton'), document.fonts.load('800 40px "Figtree Variable"')]).finally(() => home().catch(problem))
}
