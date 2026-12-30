// Tulay papunta sa mabibigat na studio (Blender at Lemo-Opuscar) na tumatakbo sa Claude Code, hindi sa phone.
import { shotText } from './director.js';
import { isMine, MODELS } from './models.js';
import { STYLES } from './styles.js';

export function projectJSON(p) {
  return {
    title: p.title, format: p.format || 'footage', ratio: p.ratio,
    scenes: p.scenes.map(({ narration, caption, seconds, trim, shot, media: m }) => ({
      narration, caption, seconds, trim: trim || 0,
      // Nasa phone lang ang sariling GLB ng user, kaya hindi ito kasama sa studio.
      ...(p.format === '2d' && { shot: { ...shot, vehicle: isMine(shot.vehicle) ? 'none' : shot.vehicle } }),
      // Walang public URL ang mga file na galing sa phone.
      media: m?.src ? { kind: m.kind, url: m.src, credit: `${m.title} / ${m.author || 'not stated'} / ${m.license} / ${m.link}` } : null,
    })),
  };
}

const beats = (p) => p.scenes.map((s, i) => `${i + 1}. (${s.seconds}s) ${s.narration} [caption: ${s.caption}]${p.format === '2d' ? `\n   Storyboard: ${shotText(s.shot)}` : ''}`).join('\n');
const own = (p) => [...new Set(p.scenes.map((s) => s.shot?.vehicle))].filter((id) => p.format === '2d' && MODELS[id]?.blob).map((id) => `${MODELS[id].name}.glb`);
const ownNote = (p) => (own(p).length ? `\n\nI will attach my own 3D model: ${own(p).join(', ')}. Use it where the storyboard names it.` : '');
const sources = (p) => p.sources.map((s) => `- ${s.title}: ${s.url}`).join('\n') || '- none; verify the facts first';
const seconds = (p) => Math.round(p.scenes.reduce((n, s) => n + s.seconds, 0));

export function opuscarPrompt(p) {
  const name = STYLES.find(([id]) => id === p.style)?.[1] || p.style;
  const size = { '9:16': '1080x1920', '1:1': '1080x1080', '16:9': '1920x1080' }[p.ratio];
  return `/lemo-opuscar:lemo-opuscar Make a film in the ${name} style (folder: ${p.style}) titled “${p.title}”. ${size}, about ${seconds(p)} seconds, English narrator, with captions.${p.format === '2d' ? ' 2D character animation: follow the storyboard.' : ''}

Script:
${beats(p)}

Fact sources:
${sources(p)}${ownNote(p)}`;
}

export function blenderPrompt(p) {
  return `/blender-setup:blender-setup ${p.format === '2d' ? 'Render this 2D animation with Blender lighting (needs Node and Playwright too).' : 'Render this project in 3D.'} Save the JSON below as project.json, then run in the repo:

/opt/blender-env/bin/python tools/blender/render.py project.json --out out --still 2

Show me the still first. If it looks good, drop --still for the full video.

\`\`\`json
${JSON.stringify(projectJSON(p), null, 1)}
\`\`\``;
}

export function shortsPrompt(p) {
  return `/pinoy-animated-shorts:pinoy-animated-shorts Make this animated short with Three.js and Remotion: 2D characters in a 3D world. Title: “${p.title}”. ${p.ratio}, about ${seconds(p)} seconds, English narrator, word captions.

The script and storyboard are already approved:
${beats(p)}

Fact sources:
${sources(p)}${ownNote(p)}`;
}
