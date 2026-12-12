// Synthetic yen-denominated examples for testing the listing UI.
const CLEAN = '中古・目立つ傷なし';
const SAMPLES = [
  { category: 'bass', label: 'Squier ジャズベース 4弦', names: ['Squier ジャズベース'],
    condition: CLEAN, prices: [23000, 25500, 27000, 29000, 31500, 35000] },
  { category: 'headphones', label: 'Sony MDR-7506', names: ['MDR-7506'],
    condition: CLEAN, prices: [4500, 5200, 5800, 6200, 6800, 7600] },
  { category: 'clothing', label: 'ユニクロ デニム', names: ['UNIQLO デニム'],
    condition: CLEAN, prices: [900, 1200, 1500, 1700, 2100, 2500] },
  { category: 'books', label: '星空観察入門', names: [],
    condition: CLEAN, prices: [450, 600, 750, 850, 1000, 1150] },
  { category: 'home', label: '白い陶器のマグカップ', names: [],
    condition: CLEAN, prices: [500, 650, 800, 950, 1100, 1300] },
];

function nameKey(name) {
  return name.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
}

export function summarizePrices(prices) {
  const sorted = prices.filter((price) => Number.isFinite(price) && price > 0).sort((a, b) => a - b);
  if (sorted.length < 4) return null;
  function quantile(fraction) {
    const index = (sorted.length - 1) * fraction;
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
  }
  return { count: sorted.length, lower: quantile(.25), median: quantile(.5), upper: quantile(.75) };
}

export function listingReference(category, name, condition) {
  const query = nameKey(name);
  const sample = SAMPLES.find((entry) => entry.category === category && entry.condition === condition
    && [entry.label, ...entry.names].some((alias) => nameKey(alias) === query));
  if (!sample) return null;
  const { lower, upper, ...summary } = summarizePrices(sample.prices);
  return { ...summary, lower: Math.round(lower), upper: Math.round(upper), label: sample.label };
}

export function priceLabel(price, { lower, upper }) {
  if (price === null) return '価格を入力するか、スライダーを動かしてください。';
  if (price < lower) return '参考帯より低い';
  if (price > upper) return '参考帯より高い';
  return '参考帯内';
}
