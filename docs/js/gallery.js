// The Gallery: half a screen of the videos on this phone. Drag one up into the office, or tap it and then Send.
// The Android app reads the phone's own gallery once the person allows it (js/native.js). A web page can't, so there the phone's own picker opens and the chosen videos wait here.
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export class Gallery {
  /** zone: where a video can be dropped. send(video) gets { name, seconds, file() }. */
  constructor(box, { zone, input, send, find, onToggle }) {
    Object.assign(this, { box, zone, input, send, onToggle, videos: [], pick: null, access: '' });
    this.list = el('div', { className: 'gal-list' }); this.note = el('p', { className: 'gal-note' }); this.go = el('button', { type: 'button', className: 'btn', textContent: 'Send', disabled: true, onclick: () => this.give(this.pick) });
    this.more = el('button', { type: 'button', className: 'btn alt', onclick: () => (this.access === 'some' ? this.load(true) : input.click()) });
    box.append(el('header', {}, el('h2', { textContent: 'Gallery' }), this.go, this.more, el('button', { type: 'button', className: 'btn alt', textContent: 'Search online', onclick: () => { this.close(); find(); } }), el('button', { type: 'button', className: 'gal-x', ariaLabel: 'Close the gallery', textContent: '×', onclick: () => this.close() })), this.note, this.list);
    input.addEventListener('change', () => { const files = [...input.files].filter((f) => /^video\//.test(f.type)); input.value = ''; this.add(files); });
    zone.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); zone.classList.add('drop', 'over'); } });
    zone.addEventListener('dragleave', (e) => { if (!zone.contains(e.relatedTarget)) this.calm(); });
    zone.addEventListener('drop', (e) => { this.calm(); const f = [...e.dataTransfer.files].find((x) => /^video\//.test(x.type)); if (!f) return; e.preventDefault(); this.give({ name: f.name, seconds: 0, file: async () => f }); }); // a file dragged from a computer
  }

  get open() { return !this.box.hidden; }
  async show() { this.box.hidden = false; this.onToggle(true); this.draw(); if (window.officeGallery) { await this.load(false); if (this.access === 'no') await this.load(true); } }
  close() { if (this.box.hidden) return; this.box.hidden = true; this.calm(); this.onToggle(false); }

  /** The phone's own videos. ask: Android shows its permission question. */
  async load(ask) {
    const { access, videos } = await window.officeGallery(ask); this.access = access;
    this.videos = [...this.videos.filter((v) => v.url), ...videos.map(([id, name, seconds]) => ({ id, name, seconds, thumb: `gallery/thumb/${id}`, file: async () => { const r = await fetch(`gallery/video/${id}`); if (!r.ok) throw new Error('That video is no longer in your gallery.'); const b = await r.blob(); return new File([b], name, { type: b.type || 'video/mp4' }); } }))];
    this.draw();
  }

  /** Videos chosen with the phone's picker. */
  add(files) {
    const fresh = files.map((f) => ({ name: f.name, seconds: 0, url: URL.createObjectURL(f), file: async () => f })); if (!fresh.length) return;
    this.videos.unshift(...fresh); this.pick = fresh.length === 1 ? fresh[0] : null; this.draw(); this.list.scrollLeft = 0;
  }

  draw() {
    const app = Boolean(window.officeGallery); const denied = app && ['no', 'error'].includes(this.access);
    this.more.textContent = this.access === 'some' ? 'Choose more' : app ? 'Other files' : 'Add videos'; this.go.disabled = !this.pick;
    this.note.textContent = this.videos.length ? 'Drag a video up into the office, or tap it and then Send.' : denied ? (this.access === 'error' ? "I couldn't read the gallery." : 'Allow AI Office to see your videos. If Android no longer asks, open Settings, Apps, AI Office, Permissions.')
      : app ? (this.access ? 'No videos in your gallery yet.' : 'Opening your gallery…') : 'A web page can only see the videos you choose. Tap Add videos. The Android app shows your whole gallery here.';
    this.list.replaceChildren(...(denied ? [el('button', { type: 'button', className: 'btn', textContent: 'Allow access', onclick: () => this.load(true) })] : []), ...this.videos.map((v) => this.tile(v)));
  }

  tile(v) {
    const pic = v.thumb ? el('img', { src: v.thumb, alt: '', loading: 'lazy', draggable: false }) : el('video', { src: `${v.url}#t=0.5`, muted: true, playsInline: true, preload: 'metadata', onloadedmetadata: (e) => { v.seconds = Number.isFinite(e.target.duration) ? e.target.duration : 0; if (v.seconds) time.textContent = clock(v.seconds); } });
    const time = el('span', { textContent: v.seconds ? clock(v.seconds) : '' });
    const b = el('button', { type: 'button', className: 'gal-item', ariaLabel: v.name, ariaPressed: String(v === this.pick), onclick: () => { if (this.dragged) return; this.pick = v === this.pick ? null : v; for (const x of this.list.querySelectorAll('.gal-item')) x.setAttribute('aria-pressed', x === b && this.pick === v); this.go.disabled = !this.pick; } }, pic, time);
    b.onpointerdown = (e) => { if (e.button) return; this.dragged = false; b.setPointerCapture(e.pointerId); const from = [e.clientX, e.clientY]; let ghost = null;
      const move = (m) => {
        const dx = m.clientX - from[0]; const dy = m.clientY - from[1];
        if (!ghost) { if (m.pointerType === 'mouse' ? Math.hypot(dx, dy) < 8 : dy > -10) return; this.dragged = true; const r = b.getBoundingClientRect(); ghost = b.cloneNode(true); ghost.classList.add('gal-ghost'); Object.assign(ghost.style, { width: `${r.width}px`, height: `${r.height}px`, left: `${r.left}px`, top: `${r.top}px` }); document.body.append(ghost); b.classList.add('gone'); this.zone.classList.add('drop'); }
        ghost.style.transform = `translate(${dx}px,${dy}px) scale(1.08) rotate(-3deg)`; this.zone.classList.toggle('over', this.inOffice(m));
      };
      const end = (u) => { b.onpointermove = b.onpointerup = b.onpointercancel = null; if (!ghost) return; ghost.remove(); b.classList.remove('gone'); this.calm(); setTimeout(() => { this.dragged = false; }); if (u.type === 'pointerup' && this.inOffice(u)) this.give(v); };
      b.onpointermove = move; b.onpointerup = b.onpointercancel = end; };
    return b;
  }

  inOffice({ clientX: x, clientY: y }) { const r = this.zone.getBoundingClientRect(); return x > r.left && x < r.right && y > r.top && y < this.box.getBoundingClientRect().top; }
  calm() { this.zone.classList.remove('drop', 'over'); }
  give(v) { if (!v) return; this.pick = null; this.close(); this.send(v); }
}
