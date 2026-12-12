import assert from 'node:assert/strict';
import test from 'node:test';
import { filterAdditionalQuestions } from '../src/listing-questions.js';

test('clothing suppresses the AI copy of Size, allowing distinct measurements', () => {
  const questions = ['サイズ', 'サイズ？', ' サイズ? ', '平置き採寸', 'サイズ感', 'サイズ(実寸)？', '表記サイズ'];
  const fields = [{ key: 'size', label: 'サイズ' }];
  assert.deepEqual(filterAdditionalQuestions(questions, fields),
    ['平置き採寸', 'サイズ感', 'サイズ(実寸)？', '表記サイズ']);
  assert.deepEqual(fields, [{ key: 'size', label: 'サイズ' }]);
});

test('only labels from the currently selected category are suppressed', () => {
  const questions = ['サイズ？', '平置き採寸', '動作?'];
  const comparisonFields = [{ id: 'operation', label: '動作' }];
  const clothing = [{ key: 'size', label: 'サイズ' }, ...comparisonFields];
  const books = [...comparisonFields];
  assert.deepEqual(filterAdditionalQuestions(questions, clothing), ['平置き採寸']);
  assert.deepEqual(filterAdditionalQuestions(questions, books), ['サイズ？', '平置き採寸']);
  assert.deepEqual(filterAdditionalQuestions(questions, clothing), ['平置き採寸']);
  assert.deepEqual(questions, ['サイズ？', '平置き採寸', '動作?']);
});
