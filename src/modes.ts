import { DEFAULT_RECIPE, type Job, type Recipe } from './types'

type Mode = { name: string; title: string; does: string; script: string; recipe: Partial<Omit<Recipe, 'jobs'>> & { jobs?: Partial<Record<Job, boolean>> } }

/** What each tab on the home screen starts a project with. Everything can still be changed afterwards. */
export const MODES = {
  auto: {
    name: 'Auto', title: 'Auto Edit', does: 'Pick a video. Cuts, captions, zooms, color and music, all at once.',
    script: 'One scene per sentence.\nExample: Do you know why the sea is salty?', recipe: {},
  },
  affiliate: {
    name: 'Affiliate', title: 'Affiliate video', does: 'Fast cuts and big captions, with #ad on screen and "Link in bio" at the end.',
    script: 'The problem. The product. Why it works. Where to buy.\nExample: My phone was always dead by noon. This power bank fits in my pocket.',
    recipe: { minSilence: 0.3, zoom: 0.16, musicVolume: 0.18, move: 'push', label: '#ad', ending: 'Link in bio' },
  },
  explainer: {
    name: 'Explainer', title: 'Explainer video', does: 'Wide screen, boxed captions that follow each word, and quiet music.',
    script: 'Ask a question. Answer it in small steps. End with the main point.\nExample: Why is the sky blue? Sunlight is a mix of colors.',
    recipe: { aspect: '16:9', minSilence: 0.4, zoom: 0.08, captionStyle: 'kahon', captionY: 0.84, music: 'lambing', musicVolume: 0.12, move: 'push' },
  },
  story: {
    name: 'Storytelling', title: 'Tell a story', does: 'Full screen, keeps the dramatic pauses, tense music and slow fades.',
    script: 'Start in the middle of the action. Then what happened, and how it ended.\nExample: The phone rang at 3 in the morning. Nobody spoke.',
    recipe: { fit: 'cover', minSilence: 0.8, zoom: 0.1, transition: 'dip', captionY: 0.66, music: 'kaba', musicVolume: 0.2 },
  },
  montage: {
    name: 'Montage', title: 'Make a montage', does: 'Pick many videos and pictures. Short moments from each, cut to the beat.',
    script: 'A few short lines over your pictures.\nExample: Summer 2026. Three friends. One old van.',
    recipe: { fit: 'cover', beats: 2, transition: 'flash', musicVolume: 0.8, jobs: { caption: false, highlight: false } },
  },
  documentary: {
    name: 'Documentary', title: 'Documentary', does: 'Wide and calm. Long shots, plain subtitles, soft music. Add an opening title in Caption.',
    script: 'Place and time first. Then the facts, one at a time.\nExample: Manila, 1945. The city had been silent for three days.',
    recipe: { aspect: '16:9', fit: 'cover', minSilence: 1.2, zoom: 0.04, transition: 'dip', captionStyle: 'simple', captionY: 0.88, music: 'lambing', musicVolume: 0.14, move: 'orbit' },
  },
} satisfies Record<string, Mode>
export type ModeKey = keyof typeof MODES

/** A mode's settings, with whatever was last changed while using it. */
export function recipeFor(mode: ModeKey, saved: Partial<Recipe> = {}): Recipe {
  const own: Mode['recipe'] = MODES[mode].recipe
  const r: Recipe = { ...structuredClone(DEFAULT_RECIPE), ...own, ...saved, mode, jobs: { ...DEFAULT_RECIPE.jobs, ...own.jobs, ...saved.jobs } }
  delete r.title // belongs to one video
  if (r.music === 'sarili') r.music = own.music ?? DEFAULT_RECIPE.music // so does imported music
  return r
}
