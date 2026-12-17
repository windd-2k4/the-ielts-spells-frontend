import assert from "node:assert/strict";
import test from "node:test";
import { isFloatingTutorHidden } from "../src/features/ai-tutor/floatingTutorVisibility.ts";

test("floating chat is hidden in every active skill player and examiner", () => {
  for (const skill of ["reading", "listening", "writing", "speaking"]) {
    assert.equal(isFloatingTutorHidden(`/student/${skill}/attempts/attempt-123`), true, skill);
    assert.equal(isFloatingTutorHidden(`/student/${skill}/attempts/attempt-123/`), true, `${skill} trailing slash`);
  }
  assert.equal(isFloatingTutorHidden("/student/speaking/attempts/attempt-123/examiner"), true);
  assert.equal(isFloatingTutorHidden("/student/placement-test/mocktest"), true);
});

test("reviewing answers and results keeps floating chat available", () => {
  for (const skill of ["reading", "listening", "writing", "speaking"]) {
    assert.equal(isFloatingTutorHidden(`/student/${skill}/attempts/attempt-123/result`), false, skill);
  }
  for (const skill of ["reading", "listening"]) {
    assert.equal(isFloatingTutorHidden(`/student/${skill}/attempts/attempt-123/explanations`), false, skill);
  }
  assert.equal(isFloatingTutorHidden("/student/placement-test/result"), false);
});

test("browsing the app or choosing a practice does not hide chat", () => {
  for (const route of ["/", "/student", "/student/practice", "/student/reading", "/student/assignments", "/student/courses", "/student/settings/ai-connections", "/student/ai-tutor"]) {
    assert.equal(isFloatingTutorHidden(route), false, route);
  }
});
