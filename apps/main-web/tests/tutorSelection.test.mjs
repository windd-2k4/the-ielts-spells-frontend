import assert from "node:assert/strict";
import test from "node:test";
import { availableTutorModel, initializeTutorModel, selectTutorSource } from "../src/features/ai-tutor/tutorSelection.ts";

const system = { source: "SYSTEM", provider: "OPENAI", model: "system-model" };
const personal = { source: "PERSONAL", provider: "OPENAI", model: "personal-model" };

test("a new chat prefers the connected personal provider and respects switching back to system", () => {
  const bee = { source: "PERSONAL", provider: "BEEKNOEE", model: "bee-tok/deepseek-v4.1-flash-1214" };
  assert.equal(initializeTutorModel({}, [system, bee]), bee);
  assert.equal(initializeTutorModel({ source: "SYSTEM" }, [system, bee]), system);
  assert.equal(initializeTutorModel({}, [system]), system);
});

test("a delayed options initialization preserves the latest explicit Personal choice", () => {
  assert.equal(initializeTutorModel(personal, [system, personal]), personal);
  assert.equal(initializeTutorModel(personal, [system]), personal);
});

test("revoking Personal availability disables its model without selecting System", () => {
  assert.equal(availableTutorModel(personal, [system]), undefined);
  assert.equal(initializeTutorModel(personal, [system]).source, "PERSONAL");
});

test("removing an explicitly chosen model does not pick a different model from that source", () => {
  const alternate = { ...personal, model: "another-approved-model" };
  assert.equal(availableTutorModel(personal, [system, alternate]), undefined);
  assert.equal(initializeTutorModel(personal, [alternate]), personal);
});

test("initial model selection stays within the requested credential source", () => {
  assert.deepEqual(initializeTutorModel({ source: "PERSONAL" }, [system, personal]), personal);
  assert.deepEqual(initializeTutorModel({ source: "SYSTEM" }, [personal]), { source: "SYSTEM" });
});

test("an explicit source change chooses an available model from exactly that source", () => {
  assert.deepEqual(selectTutorSource("PERSONAL", [system, personal]), personal);
  assert.deepEqual(selectTutorSource("SYSTEM", [system, personal]), system);
});

test("an unavailable explicitly requested source remains unavailable", () => {
  const selected = selectTutorSource("PERSONAL", [system]);
  assert.deepEqual(selected, { source: "PERSONAL" });
  assert.equal(availableTutorModel(selected, [system]), undefined);
});
