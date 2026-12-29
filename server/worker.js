// Kinokonekta ang social accounts gamit ang Composio. Dito lang ang COMPOSIO_API_KEY; hindi ito napupunta sa phone.
import { timingSafeEqual } from 'node:crypto';
import { Composio } from '@composio/core';

export const APPS = ['youtube', 'facebook', 'instagram', 'tiktok'];
const USER = 'ai-office-owner'; // iisang may-ari bawat deployment

const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const digest = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

const makeClient = (env) => new Composio({ apiKey: env.COMPOSIO_API_KEY, allowTracking: false, disableVersionCheck: true });

export async function handle(request, env, client = makeClient) {
  const { pathname, origin } = new URL(request.url);
  if (!env.COMPOSIO_API_KEY || (env.OFFICE_PASSWORD || '').length < 12) {
    return json({ error: 'Server setup is incomplete: set COMPOSIO_API_KEY and OFFICE_PASSWORD (12 characters or more).' }, 503);
  }
  if (!timingSafeEqual(await digest(request.headers.get('x-office-pass') || ''), await digest(encodeURIComponent(env.OFFICE_PASSWORD)))) {
    return json({ error: 'Wrong office password.' }, 401);
  }
  try {
    const composio = client(env);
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

    if (request.method === 'GET' && pathname === '/api/accounts') {
      const items = await list(APPS);
      return json(Object.fromEntries(APPS.map((app) => {
        const all = items.filter((a) => a.toolkit.slug === app).map((a) => a.status);
        return [app, all.includes('ACTIVE') ? 'connected' : all.includes('EXPIRED') ? 'expired' : 'none'];
      })));
    }

    const [, app, action] = pathname.match(/^\/api\/accounts\/([a-z]+)(?:\/(connect))?$/) || [];
    if (!APPS.includes(app)) return json({ error: 'Not found.' }, 404);
    if (request.method === 'POST' && action) {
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
    const status = e.status ?? e.statusCode ?? e.cause?.status;
    console.error('composio', status, e.name); // walang detalye ng account sa log
    if (status === 401 || status === 403) return json({ error: "Composio rejected the server's COMPOSIO_API_KEY." }, 502);
    if (status === 429) return json({ error: 'Composio is busy. Try again later.' }, 503);
    return json({ error: "Composio couldn't finish that. Try again." }, 502);
  }
}

export default { fetch: (request, env) => handle(request, env) };
