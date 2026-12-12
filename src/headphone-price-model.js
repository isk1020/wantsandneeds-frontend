const tracks = {
  sold: '国内中古成約価格',
  used_shop_ask: '国内中古店の提示価格（成約ではない）',
};
const shippingLabels = { included: '税込・送料込み', buyer_pays_known: '税込・送料別' };
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', dateStyle: 'short' });
const featureKey = /^(used_clean|used_damaged)\|(wired|bluetooth)\|(yes|no)$/;
const maxPrice = 100000000;

function isoDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const result = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(result) && new Date(result).toISOString().slice(0, 10) === value ? result : NaN;
}

export function validHeadphonePriceModel(model) {
  if (!model || model.version !== 1 || model.kind !== 'observed' ||
      model.market !== 'JP' || model.currency !== 'JPY' || model.taxBasis !== 'included' ||
      !Object.hasOwn(tracks, model.track) || !Object.hasOwn(shippingLabels, model.shipping) ||
      !/^JP-(0[1-9]|[1-3][0-9]|4[0-7])$/.test(model.deliveryArea)) return false;
  const window = isoDay(model.validThrough) - isoDay(model.asOf);
  if (!(window > 0 && window <= 30 * 86400000) || !model.cells || typeof model.cells !== 'object') return false;
  const cells = Object.entries(model.cells);
  return cells.length > 0 && cells.every(([key, cell]) => {
    if (!featureKey.test(key) || !cell || typeof cell !== 'object') return false;
    const { lower, upper, estimate, count, testCount, testMAE } = cell;
    return [lower, upper, estimate, count, testCount].every(Number.isSafeInteger) &&
      lower > 0 && lower < upper && lower <= estimate && estimate <= upper && upper <= maxPrice &&
      count >= 30 && testCount >= 12 && Number.isFinite(testMAE) && testMAE >= 0;
  });
}

export function headphonePriceReference(model, { category, condition, operation, itemKind, connection, anc },
  today = dateFormat.format(new Date())) {
  if (category !== 'headphones' || operation !== 'working' || itemKind !== 'body' ||
      !validHeadphonePriceModel(model) || !Number.isFinite(isoDay(today)) ||
      today < model.asOf || today > model.validThrough) return null;

  const connectionKey = connection === '有線' ? 'wired' : connection === 'Bluetooth' ? 'bluetooth' : '';
  const key = [condition, connectionKey, anc].join('|');
  if (!Object.hasOwn(model.cells, key)) return null;
  const cell = model.cells[key];
  return { lower: cell.lower, upper: cell.upper,
    label: tracks[model.track], basis: shippingLabels[model.shipping] };
}

export function pricePosition(amount, reference) {
  if (amount === null || !reference) return 'unknown';
  if (amount < reference.lower) return 'low';
  return amount > reference.upper ? 'high' : 'within';
}
