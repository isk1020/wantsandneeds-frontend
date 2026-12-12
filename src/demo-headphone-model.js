// The order is part of the model: keep the item's condition, then prefer ANC,
// operation and connection where the training data has enough matching rows.
export const demoFeatureSubsets = [
  ['anc', 'operation', 'connection'],
  ['anc', 'operation'],
  ['anc', 'connection'],
  ['operation', 'connection'],
  ['anc'],
  ['operation'],
  ['connection'],
  [],
];

export function demoConditions({ condition, operation, connection, anc }) {
  return {
    condition: ['new', 'used_clean', 'used_damaged'].includes(condition) ? condition : '',
    operation: ['working', 'untested'].includes(operation) ? operation : '',
    connection: connection === 'Bluetooth' ? 'bluetooth' : connection === '有線' ? 'wired' : '',
    anc: ['yes', 'no'].includes(anc) ? anc : '',
  };
}

export function demoGroupKey(features, subset) {
  if (!features.condition || !subset.every((field) => features[field])) return null;
  return [features.condition, ...subset.map((field) => field + ':' + features[field])].join('|');
}

export function matchDemoPriceGroup(model, features) {
  if (model?.kind !== 'headphone-demo-v1') return null;
  const requested = demoFeatureSubsets[0].filter((field) => features[field]).length;
  for (const subset of demoFeatureSubsets) {
    const key = demoGroupKey(features, subset);
    if (key && Object.hasOwn(model.groups, key)) {
      return { ...model.groups[key], approximate: subset.length < requested };
    }
  }
  return null;
}

export function demoHeadphonePriceReference(model, input) {
  if (input.category !== 'headphones' || input.itemKind !== 'body' || input.operation === 'faulty') return null;
  const group = matchDemoPriceGroup(model, demoConditions(input));
  if (!group) return null;
  return {
    lower: group.lower,
    upper: group.upper,
    label: 'デモ価格の目安',
    basis: group.approximate ? '一部の条件で概算' : '',
  };
}
