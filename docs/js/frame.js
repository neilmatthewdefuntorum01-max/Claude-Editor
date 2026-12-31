// The best frame of the user's own video for the thumbnail: sharp, bright enough, and not washed out.
/** Higher is better. Edges between neighbouring pixels show sharpness; very dark or very white frames lose points. */
export function frameScore(px, w) {
  const n = px.length / 4; const gray = (i) => px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11; let sum = 0; let edge = 0;
  for (let i = 0; i < n; i++) { const g = gray(i); sum += g; if ((i + 1) % w) edge += Math.abs(g - gray(i + 1)); if (i + w < n) edge += Math.abs(g - gray(i + w)); }
  const light = sum / n / 255; return (edge / n) * Math.max(0.02, 1 - Math.abs(light - 0.55) / 0.55);
}

/** Looks at eight moments and returns { at, blob } of the best one, or null when this phone can't read the frames. */
export async function bestFrame(file, seconds) {
  const v = document.createElement('video'); const url = URL.createObjectURL(file); const c = document.createElement('canvas'); const g = c.getContext('2d', { willReadFrequently: true });
  const wait = (type) => new Promise((ok, no) => { const late = setTimeout(() => no(new Error('late')), 5000); v.addEventListener(type, () => { clearTimeout(late); ok(); }, { once: true }); });
  const grab = async (at, w) => { const there = wait('seeked'); v.currentTime = at; await there; c.width = w; c.height = Math.max(1, Math.round((w * v.videoHeight) / v.videoWidth)); g.drawImage(v, 0, 0, c.width, c.height); };
  try {
    v.muted = true; v.playsInline = true; v.preload = 'auto'; const ready = wait('loadeddata'); v.src = url; await ready; let best = null;
    for (let i = 0; i < 8; i++) { const at = (seconds * (i + 0.5)) / 8; await grab(at, 160); const score = frameScore(g.getImageData(0, 0, c.width, c.height).data, c.width); if (!best || score > best.score) best = { at, score }; }
    await grab(best.at, Math.min(1280, v.videoWidth)); const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9)); return blob && { at: best.at, blob };
  } catch { return null; } finally { v.src = ''; URL.revokeObjectURL(url); }
}
