// Manually checked Japanese manufacturer listings. These figures are display-only.
const checkedOn = '2026-12-11';
const ankerShipping = '直販の通常条件では税込4,000円以上で送料無料。配送可否は届け先で確認。';
const sonyShipping = '直販の通常送料は550円（税込）。送料無料表示などの例外あり。';
const sellerGuides = {
  anker: 'https://www.ankerjapan.com/pages/delivery',
  sony: 'https://www.sony.jp/store/guide/shopping/delivery.html',
};
const sources = new Map([
  ['Anker Soundcore Life Q30', {
    priceJpy: 8990,
    variant: '初代・ブラック A3028011',
    sourceUrl: 'https://www.ankerjapan.com/products/a3028011',
    seller: 'Anker Japan公式',
    shipping: ankerShipping,
    shippingUrl: sellerGuides.anker,
  }],
  ['Anker Soundcore Life Q35', {
    priceJpy: 9990,
    variant: 'ネイビー A3027032',
    sourceUrl: 'https://www.ankerjapan.com/products/a3027',
    seller: 'Anker Japan公式',
    shipping: ankerShipping,
    shippingUrl: sellerGuides.anker,
  }],
  ['Anker Soundcore Space One', {
    priceJpy: 10990,
    variant: 'ブラック A3035011',
    sourceUrl: 'https://www.ankerjapan.com/products/a3035?variant=43261298639009',
    seller: 'Anker Japan公式',
    shipping: ankerShipping,
    shippingUrl: sellerGuides.anker,
  }],
  ['Anker Soundcore Space Q45', {
    priceJpy: 14990,
    variant: 'ブラック A3040011',
    sourceUrl: 'https://www.ankerjapan.com/products/A3040',
    seller: 'Anker Japan公式',
    shipping: ankerShipping,
    shippingUrl: sellerGuides.anker,
  }],
  ['Sony WH-CH520', {
    priceJpy: 6600,
    variant: 'WH-CH520・掲載型番共通',
    sourceUrl: 'https://www.sony.jp/headphone/products/WH-CH520/index.html',
    seller: 'ソニーストア',
    shipping: sonyShipping,
    shippingUrl: sellerGuides.sony,
  }],
  ['Sony WH-1000XM5', {
    priceJpy: 56100,
    variant: 'WH-1000XM5・掲載型番共通',
    sourceUrl: 'https://www.sony.jp/headphone/products/WH-1000XM5/',
    seller: 'ソニーストア',
    shipping: sonyShipping,
    shippingUrl: sellerGuides.sony,
  }],
].map(([title, data]) => [title + ' ワイヤレスヘッドホン', Object.freeze({ ...data, checkedOn })]));

export function newHeadphonePrice(item) {
  if (item.demo !== true || item.category !== 'headphones' || item.attributes?.item_kind !== '本体') {
    return undefined;
  }
  return sources.get(item.name);
}
