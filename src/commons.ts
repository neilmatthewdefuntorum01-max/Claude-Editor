// Pictures from Wikimedia Commons. Only CC0 and public domain ones, so no credit is owed.
export type Found = { title: string; thumb: string; full: string }
type Page = { title: string; index: number; imageinfo?: { url: string; thumburl?: string; width: number; mime: string; extmetadata?: { LicenseShortName?: { value: string } } }[] }

export function readPages(pages: Record<string, Page> | undefined): Found[] {
  return Object.values(pages ?? {}).sort((a, b) => a.index - b.index).flatMap(p => {
    const i = p.imageinfo?.[0]
    if (!i?.thumburl || !/^image\/(jpeg|png|webp)$/.test(i.mime) || i.width < 800) return []
    if (!/^(cc0|public domain|pd\b)/i.test(i.extmetadata?.LicenseShortName?.value ?? '')) return []
    return [{
      title: p.title.replace(/^File:|\.\w+$/g, ''),
      thumb: i.thumburl,
      full: i.width > 1920 ? i.thumburl.replace(/\d+px-(?=[^/]*$)/, '1920px-') : i.url,
    }]
  })
}

const get = async (url: string) => {
  const r = await fetch(url).catch(() => { throw new Error("Can't reach Wikimedia Commons. Check your internet.") })
  if (!r.ok) throw new Error(r.status === 429 ? 'Too many searches. Wait a minute and try again.' : 'Wikimedia Commons did not answer. Try again.')
  return r
}

export async function searchPictures(words: string): Promise<Found[]> {
  const q = new URLSearchParams({
    action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: '6', gsrlimit: '40',
    gsrsearch: `${words} filetype:bitmap haswbstatement:P275=Q6938433|P6216=Q19652`,
    prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '330', iiextmetadatafilter: 'LicenseShortName',
  })
  return readPages((await (await get(`https://commons.wikimedia.org/w/api.php?${q}`)).json()).query?.pages)
}

export async function download(f: Found) {
  const b = await (await get(f.full)).blob()
  return new File([b], `${f.title.slice(0, 80)}.jpg`, { type: b.type })
}
