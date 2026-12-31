// Kapag punuan ang napiling libreng model, ibang libre ang sasagot; kapag ubos na ang araw, sinasabi kung kailan babalik. Walang napupunta sa may bayad.
import test from 'node:test';
import assert from 'node:assert/strict';
const store = {}; globalThis.localStorage ||= { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
const { ask } = await import('../docs/js/ai.js');
const run = async (model, busy, daily) => {
  const used = [];
  globalThis.fetch = async (url, o) => {
    if (url.endsWith('/key')) return Response.json({ data: { free_model_daily_requests: daily } });
    const m = JSON.parse(o.body).model; used.push(m);
    return busy.includes(m) ? Response.json({ error: { message: 'busy' } }, { status: 429, headers: { 'retry-after': '99' } }) : Response.json({ choices: [{ message: { content: 'oo' } }] });
  };
  const r = await ask({ ai: 'openrouter', freeKeys: { openrouter: 'k' }, freeModels: { openrouter: model } }, { system: 's', messages: [] }).then((x) => x.text, (e) => e.message); return [r, used];
};
const G = 'google/gemma-4-31b-it:free'; const some = { used: 5, limit: 50, remaining: 45 };
test('punuan, ubos, at may bayad', async () => {
  assert.deepEqual(await run(G, [G], some), ['oo', [G, 'openrouter/free']]);
  const [why, used] = await run(G, [G], { used: 50, limit: 50, remaining: 0 }); assert.match(why, /all 50 free OpenRouter calls for today.*come back at \d/); assert.deepEqual(used, [G]);
  assert.match((await run(G, [G, 'openrouter/free'], some))[0], /busy/);
  const paid = 'anthropic/claude-opus-5.5'; assert.deepEqual((await run(paid, [paid], some))[1], [paid]);
});
