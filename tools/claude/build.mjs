// Ginagawa ang claude.ai edition mula sa docs/: node tools/claude/build.mjs
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
const root = new URL('../../', import.meta.url).pathname;
const out = `${root}out/claude`;
await rm(out, { recursive: true, force: true });
await cp(`${root}docs`, out, { recursive: true });
for (const f of ['sw.js', 'manifest.webmanifest', 'ear', 'vendor/anthropic.js', 'vendor/hear.js', 'vendor/hear.wasm', 'signin.html', 'js/back.js']) await rm(`${out}/${f}`, { recursive: true });
let html = await readFile(`${out}/index.html`, 'utf8');
const swap = (a, b) => { const n = html.replace(a, b); if (n === html) throw new Error(`hindi nakita: ${a}`); html = n; };
swap('<html lang="en">', '<html lang="en" data-home="claude">');
swap('</title>', '</title>\n<meta name="claude:search" content="AI Office: ten cartoon AI agents in an animated office who research, write, storyboard and edit short 2D animated videos from a topic you say or type. A video maker and storyboard editor with 3D vehicles, captions, export and a publishing pack.">');
swap(/<meta http-equiv="Content-Security-Policy".*\n/, ''); // may sariling patakaran ang claude.ai
swap(/<link rel="manifest".*\n/, '');
await writeFile(`${out}/index.html`, html);
console.log(out);
