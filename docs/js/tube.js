// What Fluppy can say about the user's own YouTube numbers. Only counts YouTube really returned.
const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
/** videos: [{ title, views, likes, comments, kept }]; kept is the average part watched in percent, or null when YouTube didn't share it. */
export function tubeTips(videos) {
  if (!videos.length) return ['No videos were found on this YouTube channel yet.'];
  const best = [...videos].sort((a, b) => b.views - a.views)[0]; const usual = mean(videos.map((v) => v.views)); const tips = [];
  if (videos.length > 2 && best.views > usual * 1.5) tips.push(`“${best.title}” has ${best.views} views, well above your average of ${Math.round(usual)}. Make another one on a topic like it.`);
  const kept = videos.filter((v) => Number.isFinite(v.kept));
  if (kept.length) { const avg = Math.round(mean(kept.map((v) => v.kept))); const low = [...kept].sort((a, b) => a.kept - b.kept)[0]; tips.push(avg < 50 ? `People watch ${avg}% of a video on average. Start faster and cut slow scenes.` : `People watch ${avg}% of a video on average.`); if (kept.length > 2 && low.kept < avg * 0.7) tips.push(`“${low.title}” loses people the most: ${Math.round(low.kept)}% watched. Compare its first line with your best video.`); }
  const quiet = videos.filter((v) => v.views >= 100 && v.comments === 0); if (quiet.length > 1) tips.push(`${quiet.length} videos with views have no comments. End with a question.`);
  return tips.length ? tips : ['There is not enough difference between the videos to say more yet.'];
}
