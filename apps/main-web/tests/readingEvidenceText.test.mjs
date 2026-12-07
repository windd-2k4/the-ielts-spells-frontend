import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEvidenceText, normalizedTextWithOffsets, joinEvidenceText } from '../src/features/reading/readingEvidenceText.ts';

test('evidence matches punctuation spacing and smart apostrophes while retaining original offsets', () => {
  const text = 'Speaker: It’s a quality trip, we have experience.';
  const quote = "It's a quality trip , we have experience.";
  const source = normalizedTextWithOffsets(text), needle = normalizeEvidenceText(quote);
  const start = source.normalized.indexOf(needle);
  assert.ok(start >= 0);
  assert.equal(text.slice(source.starts[start], source.ends[start + needle.length - 1]), 'It’s a quality trip, we have experience.');
});

test('normalization does not equate paraphrased evidence with transcript wording', () => {
  assert.notEqual(normalizeEvidenceText('The air was fresh.'), normalizeEvidenceText('They expected fresh air.'));
});

test('multi-speaker quotes retain exact textContent positions across paragraph boundaries', () => {
  const segments = [{ text: 'Jeff: A new word.', startsBlock: true }, { text: 'Marta:', startsBlock: true }, { text: 'Worth learning.', startsBlock: false }];
  const source = joinEvidenceText(segments);
  assert.equal(source.text, 'Jeff: A new word. Marta: Worth learning.');
  const start = source.text.indexOf('Marta'), end = source.text.length;
  assert.equal(segments.map(s => s.text).join('').slice(source.offsets[start], source.offsets[end - 1] + 1), 'Marta:Worth learning.');
});
