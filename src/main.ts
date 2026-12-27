import '@fontsource/anton'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/figtree'
import './style.css'
import { buildScenes, layout, moveCamera, pickKeywords, replaceWords, splitScript, spreadWords, swapPicture, totalOf } from './auto'
import { type Found, download, searchPictures } from './commons'
import { CURSORS, type State, autoEdit } from './cursors'
import { makeDepth } from './depth'
import { type Quality, exportVideo } from './export'
import { type Order, type Shot, fetchVideo, forget, getKey, orders, price, setKey, upload } from './higgsfield'
import { analyseAudio, closeAll, importFile, open, thumbnails } from './media'
import { MODES, type ModeKey, recipeFor } from './modes'
import { keepAwake, saveVideo } from './native'
import { Player } from './player'
import { type Template, deleteProject, listProjects, loadTemplates, saveProject, saveTemplates } from './store'
import { JOBS, type Job, type Media, type Move, type Project, type Recipe, many, mediaOf, uid } from './types'
import { arrow, chooseFiles, clock, h, icon, pick, problem, sheet, slider, toast } from './ui'
import { MODEL_MB } from './whisper'

const app = document.getElementById('app')!
const PPS = 60 // timeline pixels per second
const clone = <T>(v: T): T => structuredClone(v)
let leave: (() => void) | undefined

function screen(el: HTMLElement, onLeave?: () => void) {
  leave?.()
  leave = onLeave
  document.querySelectorAll('dialog').forEach(d => d.close())
  app.replaceChildren(el)
}
/** The phone's Back button, called from MainActivity. False means there is nowhere left to go. */
function back() {
  const open = [...document.querySelectorAll('dialog')].at(-1)
  if (open) { if (open.dispatchEvent(new Event('cancel', { cancelable: true }))) open.close() }
  else if (leave) void home()
  else return false
  return true
}
Object.assign(window, { siyamBack: back })

// ---------------------------------------------------------------- Home

let mode = (localStorage.getItem('mode') ?? 'auto') as ModeKey
if (!(mode in MODES)) mode = 'auto'

async function home() {
  const list = h('div')
  const title = h('b'), does = h('span')
  const tabs = h('div', { className: 'modes', role: 'tablist', ariaLabel: 'Mode' }, ...(Object.keys(MODES) as ModeKey[]).map(k => h('button', {
    role: 'tab', id: `mode-${k}`, onclick: () => { mode = k; localStorage.setItem('mode', k); show() },
  }, MODES[k].name)))
  const show = () => {
    title.textContent = MODES[mode].title
    does.textContent = MODES[mode].does
    for (const b of tabs.children) {
      b.ariaSelected = String(b.id === `mode-${mode}`)
      if (b.ariaSelected === 'true') b.scrollIntoView({ inline: 'center', block: 'nearest' })
    }
  }
  screen(h('div', { className: 'home' },
    h('div', { className: 'brand display' }, h('img', { src: '/icon.svg', alt: '' }), 'Siyam'),
    h('h1', {}, 'Nine cursors edit your video for you.'),
    tabs,
    h('div', { className: 'starts' },
      h('button', { className: 'start main', onclick: () => startAuto().catch(problem) }, title, does),
      h('button', { className: 'start', onclick: () => scriptSheet() }, h('b', {}, 'Script'), h('span', {}, 'Turn text and pictures into a video')),
      h('button', { className: 'start', onclick: () => batchSheet() }, h('b', {}, 'Batch'), h('span', {}, 'One template for many videos'))),
    list))
  show()
  const projects = await listProjects()
  if (!projects.length) return
  list.append(h('h2', {}, 'Projects'), ...projects.map(p =>
    h('div', { className: 'project' },
      h('button', { onclick: () => editor(p) }, h('div', { className: 'cut-text' }, p.name), h('small', {}, `${clock(totalOf(layout(p.clips)))} · ${new Date(p.updated).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`)),
      h('button', {
        className: 'plain bad', ariaLabel: `Delete ${p.name}`,
        onclick: async () => { if (confirm(`Delete "${p.name}"? This can't be undone.`)) { await deleteProject(p); void home() } },
      }, icon('trash')))))
}

const newProject = (name: string, media: Media[], recipe: Recipe): Project => ({ id: uid(), name, updated: Date.now(), recipe: clone(recipe), media, clips: [], words: {} })
const clipOf = (m: Media) => ({ id: uid(), media: m.id, in: 0, out: m.duration, zoom: 0, transition: 'none' as const })
// Each mode remembers its own last settings; Auto keeps the key used before modes existed.
const recipeKey = (m = 'auto') => (m === 'auto' ? 'recipe' : `recipe-${m}`)
const lastRecipe = () => recipeFor(mode, JSON.parse(localStorage.getItem(recipeKey(mode)) ?? '{}'))
const remember = (r: Recipe) => localStorage.setItem(recipeKey(r.mode), JSON.stringify(r))

/** Imports what it can and names what it can't. */
async function importAll(files: File[]): Promise<Media[]> {
  const out: Media[] = []
  for (const [i, f] of files.entries()) {
    toast(`Copying ${i + 1} of ${files.length}…`)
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

// ---------------------------------------------------------------- Free pictures

function freePictures(onFiles: (f: File[]) => void) {
  const chosen = new Map<string, Found>()
  const input = h('input', { type: 'text', placeholder: 'Search in English, like sunset or market', ariaLabel: 'Search pictures', enterKeyHint: 'search' })
  const note = h('p', { className: 'dim small', style: 'margin:0' }, 'From Wikimedia Commons. Only pictures that are free to use without credit are shown. Your search words are sent to Wikimedia.')
  const grid = h('div', { className: 'found' })
  const search = h('button', { type: 'submit' }, 'Search')
  const go = h('button', { className: 'main', disabled: true, onclick: () => use().catch(problem).finally(count) })
  const count = () => { go.disabled = !chosen.size; go.textContent = chosen.size ? `Use ${many(chosen.size, 'picture')}` : 'Tap the pictures you want' }
  async function find() {
    if (!input.value.trim()) return
    input.blur()
    search.disabled = true
    try {
      const found = await searchPictures(input.value.trim())
      note.textContent = found.length ? `${many(found.length, 'picture')} found.` : 'Nothing found. Try a simpler word.'
      // Chosen pictures stay in view, so several searches can be combined.
      grid.replaceChildren(...[...chosen.values(), ...found.filter(f => !chosen.has(f.full))].map(f => {
        const b = h('button', { ariaPressed: String(chosen.has(f.full)), ariaLabel: f.title, onclick: () => {
          if (!chosen.delete(f.full)) chosen.set(f.full, f)
          b.ariaPressed = String(chosen.has(f.full))
          count()
        } }, h('img', { src: f.thumb, alt: '', loading: 'lazy' }))
        return b
      }))
    } finally { search.disabled = false }
  }
  async function use() {
    go.disabled = true
    const files: File[] = []
    for (const f of chosen.values()) {
      go.textContent = `Downloading ${files.length + 1} of ${chosen.size}…`
      files.push(await download(f))
    }
    if (!d.open) return
    d.close()
    onFiles(files)
  }
  count()
  const d = sheet('Free pictures', h('div', {},
    h('form', { className: 'row', onsubmit: (e: Event) => { e.preventDefault(); find().catch(problem) } }, input, search), note, grid), { footer: h('footer', {}, go) })
}

// ---------------------------------------------------------------- Script to video

function scriptSheet() {
  let files: File[] = [], voice: File | undefined, rec: MediaRecorder | undefined
  const text = h('textarea', { placeholder: MODES[mode].script, ariaLabel: 'Script' })
  const count = h('p', { className: 'dim small', style: 'margin:0' })
  const pickMedia = h('button', { className: 'grow', onclick: async () => { const f = await chooseFiles('video/*,image/*'); if (f.length) files = f; update() } })
  const pickVoice = h('button', { className: 'grow', onclick: async () => { voice = (await chooseFiles('audio/*,video/*', false))[0] ?? voice; update() } }, 'Choose audio')
  const record = h('button', { className: 'grow', onclick: () => toggleRecord().catch(() => toast('Allow the microphone to record.')) })
  const voiceNote = h('p', { className: 'dim small', style: 'margin:6px 0 0' })
  const go = h('button', { className: 'main', onclick: () => build().catch(e => { problem(e); update() }) }, 'Build video')
  const update = () => {
    const n = splitScript(text.value).length
    count.textContent = n ? many(n, 'scene') : 'Each line or sentence becomes one scene.'
    pickMedia.textContent = files.length ? `${many(files.length, 'file')} chosen. Change` : 'Choose files'
    record.textContent = rec ? 'Stop recording' : 'Record voice'
    record.classList.toggle('bad', !!rec)
    voiceNote.textContent = voice ? `Voice: ${voice.name}. Scenes will follow its length.` : 'Optional. Without one, scenes last as long as they take to read.'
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
      voice = new File(parts, 'Recording', { type: rec!.mimeType })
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
      if (!v.hasAudio) throw new Error('The chosen voice file has no sound.')
      await analyseAudio(v, 0.3, () => {})
      p.media.push(v)
      p.voice = v.id
    }
    p.clips = buildScenes(text.value, media.filter(m => m.kind !== 'audio'), v)
    if (!p.clips.length) throw new Error('Choose at least one picture or video.')
    p.recipe.jobs.caption = true
    await saveProject(p)
    editor(p).run()
  }
  text.oninput = update
  update()
  sheet('Script to video', h('div', {},
    h('div', {}, text, count),
    h('div', { className: 'row' }, pickMedia, h('button', { className: 'grow', onclick: () => freePictures(f => { files = [...files, ...f]; update() }) }, 'Free pictures')),
    h('div', { className: 'field' }, h('span', {}, 'Voice'), h('div', { className: 'row' }, record, pickVoice), voiceNote),
  ), { footer: h('footer', {}, go), onClose: () => rec?.stop() })
}

// ---------------------------------------------------------------- Batch

function templatePicker(onPick: (r: Recipe) => void) {
  const all: Template[] = [{ name: mode === 'auto' ? 'Last used' : `${MODES[mode].name} mode`, recipe: lastRecipe() }, ...loadTemplates()]
  return pick<string>('Template', '0', Object.fromEntries(all.map((t, i) => [String(i), t.name])), i => onPick(clone(all[+i].recipe)))
}

function batchSheet() {
  let recipe = lastRecipe(), files: File[] = [], stop: AbortController | undefined
  const list = h('div', { style: 'display:grid;gap:10px' })
  const choose = h('button', { onclick: async () => { const f = await chooseFiles('video/*'); if (f.length) files = f; show() } })
  const go = h('button', { className: 'main', onclick: () => (stop ? stop.abort() : run()) })
  const show = () => {
    choose.textContent = files.length ? `${many(files.length, 'video')} chosen. Change` : 'Choose videos'
    go.textContent = stop ? 'Stop' : 'Edit and save all'
    go.disabled = !files.length
    choose.disabled = !!stop
    if (!stop) list.replaceChildren(...files.map(f => h('div', {}, h('div', { className: 'cut-text' }, f.name), h('small', { className: 'dim' }, 'Waiting'), h('progress', { max: 1, value: 0 }))))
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
        note.textContent = 'Copying'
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
        note.textContent = 'Exporting'
        const out = await exportVideo(p, 1080, f => (bar.value = 0.4 + f * 0.6), signal)
        await saveVideo(out, p.name)
        note.textContent = failed.length ? `Saved, but these failed: ${failed.join(', ')}` : 'Saved'
        ok++
      } catch (e) {
        if (!signal.aborted) console.error(e)
        note.textContent = signal.aborted ? 'Stopped' : e instanceof Error ? e.message : 'Did not finish'
      }
      closeAll()
    }
    keepAwake(false)
    stop = undefined
    go.textContent = 'Edit and save all'
    choose.disabled = false
    toast(`${ok} of ${many(queue.length, 'video')} saved. They are in Projects too.`)
  }
  show()
  const d = sheet('Batch', h('div', {}, templatePicker(r => (recipe = r)), choose, list), {
    footer: h('footer', {}, go),
    onClose: () => { stop?.abort(); void home() },
  })
  d.oncancel = e => { if (stop && !confirm('Stop the batch?')) e.preventDefault() }
}

// ---------------------------------------------------------------- Editor

function editor(p: Project) {
  let selected: string | undefined
  let undo: string[] = [], redo: string[] = []
  let working: AbortController | undefined

  const canvas = h('canvas', { ariaLabel: 'Preview' })
  const now = h('span'), length = h('span', { className: 'dim' })
  const playButton = h('button', { className: 'plain', onclick: () => (player.playing ? player.pause() : void player.play()) })
  const track = h('div', { className: 'track' })
  const scroller = h('div', { className: 'scroller', onscroll: onScroll, onpointerdown: () => player.pause() }, track)
  const undoButton = h('button', { className: 'plain', ariaLabel: 'Undo', onclick: () => travel(undo, redo) }, icon('undo'))
  const redoButton = h('button', { className: 'plain', ariaLabel: 'Redo', onclick: () => travel(redo, undo) }, icon('redo'))
  const name = h('input', { type: 'text', value: p.name, ariaLabel: 'Project name', onchange: () => { p.name = name.value.trim() || p.name; name.value = p.name; save() } })

  const tool = (text: string, fn: () => void) => h('button', { onclick: fn }, text)
  const tools = h('div', { className: 'tools' },
    tool('Split', split), tool('Delete', removeClip), tool('Trim left', () => trim('in')), tool('Trim right', () => trim('out')),
    tool('Move left', () => move(-1)), tool('Move right', () => move(1)))
  const tab = (text: string, i: Parameters<typeof icon>[0], fn: () => void, main = false) => h('button', { className: main ? 'main' : '', onclick: () => { player.pause(); fn() } }, icon(i), text)
  const tabs = h('nav', { className: 'tabs' },
    tab('9 Cursors', 'cursor', cursorSheet, true), tab('Caption', 'text', captionSheet), tab('Look', 'look', lookSheet), tab('Sound', 'sound', soundSheet),
    tab('Add', 'add', addSheet))
  const crew = h('div', { className: 'crew', hidden: true })
  const making = h('p', { className: 'ai small', role: 'status', hidden: true })
  const left = new AbortController()
  const bar = h('div', { className: 'bar' },
    h('button', { className: 'plain', ariaLabel: 'Back', onclick: () => void home() }, icon('back')), name, undoButton, redoButton,
    h('button', { className: 'main', onclick: () => exportSheet() }, 'Export'))

  const player = new Player(canvas, onTime, problem)
  const view = h('div', { className: 'editor' }, bar, h('div', { className: 'stage' }, canvas),
    h('div', { className: 'transport' }, now, playButton, length),
    h('div', { className: 'timeline' }, scroller, h('div', { className: 'needle' })), making, tools, tabs, crew)

  function onTime() {
    now.textContent = clock(player.time)
    const label = player.playing ? 'Pause' : 'Play'
    if (playButton.ariaLabel !== label) { playButton.ariaLabel = label; playButton.replaceChildren(icon(player.playing ? 'pause' : 'play')) }
    const x = player.time * PPS
    if (Math.abs(scroller.scrollLeft - x) > 1.5) scroller.scrollLeft = x
  }
  function onScroll() {
    if (!player.playing && Math.abs(scroller.scrollLeft - player.time * PPS) > 1.5) player.seek(scroller.scrollLeft / PPS)
  }
  const save = () => void saveProject(p).catch(() => toast('Not saved. Storage may be full.'))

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
        ...(p.voice ? [at(h('div', { className: 'sound voice' }, 'Voice'), 0, Math.min(player.total, mediaOf(p, p.voice).duration))]
          : jobs.music ? [at(h('div', { className: 'sound' }, MUSIC[p.recipe.music]), 0, player.total)] : [])))
  }

  const snapshot = () => { const { clips, words, recipe, media, voice, music } = p; return JSON.stringify({ clips, words, recipe, media, voice, music }) }
  const mark = () => { undo.push(snapshot()); undo = undo.slice(-60); redo.length = 0 }
  function edit(change: () => void) { mark(); change(); remember(p.recipe); refresh(); save() }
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
    if (i < 0) return toast('Move the line inside a clip before splitting.')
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
    if (p.clips.length < 2) return toast('This is the only clip left.')
    edit(() => { p.clips.splice(current(), 1); selected = undefined })
  }
  function trim(side: 'in' | 'out') {
    const i = player.placed.findIndex(x => player.time > x.start + 0.05 && player.time < x.end - 0.05)
    if (i < 0) return toast('Move the line inside a clip before trimming.')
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
  function addSheet() {
    const add = (files: File[]) => { if (files.length) { d.close(); addMedia(files).catch(problem) } }
    const d = sheet('Add', h('div', {},
      h('button', { onclick: () => void chooseFiles('video/*,image/*').then(add) }, 'Pictures or videos from this phone'),
      h('button', { onclick: () => freePictures(add) }, 'Free pictures'),
      h('button', { onclick: () => { d.close(); aiSheet() } }, 'AI video from a picture (paid)')), { half: true })
  }

  // ---- Paid AI video

  function aiSheet() {
    const site = h('a', { href: 'https://console.higgsfield.ai', target: '_blank', rel: 'noopener' }, 'console.higgsfield.ai')
    if (!getKey()) {
      const secret = (label: string) => h('input', { type: 'password', ariaLabel: label, placeholder: label, autocomplete: 'off', spellcheck: false })
      const id = secret('Key ID'), code = secret('Key secret')
      const d = sheet('Connect Higgsfield', h('div', {},
        h('p', { style: 'margin:0' }, 'Higgsfield turns a picture into moving video. It is a separate, paid service. You need your own API key and balance from ', site, '.'), id, code,
        h('p', { className: 'dim small', style: 'margin:0' }, 'The key is saved only on this phone and sent only to Higgsfield. Anyone who can use this phone can spend its balance.')), {
        footer: h('footer', {}, h('button', { className: 'main', onclick: () => {
          const key = [id.value, code.value].map(v => v.trim())
          if (!key.every(v => /^[\x21-\x39\x3b-\x7e]+$/.test(v))) return toast('Enter both the key ID and the key secret.')
          setKey(key.join(':'))
          d.close()
          aiSheet()
        } }, 'Save key')),
      })
      return
    }
    const pictures = p.media.filter(m => m.kind === 'image')
    if (!pictures.length) return toast('Add a picture to this project first.')
    const clip = p.clips[current()]
    let from = pictures.find(m => m.id === clip?.media) ?? pictures[0]
    const target = () => (from.id === clip?.media ? clip : p.clips.find(c => c.media === from.id))
    const length = target() ? target()!.out - target()!.in : 5
    let duration = Math.min(15, Math.max(3, Math.ceil(length - 0.05))), resolution: Shot['resolution'] = '720p', camera = ''
    let quote: Shot | undefined, busy = false
    const sent = new Map<string, string>()
    const words = h('textarea', { ariaLabel: 'What should happen', placeholder: 'What should happen?\nExample: The waves roll in and her hair moves in the wind.', maxLength: 2000, oninput: () => changed() })
    const go = h('button', { className: 'main', onclick: () => void next().catch(problem).finally(() => { busy = false; body.inert = false; if (!quote) label() }) })
    const label = () => { go.disabled = busy; go.textContent = busy ? 'Asking Higgsfield…' : 'Check price' }
    const changed = () => { quote = undefined; label() }
    const grid = h('div', { className: 'found', role: 'group', ariaLabel: 'Picture' }, ...pictures.map((m, i) => {
      const b = h('button', { ariaPressed: String(m === from), ariaLabel: `Picture ${i + 1}`, onclick: () => {
        from = m
        for (const x of grid.children) x.ariaPressed = String(x === b)
        changed()
      } })
      void thumbnails(m).then(t => b.append(h('img', { src: t.urls[0], alt: '' }))).catch(() => {})
      return b
    }))
    const body = h('div', {}, grid, words,
      pick<string>('Camera', '', { '': 'Up to the AI', 'Slow push in.': 'Push in', 'The camera orbits around the subject.': 'Orbit', 'Crane shot rising up.': 'Crane', 'Fast crash zoom into the subject.': 'Crash zoom', 'FPV drone flying through the scene.': 'Drone', 'Handheld camera with natural shake.': 'Handheld', 'Static camera.': 'Still' }, v => { camera = v; changed() }),
      slider('Length', duration, [3, 15, 1], v => `${v}s`, v => { duration = v; changed() }),
      pick<Shot['resolution']>('Quality', resolution, { '720p': '720p, cheaper', '1080p': '1080p' }, v => { resolution = v; changed() }),
      h('p', { className: 'dim small', style: 'margin:0' }, 'Checking the price sends this picture and your text to Higgsfield, and is free. The video has no sound. Made with Kling 3.0 Turbo.'),
      h('button', { className: 'plain', onclick: () => { setKey(''); d.close(); aiSheet() } }, 'Change key'))
    async function next() {
      if (quote) {
        const order: Order = { key: crypto.randomUUID(), project: p.id, clip: target()?.id, media: from.id, shot: quote }
        d.close()
        return void make(order)
      }
      const prompt = `${words.value.trim()} ${camera}`.trim()
      if (!prompt) return toast('Say what should happen, or pick a camera move.')
      busy = body.inert = true
      label()
      let image_url = sent.get(from.id)
      if (!image_url) {
        const image = (await open(from)).image!, s = Math.min(1, 1920 / Math.max(from.w, from.h))
        const c = new OffscreenCanvas(Math.round(from.w * s), Math.round(from.h * s))
        c.getContext('2d')!.drawImage(image, 0, 0, c.width, c.height)
        sent.set(from.id, (image_url = await upload(await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 }))))
      }
      const shot: Shot = { prompt, image_url, duration, resolution }
      const usd = await price(shot)
      quote = shot
      go.disabled = false
      go.textContent = `Make video for $${usd < 0.1 ? usd.toFixed(3) : usd.toFixed(2)}`
    }
    label()
    const d = sheet('AI video', body, { footer: h('footer', {}, go) })
  }

  let jobs = 0
  async function make(order: Order) {
    jobs++
    making.hidden = false
    try {
      const file = await fetchVideo(order, text => (making.textContent = `AI video: ${text.toLowerCase()}. You can keep editing.`), left.signal)
      const m = await importFile(file)
      while (working) await new Promise(ok => setTimeout(ok, 500)) // Auto Edit may still put the old clips back
      left.signal.throwIfAborted()
      let swapped: Project['clips'] | undefined
      edit(() => {
        p.media.push(m)
        swapped = swapPicture(p.clips, order.clip, order.media, m.id, m.duration)
        p.clips = swapped ?? [...p.clips, clipOf(m)]
      })
      await saveProject(p)
      forget(order)
      toast(swapped ? 'The AI video is in place of its picture.' : 'The AI video is at the end.')
    } catch (e) {
      if (left.signal.aborted) return
      problem(e)
      if (orders().some(o => o.key === order.key)) toast(`${e instanceof Error ? e.message : 'The AI video did not arrive.'} Open this project again to get the video.`)
    } finally { making.hidden = !--jobs }
  }
  async function addMedia(files: File[]) {
    const media = (await importAll(files)).filter(m => m.kind !== 'audio')
    if (media.length) edit(() => { p.media.push(...media); p.clips.push(...media.map(clipOf)) })
  }

  // ---- The nine cursors

  function cursorSheet() {
    const body = h('div')
    const render = () => {
      const r = p.recipe
      const set = (change: () => void) => { change(); save(); remember(r) }
      const templates = loadTemplates()
      body.replaceChildren(
        h('div', {}, ...JOBS.map(j => h('label', { className: 'job' }, arrow(CURSORS[j].color), h('div', {}, h('b', {}, CURSORS[j].name), h('small', {}, j === 'cut' && r.beats ? 'Picks short moments and cuts to the beat' : CURSORS[j].does)),
          h('input', { type: 'checkbox', role: 'switch', checked: r.jobs[j], onchange: (e: Event) => set(() => (r.jobs[j] = (e.target as HTMLInputElement).checked)) })))),
        r.beats ? slider('Length of each shot', r.beats, [1, 8, 1], v => many(v, 'beat'), v => set(() => (r.beats = v))) : slider('Cut pauses longer than', r.minSilence, [0.2, 1.5, 0.1], v => `${v.toFixed(1)}s`, v => set(() => (r.minSilence = v))),
        ...languagePicks(r, set),
        h('div', { className: 'field' }, h('span', {}, 'Templates'),
          h('div', { className: 'pick' },
            ...templates.map((t, i) => h('div', { className: 'row', style: 'gap:2px' },
              h('button', { onclick: () => { edit(() => (p.recipe = { ...clone(t.recipe), music: t.recipe.music === 'sarili' && !p.music ? 'lakad' : t.recipe.music })); render(); toast(`Using "${t.name}"`) } }, t.name),
              h('button', { className: 'plain bad', ariaLabel: `Delete template ${t.name}`, onclick: () => { saveTemplates(templates.filter((_, k) => k !== i)); render() } }, icon('trash')))),
            h('button', { onclick: () => {
              const n = prompt('Template name')?.trim()
              if (!n) return
              saveTemplates([...templates.filter(t => t.name !== n), { name: n, recipe: clone(r) }])
              render()
              toast('Saved. You can use it in Batch too.')
            } }, 'Save settings as template'))))
    }
    render()
    const d = sheet('Auto Edit with 9 cursors', body, { footer: h('footer', {}, h('button', { className: 'main', onclick: () => { d.close(); void run() } }, 'Start')) })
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
    const end = h('button', { style: 'width:100%', onclick: () => working?.abort() }, 'Stop')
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
    end.textContent = 'Watch'
    end.className = 'main'
    end.onclick = () => { finish(); void player.play() }
  }

  // ---- Sheets

  function languagePicks(r: Recipe, set: (f: () => void) => void) {
    return [
      pick('Language spoken in the video', r.language, { tagalog: 'Tagalog / Taglish', english: 'English' }, v => set(() => (r.language = v))),
      pick('Caption AI', r.model, { tiny: `Fast (${MODEL_MB.tiny} MB)`, base: `Balanced (${MODEL_MB.base} MB)`, small: `Most accurate (${MODEL_MB.small} MB)` }, v => set(() => (r.model = v))),
      h('p', { className: 'dim small', style: 'margin:-8px 0 0' }, 'Downloads once, then works without internet.'),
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
      const input = h('input', { type: 'text', value: l.words.map(w => w.text).join(' '), ariaLabel: `Caption at ${clock(l.t0)}`, onchange: () => setLine(i, input.value) })
      return h('div', { className: 'line' }, h('button', { onclick: () => player.seek(l.t0 + 0.05) }, clock(l.t0)), input)
    }))
    const add = () => {
      const here = player.placed.findLast(x => x.start <= player.time + 1e-6)
      const text = here && prompt('What should it say?')?.trim()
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
    const field = (name: string, key: 'title' | 'label' | 'ending', hint: string) => {
      const input = h('input', { type: 'text', value: r()[key] ?? '', placeholder: hint, ariaLabel: name, maxLength: 60, onchange: () => edit(() => (r()[key] = input.value.trim())) })
      return h('div', { className: 'field' }, h('span', {}, name), input)
    }
    sheet('Caption', h('div', {},
      pick('Show captions', r().jobs.caption ? 'on' : 'off', { on: 'On', off: 'Off' }, v => edit(() => (r().jobs.caption = v === 'on'))),
      pick('Style', r().captionStyle, { bida: 'Bold', kahon: 'Box', simple: 'Simple' }, v => edit(() => (r().captionStyle = v))),
      slider('Caption height', 1 - r().captionY, [0.1, 0.9, 0.02], v => `${Math.round(v * 100)}%`, v => edit(() => (r().captionY = 1 - v))),
      h('div', { className: 'field' }, h('span', {}, 'Words'), h('p', { className: 'dim small', style: 'margin:0 0 8px' }, 'Tap to correct. Clear the text to remove a line.'), list),
      h('button', { onclick: add }, 'Add a caption at this time'),
      field('Opening title', 'title', 'Shown for the first 4 seconds'),
      field('Label', 'label', 'Stays on screen, like #ad'),
      field('Ending', 'ending', 'Shown for the last 3 seconds, like Link in bio')), { half: true })
  }

  /** Camera moves for the tapped picture, or for all of them. */
  function movePick() {
    const isPicture = (id: string) => mediaOf(p, id).kind === 'image'
    const all = p.clips.filter(c => isPicture(c.media))
    if (!all.length) return
    const one = all.find(c => c.id === selected)
    const used = new Set((one ? [one] : all).map(c => c.move ?? 'none'))
    let latest = 0
    return pick(one ? '3D camera move for this picture' : '3D camera move for pictures', used.size > 1 ? 'mixed' : [...used][0],
      { none: 'None', ...(one ? {} : { mixed: 'Mixed' }), push: 'Push in', pull: 'Pull out', orbit: 'Orbit', crane: 'Crane', dolly: 'Dolly zoom', crash: 'Crash zoom' } as Record<Move | 'none' | 'mixed', string>,
      v => void (async () => {
        const mine = ++latest
        const media = new Set((one ? [one] : all).map(c => mediaOf(p, c.media)))
        if (v !== 'none') for (const m of media) await makeDepth(m, toast)
        if (mine !== latest || !view.isConnected) return
        edit(() => {
          if (one) p.clips = p.clips.map(c => (c.id === one.id ? moveCamera([c], isPicture, v)[0] : c))
          else { p.clips = moveCamera(p.clips, isPicture, v); p.recipe.move = v }
        })
        document.getElementById('toast')!.classList.remove('on')
      })().catch(problem))
  }

  function lookSheet() {
    const r = () => p.recipe
    sheet('Look', h('div', {},
      pick('Shape', r().aspect, { '9:16': '9:16', '4:5': '4:5', '1:1': '1:1', '16:9': '16:9' }, v => edit(() => (r().aspect = v))),
      pick("When it doesn't fit", r().fit, { blur: 'Blurred background', cover: 'Fill the screen' }, v => edit(() => (r().fit = v))),
      pick('Style', r().style ?? 'none', { none: 'None', vhs: 'VHS', thermal: 'Thermal', onebit: '1-bit', comic: 'Comic' }, v => edit(() => (r().style = v))),
      movePick(),
      pick('Transition', r().transition, { pop: 'Pop', flash: 'Flash', dip: 'Dip to black', none: 'None' }, v => edit(() => {
        r().transition = v
        r().jobs.transition = v !== 'none'
        p.clips = p.clips.map((c, i) => ({ ...c, transition: i && (c.transition !== 'none' || p.clips[i - 1].media !== c.media) ? v : 'none' }))
      })),
      slider('Zoom amount', r().zoom, [0, 0.3, 0.02], v => (v ? `${Math.round(v * 100)}%` : 'None'), v => edit(() => {
        r().zoom = v
        r().jobs.zoom = v > 0
        p.clips = p.clips.map((c, i) => ({ ...c, zoom: i % 2 ? v : 0 }))
      })),
      pick('Auto color', r().jobs.color ? 'on' : 'off', { on: 'On', off: 'Off' }, v => edit(() => (r().jobs.color = v === 'on'))),
      h('p', { className: 'dim small', style: 'margin:0' }, 'Styles adapted from Lemo-Opuscar by Lemomo (LemoLab), MIT license.')), { half: true })
  }

  function soundSheet() {
    const r = () => p.recipe
    const body = h('div')
    const show = () => body.replaceChildren(
      pick('Music', r().jobs.music ? r().music : 'wala', { wala: 'None', ...MUSIC, sarili: p.music ? mediaOf(p, p.music).name : 'Your own music' }, async v => {
        if (v !== 'sarili') return edit(() => { r().jobs.music = v !== 'wala'; if (v !== 'wala') r().music = v })
        const [f] = await chooseFiles('audio/*', false)
        const m = f && (await importFile(f).catch(problem))
        if (m && !m.hasAudio) toast('That file has no sound.')
        else if (m) edit(() => { p.media.push(m); p.music = m.id; r().music = 'sarili'; r().jobs.music = true })
        show()
      }),
      slider('Music volume', r().musicVolume, [0, 1, 0.05], v => `${Math.round(v * 100)}%`, v => edit(() => (r().musicVolume = v))),
      pick('Even out voice volume', r().jobs.level ? 'on' : 'off', { on: 'On', off: 'Off' }, v => edit(() => (r().jobs.level = v === 'on'))),
      h('p', { className: 'dim small', style: 'margin:0' }, 'Music gets quieter when someone is talking. The included music is made by the app, so there are no copyright claims.'))
    show()
    sheet('Sound', body, { half: true })
  }

  function exportSheet() {
    player.pause()
    let quality: Quality = 1080, stop: AbortController | undefined
    const note = h('p', { style: 'margin:0' }, `${clock(player.total)} video, MP4, no watermark.`)
    const progress = h('progress', { max: 1, value: 0, hidden: true })
    const go = h('button', { className: 'main', onclick: () => (stop ? stop.abort() : work()) }, 'Export')
    const picks = pick<string>('Quality', '1080', { 720: '720p, faster', 1080: '1080p' }, v => (quality = +v as Quality))
    async function work() {
      stop = new AbortController()
      picks.inert = true
      progress.hidden = false
      go.textContent = 'Stop'
      keepAwake(true)
      const began = performance.now()
      try {
        const file = await exportVideo(p, quality, f => {
          progress.value = f
          const left = f > 0.05 ? ((performance.now() - began) / f) * (1 - f) / 1000 : 0
          note.textContent = `${Math.round(f * 100)}%${left > 3 ? `, about ${left > 90 ? `${Math.round(left / 60)} minutes` : `${Math.round(left)} seconds`} left` : ''}. Keep the app open.`
        }, stop.signal)
        note.textContent = 'Saving…'
        const { share } = await saveVideo(file, p.name)
        note.textContent = 'Done. The video is in your gallery, in the Siyam album.'
        if (share) picks.replaceWith(h('button', { onclick: () => share().catch(problem) }, 'Share'))
      } catch (e) {
        note.textContent = stop.signal.aborted ? 'Export stopped.' : 'Export did not finish.'
        progress.hidden = true
        if (!stop.signal.aborted) problem(e)
      }
      keepAwake(false)
      stop = undefined
      picks.inert = false
      go.textContent = 'Export again'
    }
    const d = sheet('Export', h('div', {}, picks, note, progress), { footer: h('footer', {}, go), onClose: () => stop?.abort() })
    d.oncancel = e => { if (stop && !confirm('Stop the export?')) e.preventDefault() }
  }

  screen(view, () => {
    left.abort()
    working?.abort()
    keepAwake(false)
    document.getElementById('cursors')!.replaceChildren()
    player.pause()
    save()
    closeAll()
  })
  refresh()
  for (const o of orders()) if (o.project === p.id) void make(o) // paid for, but not here yet
  return { cursorSheet, run }
}

const MUSIC = { lakad: 'Upbeat', lambing: 'Mellow', kaba: 'Tense', sarili: 'Your own music' }

if (!('VideoEncoder' in window)) document.body.textContent = 'Siyam needs a newer Android System WebView or Chrome. Update it in the Play Store.'
else {
  // Canvas text needs the fonts loaded before the first frame.
  void Promise.all([document.fonts.load('40px Anton'), document.fonts.load('800 40px "Figtree Variable"')]).finally(() => home().catch(problem))
}
