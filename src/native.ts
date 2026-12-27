import { Capacitor, registerPlugin } from '@capacitor/core'
import { removeFile } from './store'

type Gallery = {
  begin(o: { name: string }): Promise<{ id: string }>
  append(o: { id: string; data: string }): Promise<void>
  finish(o: { id: string }): Promise<{ uri: string }>
  cancel(o: { id: string }): Promise<void>
  share(o: { uri: string }): Promise<void>
  keepAwake(o: { on: boolean }): Promise<void>
}
const gallery = registerPlugin<Gallery>('Gallery')
export const isApp = Capacitor.isNativePlatform()
export const keepAwake = (on: boolean) => { if (isApp) void gallery.keepAwake({ on }) }

export const base64 = (b: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader()
    r.onload = () => ok((r.result as string).split(',')[1])
    r.onerror = () => no(r.error)
    r.readAsDataURL(b)
  })

/** Puts the video in the phone's gallery (Movies/Siyam), or downloads it in a browser, then drops the app's own copy. */
export async function saveVideo(file: File, title: string): Promise<{ share?: () => Promise<void> }> {
  const name = `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Siyam'}.mp4`
  if (!isApp) {
    const url = URL.createObjectURL(file)
    Object.assign(document.createElement('a'), { href: url, download: name }).click()
    // The browser reads the file while it downloads, so it cannot go yet.
    setTimeout(() => { URL.revokeObjectURL(url); void removeFile('exports', file.name) }, 60e3)
    return {}
  }
  const { id } = await gallery.begin({ name })
  try {
    // A multiple of three keeps every base64 piece free of padding.
    const step = 3 << 20
    for (let i = 0; i < file.size; i += step) await gallery.append({ id, data: await base64(file.slice(i, i + step)) })
    const { uri } = await gallery.finish({ id })
    await removeFile('exports', file.name)
    return { share: () => gallery.share({ uri }) }
  } catch (e) {
    await gallery.cancel({ id }).catch(() => {})
    throw e
  }
}
