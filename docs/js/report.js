// Fluppy's report. Every number is counted from the video and the work record on this device. Views and likes are not connected, so they are never shown.
import { checkFacts, CRITERIA } from './quality.js';

const mean = (l) => (l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null);
const long = (ms) => (ms < 60000 ? `${Math.round(ms / 1000)} seconds` : `${Math.round(ms / 60000)} minutes`);
const scores = (studio, job) => studio.tasks.filter((t) => t.job === job && t.kind !== 'report' && Number.isFinite(t.score)).map((t) => t.score);

export function analyse(project, studio, kinds) {
  const { scenes } = project; const job = project.id; const mine = studio.tasks.filter((t) => t.job === job && t.kind !== 'report');
  const seconds = Math.round(scenes.reduce((n, s) => n + s.seconds, 0)); const words = scenes.reduce((n, s) => n + s.narration.split(/\s+/).filter(Boolean).length, 0);
  const pace = seconds ? Math.round((words / seconds) * 60) : 0; const first = scenes[0]?.narration || ''; const hook = /[?!]|\d/.test(first) || first.split(/\s+/).length <= 10;
  const marks = checkFacts(scenes, project.facts, project.title); const backed = marks.filter((m) => m.status === 'ok').length;
  const quality = mean(scores(studio, job)); const others = [...new Set(studio.tasks.filter((t) => t.job && t.job !== job).map((t) => t.job))].map((j) => mean(scores(studio, j))).filter((n) => n !== null); const before = mean(others);
  const weak = mine.flatMap((t) => { const q = studio.version(t.output)?.quality; return (q?.issues || []).map((i) => ({ kind: t.kind, score: q.scores[i.criterion], text: i.text, about: CRITERIA[i.criterion] })); }).sort((a, b) => a.score - b.score)[0];
  const voices = scenes.filter((s) => s.voice).length; const spoken = scenes.filter((s) => s.narration.trim()).length;
  const tips = [
    !hook && 'Start with a question, a number or a shorter first line. The first line is what makes people stay.',
    !project.story && seconds > 65 && `The video is ${seconds} seconds. Cut a scene to get closer to 60.`, seconds < 30 && !project.story && `The video is ${seconds} seconds. One more fact would give it more to say.`,
    pace > 190 && `The narration runs at ${pace} words a minute. Shorten the longest line, or give it more seconds.`,
    project.facts?.text && backed < scenes.length && `${scenes.length - backed} scene${scenes.length - backed === 1 ? ' is' : 's are'} not confirmed by the research. Ask Cooper to correct ${scenes.length - backed === 1 ? 'it' : 'them'}.`,
    spoken > voices && `${spoken - voices} scene${spoken - voices === 1 ? ' has' : 's have'} no recorded voice, so the exported file has no narration there. Ask Bitong for the ElevenLabs voices, or record your own.`,
    weak && `Weakest point: ${kinds[weak.kind].label.toLowerCase()}, ${weak.about.toLowerCase()} ${weak.score}/100. ${weak.text}.`,
  ].filter(Boolean);
  return {
    at: Date.now(), seconds, scenes: scenes.length, pace, hook, backed, researched: Boolean(project.facts?.text) && !project.facts.skip, quality, before, videos: others.length,
    work: mine.reduce((n, t) => n + t.ms, 0), revisions: mine.reduce((n, t) => n + t.revisions, 0), voices, tips: tips.slice(0, 4),
  };
}
/** The report as rows: [label, value]. Posts come from the project, because they happen later. */
export const reportRows = (r, posts = []) => [
  ['Length', `${r.seconds} seconds, ${r.scenes} scenes`], ['Pace', `${r.pace} words a minute`], ['Opening line', r.hook ? 'Strong' : 'Could be stronger'],
  ['Backed by research', r.researched ? `${r.backed} of ${r.scenes} scenes` : 'No research to compare with'],
  ['Average quality', r.quality === null ? 'Not checked' : `${r.quality}/100${r.before === null ? '' : ` (your other ${r.videos === 1 ? 'video' : `${r.videos} videos`}: ${r.before})`}`],
  ['Team work time', long(r.work)], ['Revisions', r.revisions], ['Posted', posts.length ? posts.map((p) => p.to).join(', ') : 'Not yet, from this app'],
];
export const reportText = (r, posts) => `${reportRows(r, posts).map(([k, v]) => `${k}: ${v}`).join('\n')}${r.tips.length ? `\n\nNext time:\n${r.tips.map((t) => `- ${t}`).join('\n')}` : ''}`;
