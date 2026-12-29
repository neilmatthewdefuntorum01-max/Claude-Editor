// Tulay papunta sa mabibigat na studio (Blender at Lemo-Opuscar) na tumatakbo sa Claude Code, hindi sa phone.
import { STYLES } from './styles.js';

export function projectJSON(p) {
  return {
    title: p.title, ratio: p.ratio,
    scenes: p.scenes.map(({ narration, caption, seconds, trim, media: m }) => ({
      narration, caption, seconds, trim: trim || 0,
      // Walang public URL ang mga file na galing sa phone.
      media: m?.src ? { kind: m.kind, url: m.src, credit: `${m.title} / ${m.author || 'hindi nakasaad'} / ${m.license} / ${m.link}` } : null,
    })),
  };
}

const beats = (p) => p.scenes.map((s, i) => `${i + 1}. (${s.seconds}s) ${s.narration} [caption: ${s.caption}]`).join('\n');

export function opuscarPrompt(p) {
  const name = STYLES.find(([id]) => id === p.style)?.[1] || p.style;
  const size = { '9:16': '1080x1920', '1:1': '1080x1080', '16:9': '1920x1080' }[p.ratio];
  return `/lemo-opuscar:lemo-opuscar Gumawa ng pelikula sa ${name} style (folder: ${p.style}) na may pamagat na “${p.title}”. ${size}, mga ${Math.round(p.scenes.reduce((n, s) => n + s.seconds, 0))} segundo, Taglish na narrator, may captions.

Script:
${beats(p)}

Sources ng facts:
${p.sources.map((s) => `- ${s.title}: ${s.url}`).join('\n') || '- wala; i-verify muna ang facts'}`;
}

export function blenderPrompt(p) {
  return `/blender-setup:blender-setup I-render ang project na ito sa 3D. I-save ang JSON sa ibaba bilang project.json, tapos patakbuhin sa repo:

/opt/blender-env/bin/python tools/blender/render.py project.json --out out --still 2

Ipakita muna sa akin ang still. Kapag OK, alisin ang --still para sa buong video.

\`\`\`json
${JSON.stringify(projectJSON(p), null, 1)}
\`\`\``;
}
