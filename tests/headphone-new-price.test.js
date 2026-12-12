import assert from 'node:assert/strict';
import test from 'node:test';
import { newHeadphonePrice } from '../src/headphone-new-price.js';

const body = {
  demo: true,
  category: 'headphones',
  name: 'Anker Soundcore Life Q30 ワイヤレスヘッドホン',
  price: 7900,
  attributes: { item_kind: '本体' },
};

test('uses only the exact demo body and retains the purchase price', () => {
  const display = newHeadphonePrice(body);
  assert.equal(display.priceJpy, 8990);
  assert.equal(body.price, 7900);
  assert.match(display.variant, /初代.*A3028011/);
  assert.equal(display.checkedOn, '2026-12-11');
  assert.equal(new URL(display.sourceUrl).hostname, 'www.ankerjapan.com');
});

test('skips other editions, cases, normal listings, and unsupported models', () => {
  for (const item of [
    { ...body, name: 'Anker Soundcore Life Q30 第2世代 ワイヤレスヘッドホン' },
    { ...body, attributes: { item_kind: '付属品のみ' } },
    { ...body, demo: false },
    { ...body, category: 'electronics' },
    { ...body, name: 'Sony WH-1000XM4 ワイヤレスヘッドホン' },
    { ...body, name: 'Sony WH-CH720N ワイヤレスヘッドホン' },
  ]) assert.equal(newHeadphonePrice(item), undefined);
});
