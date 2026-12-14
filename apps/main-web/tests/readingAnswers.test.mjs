import test from "node:test";
import assert from "node:assert/strict";
import { isAnswered, answerValues, canonicalReadingBooleanAnswer, cleanDisplayText, formatReadingAnswerValue } from "../src/features/reading/readingFormat.ts";

test("boolean answer submissions use the server enum and display human-readable NOT GIVEN", () => {
  for (const value of ["NOT GIVEN", "NOT_GIVEN", " not   given "]) {
    assert.equal(canonicalReadingBooleanAnswer(value), "NOT_GIVEN");
  }
  assert.equal(canonicalReadingBooleanAnswer("false"), "FALSE");
  assert.equal(canonicalReadingBooleanAnswer("yes"), "YES");
  assert.equal(formatReadingAnswerValue("NOT_GIVEN"), "NOT GIVEN");
});

test("shared multi-choice selections do not mark unfilled numbered slots as answered", () => {
  const values = ["B"];
  assert.equal(isAnswered({ value: "B", values }), true);
  assert.equal(isAnswered({ value: "", values }), false);
  assert.deepEqual(answerValues({ value: "", values }), values);
  assert.equal(isAnswered({ values }), true);
  assert.equal(isAnswered(undefined), false);
});

test("explanation text decodes escaped arrows and retains full text", () => { assert.equal(cleanDisplayText("Giải thích\n=&gt; Đáp án &amp; lý do"), "Giải thích\n=> Đáp án & lý do"); });
