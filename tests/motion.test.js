// Affiliate Mode: tamang link lang, tapat na caption, at motion graphics na hindi lumalampas sa video.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tagsOf } from '../docs/js/brain.js';
import { frameScore } from '../docs/js/frame.js';
import { beats, productText, shopLink } from '../docs/js/motion.js';

test('link ng tamang shop lang ang tinatanggap', () => {
  assert.equal(shopLink('shopee', ' https://s.shopee.ph/abc '), 'https://s.shopee.ph/abc'); assert.ok(shopLink('shopee', 'https://shp.ee/x1')); assert.ok(shopLink('shopee', 'https://shopee.com.my/item')); assert.ok(shopLink('tiktok', 'https://vt.tiktok.com/ZS1/'));
  for (const bad of ['http://shopee.ph/x', 'https://shopee.ph.evil.com/x', 'https://notshopee.ph/', 'javascript:alert(1)', 'shopee.ph/x', '']) assert.equal(shopLink('shopee', bad), '', bad);
  assert.equal(shopLink('tiktok', 'https://shopee.ph/x'), '');
});
test('ang caption ay ang inilagay ng user, may #affiliate', () => {
  assert.equal(productText({ shop: 'shopee', product: { name: 'Mug', price: '₱99', link: 'https://shp.ee/a' } }), 'Mug · ₱99\nhttps://shp.ee/a\n#Shopee #affiliate');
  assert.equal(productText({ shop: 'none', product: { name: 'Mug' } }), ''); assert.equal(productText({}), '');
});
test('ang galaw ay sunod-sunod at nasa loob ng video', () => {
  const product = { name: 'Mug', price: '', points: ['Light', 'Cheap'] };
  for (const total of [1, 3, 6, 15, 60, 180]) for (const p of [{ title: 'A' }, { title: 'A', shop: 'tiktok', product }]) {
    const list = beats(total, p); list.forEach((b, i) => { assert.ok(b.to > b.from && b.to <= total + 1e-9, `${total}`); if (i) assert.ok(b.from >= list[i - 1].to - 1e-9); });
  }
  const kinds = beats(30, { title: 'A', shop: 'tiktok', product }).map((b) => b.kind); assert.equal(kinds[0], 'title'); assert.equal(kinds.at(-1), 'end'); assert.ok(kinds.includes('card') && kinds.includes('point'));
});
test('ang hashtags ay galing lang sa salita ng user, at malinaw na frame ang panalo', () => {
  assert.deepEqual(tagsOf('My honest review of a Ceramic coffee mug, coffee!'), ['#Honest', '#Review', '#Ceramic', '#Coffee']); assert.deepEqual(tagsOf('ang mga ito'), []);
  const frame = (at) => Uint8ClampedArray.from({ length: 16 * 16 * 4 }, (_, i) => at(Math.floor(i / 4) % 16)); const sharp = frameScore(frame((x) => (x % 2 ? 220 : 60)), 16);
  assert.ok(sharp > frameScore(frame(() => 140), 16)); assert.ok(sharp > frameScore(frame((x) => (x % 2 ? 40 : 0)), 16)); assert.ok(sharp > frameScore(frame((x) => 100 + x * 5), 16));
});
