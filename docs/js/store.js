// Settings sa localStorage; project (may kasamang mga Blob) sa IndexedDB.
const KEY = 'ai-office-settings';
const DEFAULTS = { format: '2d', ai: 'claude', freeKeys: {}, freeModels: {}, claudeKey: '', model: 'claude-opus-5-5', pexelsKey: '', officeKey: '', crewModels: {}, tube: null, elevenVoice: '', elevenVoices: [], elevenSought: [], newYear: true, affiliate: false, fbPage: '', elevenAuth: null, laters: [], brains: [], linking: '', voiceLang: 'en-US', speak: true, handsFree: true, snaps: true, reviews: 'smart', askMe: true, grafana: false };

export function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
}
export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; }
}

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('ai-office', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally { db.close(); }
}
// Every video stays on the phone under its own key; 'project' says which one is open. Before 1.24 it held the only video itself.
const SHELF = 'video:';
export const loadVideo = (id) => run('readonly', (s) => s.get(SHELF + id));
export const loadProject = async () => { const p = await run('readonly', (s) => s.get('project')); return typeof p === 'string' ? loadVideo(p) : p; };
export const saveProject = (p) => { p.shelf ||= crypto.randomUUID(); p.at = Date.now(); return run('readwrite', (s) => { s.put(p, SHELF + p.shelf); return s.put(p.shelf, 'project'); }); };
/** A video that is not the open one. */
export const saveVideo = (p) => run('readwrite', (s) => s.put(p, SHELF + p.shelf));
export const dropVideo = (id) => run('readwrite', (s) => { s.delete(FINAL + id); return s.delete(SHELF + id); });
// The last export of a video: { blob, name, at }.
const FINAL = 'final:';
export const saveFinal = (id, f) => run('readwrite', (s) => s.put(f, FINAL + id));
export const loadFinal = (id) => run('readonly', (s) => s.get(FINAL + id));
export const listVideos = async () => (await run('readonly', (s) => s.getAll(IDBKeyRange.bound(SHELF, `${SHELF}\uffff`)))).map(({ shelf, title, at }) => ({ shelf, title, at })).sort((a, b) => b.at - a.at);

// The production record: tasks, versions, knowledge.
export const loadRecord = () => run('readonly', (s) => s.get('studio'));
export const saveRecord = (d) => run('readwrite', (s) => s.put(d, 'studio'));

// The user's own GLB for the animation: { name, blob }.
export const loadModelFile = () => run('readonly', (s) => s.get('glb'));
export const saveModelFile = (m) => run('readwrite', (s) => s.put(m, 'glb'));

// PC: the folder the user chose for the files.
export const loadFolder = () => run('readonly', (s) => s.get('folder'));
export const saveFolder = (h) => run('readwrite', (s) => s.put(h, 'folder'));
