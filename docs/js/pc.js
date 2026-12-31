// The wide layout for a PC or laptop: the dashboard in the sidebar, the team's activity beside the office, and a real folder on the disk.
import { AGENTS } from './agents.js';
import { el } from './panel.js';
import { safe } from './files.js';
import { KINDS, STAGES } from './studio.js';
import { loadFolder, saveFolder } from './store.js';

/** The same words as in style.css. A mouse is needed, so phones and tablets keep their own layout. */
export const WIDE = '(orientation:landscape) and (min-width:1000px) and (min-height:500px) and (hover:hover) and (pointer:fine)';
export const wide = matchMedia(WIDE);

/** The ten places of the owner's dashboard. page(): what is open now, such as "board:tasks". */
export function sidebar(host, { start, show, board, provider, page }) {
  const items = [['Start new project', start], ['Active projects', () => show('video', true), 'video'], ['Employee management', () => board('team'), 'board:team'], ['Task manager', () => board('tasks'), 'board:tasks'], ['Production history', () => board('past'), 'board:past'], ['File manager', () => board('files'), 'board:files'], ['Publishing queue', () => show('publish', true), 'publish'], ['Analytics', () => board('stats'), 'board:stats'], ['AI provider settings', provider, 'connect'], ['System logs', () => board('logs'), 'board:logs']];
  const list = items.map(([label, run, id]) => { const b = el('button', { type: 'button', textContent: label, onclick: run }); b.dataset.page = id || ''; return b; });
  const install = el('button', { type: 'button', className: 'install', textContent: 'Install on this PC', hidden: true });
  host.append(el('div', { className: 'pc-nav' }, el('small', { textContent: 'Dashboard' }), ...list, install));
  let ask = null; // Chrome and Edge offer this only when the app can really be installed
  addEventListener('beforeinstallprompt', (e) => { if (!wide.matches) return; e.preventDefault(); ask = e; install.hidden = false; });
  addEventListener('appinstalled', () => { install.hidden = true; });
  install.onclick = async () => { install.hidden = true; await ask?.prompt(); };
  return () => { const now = page(); for (const b of list) if (b.dataset.page && b.dataset.page === now) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); };
}

const DOT = { progress: 'work', review: 'work', approval: 'wait', failed: 'bad' };
/** What every employee is doing, from the real tasks only. */
export function activity(host, { studio, crew, waiting, bar, job, approve, open, local }) {
  if (!wide.matches) { host.replaceChildren(); return; }
  const n = waiting(); const live = job(); const past = studio.tasks.filter((t) => t.ended).sort((a, b) => b.ended - a.ended).slice(0, 5);
  host.replaceChildren(el('h2', { textContent: 'Office activity' }),
    n ? el('button', { type: 'button', className: 'btn', textContent: `${n} waiting for your decision`, onclick: approve }) : el('p', { textContent: 'Nothing is waiting for you.' }),
    ...(live ? [el('h3', { textContent: live.title }), bar(live.id)] : []),
    el('h3', { textContent: 'Employees' }), ...crew().map((id) => {
      const t = studio.tasks.findLast((x) => x.agent === id && ['working', 'approval'].includes(x.status)) || studio.tasks.findLast((x) => x.agent === id && x.job === live?.id && x.status === 'failed'); const stage = t && studio.stage(t);
      const pc = !t && local?.(id); // the team in backend/, when it runs
      return el('button', { type: 'button', className: 'mate-row', onclick: () => open(id) }, el('i', { className: pc ? pc.dot : DOT[stage] || '' }), el('b', { textContent: AGENTS[id].name }), el('small', { textContent: pc ? pc.text : t ? `${STAGES[stage]}: ${KINDS[t.kind].label}` : 'Idle' }));
    }),
    ...(past.length ? [el('h3', { textContent: 'Latest' }), ...past.map((t) => el('p', { className: t.status === 'failed' ? 'bad' : '', textContent: `${AGENTS[t.agent].name}: ${KINDS[t.kind].label}, ${STAGES[studio.stage(t)].toLowerCase()}` }))] : []));
}

/* ---------- A real folder on the PC ---------- */
/** Chrome and Edge only; the page can write inside the folder the user chose and nowhere else. */
export const canFolder = () => wide.matches && 'showDirectoryPicker' in globalThis;
export async function folder({ ask = false } = {}) {
  const old = await loadFolder().catch(() => null);
  if (old) { if (await old.queryPermission({ mode: 'readwrite' }) === 'granted') return old; if (ask && await old.requestPermission({ mode: 'readwrite' }) === 'granted') return old; }
  return ask && !old ? pickFolder() : null;
}
export async function pickFolder() { const h = await showDirectoryPicker({ id: 'ai-office', mode: 'readwrite', startIn: 'documents' }); await saveFolder(h); return h; }
/** <chosen folder>/<video>/<Research, Scripts, …>/<file>. The end of the video's id keeps two videos with one title apart. */
export async function writeAll(root, { title, shelf }, files) {
  const name = `${safe(title)}-${shelf.slice(0, 4)}`; const home = await root.getDirectoryHandle(name, { create: true });
  for (const f of files) {
    const dir = await home.getDirectoryHandle(f.folder, { create: true }); const out = await (await dir.getFileHandle(f.name.replace(/[\\/:*?"<>|]/g, '-'), { create: true })).createWritable();
    try { await out.write(f.blob); await out.close(); } catch (e) { await out.abort().catch(() => {}); throw e; }
  }
  return name;
}
