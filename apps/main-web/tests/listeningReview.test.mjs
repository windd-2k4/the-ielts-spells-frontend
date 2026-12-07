import test from "node:test";
import assert from "node:assert/strict";
import { listeningReviewSource, sectionReviewTimestamp } from "../src/features/reading/listeningReview.ts";

test("legacy full and per-part audio remain the review source when no override exists", () => {
  for (const audioMode of [undefined, "FULL_AUDIO", "PER_PART"]) {
    assert.equal(listeningReviewSource({ audioMode, audioUrl: "legacy.mp3" }).url, "legacy.mp3");
  }
});
test("review media selects the section recording without modifying exam media", () => {
  const section = { audioUrl: "full.mp3", reviewAudio: { url: "p2.mp3", filename: "P2" } };
  assert.equal(listeningReviewSource(section).url, "p2.mp3");
  assert.equal(section.audioUrl, "full.mp3");
});
test("section-local seeking uses stable question keys and never inherits global offsets", () => {
  const group = { answerConfig: { questionTimestamps: { 11: "12:13" }, questionReviewTimestamps: { 11: "01:13", stable: "01:14" } } };
  assert.equal(sectionReviewTimestamp(group, "q11", 11), 73);
  assert.equal(sectionReviewTimestamp(group, "stable", 11), 74);
  assert.equal(sectionReviewTimestamp(group, "q12", 12), null);
  assert.equal(sectionReviewTimestamp({ answerConfig: { questionReviewTimestamps: { 11: "01:99" } } }, "q11", 11), null);
});

test("section-local timestamps seek the correct Part inside a shared full recording", () => {
  const group = { answerConfig: { reviewAudioOffsetSeconds: 498.9, questionReviewTimestamps: { 11: "01:16" } } };
  assert.equal(sectionReviewTimestamp(group, "q11", 11), 574.9);
});
