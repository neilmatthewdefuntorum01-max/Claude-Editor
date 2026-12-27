import { expect, test } from 'vitest'
import { HOPS, buildScenes, camera, captionLines, captionWindows, clipAt, cutSilence, duck, findSpeech, groupLines, layout, montage, moveCamera, pickKeywords, placeTransitions, replaceWords, snapToSpeech, spreadWords, totalOf, swapPicture, widen } from './auto'
import { readPages } from './commons'
import { recipeFor } from './modes'
import { type Clip, DEFAULT_RECIPE, MOVES, type Media, type Project } from './types'

const env = (...parts: [sec: number, db: number][]) => Float32Array.from(parts.flatMap(([s, d]) => Array(Math.round(s * HOPS)).fill(d)))
const clip = (o: Partial<Clip> = {}): Clip => ({ id: 'c', media: 'm', in: 0, out: 10, zoom: 0, transition: 'none', ...o })
const media = (o: Partial<Media> = {}): Media => ({ id: 'm', name: 'm', kind: 'video', duration: 10, w: 1, h: 1, hasAudio: true, ...o })

test('finds speech, bridges short pauses, ignores clicks', () => {
  const s = findSpeech(env([1, -60], [2, -20], [0.2, -60], [1, -20], [2, -60], [0.05, -10], [2, -60], [1, -22], [1, -60]), 0.5)
  expect(s.length).toBe(2)
  expect(s[0][0]).toBeCloseTo(0.88)
  expect(s[0][1]).toBeCloseTo(4.32)
})
test('silence and steady noise are not chopped up', () => {
  expect(findSpeech(env([5, -80]), 0.5)).toEqual([])
  expect(findSpeech(env([5, -30]), 0.5)).toEqual([[0, 5]])
  expect(findSpeech(new Float32Array(), 0.5)).toEqual([])
})
test('cutting keeps only speech, and never empties the timeline', () => {
  expect(cutSilence([clip()], () => [[1, 3], [5, 6]]).map(c => [c.in, c.out])).toEqual([[1, 3], [5, 6]])
  expect(cutSilence([clip({ in: 2, out: 5.5 })], () => [[1, 3], [5, 6]]).map(c => [c.in, c.out])).toEqual([[2, 3], [5, 5.5]])
  expect(cutSilence([clip()], () => [])).toHaveLength(1)
})
test('transitions go only where the scene changes', () => {
  const r = placeTransitions([clip({ out: 2 }), clip({ in: 2.6, out: 4 }), clip({ in: 8, out: 9 }), clip({ media: 'n' })], 'pop')
  expect(r.map(c => c.transition)).toEqual(['none', 'none', 'pop', 'pop'])
})
test('captions follow the cut', () => {
  const p: Project = { id: 'p', name: '', updated: 0, recipe: DEFAULT_RECIPE, media: [media()], clips: [clip({ out: 1 }), clip({ in: 5, out: 6 })],
    words: { m: [{ t0: 0.1, t1: 0.5, text: 'Una' }, { t0: 3, t1: 3.4, text: 'putol' }, { t0: 5.2, t1: 5.6, text: 'huli' }] } }
  const l = captionLines(p)
  expect(l.map(x => x.words[0].text)).toEqual(['Una', 'huli'])
  expect(l[1].t0).toBeCloseTo(1.2)
})
test('lines stay short and break at sentences', () => {
  const l = groupLines(spreadWords('Hello po. Ito ang napakahabang pangungusap na dapat hatiin', 0, 5))
  expect(l[0].map(w => w.text)).toEqual(['Hello', 'po.'])
  expect(l.every(x => x.length <= 4)).toBe(true)
})
test('keywords prefer numbers over small words', () => {
  expect(pickKeywords(spreadWords('kumita ng 5000 pesos', 0, 2)).filter(w => w.key).map(w => w.text)).toEqual(['5000'])
})
test('editing a line keeps timings when the count matches', () => {
  const w = spreadWords('isa dalawa tatlo', 0, 3)
  const r = replaceWords(w, w[0].t0, w[2].t0, 'one two')
  expect(r.map(x => x.text)).toEqual(['one', 'two', 'tatlo'])
  expect(r[1].t0).toBe(w[1].t0)
  expect(replaceWords(w, w[0].t0, w[2].t1, '')).toEqual([])
})
test('scenes fill the voiceover exactly, looping short videos without losing words', () => {
  const c = buildScenes('Isang mahabang linya ito para subukan. Dalawa!', [media({ duration: 2 })], media({ id: 'v', kind: 'audio', duration: 9, speech: [[0, 6], [7, 9]] }))
  expect(totalOf(layout(c))).toBeCloseTo(9)
  expect(c.every(x => x.out <= 2.0001 && x.out > x.in)).toBe(true)
  expect(c.map(x => x.text).filter(Boolean).join(' ')).toBe('Isang mahabang linya ito para subukan. Dalawa!')
  expect(buildScenes('', [media()])).toEqual([])
})
test('caption windows cover all speech within the model limit', () => {
  const w = captionWindows([[0, 10], [12, 20], [25, 90]])
  expect(w[0]).toEqual([0, 20])
  expect(w.at(-1)![1]).toBe(90)
  expect(w.every(([a, b]) => b - a <= 28)).toBe(true)
})
test('words timed inside a pause move to the speech beside them', () => {
  const r = snapToSpeech([{ t0: 1.9, t1: 2.6, text: 'a' }, { t0: 4.5, t1: 4.7, text: 'b' }, { t0: 5.5, t1: 6, text: 'c' }], [[0, 2], [5, 7]])
  expect(r.map(w => [w.t0, w.t1])).toEqual([[1.85, 2], [5, 5.15], [5.5, 6]])
})
test('lookup and ducking', () => {
  const pl = layout([clip({ out: 1 }), clip({ out: 2 }), clip({ out: 1 })])
  expect([0, 0.99, 1, 2.9, 3, 99].map(t => clipAt(pl, t))).toEqual([0, 0, 1, 1, 2, 2])
  expect(duck([[1, 2]], 1.5)).toBeCloseTo(0.3)
  expect(duck([[1, 2]], 5)).toBe(1)
})

test('only free pictures that are big enough are offered', () => {
  const page = (index: number, license: string, width = 4000, mime = 'image/jpeg') => ({ title: `File:Sea ${index}.jpg`, index, imageinfo: [{ url: `https://x/${index}.jpg`, thumburl: `https://x/thumb/330px-${index}.jpg`, width, mime, extmetadata: { LicenseShortName: { value: license } } }] })
  const got = readPages({ a: page(2, 'Public domain', 1000), b: page(1, 'CC0'), c: page(3, 'CC BY-SA 4.0'), d: page(4, 'CC0', 300), e: page(5, 'CC0', 4000, 'image/tiff'), f: { title: 'File:x', index: 6 } })
  expect(got).toEqual([
    { title: 'Sea 1', thumb: 'https://x/thumb/330px-1.jpg', full: 'https://x/thumb/1920px-1.jpg' },
    { title: 'Sea 2', thumb: 'https://x/thumb/330px-2.jpg', full: 'https://x/2.jpg' },
  ])
  expect(readPages(undefined)).toEqual([])
})
test('camera moves go to pictures only, and never travel past the nearest thing', () => {
  const clips = ['a', 'v', 'a', 'a'].map(media => clip({ media }))
  expect(moveCamera(clips, id => id === 'a', 'mixed').map(c => c.move)).toEqual(['push', undefined, 'orbit', 'crane'])
  expect(moveCamera(moveCamera(clips, id => id === 'a', 'orbit'), id => id === 'a', 'none').some(c => c.move)).toBe(false)
  for (const m of MOVES) for (const t of [-1, 0, 0.5, 2, 9]) expect(camera(m, t, 3).z).toBeLessThan(0.6)
})
test('near things grow by a few pixels in the depth map, without wrapping round the edges', () => {
  const d = new Uint8Array(20); d[4] = 9 // 5 wide, 4 high, top right corner
  expect([...widen(d, 5, 4, 1)]).toEqual([0, 0, 0, 9, 9, 0, 0, 0, 9, 9, ...Array(10).fill(0)])
})
test('a montage takes turns between clips, on the beat, inside each one', () => {
  const got = montage([clip({ id: 'a', media: 'a', in: 2, out: 14 }), clip({ id: 'p', media: 'p', out: 3 }), clip({ id: 's', media: 's', out: 0.5 })], 1, id => id === 'p')
  expect(got.map(c => c.media)).toEqual(['a', 'p', 's', 'a', 'a', 'a'])
  expect(got.filter(c => c.media !== 's').every(c => Math.abs(c.out - c.in - 1) < 1e-9)).toBe(true)
  expect(got.every(c => c.muted && c.in >= 0 && (c.media !== 'a' || (c.in >= 2 && c.out <= 14)))).toBe(true)
  expect(montage(got, 1, id => id === 'p').length).toBe(got.length)
  const script = [clip({ text: 'hi' })]
  expect(montage(script, 1, () => false)).toBe(script)
})
test('a mode starts from its own settings and keeps what was changed', () => {
  expect(recipeFor('montage')).toMatchObject({ mode: 'montage', beats: 2, jobs: { caption: false, cut: true } })
  expect(recipeFor('affiliate', { ending: '', title: 'Old', music: 'sarili' })).toMatchObject({ label: '#ad', ending: '', music: 'lakad' })
  expect(recipeFor('affiliate', { title: 'Old' }).title).toBeUndefined()
  expect(recipeFor('auto').beats).toBeUndefined()
})
test('an AI video takes the place of its picture, and never shortens a script scene', () => {
  const a = clip({ id: 'a', media: 'pic', out: 3, move: 'orbit' }), b = clip({ id: 'b', media: 'pic', out: 6, text: 'hi' })
  const got = swapPicture([a, b], 'a', 'pic', 'ai', 5)!
  expect(got[0]).toMatchObject({ id: 'a', media: 'ai', in: 0, out: 5 })
  expect(got[0].move).toBeUndefined()
  expect(got[1]).toBe(b)
  expect(swapPicture([a, b], 'b', 'pic', 'ai', 5)).toBeUndefined()
  expect(swapPicture([a, b], 'b', 'pic', 'ai', 8)![1].out).toBe(6)
  expect(swapPicture([a, b], 'gone', 'pic', 'ai', 5)).toBeUndefined()
})
