// The files of one video, in folders, made from what is saved on this phone. The agents only ever reach their own video's record, never the phone's other files.
import { subtitles } from './cuts.js';
import { factText } from './quality.js';
import { reportText } from './report.js';

export const FOLDERS = ['Research', 'Scripts', 'Voiceovers', 'Images', 'Thumbnails', 'Video project', 'Final exports', 'Publishing queue'];
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' };
const ext = (b) => EXT[b.type.split(';')[0]] || 'bin';
const two = (n) => String(n).padStart(2, '0');
export const safe = (name) => String(name).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50) || 'video';

/** [{ folder, name, blob }]. cover: a picture already drawn; final: the last export { blob, name, at }. Only what really exists is listed. */
export function filesOf(p, { cover, final } = {}) {
  const out = []; const add = (folder, name, what, type = 'text/plain') => what && out.push({ folder, name, blob: what instanceof Blob ? what : new Blob([what], { type }) });
  const f = p.facts;
  if (f?.text) add('Research', 'facts.txt', `${p.title}\n\n${factText(f)}${f.dropped?.length ? `\n\nLeft out, no source found:\n${f.dropped.map((c) => c.text).join('\n')}` : ''}\n\nSources:\n${(p.sources || []).map((s) => `${s.title}: ${s.url}`).join('\n')}`);
  if (p.scenes.some((s) => s.narration?.trim())) add('Scripts', 'script.txt', `${p.title}\n\n${p.scenes.map((s, i) => `${i + 1}. ${s.narration}${s.caption ? `\n   [On screen: ${s.caption}]` : ''}`).join('\n\n')}`);
  add('Scripts', 'subtitles.srt', subtitles(p));
  p.scenes.forEach((s, i) => { if (s.voice) add('Voiceovers', `scene-${two(i + 1)}.${ext(s.voice)}`, s.voice); if (s.media?.blob) add('Images', `scene-${two(i + 1)}.${ext(s.media.blob)}`, s.media.blob); });
  add('Thumbnails', 'thumbnail.jpg', cover);
  add('Video project', 'project.json', JSON.stringify({ ...p, facts: undefined, report: undefined }, (k, v) => (v instanceof Blob ? undefined : v), 2), 'application/json');
  if (p.report) add('Video project', 'report.txt', reportText(p.report, p.posts));
  if (final) add('Final exports', final.name, final.blob);
  if (p.pack) add('Publishing queue', 'post.txt', `Titles:\n${p.pack.titles.join('\n')}\n\nDescription:\n${p.pack.description}\n\n${p.pack.hashtags.join(' ')}${p.pack.at ? `\n\nPlanned for: ${p.pack.at}` : ''}${p.posts?.length ? `\n\nPosted: ${p.posts.map((x) => x.to).join(', ')}` : ''}`);
  return out;
}

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** A plain ZIP. Pictures and videos are already small, so nothing is squeezed again. shortcut: no ZIP64, so it must stay under 4 GB. */
export async function zip(files) {
  const body = []; const list = []; let at = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(`${f.folder}/${f.name}`); const data = new Uint8Array(await f.blob.arrayBuffer()); const sum = crc(data);
    const head = (extra, sign) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let o = 0; const w = (n, size) => { size === 4 ? v.setUint32(o, n, true) : v.setUint16(o, n, true); o += size; }; w(sign, 4); if (extra) w(20, 2); w(20, 2); w(0x800, 2); w(0, 2); w(0, 2); w(0x21, 2); w(sum, 4); w(data.length, 4); w(data.length, 4); w(name.length, 2); w(0, 2); if (extra) { w(0, 2); w(0, 2); w(0, 2); w(0, 4); w(at, 4); } return v.buffer; };
    body.push(head(false, 0x04034b50), name, f.blob); list.push(head(true, 0x02014b50), name); at += 30 + name.length + data.length;
  }
  const size = list.reduce((n, x) => n + x.byteLength, 0); const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...body, ...list, end.buffer], { type: 'application/zip' });
}
