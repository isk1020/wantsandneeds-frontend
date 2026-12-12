function labelKey(label) {
  return label.trim().replace(/[?？]+$/u, '').trimEnd();
}

export function filterAdditionalQuestions(questions, fixedFields) {
  const fixedLabels = new Set(fixedFields.map(({ label }) => labelKey(label)));
  return questions.filter((label) => !fixedLabels.has(labelKey(label)));
}
