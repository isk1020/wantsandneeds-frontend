import assert from 'node:assert/strict';
import { test } from 'node:test';
import { headphonePriceReference, pricePosition, validHeadphonePriceModel } from '../src/headphone-price-model.js';

// Unit-test values only. This object never becomes an application artifact.
const fixture = {
  version: 1, kind: 'observed', market: 'JP', currency: 'JPY', taxBasis: 'included',
  track: 'sold', shipping: 'included', deliveryArea: 'JP-13',
  asOf: '2026-12-12', validThrough: '2027-01-11',
  cells: {
    'used_clean|bluetooth|yes': {
      lower: 6000, upper: 8000, estimate: 7000, count: 35, testCount: 12, testMAE: 410,
    },
  },
};
const attributes = {
  category: 'headphones', itemKind: 'body', condition: 'used_clean',
  connection: 'Bluetooth', anc: 'yes', operation: 'working',
};
const today = '2026-12-12';

test('headphone classifier uses the declared features without a model number or photo', () => {
  const reference = headphonePriceReference(fixture, attributes, today);
  assert.deepEqual(reference, { lower: 6000, upper: 8000, label: '国内中古成約価格', basis: '税込・送料込み' });
  assert.equal(pricePosition(5999, reference), 'low');
  assert.equal(pricePosition(6000, reference), 'within');
  assert.equal(pricePosition(8000, reference), 'within');
  assert.equal(pricePosition(8001, reference), 'high');
  assert.equal(pricePosition(null, reference), 'unknown');
});

test('only verified body and complete matching used attributes qualify', () => {
  for (const change of [{ category: 'books' }, { itemKind: '' }, { itemKind: 'other' }, { condition: 'new' },
    { condition: 'used_damaged' }, { operation: 'untested' }, { operation: 'faulty' },
    { connection: '' }, { anc: '' }, { anc: 'no' }]) {
    assert.equal(headphonePriceReference(fixture, { ...attributes, ...change }, today), null);
  }
  assert.equal(headphonePriceReference(null, attributes, today), null);
  assert.equal(pricePosition(6500, null), 'unknown');
  assert.equal(headphonePriceReference(fixture, attributes, '2027-01-12'), null);
  assert.equal(headphonePriceReference(fixture, attributes, '2026-12-11'), null);
});

test('artifact eligibility, distinct track labels and shipping basis', () => {
  assert.equal(validHeadphonePriceModel({ ...fixture, kind: 'synthetic' }), false);
  assert.equal(validHeadphonePriceModel({ ...fixture, currency: 'USD' }), false);
  assert.equal(validHeadphonePriceModel({ ...fixture, track: 'new' }), false);
  assert.equal(validHeadphonePriceModel({ ...fixture, cells: {} }), false);
  const shop = headphonePriceReference({ ...fixture, track: 'used_shop_ask', shipping: 'buyer_pays_known' },
    attributes, today);
  assert.equal(shop.label, '国内中古店の提示価格（成約ではない）');
  assert.equal(shop.basis, '税込・送料別');
});
