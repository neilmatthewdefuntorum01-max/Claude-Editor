// Paghahanap ng larawan at video na may malinaw na lisensya at puwedeng i-edit sa browser (CORS).

import { loggedFetch } from './log.js';

const strip = (html = '') => new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
const https = (u) => (/^https:\/\//.test(u || '') ? u : '');

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Sunud-sunod ang tanong sa Wikimedia (patakaran nila); umuulit nang may pagitan kapag abala o mahina ang signal.
let wikiLine = Promise.resolve();
function getJSON(url, signal, headers) {
  if (!/\.wiki[pm]edia\.org$/.test(new URL(url).hostname)) return request(url, signal, headers);
  const mine = wikiLine.then(() => request(url, signal, headers));
  wikiLine = mine.catch(() => {});
  return mine;
}
async function request(url, signal, headers) {
  const host = new URL(url).hostname;
  let why;
  for (const pause of [0, 1500, 4000]) {
    if (pause) await wait(pause);
    signal?.throwIfAborted();
    const r = await loggedFetch(url, { signal, headers }).catch((e) => { if (signal?.aborted) throw e; });
    if (!r) { why = `Can't reach ${host}; try again later`; continue; }
    if (r.ok) {
      const d = await r.json();
      if (!d.error) return d;
      why = `${host} is busy; try again later`; // 200 pa rin ang MediaWiki kahit may error
      continue;
    }
    why = r.status === 429 ? `${host} is busy; try again later` : `${host}: HTTP ${r.status}`;
    if (r.status !== 429 && r.status < 500) break;
  }
  throw new Error(why);
}

async function openverse(q, signal) {
  const p = new URLSearchParams({ q, page_size: '16', license_type: 'commercial,modification', mature: 'false' });
  const d = await getJSON(`https://api.openverse.org/v1/images/?${p}`, signal);
  return d.results.map((r) => ({
    id: 'ov-' + r.id, kind: 'image', title: r.title || q, author: r.creator || '',
    license: `${r.license === 'cc0' || r.license === 'pdm' ? r.license.toUpperCase() : 'CC ' + r.license.toUpperCase()} ${r.license_version || ''}`.trim(),
    link: https(r.foreign_landing_url), source: 'Openverse',
    thumb: `https://api.openverse.org/v1/images/${r.id}/thumb/`,
    src: `https://api.openverse.org/v1/images/${r.id}/thumb/?full_size=true`,
  }));
}

// Isang item mula sa imageinfo/videoinfo ng MediaWiki; null kung hindi magagamit.
function wikiItem(pg, kind) {
  const video = kind === 'video';
  const i = (pg.videoinfo || pg.imageinfo || [])[0];
  if (!i) return null;
  const m = i.extmetadata || {};
  const license = strip(m.LicenseShortName?.value);
  if (m.NonFree?.value === 'true' || /fair use|non-free/i.test(license)) return null;
  const base = {
    id: 'wm-' + pg.title.replace(/^[^:]+:/, ''), kind, title: pg.title.replace(/^[^:]+:|\.\w+$/g, ''), author: strip(m.Artist?.value).slice(0, 80),
    license: license || 'see link', link: https(i.descriptionurl), source: 'Wikimedia Commons', thumb: https(i.thumburl),
  };
  if (!base.thumb) return null;
  if (!video) return i.width < 500 || !/jpeg|png|webp/.test(i.mime) ? null : { ...base, src: base.thumb, backup: https(i.url) };
  const pick = pickDerivative(i.derivatives || []);
  return pick && https(pick.src) ? { ...base, src: pick.src, duration: i.duration } : null;
}

// Hinahanap ng Commons pati ang laman ng description, kaya sinisigurong nasa title ang kahit isang salita ng hinahanap.
export function onTopic(title, q) {
  const flat = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const keys = flat(q).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  return !keys.length || keys.some((w) => flat(title).includes(w));
}

async function commons(q, kind, signal) {
  const video = kind === 'video';
  const p = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'search', gsrnamespace: '6', gsrlimit: '14',
    gsrsearch: `${q} filetype:${video ? 'video' : 'bitmap'}`,
    ...(video
      ? { prop: 'videoinfo', viprop: 'url|mime|size|extmetadata|derivatives', viurlwidth: '480' }
      : { prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '1280' }),
  });
  const d = await getJSON(`https://commons.wikimedia.org/w/api.php?${p}`, signal);
  const pages = (d.query?.pages || []).sort((a, b) => a.index - b.index);
  return pages.map((pg) => wikiItem(pg, kind)).filter((x) => x && onTopic(x.title, q));
}

/** Mga larawan sa mismong artikulo ng Wikipedia: pinakatugma sa paksa kapag walang Claude. */
export async function articleImages({ lang, title }, signal) {
  const p = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'images', titles: title, gimlimit: '40',
    prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '1280',
  });
  const d = await getJSON(`https://${lang}.wikipedia.org/w/api.php?${p}`, signal);
  const items = (d.query?.pages || []).map((pg) => wikiItem(pg, 'image')).filter((x) => x && !/\b(map|flag|logo|icon|seal|locator|mapa|watawat)\b/i.test(x.title));
  return items.sort((a, b) => onTopic(b.title, title) - onTopic(a.title, title));
}

// Pinakamalapit sa 480-720p na kayang i-play ng phone, para hindi maubos ang data.
export function pickDerivative(list, canPlay = (t) => document.createElement('video').canPlayType(t)) {
  return list
    .filter((d) => d.type?.startsWith('video/') && canPlay(d.type.replace(/&quot;/g, '"')))
    .map((d) => ({ ...d, px: Math.min(d.width || 0, d.height || 0) }))
    .filter((d) => d.px >= 240 && d.px <= 1080)
    .sort((a, b) => Math.abs(a.px - 540) - Math.abs(b.px - 540))[0];
}

async function pexels(q, kind, key, signal, portrait) {
  const p = new URLSearchParams({ query: q, per_page: '14', orientation: portrait ? 'portrait' : 'landscape' });
  const d = await getJSON(`https://api.pexels.com/${kind === 'video' ? 'videos' : 'v1'}/search?${p}`, signal, { Authorization: key });
  if (kind === 'image') return d.photos.map((r) => ({
    id: 'px-' + r.id, kind, title: r.alt || q, author: r.photographer, license: 'Pexels License', link: https(r.url), source: 'Pexels', thumb: r.src.medium, src: r.src.large2x,
  }));
  return d.videos.map((r) => {
    const f = r.video_files.filter((v) => v.file_type === 'video/mp4' && v.width)
      .sort((a, b) => Math.abs(Math.min(a.width, a.height) - 720) - Math.abs(Math.min(b.width, b.height) - 720))[0];
    return f && { id: 'pv-' + r.id, kind, title: q, author: r.user.name, license: 'Pexels License', link: https(r.url), source: 'Pexels', thumb: r.image, src: https(f.link), duration: r.duration };
  }).filter(Boolean);
}

const interleave = (lists) => {
  const out = [];
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
};

/** @returns {{items: object[], errors: string[]}} */
export async function searchMedia(q, { kind = 'all', pexelsKey = '', portrait = true, signal } = {}) {
  const jobs = [];
  if (pexelsKey) {
    if (kind !== 'image') jobs.push(pexels(q, 'video', pexelsKey, signal, portrait));
    if (kind !== 'video') jobs.push(pexels(q, 'image', pexelsKey, signal, portrait));
  }
  if (kind !== 'image') jobs.push(commons(q, 'video', signal));
  if (kind !== 'video') jobs.push(openverse(q, signal), commons(q, 'image', signal));
  const res = await Promise.allSettled(jobs);
  if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
  return {
    items: interleave(res.filter((r) => r.status === 'fulfilled').map((r) => r.value)),
    errors: res.filter((r) => r.status === 'rejected').map((r) => r.reason.message),
  };
}

const MAX_BYTES = 60e6;
// Ginagawang Blob ang file para mai-export ang canvas at magamit kahit offline.
export async function download(item, signal) {
  let r = await loggedFetch(item.src, { signal }).catch((e) => { if (signal?.aborted || !item.backup) throw e; });
  if (!r?.ok && item.backup) r = await loggedFetch(item.backup, { signal });
  if (!r.ok) throw new Error(`Download failed (HTTP ${r.status})`);
  if (Number(r.headers.get('content-length')) > MAX_BYTES) { r.body?.cancel(); throw new Error('The file is too large'); }
  const blob = await r.blob();
  if (blob.size > MAX_BYTES) throw new Error('The file is too large');
  return { ...item, blob };
}

// Walang libreng API ang mga ito para sa ibang app, kaya bubuksan ang mismong site.
export const PLATFORMS = [
  ['Pinterest', (q) => `https://www.pinterest.com/search/pins/?q=${q}`],
  ['TikTok', (q) => `https://www.tiktok.com/search?q=${q}`],
  ['YouTube', (q) => `https://www.youtube.com/results?search_query=${q}`],
  ['Instagram', (q) => `https://www.instagram.com/explore/search/keyword/?q=${q}`],
  ['Facebook', (q) => `https://www.facebook.com/search/videos/?q=${q}`],
  ['Google Images', (q) => `https://www.google.com/search?tbm=isch&q=${q}`],
];

/** English Wikipedia first. A Filipino topic ("Bulkang Mayon") goes through the Tagalog article to its English one. */
export async function wikiFacts(topic, signal) {
  const look = async (lang, find) => {
    const p = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', origin: '*', ...find,
      prop: 'extracts|langlinks|info', inprop: 'url', explaintext: '1', exlimit: '1', lllang: 'en',
    });
    const d = await getJSON(`https://${lang}.wikipedia.org/w/api.php?${p}`, signal);
    const pg = d.query?.pages?.[0];
    return pg && !pg.missing && { title: pg.title, english: lang === 'en' ? pg.title : pg.langlinks?.[0]?.title, text: (pg.extract || '').slice(0, 6000), url: https(pg.fullurl), lang };
  };
  const search = { generator: 'search', gsrsearch: topic, gsrlimit: '1' };
  let why;
  const attempt = (...a) => look(...a).catch((e) => { if (signal?.aborted) throw e; why = e; });
  const good = (w) => w && w.text.length > 200;
  const en = await attempt('en', search);
  if (good(en) && onTopic(en.title, topic)) return en;
  const tl = await attempt('tl', search);
  if (tl?.english && onTopic(tl.title, topic)) { const same = await attempt('en', { titles: tl.english, redirects: '1' }); if (good(same)) return same; }
  if (good(en)) return en;
  if (good(tl)) return tl;
  throw why || new Error(`Wikipedia has nothing about “${topic}”.`);
}
