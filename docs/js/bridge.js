// Tulay papunta sa mabibigat na studio (Blender at Lemo-Opuscar) na tumatakbo sa Claude Code, hindi sa phone.
import { shotText } from './director.js';
import { OWN, STYLES } from './styles.js';

export function projectJSON(p) {
  return {
    title: p.title, format: p.format || 'footage', ratio: p.ratio,
    scenes: p.scenes.map(({ narration, caption, seconds, trim, shot, media: m }) => ({
      narration, caption, seconds, trim: trim || 0,
      ...(p.format === '2d' && { shot }),
      // Walang public URL ang mga file na galing sa phone.
      media: m?.src ? { kind: m.kind, url: m.src, credit: `${m.title} / ${m.author || 'not stated'} / ${m.license} / ${m.link}` } : null,
    })),
  };
}

const beats = (p) => p.scenes.map((s, i) => `${i + 1}. (${s.seconds}s) ${s.narration} [caption: ${s.caption}]${p.format === '2d' ? `\n   Storyboard: ${shotText(s.shot)}` : ''}`).join('\n');
const sources = (p) => p.sources.map((s) => `- ${s.title}: ${s.url}`).join('\n') || '- none; verify the facts first';
const seconds = (p) => Math.round(p.scenes.reduce((n, s) => n + s.seconds, 0));

export function opuscarPrompt(p) {
  if (OWN.some(([id]) => id === p.style)) p = { ...p, style: 'midcentury-toon' }; // wala sa Opuscar ang sariling istilo ng app
  const name = STYLES.find(([id]) => id === p.style)?.[1] || p.style;
  const size = { '9:16': '1080x1920', '1:1': '1080x1080', '16:9': '1920x1080' }[p.ratio];
  return `/lemo-opuscar:lemo-opuscar Make a film in the ${name} style (folder: ${p.style}) titled “${p.title}”. ${size}, about ${seconds(p)} seconds, English narrator, with captions.${p.format === '2d' ? ' 2D character animation: follow the storyboard.' : ''}

Script:
${beats(p)}

Fact sources:
${sources(p)}`;
}

export function blenderPrompt(p) {
  return `/blender-setup:blender-setup ${p.format === '2d' ? 'Render this 2D animation with Blender lighting (needs Node and Playwright too).' : 'Render this project in 3D.'} Save the JSON below as project.json, then run in the repo:

/opt/blender-env/bin/python tools/blender/render.py project.json --out out --still 2

Show me the still first. If it looks good, drop --still for the full video.

If the Blender MCP (github.com/ahujasid/mcp-for-blender) is connected, open the .blend from the out folder in Blender first, look at it with get_scene_info, and use execute_blender_code to improve the light, camera and materials before the full render. Don't change the story, the words or the timing.

\`\`\`json
${JSON.stringify(projectJSON(p), null, 1)}
\`\`\``;
}

export function shortsPrompt(p) {
  const skill = p.style === 'cartoon-3d-short' ? 'cartoon-3d-short' : 'pinoy-animated-shorts';
  return `/${skill}:${skill} Make this animated short with Three.js and Remotion: 2D characters in a 3D world. Title: “${p.title}”. ${p.ratio}, about ${seconds(p)} seconds, English narrator, word captions.

The script and storyboard are already approved:
${beats(p)}

Fact sources:
${sources(p)}`;
}
