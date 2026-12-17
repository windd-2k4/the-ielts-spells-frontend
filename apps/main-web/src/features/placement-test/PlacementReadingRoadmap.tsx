"use client";

import type { AdaptiveJourney } from "@ielts/contracts";
import {
  ArrowRight,
  BookOpenText,
  ChartLineUp,
  Compass,
  Flag,
  Info,
  Plant,
  ArrowCounterClockwise,
  Sparkle,
  TrendUp,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiFetch } from "@/lib/api";
import { journeyApi, useJourneyRequest } from "../adaptive-learning/journeyData";
import { NextPractice } from "../adaptive-learning/LearningJourney";
import { ReadingGoalGap } from "../adaptive-learning/ReadingGoalGap";
import { RequestState } from "../adaptive-learning/MistakeNotebook";
import journeyStyles from "../adaptive-learning/LearningJourney.module.css";
import { KnowledgeMountain } from "./KnowledgeMountain";
import styles from "./PlacementReadingRoadmap.module.css";

/** Same learner-owned engine and practice start command as the Reading journey. */
export function PlacementReadingRoadmap() {
  const router = useRouter();
  const [revision, setRevision] = useState(0);
  const journey = useJourneyRequest<AdaptiveJourney>(`${journeyApi}/journey/refresh`, revision, "POST");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");

  async function start() {
    if (!journey.data?.nextPractice || starting) return;
    setStarting(true);
    setStartError("");
    try {
      const result = await apiFetch<{ attemptId: string; href: string }>(
        `${journeyApi}/recommendations/${journey.data.nextPractice.id}/start`,
        { method: "POST" },
      );
      router.push(result.href);
    } catch (error) {
      setStartError(error instanceof Error ? error.message : "Chưa mở được bài luyện. Hãy thử lại.");
    } finally {
      setStarting(false);
    }
  }

  const chartItems = (journey.data?.priorities ?? []).slice(0, 5);
  const threshold = journey.data?.graph.threshold ?? 0.75;
  const thresholdPct = Math.round(threshold * 100);

  return (
    <section
      id="placement-reading-roadmap"
      data-placement-roadmap=""
      className={`${journeyStyles.journey} ${styles.roadmap}`}
      aria-labelledby="placement-reading-roadmap-title"
    >
      <header className={styles.header}>
        <span className={styles.headerIcon}>
          <Compass size={22} weight="duotone" aria-hidden="true" />
        </span>
        <div>
          <h2 id="placement-reading-roadmap-title">Lộ trình Reading dành cho bạn</h2>
          <p>Từ kết quả đầu vào đến bài luyện tiếp theo.</p>
        </div>
        <Link className={styles.openJourneyBtn} href="/student/journey?view=today">
          <Sparkle size={15} weight="duotone" aria-hidden="true" />
          Mở hành trình
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </header>

      <ReadingGoalGap compact key={revision} />
      <RequestState {...journey} retry={() => setRevision((value) => value + 1)} />
      {startError && (
        <p className={journeyStyles.error} role="alert">
          {startError}
        </p>
      )}

      {journey.data &&
        !journey.loading &&
        !journey.error &&
        (journey.data.profile.enabled ? (
          <div className={styles.layout}>
            <NextPractice spellie
              journey={journey.data}
              busy={starting}
              start={() => void start()}
              className={styles.firstPractice}
              startLabel="Bắt đầu bài luyện đầu tiên"
            />

            {/* Biểu đồ phát triển & mức độ thành thạo kiến thức */}
            <section className={styles.growthCard} aria-label="Biểu đồ phát triển kiến thức Reading">
              <div className={styles.growthHeader}>
                <div className={styles.growthTitle}>
                  <TrendUp size={18} weight="duotone" aria-hidden="true" />
                  <h3>Biểu đồ phát triển kiến thức</h3>
                </div>
                <span className={styles.thresholdBadge}>Ngưỡng đạt {thresholdPct}%</span>
              </div>

              {chartItems.length > 0 ? (
                <KnowledgeMountain items={chartItems} threshold={threshold} />
              ) : (
                <div className={styles.growthEmpty}>
                  <img src="/images/spellie-v2/spellie_owl_encouraging.webp" width="44" height="44" alt="" />
                  <p>Hoàn thành bài luyện đầu tiên để hệ thống vẽ biểu đồ tiến bộ theo từng kiến thức.</p>
                </div>
              )}

              <div className={styles.growthFooter}>
                <img src="/images/spellie-v2/spellie_owl_teacher.webp" width="32" height="32" alt="" />
                <span>Spellie cập nhật biểu đồ tự động sau mỗi bài luyện được chấm.</span>
              </div>
            </section>

            <section className={styles.priorities} aria-labelledby="placement-reading-priorities-title">
              <div className={styles.prioritiesHead}>
                <h3 id="placement-reading-priorities-title">
                  <Flag size={18} weight="duotone" aria-hidden="true" />
                  Kiến thức ưu tiên
                </h3>
                <Link className={styles.progressLink} href="/student/journey?view=progress">
                  <ChartLineUp size={16} aria-hidden="true" />
                  Xem toàn bộ kiến thức
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {journey.data.priorities.length ? (
                <ol className={styles.priorityList}>
                  {journey.data.priorities.slice(0, 3).map((priority, index) => {
                    const assessed = priority.evidenceCount >= 2 && priority.mastery != null;
                    const status = !assessed
                      ? "Chưa đánh giá"
                      : priority.assessmentStatus === "PROVISIONAL"
                      ? "Sơ bộ"
                      : priority.reviewReason
                      ? "Ôn lại đến hạn"
                      : priority.mastery >= threshold
                      ? "Đã đạt ngưỡng"
                      : "Cần luyện";
                    const Icon = !assessed
                      ? Info
                      : priority.assessmentStatus === "PROVISIONAL"
                      ? Plant
                      : priority.reviewReason
                      ? ArrowCounterClockwise
                      : BookOpenText;
                    return (
                      <li key={priority.componentCode}>
                        <span className={styles.stepNumber} aria-hidden="true">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <strong>{priority.componentName}</strong>
                          <span className={styles.status}>
                            <Icon size={14} weight="duotone" aria-hidden="true" />
                            {status}
                          </span>
                          <small>
                            {assessed
                              ? `${priority.evidenceCount} câu làm bằng chứng`
                              : "Cần ít nhất 2 bằng chứng để đánh giá"}
                          </small>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className={styles.empty}>
                  Chưa có kiến thức ưu tiên. Hệ thống cần đủ bằng chứng hoặc kiến thức đến hạn ôn lại để sắp xếp.
                </p>
              )}
            </section>
          </div>
        ) : (
          <p className={styles.empty} role="status">
            Đề xuất Reading đang tạm tắt. Bạn có thể xem lại kết quả hoặc quay lại hành trình sau.
          </p>
        ))}

      <p className={styles.note}>
        <Info size={16} aria-hidden="true" />
        Lộ trình hiện chỉ áp dụng cho Reading và thay đổi sau các bài đã nộp, chấm. Mastery là ước lượng kiến thức, không phải band IELTS; không phải cam kết tăng band theo thời gian.
      </p>
    </section>
  );
}
