// Inihahanda ang 2D animation para sa render.py: node cast.mjs project.json folder fps [scene]
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { build } from 'esbuild';
import { cleanShot, direct } from '../../docs/js/director.js';
import { MODELS } from '../../docs/js/models.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const [file, folder, fps, only] = process.argv.slice(2);
const root = new URL('../../', import.meta.url);
const project = JSON.parse(await readFile(file, 'utf8'));
const [w, h] = project.ratio.split(':').map(Number);
const plan = direct(project.title, project.scenes);
await mkdir(folder, { recursive: true });
const { outputFiles } = await build({ entryPoints: [new URL('toon/export.jsx', root).pathname], alias: { react: new URL('toon/react.js', root).pathname }, loader: { '.jpg': 'dataurl' }, bundle: true, format: 'esm', write: false });
const server = createServer((q, r) => { const js = q.url === '/toon.js'; r.setHeader('content-type', js ? 'text/javascript' : 'text/html'); r.end(js ? outputFiles[0].contents : '<body>'); }).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  for (const [i, s] of project.scenes.entries()) {
    if (only && Number(only) !== i + 1) continue;
    const shot = cleanShot(s.shot, plan[i]);
    const m = MODELS[shot.vehicle];
    if (m?.file) await page.evaluate(async ([id, data, { size }]) => (await import('/toon.js')).loadModel(id, await (await fetch(`data:;base64,${data}`)).arrayBuffer(), { size }), [shot.vehicle, (await readFile(new URL(`docs/models/${m.file}.glb`, root))).toString('base64'), { size: m.size }]);
    const { glb, cast, ...rest } = await page.evaluate(async (a) => (await import('/toon.js')).pack(...a), [shot, s.seconds, Number(fps), w / h]);
    await writeFile(`${folder}/${i}.glb`, Buffer.from(glb, 'base64'));
    for (const [n, c] of cast.entries()) await writeFile(`${folder}/${i}-${n}.png`, Buffer.from(c.png, 'base64'));
    await writeFile(`${folder}/${i}.json`, JSON.stringify({ ...rest, cast: cast.map((c) => c.at) }));
  }
} finally { await browser.close(); server.close(); }
