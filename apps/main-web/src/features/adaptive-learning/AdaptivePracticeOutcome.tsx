"use client";

import Link from "next/link";
import type { AdaptiveJourney } from "@ielts/contracts";
import { journeyApi, mastery, useJourneyRequest } from "./journeyData";
import styles from "./LearningJourney.module.css";

/** Reuses the existing result/grade flow; viewing this never creates a new attempt. */
export function AdaptivePracticeOutcome({ attemptId }: { attemptId: string }) {
  const request = useJourneyRequest<AdaptiveJourney>(
    `${journeyApi}/journey/refresh`,
    0,
    "POST",
  );
  if (request.loading)
    return (
      <p className={styles.caption} role="status">
        Đang đồng bộ bằng chứng học tập…
      </p>
    );
  if (request.error)
    return (
      <p className={styles.caption}>
        Chưa tải được cập nhật hành trình.{" "}
        <Link href="/student/journey?view=progress">
          Mở hành trình để thử lại →
        </Link>
      </p>
    );
  const completed = request.data?.profile.recommendations.find(
    (r) => r.practiceAttemptId === attemptId && r.status === "COMPLETED",
  );
  if (!completed) return null;
  return (
    <section className={styles.resultOutcome}>
      <div>
        <span className={styles.eyebrow}>
          Bài luyện thích ứng đã hoàn thành
        </span>
        <h2>
          {request.data!.graph.components.find(
            (c) => c.code === completed.componentCode,
          )?.name ?? "Cập nhật kiến thức"}
        </h2>
        <p>
          {completed.masteryBefore != null && completed.masteryAfter != null
            ? `${mastery(completed.masteryBefore)} trước luyện → ${mastery(completed.masteryAfter)} sau luyện`
            : "Kết quả bài luyện đã được ghi nhận trong hành trình."}
        </p>
      </div>
      <Link
        className={styles.primaryButton}
        href={`/student/journey?view=progress&tab=history&attemptId=${attemptId}`}
      >
        Xem cập nhật cùng Spellie →
      </Link>
    </section>
  );
}
