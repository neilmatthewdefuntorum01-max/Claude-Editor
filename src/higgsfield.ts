import { CapacitorHttp, type HttpOptions } from '@capacitor/core'
import { base64 } from './native'

// Paid AI video through the user's own Higgsfield account. The key stays on this phone; none ships with the app.
const API = 'https://api.higgsfield.ai', MODEL = 'kling-video/v3.0-turbo/image-to-video'
export type Shot = { prompt: string; image_url: string; duration: number; resolution: '720p' | '1080p' }
/** One paid request. Kept until its video is in the project, so closing the app never loses it or pays twice. */
export type Order = { key: string; project: string; clip?: string; media: string; shot: Shot; id?: string }

export const getKey = () => localStorage.getItem('higgsfield-key') ?? ''
export const setKey = (key: string) => (key ? localStorage.setItem('higgsfield-key', key) : localStorage.removeItem('higgsfield-key'))

export const orders = (): Order[] => JSON.parse(localStorage.getItem('higgsfield-orders') ?? '[]')
const store = (list: Order[]) => localStorage.setItem('higgsfield-orders', JSON.stringify(list))
export const forget = (o: Order) => store(orders().filter(x => x.key !== o.key))
const keep = (o: Order) => store([...orders().filter(x => x.key !== o.key), o])

/** `final` means asking again cannot help. */
export class Refused extends Error { constructor(message: string, readonly final = true) { super(message) } }
const REASONS: Record<number, string> = {
  401: 'Higgsfield did not accept this key. Check it and save it again.',
  403: 'Higgsfield refused. Add funds to your Higgsfield balance, or check that the key is still on.',
  404: 'Higgsfield no longer has this video.',
  423: 'This AI model is paused at Higgsfield. Try again later.',
  429: 'Higgsfield is busy with your other videos. Try again in a minute.',
  503: 'This AI model is not ready at Higgsfield. Try again later.',
}
const isHttps = (url: unknown): url is string => typeof url === 'string' && url.startsWith('https://')

// Higgsfield turns web pages away, so on the phone this goes through Android's own network code.
async function send(o: HttpOptions) {
  const r = await CapacitorHttp.request({ connectTimeout: 20e3, readTimeout: 60e3, ...o })
    .catch(() => { throw new Refused("Can't reach Higgsfield. Check your internet.", false) })
  if (r.status >= 200 && r.status < 300) return r.data
  const detail = r.data?.detail
  throw new Refused(REASONS[r.status] ?? (typeof detail === 'string' && r.status < 500 ? `Higgsfield: ${detail}` : `Higgsfield did not answer properly (${r.status}). Try again.`), r.status < 500 && r.status !== 429)
}
const call = (method: string, path: string, data?: unknown, headers = {}) =>
  send({ method, url: `${API}/${path}`, headers: { Authorization: `Key ${getKey()}`, 'Content-Type': 'application/json', ...headers }, data })

export async function upload(jpeg: Blob): Promise<string> {
  const to = await call('POST', 'files/generate-upload-url', { content_type: 'image/jpeg' })
  if (!isHttps(to?.upload_url) || !isHttps(to?.public_url)) throw new Error('Higgsfield did not take the picture. Try again.')
  // The storage address is signed; the key must not go there.
  await send({ method: 'PUT', url: to.upload_url, headers: { 'Content-Type': 'image/jpeg', ...to.upload_headers }, data: await base64(jpeg), dataType: 'file' })
  return to.public_url
}

/** What Higgsfield will charge, in US dollars. Free to ask. */
export async function price(shot: Shot): Promise<number> {
  const usd = Number((await call('POST', `estimate/${MODEL}`, shot))?.usd ?? NaN)
  if (!(usd >= 0)) throw new Error('Higgsfield did not give a price, so nothing was ordered.')
  return usd
}

/** Orders the video if that has not happened yet, then waits for it. Safe to call again after any failure. */
export async function fetchVideo(o: Order, status: (text: string) => void, signal: AbortSignal): Promise<File> {
  const pause = (ms: number) => new Promise<void>(ok => { setTimeout(ok, ms); signal.addEventListener('abort', () => ok(), { once: true }) })
  const drop = (message: string) => { forget(o); return new Refused(message) }
  if (!o.id) {
    keep(o)
    status('Sending')
    for (let tries = 0; !o.id; tries++) {
      try {
        // The same key again returns the same request, so a lost answer is never charged twice.
        o.id = (await call('POST', MODEL, o.shot, { 'Idempotency-Key': o.key }))?.request_id
        if (!o.id) throw new Refused('Higgsfield did not answer properly. Try again.', false)
      } catch (e) {
        if (e instanceof Refused && e.final) throw drop(e.message)
        if (tries > 3) throw e
        await pause(2000 * 2 ** tries)
        signal.throwIfAborted()
      }
    }
    keep(o)
  }
  for (let wait = 2000; ; wait = Math.min(wait * 1.5, 10e3)) {
    signal.throwIfAborted()
    const r = await call('GET', `requests/${encodeURIComponent(o.id)}/status`).catch(e => {
      if (e instanceof Refused && !e.final) return { status: 'offline' }
      throw e.message === REASONS[404] ? drop(e.message) : e
    })
    if (r?.status === 'completed') {
      if (!isHttps(r.video?.url)) throw drop('Higgsfield finished without a video. Check your Higgsfield account.')
      status('Downloading')
      return new File([await load(r.video.url)], 'AI video.mp4', { type: 'video/mp4' })
    }
    if (r?.status === 'nsfw') throw drop('Higgsfield did not allow this picture or text. You were not charged.')
    if (r?.status === 'failed' || r?.status === 'canceled') throw drop('Higgsfield could not make this video. You were not charged.')
    status(r?.status === 'offline' ? 'Waiting for internet' : r?.status === 'in_progress' ? 'Being made' : 'In line')
    await pause(wait)
  }
}

async function load(url: string): Promise<Blob> {
  const direct = await fetch(url).then(r => (r.ok ? r.blob() : undefined)).catch(() => undefined)
  if (direct) return direct
  // shortcut: held in memory as text; move to a native download if clips grow past about 15 seconds.
  return (await fetch(`data:video/mp4;base64,${await send({ method: 'GET', url, responseType: 'blob' })}`)).blob()
}
