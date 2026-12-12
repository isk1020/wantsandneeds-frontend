import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { demoHeadphonePriceReference } from '../src/demo-headphone-model.js';
import { pricePosition } from '../src/headphone-price-model.js';

const model = JSON.parse(readFileSync(new URL('../src/demo-headphone-artifact.json', import.meta.url)));
const input = {
  category: 'headphones', itemKind: 'body', condition: 'used_clean',
  operation: 'working', connection: 'Bluetooth', anc: 'yes',
};
const reference = (changes = {}) => demoHeadphonePriceReference(model, { ...input, ...changes });

test('trained demo range works without a brand or model and classifies at inclusive bounds', () => {
  assert.equal(model.trainingRows, 85);
  assert.deepEqual(reference(), { lower: 10900, upper: 13100, label: 'デモ価格の目安', basis: '' });
  assert.deepEqual([10899, 10900, 13100, 13101].map((amount) => pricePosition(amount, reference())),
    ['low', 'within', 'within', 'high']);
  assert.deepEqual(reference({ photo: 'different-image', model: 'unrecognized', brand: 'unknown' }), reference());
});

test('condition and ANC matter, and unsupported connection is an explicit fallback', () => {
  assert.notDeepEqual(reference({ condition: 'used_damaged' }), reference());
  assert.notDeepEqual(reference({ anc: 'no' }), reference());
  assert.equal(reference({ connection: '有線' }).basis, '一部の条件で概算');
  assert.notDeepEqual(reference({ anc: '' }), reference({ anc: 'no' }));
});

test('missing body or condition, faulty and non-headphones do not get demo bands', () => {
  for (const change of [{ category: 'other' }, { itemKind: '' }, { itemKind: 'other' },
    { condition: '' }, { operation: 'faulty' }]) {
    assert.equal(reference(change), null);
  }
  assert.equal(demoHeadphonePriceReference({ kind: 'observed' }, input), null);
});
