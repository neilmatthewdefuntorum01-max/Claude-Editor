// What the team is waiting for: the video in progress and every open question. Kept on the phone, so nothing is lost when the app closes.
const KEY = 'ai-office-pending';
const RANK = { red: 3, yellow: 2, green: 1 };
/** What each kind of alert needs to still make sense. */
const NEEDS = { source: 'task', topic: 'task', language: 'task', script: 'task', style: 'task', model: 'task', assets: 'task', facts: 'proof', voices: 'scenes', failed: 'task', resume: 'task', cover: 'covers', publish: 'pack', about: 'scenes', ear: 'scenes', photo: 'scenes', shop: 'scenes', product: 'scenes' };

export class Desk {
  constructor(onChange = () => {}, store = globalThis.localStorage) {
    this.onChange = onChange; this.store = store; this.task = null; this.list = [];
    try { const d = JSON.parse(store.getItem(KEY) || '{}'); this.task = d.task || null; this.list = Array.isArray(d.list) ? d.list : []; } catch { /* start clean */ }
  }

  /** Remembers without redrawing, so nobody is interrupted while they type. */
  keep() { try { this.store.setItem(KEY, JSON.stringify({ task: this.task, list: this.list })); } catch { /* storage is full or blocked */ } }
  save() { this.keep(); this.onChange(); }

  /** One alert of a kind for each agent; the same warning twice is still one warning. */
  add(alert) {
    const old = this.list.find((a) => a.agent === alert.agent && a.type === alert.type && (alert.type !== 'notice' || a.text === alert.text));
    if (old) Object.assign(old, alert); else this.list.push({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, ...alert });
    this.save();
    return old || this.list.at(-1);
  }

  find(type) { return this.list.find((a) => a.type === type); }
  resolve(alert) { this.list = this.list.filter((a) => a !== alert && a.type !== alert); this.save(); }

  /** Sachi sees everybody's. */
  of(agent) { return agent === 'sachi' ? this.list : this.list.filter((a) => a.agent === agent); }
  tone(agent) { return this.of(agent).map((a) => a.tone).sort((a, b) => RANK[b] - RANK[a])[0] || 'gray'; }

  /** Drops the video in progress and the questions about it. */
  drop() { this.task = null; this.list = this.list.filter((a) => !NEEDS[a.type]); this.save(); }

  /** The questions about the open video, to put away with it. */
  about() { return this.list.filter((a) => NEEDS[a.type] && NEEDS[a.type] !== 'task'); }

  /** An alert whose task is gone can't be answered, so it goes too. */
  prune(project) {
    const has = { task: Boolean(this.task), covers: Boolean(project?.covers?.length), pack: Boolean(project?.pack), scenes: Boolean(project?.scenes.length), proof: Boolean(project?.proof?.bad.length) };
    const keep = this.list.filter((a) => !NEEDS[a.type] || has[NEEDS[a.type]]);
    if (keep.length !== this.list.length) { this.list = keep; this.save(); }
  }
}
