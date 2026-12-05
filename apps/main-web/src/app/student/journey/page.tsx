import { Suspense } from "react";
import { LearningJourney } from "@/features/adaptive-learning/LearningJourney";

export default function StudentJourneyPage() {
  return (
    <Suspense fallback={<p role="status">Đang mở hành trình học tập…</p>}>
      <LearningJourney />
    </Suspense>
  );
}
