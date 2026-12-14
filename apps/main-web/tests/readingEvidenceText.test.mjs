import { test } from 'node:test';
import assert from 'node:assert/strict';
import { citedEvidenceExcerpts, normalizeEvidenceText, normalizedTextWithOffsets, joinEvidenceText } from '../src/features/reading/readingEvidenceText.ts';

test('broad evidence narrows to verified editorial citations, retaining original punctuation and omitted clauses', () => {
  const source = 'Ships use computers today. The Romans were land-based people, who learned to build ships from the Greeks and the Egyptians. Trade grew.';
  assert.deepEqual(citedEvidenceExcerpts(source, 'FALSE Định vị: “The Romans... learned to build ships from the Greeks and the Egyptians.” Giải thích: “Trade grew.”'),
    ['The Romans were land-based people, who learned to build ships from the Greeks and the Egyptians.']);
});

test('evidence never invents a quote from a translation, paraphrase or missing ellipsis fragment', () => {
  const source = 'Ships use computers today. The Romans learned to build ships from the Greeks.';
  assert.deepEqual(citedEvidenceExcerpts(source, 'Giải thích: “The Romans learned to build ships from the Greeks.”'), []);
  assert.deepEqual(citedEvidenceExcerpts(source, '“Romans taught shipbuilding to the Greeks.”'), []);
  assert.deepEqual(citedEvidenceExcerpts(source, '“The Romans... learned from the Egyptians.”'), []);
});

test('several matching editorial citations remain separate evidence excerpts', () => {
  const source = 'Students read the same material. Readers on print were superior in their comprehension. Other details.';
  assert.deepEqual(citedEvidenceExcerpts(source, 'Định vị: “Students read the same material”; “superior in their comprehension.” Giải thích: Đối chiếu.'),
    ['Students read the same material.', 'superior in their comprehension.']);
});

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
