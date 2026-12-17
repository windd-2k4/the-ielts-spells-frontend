import assert from "node:assert/strict";
import { journeyGuidance, mastery } from "../src/features/adaptive-learning/journeyGuidance.ts";

const journey = {
  profile: { enabled: true, knowledgeStates: [], recommendations: [], recentMistakes: [] },
  nextPractice: null,
  graph: { components: [], relations: [], threshold: .75 },
};
assert.equal(mastery(undefined), "—");
assert.equal(mastery(.7499), "74,99%");
assert.equal(journeyGuidance(journey).mood, "empty");
assert(!journeyGuidance(journey).message.includes("0%"));
assert.equal(journeyGuidance({ ...journey, profile: { ...journey.profile, enabled: false } }).mood, "waiting");
const known = { ...journey, profile: { ...journey.profile, knowledgeStates: [{ componentCode: "reading.main-idea", masteryProbability: .4, evidenceCount: 2 }] } };
assert.equal(journeyGuidance(known).mood, "thinking");
for (const evidenceCount of [0,1]) {
  const sparse = {...known,profile:{...known.profile,knowledgeStates:[{componentCode:"reading.main-idea",masteryProbability:.4,evidenceCount}]}};
  assert.equal(journeyGuidance(sparse).mood,"empty");
  assert(!journeyGuidance(sparse).message.includes("40%"));
}
const next = { ...known, nextPractice: { componentName: "Xác định ý chính", masteryProbability: .4, evidenceCount: 2 } };
assert.equal(journeyGuidance(next).mood, "guiding");
assert(journeyGuidance(next).message.includes("40%"));
assert(journeyGuidance(next).message.includes("2 câu"));
assert(journeyGuidance(next).message.includes("Bằng chứng còn ít"));
const complete = { completedAt: "2026-12-04T07:00:00Z", componentName: "Xác định ý chính", masteryBefore: .4, masteryAfter: .52, evidenceCountAfter:5, confirmationEvidenceThreshold:5 };
assert.equal(journeyGuidance(next, complete).mood, "celebrating");
assert(journeyGuidance(next, complete).message.includes("40% trước luyện → 52% sau luyện"));
assert.equal(journeyGuidance(next, { ...complete, masteryAfter: .3 }).mood, "encouraging");
assert(!journeyGuidance(next, { ...complete, masteryAfter: .3 }).message.includes("Bạn đã tiến"));
assert(journeyGuidance(next, { ...complete, masteryBefore: .7, masteryAfter: .76 }).message.includes("vượt ngưỡng 75%"));
assert.equal(journeyGuidance(next, { ...complete, masteryBefore: null }).mood, "guiding");
console.log("PASS: factual companion guidance for unknown, disabled, sparse evidence, recommendation, improvement, decline and threshold crossing.");
