import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mapping = JSON.parse(readFileSync(new URL("../src/features/student-hub/navbarMascotMapping.json", import.meta.url), "utf8"));

assert.deepEqual(
  Object.fromEntries(mapping.navigation.map(({ id, pose }) => [id, pose])),
  {
    overview: "welcome",
    placement: "examiner",
    assignments: "feedback",
    practice: "writing",
    vocabulary: "reading",
    courses: "teacher",
    progress: "celebration",
  },
);
assert.equal(mapping.animation.hover_crossfade_ms, 320);
assert.equal(mapping.animation.leave_delay_ms, 80);

console.log("Spellie navbar mapping is valid.");
