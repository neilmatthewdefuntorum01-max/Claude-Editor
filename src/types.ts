export type Range = [start: number, end: number]
export type Word = { t0: number; t1: number; text: string; key?: boolean }

export type Media = {
  id: string
  name: string
  kind: 'video' | 'image' | 'audio'
  duration: number
  w: number
  h: number
  hasAudio: boolean
  /** Filled in by analysis. */
  speech?: Range[]
  loudness?: number
  peak?: number
  gain?: number
  look?: Look
}
export type Look = { brightness: number; contrast: number; saturate: number }

export type Clip = {
  id: string
  media: string
  in: number
  out: number
  /** Punch-in amount, 0 = none. */
  zoom: number
  transition: Transition
  /** How the camera travels through a picture, once its depth is known. */
  move?: Move
  /** Script scenes carry their own text; other clips caption from their media's words. */
  text?: string
  muted?: boolean
}
export const MOVES = ['push', 'orbit', 'crane', 'dolly', 'pull', 'crash'] as const
export type Move = (typeof MOVES)[number]
export type Transition = 'none' | 'flash' | 'dip' | 'pop'
export const ASPECTS = { '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350], '16:9': [1920, 1080] } as const
export type Aspect = keyof typeof ASPECTS
export const JOBS = ['cut', 'caption', 'highlight', 'zoom', 'frame', 'transition', 'color', 'music', 'level'] as const
export type Job = (typeof JOBS)[number]

export type Style = 'none' | 'vhs' | 'thermal' | 'onebit' | 'comic'

/** Everything a template remembers. */
export type Recipe = {
  mode?: string
  /** Montage: every shot lasts this many beats of the music, instead of cutting silence. */
  beats?: number
  /** Text on screen: over the opening, throughout, and over the ending. */
  title?: string
  label?: string
  ending?: string
  jobs: Record<Job, boolean>
  aspect: Aspect
  fit: 'blur' | 'cover'
  /** Missing in projects saved before styles existed. */
  style?: Style
  /** Pauses longer than this many seconds are cut. */
  minSilence: number
  zoom: number
  /** For pictures; missing in projects saved before 3D moves existed. */
  move?: Move | 'none' | 'mixed'
  transition: Transition
  captionStyle: 'bida' | 'kahon' | 'simple'
  captionY: number
  language: 'tagalog' | 'english'
  model: 'tiny' | 'base' | 'small'
  music: 'lakad' | 'lambing' | 'kaba' | 'sarili'
  musicVolume: number
}

export type Project = {
  id: string
  name: string
  updated: number
  recipe: Recipe
  media: Media[]
  clips: Clip[]
  /** Transcripts, in each media's own time, so they survive any re-cut. */
  words: Record<string, Word[]>
  /** Media ids of a voiceover and of imported music. */
  voice?: string
  music?: string
}

export const DEFAULT_RECIPE: Recipe = {
  jobs: { cut: true, caption: true, highlight: true, zoom: true, frame: true, transition: true, color: true, music: true, level: true },
  aspect: '9:16', fit: 'blur', minSilence: 0.5, zoom: 0.12, move: 'mixed', transition: 'pop',
  captionStyle: 'bida', captionY: 0.72, language: 'tagalog', model: 'base',
  music: 'lakad', musicVolume: 0.25,
}

export const BPM = { lakad: 108, lambing: 76, kaba: 92, sarili: 108 } // imported music has no known beat
export const uid = () => crypto.randomUUID().slice(0, 8)
export const mediaOf = (p: Project, id: string) => p.media.find(m => m.id === id)!
export const many = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`
