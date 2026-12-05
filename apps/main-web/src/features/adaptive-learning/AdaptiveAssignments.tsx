"use client";

import { LearningJourney } from "./LearningJourney";
import { Suspense } from "react";

/** Keeps the existing assignment filter as a quick entry to the full journey. */
export function AdaptiveAssignments({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  return (
    <Suspense fallback={<p role="status">Đang mở hành trình học tập…</p>}>
      <LearningJourney embedded={embedded} />
    </Suspense>
  );
}
