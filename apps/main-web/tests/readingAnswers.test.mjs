import test from "node:test";
import assert from "node:assert/strict";
import { isAnswered, answerValues, cleanDisplayText } from "../src/features/reading/readingFormat.ts";

test("shared multi-choice selections do not mark unfilled numbered slots as answered", () => {
  const values = ["B"];
  assert.equal(isAnswered({ value: "B", values }), true);
  assert.equal(isAnswered({ value: "", values }), false);
  assert.deepEqual(answerValues({ value: "", values }), values);
  assert.equal(isAnswered({ values }), true);
  assert.equal(isAnswered(undefined), false);
});

test("explanation text decodes escaped arrows and retains full text", () => { assert.equal(cleanDisplayText("Giải thích\n=&gt; Đáp án &amp; lý do"), "Giải thích\n=> Đáp án & lý do"); });
