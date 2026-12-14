import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vocabularyExample } from '../src/features/flashcards/vocabularyExample.ts';

function example(text, term, occurrence = 0) {
  const start = text.indexOf(term, occurrence);
  return vocabularyExample(text, start, start + term.length);
}

test('Listening keeps the complete sentence around architectural without neighbouring instructions', () => {
  const sentence = 'Well, last week we looked at some of the architectural features of modern house design.';
  const text = `Now answer questions 31 to 40. Good morning, everyone. ${sentence} And today we look at airports.`;
  assert.equal(example(text, 'architectural'), sentence);
});

test('Reading retains a long sentence, including both ends beyond the old 80-character anchors', () => {
  const sentence = `Shipbuilding today ${'depends on careful planning and expertise, '.repeat(5)}uses sophisticated tools ${'to improve reliability and quality, '.repeat(5)}and remains a demanding discipline.`;
  assert.equal(example(`Earlier methods differed. ${sentence} A later paragraph follows.`, 'sophisticated'), sentence);
});

test('the selected occurrence determines the example for repeated words', () => {
  const text = 'Design changed. Another design became popular. Last sentence.';
  assert.equal(example(text, 'design'), 'Another design became popular.');
  assert.equal(example(text, 'Design'), 'Design changed.');
});

test('keeps titles, decimal numbers, quotes and all sentences spanned by a selection', () => {
  assert.equal(example('Before. Mr. Shriver booked 2.5 weeks. After.', 'Shriver'), 'Mr. Shriver booked 2.5 weeks.');
  assert.equal(example('Before. “The roof is curved!” After.', 'roof'), '“The roof is curved!”');
  const text = 'First sentence. Second sentence! Third sentence.';
  assert.equal(vocabularyExample(text, text.indexOf('sentence'), text.indexOf('!') + 1), 'First sentence. Second sentence!');
});

test('preserves paragraph fragments and normalizes whitespace only after resolving offsets', () => {
  assert.equal(example('A final description without punctuation', 'description'), 'A final description without punctuation');
  assert.equal(example('Before. The\n\n architectural   features matter. After.', 'architectural'), 'The architectural features matter.');
});

test('never silently cuts overlong sentences or accepts invalid offsets', () => {
  assert.equal(example(`The ${'long '.repeat(500)}sentence ends.`, 'sentence'), '');
  assert.equal(vocabularyExample('Text.', -1, 2), '');
  assert.equal(vocabularyExample('Text.', 0, 20), '');
  assert.equal(vocabularyExample('Text.', 2, 2), '');
});
