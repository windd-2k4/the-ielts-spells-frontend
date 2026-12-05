"use client";

import {
  ArrowClockwise,
  ArrowRight,
  BookOpenText,
  ChartLineUp,
  Clock,
  MapTrifold,
  NotePencil,
  Sparkle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { AdaptiveJourney, AdaptiveJourneySkill } from "@ielts/contracts";
import { apiFetch } from "@/lib/api";
import { useStudentPortal } from "@/features/student-hub/StudentPortalProvider";
import {
  journeyApi,
  journeyGuidance,
  useJourneyRequest,
} from "./journeyData";
import { SpellieCompanion } from "./SpellieCompanion";
import { SkillDetail, SkillExplorer, SkillMeter } from "./SkillExplorer";
import { MistakeNotebook, RequestState } from "./MistakeNotebook";
import { JourneyProgress } from "./JourneyProgress";
import styles from "./LearningJourney.module.css";

const tabs = [
  ["today", "Hôm nay", Sparkle],
  ["skills", "Bản đồ kỹ năng", MapTrifold],
  ["practice", "Bài luyện đề xuất", BookOpenText],
  ["mistakes", "Sổ tay lỗi sai", NotePencil],
  ["progress", "Tiến bộ của tôi", ChartLineUp],
] as const;

export function LearningJourney({ embedded = false }: { embedded?: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const portal = useStudentPortal();
  const [revision, setRevision] = useState(0);
  const journey = useJourneyRequest<AdaptiveJourney>(
    `${journeyApi}/journey/refresh`,
    revision,
    "POST",
  );
  const [selected, setSelected] = useState<AdaptiveJourneySkill>();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const view = embedded
    ? "today"
    : tabs.some((t) => t[0] === params.get("view"))
      ? params.get("view")!
      : "today";
  const active = journey.data?.profile.recommendations.find(
    (r) => r.status === "ACTIVE",
  );
  async function start() {
    if (!active || starting) return;
    setStarting(true);
    setStartError("");
    try {
      const result = await apiFetch<{ attemptId: string; href: string }>(
        `${journeyApi}/recommendations/${active.id}/start`,
        { method: "POST" },
      );
      router.push(result.href);
    } catch (error) {
      setStartError(
        error instanceof Error
          ? error.message
          : "Chưa mở được bài luyện. Hãy thử lại.",
      );
    } finally {
      setStarting(false);
    }
  }
  return (
    <div data-journey="" className={`${styles.journey} ${embedded ? styles.embedded : ""}`}>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>
            {embedded
              ? "Bài tập dành cho bạn"
            : "Học tập / Hành trình cùng Spellie"}
          </span>
          <h1>
            {embedded
              ? "Bài luyện tiếp theo"
              : "Hành trình học tập cùng Spellie"}
          </h1>
          {!embedded && (
            <p>Một bước luyện tập phù hợp. Một chút hiểu mình hơn.</p>
          )}
        </div>
        <div className={styles.headerActions}>
          <button
            className={styles.iconButton}
            disabled={journey.loading || starting}
            onClick={() => setRevision((r) => r + 1)}
            aria-label="Làm mới hành trình"
          >
            <ArrowClockwise size={19} />
          </button>
          {embedded ? (
            <Link className={styles.button} href="/student/journey">
              Mở hành trình
              <ArrowRight size={16} />
            </Link>
          ) : (
            <Link className={styles.inlineLink} href="/student/history">
              Lịch sử bài làm
            </Link>
          )}
        </div>
      </header>
      {!embedded && (
        <nav className={styles.journeyNav} aria-label="Hành trình học tập">
          {tabs.map(([key, label, Icon]) => (
            <Link
              key={key}
              href={`/student/journey?view=${key}`}
              aria-current={view === key ? "page" : undefined}
            >
              <Icon size={17} />
              {label}
            </Link>
          ))}
        </nav>
      )}
      <RequestState {...journey} retry={() => setRevision((r) => r + 1)} />
      {startError && (
        <div className={styles.error} role="alert">
          <p>{startError}</p>
          <Link href="/student/practice?skill=READING">
            Chọn bài Reading khác →
          </Link>
        </div>
      )}
      {journey.data && !journey.loading && !journey.error && (
        <>
          {!journey.data.profile.enabled ? (
            <>
              <SpellieCompanion guidance={journeyGuidance(journey.data)} />
              <Link className={styles.button} href="/student/practice">
                Đến Luyện đề
                <ArrowRight size={16} />
              </Link>
            </>
          ) : (
            <>
              {(view === "today" || view === "practice") && (
                <>
                  {embedded || view === "practice" ? (
                    <NextPractice journey={journey.data} busy={starting} start={start} />
                  ) : (
                    <div className={styles.learningHero}>
                      <SpellieCompanion guidance={journeyGuidance(journey.data)} collapsible />
                      <NextPractice journey={journey.data} busy={starting} start={start} />
                    </div>
                  )}
                  {view === "today" && !embedded ? (
                    <>
                      <div className={styles.homeColumns}>
                        <section className={styles.homeSkills}>
                          <header className={styles.sectionHeading}>
                            <div>
                              <span className={styles.eyebrow}>
                                Đã có bằng chứng Reading
                              </span>
                              <h2>Khám phá năng lực của bạn</h2>
                            </div>
                            <Link
                              href="/student/journey?view=skills"
                              className={styles.inlineLink}
                            >
                              Xem bản đồ →
                            </Link>
                          </header>
                          {journey.data.profile.knowledgeStates.length ? (
                            <div className={styles.skillList}>
                              {[...journey.data.profile.knowledgeStates]
                                .sort(
                                  (a, b) =>
                                    a.masteryProbability - b.masteryProbability,
                                )
                                .slice(0, 6)
                                .map((state) => (
                                  <button
                                    className={styles.skillTile}
                                    key={state.componentCode}
                                    onClick={() => {
                                      const skill =
                                        journey.data!.graph.components.find(
                                          (c) => c.code === state.componentCode,
                                        );
                                      if (skill) setSelected(skill);
                                    }}
                                  >
                                    <span>{state.componentName}</span>
                                    <SkillMeter
                                      state={state}
                                      threshold={journey.data!.graph.threshold}
                                    />
                                  </button>
                                ))}
                            </div>
                          ) : (
                            <div className={styles.empty}>
                              <h3>Bạn chưa có kết quả đánh giá</h3>
                              <p>
                                Không cần bắt đầu ở mức 0%. Một bài Reading sẽ
                                giúp hình thành những điểm đầu tiên trên bản đồ
                                của bạn.
                              </p>
                            </div>
                          )}
                          <p className={styles.caption}>
                            Phần trăm là mức thành thạo ước lượng theo bằng
                            chứng, không phải IELTS Band. Nội dung chưa đánh giá
                            hiển thị “—”.
                          </p>
                        </section>
                        <aside className={styles.homeShortcuts}>
                          <Link
                            className={styles.shortcut}
                            href="/student/journey?view=mistakes"
                          >
                            <NotePencil size={23} />
                            <h3>Sổ tay lỗi sai</h3>
                            <p>
                              Gom từng câu chưa đúng thành những nhóm dễ ôn lại.
                            </p>
                            <span>Mở sổ tay →</span>
                          </Link>
                          <Link
                            className={styles.shortcut}
                            href="/student/journey?view=progress"
                          >
                            <ChartLineUp size={23} />
                            <h3>Tiến bộ của tôi</h3>
                            <p>
                              Nhìn lại kết quả bài luyện và các thay đổi đã được
                              ghi nhận.
                            </p>
                            <span>Xem tiến bộ →</span>
                          </Link>
                          {portal.data && (
                            <div className={styles.studyRhythm}>
                              <strong>
                                {portal.data.metrics.currentStreakDays} ngày
                              </strong>
                              <span>Chuỗi hoạt động học tập hiện tại</span>
                              <small>
                                Đây là nhịp hoạt động trên hệ thống, tách biệt
                                với mastery.
                              </small>
                            </div>
                          )}
                        </aside>
                      </div>
                    </>
                  ) : (
                    <nav className={styles.practiceLinks} aria-label="Theo dõi học tập">
                      <Link href="/student/journey?view=mistakes"><NotePencil size={18} /> Sổ tay lỗi sai <ArrowRight size={14} /></Link>
                      <Link href="/student/journey?view=progress"><ChartLineUp size={18} /> Hành trình tiến bộ <ArrowRight size={14} /></Link>
                    </nav>
                  )}
                </>
              )}
              {view === "skills" && (
                <SkillExplorer journey={journey.data} select={setSelected} />
              )}
              {view === "mistakes" && (
                <MistakeNotebook
                  journey={journey.data}
                  start={start}
                  busy={starting}
                />
              )}
              {view === "progress" && (
                <JourneyProgress journey={journey.data} />
              )}
            </>
          )}
          {selected && (
            <SkillDetail
              key={selected.code}
              skill={selected}
              journey={journey.data}
              close={() => setSelected(undefined)}
              busy={starting}
              start={() => void start()}
            />
          )}
        </>
      )}
    </div>
  );
}

function NextPractice({
  journey,
  busy,
  start,
}: {
  journey: AdaptiveJourney;
  busy: boolean;
  start: () => void;
}) {
  const next = journey.nextPractice;
  const history = journey.profile.recommendations.find(
    (r) => r.id === next?.id,
  );

  return (
    <section className={styles.practiceRow} aria-labelledby="journey-next-title">
      <div className={styles.practiceCover} aria-hidden="true"><BookOpenText size={30} weight="duotone" /><span>READING</span></div>
      <div className={styles.practiceBody}>
        <div className={styles.practiceLabel}><span>Spellie đề xuất</span>{history?.practiceAttemptId && <span>Đang làm</span>}</div>
        <h2 id="journey-next-title">{next?.title ?? "Chọn bài Reading đầu tiên"}</h2>
        <div className={styles.lessonMeta}>
          <span>Reading</span>
          {next?.durationMinutes != null && <span><Clock size={14} />{next.durationMinutes} phút</span>}
          {next?.difficulty && <span>{next.difficulty === "EASY" ? "Cơ bản" : next.difficulty === "MEDIUM" ? "Trung bình" : "Nâng cao"}</span>}
          <span>Tự luyện</span>
        </div>
        {next ? <details className={styles.practiceReason}><summary>Vì sao chọn bài này?</summary><p>{next.reason}</p></details> : <p className={styles.caption}>{journey.profile.knowledgeStates.length ? "Chưa có bài ưu tiên. Bạn có thể chọn bài luyện trong kho Reading." : "Làm một bài Reading để nhận gợi ý phù hợp với bạn."}</p>}
      </div>
      <div className={styles.practiceAction}>
        {next ? <button className={styles.primaryButton} disabled={busy} onClick={start}>{busy ? "Đang mở bài…" : history?.practiceAttemptId ? "Tiếp tục làm bài" : "Bắt đầu làm bài"}<ArrowRight size={17} /></button> : <Link className={styles.primaryButton} href="/student/practice?skill=READING">Chọn bài Reading <ArrowRight size={17} /></Link>}
      </div>
    </section>
  );
}
