// Tulay papunta sa mabibigat na studio (Blender at Lemo-Opuscar) na tumatakbo sa Claude Code, hindi sa phone.
import { STYLES } from './styles.js';

export function projectJSON(p) {
  return {
    title: p.title, ratio: p.ratio,
    scenes: p.scenes.map(({ narration, caption, seconds, trim, media: m }) => ({
      narration, caption, seconds, trim: trim || 0,
      // Walang public URL ang mga file na galing sa phone.
      media: m?.src ? { kind: m.kind, url: m.src, credit: `${m.title} / ${m.author || 'not stated'} / ${m.license} / ${m.link}` } : null,
    })),
  };
}

const beats = (p) => p.scenes.map((s, i) => `${i + 1}. (${s.seconds}s) ${s.narration} [caption: ${s.caption}]`).join('\n');

export function opuscarPrompt(p) {
  const name = STYLES.find(([id]) => id === p.style)?.[1] || p.style;
  const size = { '9:16': '1080x1920', '1:1': '1080x1080', '16:9': '1920x1080' }[p.ratio];
  return `/lemo-opuscar:lemo-opuscar Make a film in the ${name} style (folder: ${p.style}) titled “${p.title}”. ${size}, about ${Math.round(p.scenes.reduce((n, s) => n + s.seconds, 0))} seconds, English narrator, with captions.

Script:
${beats(p)}

Fact sources:
${p.sources.map((s) => `- ${s.title}: ${s.url}`).join('\n') || '- none; verify the facts first'}`;
}

export function blenderPrompt(p) {
  return `/blender-setup:blender-setup Render this project in 3D. Save the JSON below as project.json, then run in the repo:

/opt/blender-env/bin/python tools/blender/render.py project.json --out out --still 2

Show me the still first. If it looks good, drop --still for the full video.

\`\`\`json
${JSON.stringify(projectJSON(p), null, 1)}
\`\`\``;
}
