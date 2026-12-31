// Settings sa localStorage; project (may kasamang mga Blob) sa IndexedDB.
const KEY = 'ai-office-settings';
const DEFAULTS = { format: '2d', ai: 'claude', freeKeys: {}, freeModels: {}, claudeKey: '', model: 'claude-opus-5-6', pexelsKey: '', officeKey: '', elevenVoice: '', elevenVoices: [], elevenSought: [], newYear: true, elevenAuth: null, brains: [], linking: '', voiceLang: 'en-US', speak: true, handsFree: true, snaps: true, reviews: 'smart', askMe: true, grafana: false };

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
export const loadProject = () => run('readonly', (s) => s.get('project'));
export const saveProject = (p) => run('readwrite', (s) => s.put(p, 'project'));

// The production record: tasks, versions, knowledge.
export const loadRecord = () => run('readonly', (s) => s.get('studio'));
export const saveRecord = (d) => run('readwrite', (s) => s.put(d, 'studio'));

// The user's own GLB for the animation: { name, blob }.
export const loadModelFile = () => run('readonly', (s) => s.get('glb'));
export const saveModelFile = (m) => run('readwrite', (s) => s.put(m, 'glb'));
