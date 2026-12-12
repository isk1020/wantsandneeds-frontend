import assert from 'node:assert/strict';
import test from 'node:test';
import { listingReference, priceLabel, summarizePrices } from '../src/listing-prices.js';

test('reference band is the middle half of valid prices without changing the inputs', () => {
  const prices = [400, 100, 300, 200, 0, NaN];
  assert.deepEqual(summarizePrices(prices), { count: 4, lower: 175, median: 250, upper: 325 });
  assert.deepEqual(prices, [400, 100, 300, 200, 0, NaN]);
  assert.equal(summarizePrices([100, 200, 300]), null);
});

test('prototype comparables require a known name, category and condition', () => {
  const condition = '中古・目立つ傷なし';
  assert.deepEqual(listingReference('headphones', 'ＳＯＮＹ　ＭＤＲ－７５０６', condition),
    listingReference('headphones', 'MDR-7506', condition));
  assert.equal(listingReference('headphones', 'Sony MDR-7506 イヤーパッド', condition), null);
  assert.equal(listingReference('other', 'Sony MDR-7506', condition), null);
  assert.equal(listingReference('headphones', 'Sony MDR-7506', '新品'), null);
  assert.equal(listingReference('headphones', 'Sony MDR-7506', '中古・傷あり'), null);
  assert.equal(listingReference('headphones', 'Sony MDR-7506', 'わからない'), null);
  assert.equal(listingReference('headphones', 'Sony MDR-75060', condition), null);
});

test('both displayed bounds are included in the middle tier', () => {
  const reference = listingReference('books', '星空観察入門', '中古・目立つ傷なし');
  assert.equal(priceLabel(reference.lower - 1, reference), '参考帯より低い');
  assert.equal(priceLabel(reference.lower, reference), '参考帯内');
  assert.equal(priceLabel(reference.upper, reference), '参考帯内');
  assert.equal(priceLabel(reference.upper + 1, reference), '参考帯より高い');
});
