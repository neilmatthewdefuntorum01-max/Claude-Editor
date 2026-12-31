// Mga post na may oras. Isang Durable Object bawat user: nandito ang video at ang gagawin, at ang alarm ang nagpo-post kahit sarado ang app.
import { accountsOf, makeClient, PostError, publish, stage } from './worker.js';

const PIECE = 1.8e6; // 2 MB ang hangganan ng isang hilera
const MOST = 5; // sabay-sabay na naghihintay; hanggang 1 GB ang isang object sa Free
const DRAFT = 36e5; const KEEP = 30 * 864e5; const TRIES = 5;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export class Later {
  constructor(state, env, client = makeClient, send = (...a) => fetch(...a)) {
    Object.assign(this, { store: state.storage, env, client, send });
    this.store.sql.exec('CREATE TABLE IF NOT EXISTS piece (id TEXT, n INTEGER, data BLOB, PRIMARY KEY (id, n))');
  }

  async jobs() { return [...(await this.store.list({ prefix: 'job:' })).values()]; }
  save(j) { return this.store.put(`job:${j.id}`, j); }
  drop(id) { this.store.sql.exec('DELETE FROM piece WHERE id = ?', id); }

  /** Ang susunod na gising: ang pinakamaagang post, o paglilinis ng upload na hindi itinuloy. */
  async wake() {
    const next = (await this.jobs()).map((j) => (j.done ? j.done + KEEP : j.retry || j.at || j.made + DRAFT));
    if (next.length) await this.store.setAlarm(Math.max(Date.now() + 500, Math.min(...next))); else await this.store.deleteAlarm();
  }

  async fetch(request) {
    const url = new URL(request.url); const id = url.pathname.slice(1); const { method } = request;
    if (method === 'GET') return json((await this.jobs()).filter((j) => j.at).sort((a, b) => b.at - a.at).map(({ id, at, name, done, posts }) => ({ id, at, name, done: Boolean(done), posts: posts.map(({ app, state, note, url }) => ({ app, state, note, url })) })));
    if (id === 'file') return this.take(request, Object.fromEntries(url.searchParams));
    const job = await this.store.get(`job:${id}`);
    if (!job) return json({ error: 'That post is not on the server any more. Schedule it again.' }, 410);
    if (method === 'DELETE') {
      if (job.busy) return json({ error: 'It is being posted right now, so it is too late to cancel.' }, 409);
      await this.store.delete(`job:${id}`); this.drop(id); await this.wake(); return json({ ok: true });
    }
    if (job.at) return json({ ok: true, id, at: job.at }); // naulit lang ang tawag
    const { at, name, posts, user } = await request.json();
    await this.save({ ...job, at, name, posts, user }); await this.wake();
    return json({ ok: true, id, at });
  }

  /** Hinahati ang video sa maliliit na piraso habang dumarating. */
  async take(request, { size, mimetype, md5 }) {
    if ((await this.jobs()).filter((j) => !j.done).length >= MOST) return json({ error: `${MOST} videos are already waiting. Cancel one first.` }, 422);
    const id = crypto.randomUUID(); const job = { id, made: Date.now(), video: { size: Number(size), mimetype, md5 } };
    await this.save(job); await this.wake();
    let buf = new Uint8Array(PIECE); let used = 0; let n = 0; let total = 0;
    const put = () => { if (used) this.store.sql.exec('INSERT INTO piece VALUES (?, ?, ?)', id, n++, buf.slice(0, used).buffer); used = 0; };
    try {
      for await (let part of request.body) while (part.length) { const k = Math.min(part.length, PIECE - used); buf.set(part.subarray(0, k), used); used += k; total += k; part = part.subarray(k); if (used === PIECE) put(); }
      put(); if (total !== job.video.size) throw new Error('kulang ang video');
    } catch (e) {
      console.error('later', e.name); this.drop(id); await this.store.delete(`job:${id}`);
      return json({ error: "The video didn't reach the server whole. Try again." }, 502);
    }
    return json({ id });
  }

  video(id) {
    let n = 0; const { sql } = this.store;
    return new ReadableStream({ pull: (c) => { const [row] = [...sql.exec('SELECT data FROM piece WHERE id = ? AND n = ?', id, n++)]; if (row) c.enqueue(new Uint8Array(row.data)); else c.close(); } });
  }

  async alarm() {
    const now = Date.now();
    for (const j of await this.jobs()) {
      if (j.done ? now - j.done >= KEEP : !j.at && now - j.made >= DRAFT) { await this.store.delete(`job:${j.id}`); this.drop(j.id); } else if (!j.done && j.at && (j.retry || j.at) <= now) await this.send1(j);
    }
    await this.wake();
  }

  /** Isa-isang account. Itinatala muna bago mag-post, kaya hindi ito nadodoble kahit maputol at umulit ang alarm. */
  async send1(j) {
    const composio = this.client(this.env); const { runner } = accountsOf(composio, j.user); let again = false; delete j.retry; j.busy = true; await this.save(j);
    for (const p of j.posts) {
      if (p.state === 'posting') Object.assign(p, { state: 'unsure', note: 'No clear answer came back. Check the account; the video may already be there.' });
      if (p.state !== 'waiting') continue;
      try {
        const file = await stage(composio, p.app, j.video, this.video(j.id), this.send);
        p.state = 'posting'; await this.save(j);
        Object.assign(p, await publish(p.app, { ...p, file }, runner(p.app)), { state: 'done' });
      } catch (e) {
        console.error('later', p.app, e.status ?? e.name); // walang detalye ng account sa log
        if (e instanceof PostError) Object.assign(p, { state: 'failed', note: e.message });
        else if (p.state === 'posting') Object.assign(p, { state: 'unsure', note: 'No clear answer came back. Check the account; the video may already be there.' });
        else if ((j.tries || 0) + 1 >= TRIES) Object.assign(p, { state: 'failed', note: "Composio couldn't take the video." }); else again = true; // hindi pa naipo-post, kaya puwedeng umulit
      }
      await this.save(j);
    }
    if (again) { j.tries = (j.tries || 0) + 1; j.retry = Date.now() + 12e4; } else { j.done = Date.now(); this.drop(j.id); }
    delete j.busy;
    await this.save(j);
  }
}
