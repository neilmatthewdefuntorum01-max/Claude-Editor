// Kinokonekta ang social accounts gamit ang Composio. Dito lang ang COMPOSIO_API_KEY; hindi ito napupunta sa phone.
import { Composio } from '@composio/core';

export const APPS = ['youtube', 'facebook', 'instagram', 'tiktok'];
// Tool at bersyon bawat app (docs.composio.dev/toolkits). Naka-pin para hindi biglang magbago ang mga parameter.
const POST = {
  youtube: { tool: 'YOUTUBE_UPLOAD_VIDEO', version: '20261221_00' },
  facebook: { tool: 'FACEBOOK_CREATE_VIDEO_POST', version: '20261228_00' },
  instagram: { tool: 'INSTAGRAM_POST_IG_USER_MEDIA', version: '20261225_00' },
  tiktok: { tool: 'TIKTOK_UPLOAD_VIDEO', version: '20261228_00' },
};
const VIDEO = ['video/mp4', 'video/webm'];
const MAX = 95e6; // 100 MB ang hangganan ng Cloudflare Free sa isang request

const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
// Walang login: ang bawat phone ay may sariling lihim na key, at sariling mga account lang ang naaabot nito.
const owner = async (key) => `office-${[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;

export class PostError extends Error {}
/** Hinahanap ang unang halaga ng key saanman sa sagot; iba-iba ang balot ng bawat tool. */
const dig = (x, key) => {
  if (!x || typeof x !== 'object') return undefined;
  if (x[key] != null && typeof x[key] !== 'object') return String(x[key]);
  for (const v of Object.values(x)) { const r = dig(v, key); if (r) return r; }
  return undefined;
};
const text = (v, max) => String(v ?? '').trim().slice(0, max);

/** Sinusuri ang ina-upload na video bago tanggapin. */
function checked(request, query) {
  const size = Number(request.headers.get('content-length')); const mimetype = (request.headers.get('content-type') || '').split(';')[0];
  const md5 = query.get('md5') || '';
  if (!VIDEO.includes(mimetype) || !/^[0-9a-f]{32}$/.test(md5) || !(size > 0)) throw new PostError('Send an MP4 or WebM video.');
  if (size > MAX) throw new PostError('That video is too large to post from here. Keep it under 95 MB.');
  return { size, mimetype, md5 };
}
/** Ina-upload ang video sa storage ng Composio. Dumadaan lang dito, hindi iniipon sa memory. */
export async function stage(composio, app, { size, mimetype, md5 }, source, send) {
  const name = `video.${mimetype.slice(6)}`;
  const spot = await composio.getClient().files.createPresignedURL({ filename: name, mimetype, md5, tool_slug: POST[app].tool, toolkit_slug: app });
  const headers = { 'content-type': mimetype };
  if (spot.metadata?.storage_backend === 'azure_blob_storage') headers['x-ms-blob-type'] = 'BlockBlob';
  const body = globalThis.FixedLengthStream ? source.pipeThrough(new FixedLengthStream(size)) : source;
  const r = await send(spot.new_presigned_url, { method: 'PUT', body, headers, duplex: 'half' });
  if (!r.ok) throw new PostError("Composio's storage didn't accept the video. Try again.");
  return { name, mimetype, s3key: spot.key };
}

/** Posts the video. Returns { note, id, url }; the last two are empty when the platform doesn't give them. */
export async function publish(app, d, run) {
  const { tool } = POST[app]; const file = { name: text(d.file?.name, 60), mimetype: text(d.file?.mimetype, 40), s3key: text(d.file?.s3key, 500) };
  if (!file.s3key || !VIDEO.includes(file.mimetype)) throw new PostError('Upload the video first.');
  const title = text(d.title, 100).replace(/[<>]/g, ''); const description = text(d.description, 4900);
  if (app === 'youtube') {
    if (!title) throw new PostError('YouTube needs a title.');
    if (!['public', 'unlisted', 'private'].includes(d.privacy)) throw new PostError('Choose who can see the YouTube video.');
    const tags = (Array.isArray(d.tags) ? d.tags : []).slice(0, 15).map((t) => text(t, 30).replace(/^#/, '')).filter(Boolean);
    const id = dig(await run(tool, { title, description: description.replace(/[<>]/g, ''), tags, categoryId: '22', privacyStatus: d.privacy, videoFilePath: file }), 'id') || ''; const ok = /^[\w-]{11}$/.test(id);
    return { note: `Uploaded as ${d.privacy}.`, id: ok ? id : '', url: ok ? `https://youtu.be/${id}` : '' };
  }
  if (app === 'facebook') {
    if (!/^\d{3,30}$/.test(d.page || '')) throw new PostError('Choose a Facebook Page.');
    const id = (dig(await run(tool, { page_id: d.page, title, description, video: file, published: true }), 'id') || '').split('_').pop(); const ok = /^\d{3,30}$/.test(id);
    return { note: 'Posted to your Page.', id: ok ? id : '', url: ok ? `https://www.facebook.com/watch/?v=${id}` : '' };
  }
  if (app === 'instagram') {
    if (file.mimetype !== 'video/mp4') throw new PostError('Instagram needs an MP4 video. Export it again on a phone or browser that saves MP4.');
    const me = await run('INSTAGRAM_GET_USER_INFO', { ig_user_id: 'me', fields: 'id,user_id,username' }); const id = dig(me, 'user_id') || dig(me, 'id');
    if (!id) throw new PostError("Instagram didn't return your account. Reconnect it and try again.");
    // Ayon sa docs ng Composio, %23 ang isusulat para sa # sa caption.
    const box = dig(await run(tool, { ig_user_id: id, media_type: 'REELS', caption: text(description, 2200).replaceAll('#', '%23'), video_file: file, share_to_feed: true }), 'id');
    if (!box) throw new PostError("Instagram didn't accept the video. Try again.");
    const reel = dig(await run('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', { ig_user_id: id, creation_id: box, max_wait_seconds: 90 }), 'id') || '';
    const url = reel && dig(await run('INSTAGRAM_GET_IG_MEDIA', { ig_media_id: reel, fields: 'id,permalink' }).catch(() => null), 'permalink'); // it is posted already, so a missing link is no failure
    return { note: 'Posted as a Reel.', id: reel, url: /^https:\/\/www\.instagram\.com\//.test(url || '') ? url : '' };
  }
  // Sa inbox lang: sa mismong TikTok pinipili ng user ang caption at kung sino ang makakakita.
  await run(tool, { file_to_upload: file, publish: false });
  return { note: 'Sent to your TikTok inbox. Open TikTok to add the caption and post it.', id: '', url: '' };
}

const found = (x, test, out = []) => { if (Array.isArray(x)) x.forEach((v) => found(v, test, out)); else if (x && typeof x === 'object') { if (test(x)) out.push(x); else Object.values(x).forEach((v) => found(v, test, out)); } return out; };
/** A number a platform really sent, or null. A missing number is never shown as zero. */
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** The user's own last 15 uploads with their numbers. Reading only. kept (the part watched, in percent), minutes, shares and followers are null when YouTube doesn't share them. */
export async function numbers(run) {
  const list = await run('YOUTUBE_LIST_CHANNEL_VIDEOS', { mine: true, part: 'snippet', maxResults: 15 });
  const ids = [...new Set(found(list, (x) => /^[\w-]{11}$/.test(x.videoId)).map((x) => x.videoId))].slice(0, 15); if (!ids.length) return [];
  const videos = found(await run('YOUTUBE_GET_VIDEO_DETAILS_BATCH', { id: ids, parts: ['snippet', 'statistics'] }), (x) => ids.includes(x.id) && x.statistics);
  // Some sign-ins don't include YouTube Analytics; the views still count then.
  const seen = await run('YOUTUBE_QUERY_ANALYTICS', { ids: 'channel==MINE', startDate: '2005-01-01', endDate: new Date().toISOString().slice(0, 10), metrics: 'averageViewPercentage,estimatedMinutesWatched,shares,subscribersGained', dimensions: 'video', filters: `video==${ids.join(',')}` }).catch(() => null);
  const rows = found(seen, (x) => Array.isArray(x.rows))[0]?.rows || []; const more = new Map(rows.map((r) => [r[0], r]));
  const n = (v) => Number(v) || 0;
  return videos.map((v) => ({ id: v.id, title: text(v.snippet?.title, 100), at: text(v.snippet?.publishedAt, 30), views: num(v.statistics.viewCount), likes: num(v.statistics.likeCount), comments: num(v.statistics.commentCount), kept: num(more.get(v.id)?.[1]), minutes: num(more.get(v.id)?.[2]), shares: num(more.get(v.id)?.[3]), followers: num(more.get(v.id)?.[4]), url: `https://youtu.be/${v.id}` }));
}

/** The same numbers for the other platforms, in the same shape. */
const NUMBERS = {
  youtube: numbers,
  async instagram(run) {
    const list = found(await run('INSTAGRAM_GET_IG_USER_MEDIA', { ig_user_id: 'me', limit: 10, fields: 'id,caption,media_type,permalink,timestamp,like_count,comments_count' }), (x) => x.id && x.media_type === 'VIDEO');
    return Promise.all(list.map(async (v) => {
      const got = found(await run('INSTAGRAM_GET_IG_MEDIA_INSIGHTS', { ig_media_id: v.id, metric: ['views', 'shares', 'ig_reels_video_view_total_time'] }).catch(() => null), (x) => typeof x.name === 'string' && (Array.isArray(x.values) || x.total_value));
      const of = (name) => { const m = got.find((x) => x.name === name); return num(m?.values?.[0]?.value ?? m?.total_value?.value); }; const ms = of('ig_reels_video_view_total_time');
      return { id: String(v.id), title: text(v.caption, 100), at: text(v.timestamp, 30), views: of('views'), likes: num(v.like_count), comments: num(v.comments_count), shares: of('shares'), minutes: ms === null ? null : ms / 60000, kept: null, followers: null, url: text(v.permalink, 200) };
    }));
  },
  async facebook(run, page) {
    const list = found(await run('FACEBOOK_GET_PAGE_VIDEOS', { page_id: page, limit: 15, fields: 'id,title,description,created_time,permalink_url,views,likes.limit(0).summary(true),comments.limit(0).summary(true)' }), (x) => x.id && x.created_time);
    return list.map((v) => ({ id: String(v.id), title: text(v.title || v.description, 100), at: text(v.created_time, 30), views: num(v.views), likes: num(v.likes?.summary?.total_count), comments: num(v.comments?.summary?.total_count), shares: null, minutes: null, kept: null, followers: null, url: `https://www.facebook.com/watch/?v=${v.id}` }));
  },
  async tiktok(run) {
    const list = found(await run('TIKTOK_LIST_VIDEOS', { max_count: 15 }), (x) => x.id && 'create_time' in x);
    return list.map((v) => ({ id: String(v.id), title: text(v.title || v.video_description, 100), at: num(v.create_time) ? new Date(v.create_time * 1000).toISOString() : '', views: num(v.view_count), likes: num(v.like_count), comments: num(v.comment_count), shares: num(v.share_count), minutes: null, kept: null, followers: null, url: text(v.share_url, 300) }));
  },
};
/** How many follow the account now, or null. */
const FOLLOWERS = {
  youtube: async (run) => dig(await run('YOUTUBE_GET_CHANNEL_STATISTICS', { mine: true }), 'subscriberCount'),
  instagram: async (run) => dig(await run('INSTAGRAM_GET_USER_INFO', { ig_user_id: 'me', fields: 'id,followers_count' }), 'followers_count'),
  facebook: async (run, page) => dig(await run('FACEBOOK_GET_PAGE_DETAILS', { page_id: page, fields: 'id,followers_count' }), 'followers_count'),
  tiktok: async (run) => dig(await run('TIKTOK_GET_USER_STATS', { fields: ['follower_count'] }), 'follower_count'),
};

export const makeClient = (env) => {
  const composio = new Composio({ apiKey: env.COMPOSIO_API_KEY, allowTracking: false, disableVersionCheck: true });
  composio.getClient().timeout = 170000; // 60 segundo ang default; mas matagal ang pagproseso ng video
  return composio;
};

/** Ang mga account ng isang user, at ang pagpapatakbo ng tool sa isa sa mga ito. */
export function accountsOf(composio, USER) {
  const list = async (apps) => {
    const items = [];
    let cursor;
    do {
      const page = await composio.connectedAccounts.list({ userIds: [USER], toolkitSlugs: apps, limit: 100, cursor });
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    return items;
  };
  const runner = (app) => async (tool, args) => {
    const account = (await list([app])).find((a) => a.status === 'ACTIVE');
    if (!account) throw new PostError('Connect this account first.');
    const r = await composio.tools.execute(tool, { userId: USER, connectedAccountId: account.id, version: POST[app].version, arguments: args });
    // Walang mahahabang token sa mensahe na ibinabalik.
    if (!r.successful) throw new PostError(`It wasn't accepted: ${text(typeof r.error === 'string' ? r.error : JSON.stringify(r.error ?? ''), 300).replace(/[\w.-]{40,}/g, '…') || 'no reason given'}`);
    return r.data;
  };
  return { list, runner };
}
/** Tinitingnan ang mga detalye ng naka-schedule na post ngayon na, para hindi pumalya sa mismong oras. */
function plan(d, now) {
  const at = Number(d.at); if (!(at > now + 60e3 && at < now + 60 * 864e5)) throw new PostError('Choose a time from two minutes to 60 days from now.');
  const posts = Array.isArray(d.posts) ? d.posts : []; const apps = posts.map((p) => p?.app);
  if (!posts.length || new Set(apps).size !== apps.length || apps.some((a) => !APPS.includes(a))) throw new PostError('Choose the accounts.');
  return { at, name: text(d.name, 100), posts: posts.map((p) => {
    const x = { app: p.app, title: text(p.title, 100), description: text(p.description, 4900), tags: (Array.isArray(p.tags) ? p.tags : []).slice(0, 15).map((t) => text(t, 30)), privacy: text(p.privacy, 10), page: text(p.page, 30), state: 'waiting', note: '' };
    if (x.app === 'youtube' && (!x.title.replace(/[<>]/g, '').trim() || !['public', 'unlisted', 'private'].includes(x.privacy))) throw new PostError('YouTube needs a title and who can see it.');
    if (x.app === 'facebook' && !/^\d{3,30}$/.test(x.page)) throw new PostError('Choose a Facebook Page.');
    return x;
  }) };
}

export async function handle(request, env, client = makeClient, send = fetch) {
  const { pathname, origin, searchParams } = new URL(request.url);
  // Ang app na nakikita ng ElevenLabs sa sign-in (OAuth client ID metadata document). Public, walang lihim.
  if (pathname === '/api/signin/client.json' && request.method === 'GET') {
    return Response.json({ client_id: `${origin}${pathname}`, client_name: 'AI Office', client_uri: origin, logo_uri: `${origin}/icons/icon-180.png`, redirect_uris: [`${origin}/signin`], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }, { headers: { 'cache-control': 'public, max-age=300' } });
  }
  if (!env.COMPOSIO_API_KEY) return json({ error: 'Server setup is incomplete: set COMPOSIO_API_KEY.' }, 503);
  const key = request.headers.get('x-office-key') || '';
  if (!/^[0-9a-f]{64}$/.test(key)) return json({ error: 'Update the app, then try again.' }, 401);
  const USER = await owner(key);
  let posting = false;
  try {
    const composio = client(env);
    const { list, runner } = accountsOf(composio, USER);

    if (request.method === 'GET' && pathname === '/api/accounts') {
      const items = await list(APPS);
      return json(Object.fromEntries(APPS.map((app) => {
        const all = items.filter((a) => a.toolkit.slug === app).map((a) => a.status);
        return [app, all.includes('ACTIVE') ? 'connected' : all.includes('EXPIRED') ? 'expired' : 'none'];
      })));
    }

    // Mga post na may oras: nasa server/later.js ang video at ang gagawin, kaya tuloy kahit sarado ang app.
    const [, late, id] = pathname.match(/^\/api\/accounts\/(later)(?:\/(file|[0-9a-f-]{36}))?$/) || [];
    if (late) {
      if (!env.LATER) return json({ error: "This server can't keep scheduled posts yet." }, 404);
      const box = env.LATER.get(env.LATER.idFromName(USER)); const call = (path, init) => box.fetch(`https://later/${path}`, init);
      if (request.method === 'GET' && !id) return await call('');
      if (request.method === 'DELETE' && id && id !== 'file') return await call(id, { method: 'DELETE' });
      if (request.method === 'POST' && id === 'file') {
        const v = checked(request, searchParams);
        if (!(await list(APPS)).some((a) => a.status === 'ACTIVE')) throw new PostError('Connect an account first.');
        return await call(`file?${new URLSearchParams(v)}`, { method: 'POST', body: request.body });
      }
      if (request.method === 'POST' && id) return await call(id, { method: 'POST', body: JSON.stringify({ ...plan(await request.json().catch(() => ({})), Date.now()), user: USER }) });
      return json({ error: 'Method not allowed.' }, 405);
    }

    const [, app, action] = pathname.match(/^\/api\/accounts\/([a-z]+)(?:\/(connect|file|post|pages|stats))?$/) || [];
    if (!APPS.includes(app)) return json({ error: 'Not found.' }, 404);
    const run = runner(app);
    if (request.method === 'GET' && action === 'pages' && app === 'facebook') {
      const d = await run('FACEBOOK_LIST_MANAGED_PAGES', { fields: 'id,name', limit: 50 }); const pages = [];
      (function walk(x) { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (x.id && x.name) pages.push({ id: String(x.id), name: String(x.name) }); else Object.values(x).forEach(walk); } })(d);
      return json(pages); // id at pangalan lang; hindi inilalabas ang token ng Page
    }
    if (request.method === 'GET' && action === 'stats') {
      const page = searchParams.get('page') || '';
      if (app === 'facebook' && !/^\d{3,30}$/.test(page)) throw new PostError('Choose a Facebook Page.');
      const videos = await NUMBERS[app](run, page); if (!searchParams.has('all')) return json(videos);
      return json({ videos, followers: num(await FOLLOWERS[app](run, page).catch(() => null)) });
    }
    if (request.method === 'POST' && action === 'file') return json(await stage(composio, app, checked(request, searchParams), request.body, send));
    if (request.method === 'POST' && action === 'post') {
      const d = await request.json().catch(() => ({}));
      posting = true;
      return json({ ok: true, ...await publish(app, d, run) });
    }
    if (request.method === 'POST' && action === 'connect') {
      const session = await composio.create(USER, { toolkits: [app] });
      const { redirectUrl } = await session.authorize(app, { callbackUrl: `${origin}/?connect=${app}` });
      return json({ url: redirectUrl });
    }
    if (request.method === 'DELETE' && !action) {
      for (const a of await list([app])) await composio.connectedAccounts.delete(a.id);
      return json({ ok: true });
    }
    return json({ error: 'Method not allowed.' }, 405);
  } catch (e) {
    if (e instanceof PostError) return json({ error: e.message }, 422);
    const status = e.status ?? e.statusCode ?? e.cause?.status;
    console.error('composio', status, e.name); // walang detalye ng account sa log
    if (status === 403) return json({ error: "The server's Composio key isn't allowed to do this. Replace COMPOSIO_API_KEY with a full-access project key." }, 502);
    if (status === 401) return json({ error: "Composio rejected the server's COMPOSIO_API_KEY." }, 502);
    if (status === 429) return json({ error: 'Composio is busy. Try again later.' }, 503);
    // Puwedeng natuloy ang post kahit naputol ang sagot.
    if (posting) return json({ error: 'No clear answer came back. Check the account first; the video may already be there.' }, 502);
    return json({ error: "Composio couldn't finish that. Try again." }, 502);
  }
}

export { Later } from './later.js';
export default { fetch: (request, env) => handle(request, env) };
