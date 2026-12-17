"use client";
import { ContextualTutor } from "@/features/ai-tutor/ContextualTutor";
import { adaptiveReasonText, adaptiveSelectionLabels } from "@ielts/contracts";

import { BookOpenText, CaretRight, NotePencil, ListChecks, Checks, TreeStructure, MapPin, TextAlignLeft } from "@phosphor-icons/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  adaptiveQuestionLabels,
  type AdaptiveJourney,
  type AdaptiveMistake,
  type AdaptiveMistakeGroup,
  type AdaptiveMistakeGrouping,
  type AdaptiveQuestionReview,
} from "@ielts/contracts";
import { JourneyDrawer } from "./SkillExplorer";
import { SpellieCompanion } from "./SpellieCompanion";
import {
  journeyApi,
  journeyDate,
  useJourneyRequest,
  type JourneyPage,
} from "./journeyData";
import styles from "./LearningJourney.module.css";

export function JourneyPagination({
  data,
  change,
}: {
  data: Pick<JourneyPage<unknown>, "page" | "totalPages" | "totalElements">;
  change: (page: number) => void;
}) {
  return (
    <footer className={styles.pagination}>
      <span>
        {data.totalElements} kết quả · Trang {data.page + 1}/
        {Math.max(data.totalPages, 1)}
      </span>
      <button
        className={styles.button}
        disabled={!data.page}
        onClick={() => change(data.page - 1)}
      >
        Trước
      </button>
      <button
        className={styles.button}
        disabled={data.page + 1 >= data.totalPages}
        onClick={() => change(data.page + 1)}
      >
        Sau
      </button>
    </footer>
  );
}
export function RequestState({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: string;
  retry?: () => void;
}) {
  if (loading)
    return (
      <div className={styles.loading} role="status">
        <span />
        <span />
        Đang đọc dữ liệu học tập…
      </div>
    );
  if (error)
    return (
      <div className={styles.error} role="alert">
        <p>{error}</p>
        {retry && (
          <button className={styles.button} onClick={retry}>
            Thử lại
          </button>
        )}
      </div>
    );
  return null;
}
const groupings: { id: AdaptiveMistakeGrouping; title: string }[] = [
  { id: "COMPONENT", title: "Nội dung cần ôn" },
  { id: "QUESTION_TYPE", title: "Dạng câu hỏi" },
  { id: "ATTEMPT", title: "Theo bài làm" },
  { id: "RECENT", title: "Gần đây" },
  { id: "SKILL", title: "Theo kỹ năng" },
];

export function MistakeIllustration({ label, skill = "READING" }: { label: string; skill?: string }) {
  const text = label.toLocaleLowerCase("vi");
  const kind = /true|false|tfng|đúng|quan điểm/.test(text) ? "check" : /diagram|sơ đồ/.test(text) ? "diagram" : /multiple|nhiều|chọn/.test(text) ? "choice" : /detail|information|thông tin|vị trí/.test(text) ? "find" : "reading";
  const Icon = kind === "check" ? Checks : kind === "diagram" ? TreeStructure : kind === "choice" ? ListChecks : kind === "find" ? MapPin : TextAlignLeft;
  return <span className={styles.noteIllustration} data-kind={kind} aria-hidden="true"><span className={styles.notePaper}><Icon size={30} weight="duotone" /><i /><i /><small>{kind === "check" ? "T / F / NG" : kind === "choice" ? "A · B · C" : kind === "diagram" ? "01 → 02" : kind === "find" ? "TÌM Ý" : skill}</small></span></span>;
}

export function MistakeNotebook({
  journey,
  start,
  busy,
}: {
  journey: AdaptiveJourney;
  start: () => void;
  busy: boolean;
}) {
  const params = useSearchParams();
  const [grouping, setGrouping] =
    useState<AdaptiveMistakeGrouping>("COMPONENT");
  const [open, setOpen] = useState(params.get("component") ?? "");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<AdaptiveMistake>();
  const groups = useJourneyRequest<JourneyPage<AdaptiveMistakeGroup>>(
    `${journeyApi}/mistakes?${new URLSearchParams({ groupBy: grouping, page: String(page), size: "10" })}`,
    revision,
  );
  return (
    <section className={styles.notebook}>
      <header className={styles.sectionHeading}>
        <div>
          <span className={styles.eyebrow}>
            Reading · Góc ôn tập
          </span>
          <h2>Sổ tay lỗi sai</h2>
          <p>
            Ghi lại câu đã sai, hiểu lại cách làm, rồi thử thêm một lần nữa.
          </p>
        </div>
        <NotePencil size={26} />
      </header>
      <div className={styles.notebookLayout}>
        <div>
          <nav className={styles.groupTabs} aria-label="Nhóm lỗi sai">
            {groupings.map((g) => (
              <button
                key={g.id}
                aria-pressed={g.id === grouping}
                onClick={() => {
                  setGrouping(g.id);
                  setOpen("");
                  setPage(0);
                }}
              >
                {g.title}
              </button>
            ))}
          </nav>
          <RequestState {...groups} retry={() => setRevision((r) => r + 1)} />
          {groups.data && !groups.loading && !groups.error && (
            <>
              {!groups.data.content.length ? (
                <div className={styles.empty}>
                  <BookOpenText size={28} />
                  <h3>Chưa có lỗi sai được ghi nhận</h3>
                  <p>
                    Những câu Reading trả lời sai sẽ được gom ở đây để bạn dễ ôn lại.
                  </p>
                  <Link
                    className={styles.button}
                    href="/student/practice?skill=READING"
                  >
                    Khám phá bài Reading
                  </Link>
                </div>
              ) : (
                <div className={styles.mistakeGroups}>
                  {groups.data.content.map((group) => (
                    <div key={group.key} className={styles.mistakeGroup}>
                      <button
                        className={styles.groupSummary}
                        aria-expanded={open === group.key}
                        onClick={() =>
                          setOpen(open === group.key ? "" : group.key)
                        }
                      >
                        <MistakeIllustration label={`${group.key} ${group.label}`} />
                        <span>
                          <strong>
                            {grouping === "QUESTION_TYPE"
                              ? (adaptiveQuestionLabels[group.label] ??
                                "Dạng câu hỏi khác")
                              : grouping === "RECENT"
                                ? journeyDate(`${group.key}T12:00:00+07:00`)
                                : grouping === "SKILL"
                                  ? "Reading"
                                  : group.label}
                          </strong>
                          <small>
                            <span className={styles.mistakeCount}>{group.mistakeCount} câu cần xem lại</span>
                            <span className={styles.notebookDate}>Lần gần nhất · {journeyDate(group.latestAt)}</span>
                          </small>
                        </span>
                        <CaretRight
                          size={17}
                          className={
                            open === group.key ? styles.chevronOpen : ""
                          }
                        />
                      </button>
                      {open === group.key && (
                        <MistakeItems
                          grouping={grouping}
                          groupKey={group.key}
                          select={setSelected}
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
              <JourneyPagination data={groups.data} change={setPage} />
            </>
          )}
        </div>
        <aside className={styles.notebookAside}>
          <SpellieCompanion
            compact
            collapsible={false}
            guidance={{
              mood: "reviewing",
              title: "Mình cùng nhìn lại nhé",
              message:
                "Đọc lại yêu cầu, đối chiếu câu trả lời của bạn với phần giải thích đã công bố, rồi thử sức ở một bài luyện tiếp theo.",
            }}
          />
          <p className={styles.caption}>
            Đọc lời giải để hiểu cách làm. Sau đó luyện lại để hệ thống ghi nhận kết quả mới.
          </p>
          {journey.nextPractice ? (
            <>
              <p>
                Nội dung đang được ưu tiên:{" "}
                <strong>{journey.nextPractice.componentName}</strong>.
              </p>
              <button
                disabled={busy}
                className={styles.primaryButton}
                onClick={start}
              >
                {busy ? "Đang mở bài…" : "Bắt đầu bài luyện đề xuất"}
              </button>
            </>
          ) : (
            <Link
              href="/student/practice?skill=READING"
              className={styles.button}
            >
              Chọn bài Reading
            </Link>
          )}
          <p className={styles.caption}>
            Các nhóm giúp bạn tìm lại câu hỏi; không kết luận vì sao bạn trả lời sai.
          </p>
        </aside>
      </div>
      {selected && (
        <MistakeReview
          mistake={selected}
          close={() => setSelected(undefined)}
          journey={journey}
          start={start}
          busy={busy}
        />
      )}
    </section>
  );
}

function MistakeItems({
  grouping,
  groupKey,
  select,
}: {
  grouping: AdaptiveMistakeGrouping;
  groupKey: string;
  select: (m: AdaptiveMistake) => void;
}) {
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const items = useJourneyRequest<JourneyPage<AdaptiveMistake>>(
    `${journeyApi}/mistakes/items?${new URLSearchParams({ groupBy: grouping, key: groupKey, page: String(page), size: "8" })}`,
    revision,
  );
  return (
    <div className={styles.mistakeItems}>
      <RequestState {...items} retry={() => setRevision((r) => r + 1)} />
      {items.data && (
        <>
          <ul>
            {items.data.content.map((m, i) => (
              <li key={`${m.attemptId}:${m.questionKey}`}>
                <button onClick={() => select(m)}>
                  <span>
                    <strong>
                      Mục ôn {page * 8 + i + 1} ·{" "}
                      {adaptiveQuestionLabels[m.questionType] ?? "Reading"}
                    </strong>
                    <small>
                      {m.testTitle} · {journeyDate(m.submittedAt)}
                    </small>
                  </span>
                  <span>Xem lại →</span>
                </button>
              </li>
            ))}
          </ul>
          <JourneyPagination data={items.data} change={setPage} />
        </>
      )}
    </div>
  );
}
function readableAnswer(answer: Record<string, unknown>) {
  const value = answer.values ?? answer.value;
  if (Array.isArray(value)) return value.map(String).join(", ");
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "Xem câu trả lời đã lưu trong bài làm";
}
function MistakeReview({
  mistake,
  close,
  journey,
  start,
  busy,
}: {
  mistake: AdaptiveMistake;
  close: () => void;
  journey: AdaptiveJourney;
  start: () => void;
  busy: boolean;
}) {
  const [revision, setRevision] = useState(0);
  const review = useJourneyRequest<AdaptiveQuestionReview>(
    `${journeyApi}/mistakes/review?${new URLSearchParams({ attemptId: mistake.attemptId, questionKey: mistake.questionKey })}`,
    revision,
  );
  return (
    <JourneyDrawer title="Trang ghi chú lỗi sai" close={close}>
      <div className={styles.notebookReviewPage}>
      <RequestState {...review} retry={() => setRevision((r) => r + 1)} />
      {review.data &&
        (review.data.resultVisible ? (
          <>
            <ContextualTutor reference={{ type: "MISTAKE_ITEM", resourceId: mistake.attemptId, questionKey: mistake.questionKey }} />
            <section className={styles.detailSection}>
              <span className={styles.eyebrow}>
                {mistake.testTitle} · {journeyDate(mistake.submittedAt)}
              </span>
              <h3>
                Câu {review.data.questionNo} ·{" "}
                {adaptiveQuestionLabels[mistake.questionType] ?? "Reading"}
              </h3>
              <p>
                {review.data.prompt ||
                  "Câu hỏi sử dụng nội dung chung của nhóm; mở bài làm để xem đầy đủ ngữ cảnh."}
              </p>
              <dl className={styles.answerComparison}>
                <div>
                  <dt>Bạn đã trả lời</dt>
                  <dd>{readableAnswer(review.data.answer)}</dd>
                </div>
                <div>
                  <dt>Đáp án đúng</dt>
                  <dd>
                    {review.data.correctAnswers.length
                      ? review.data.correctAnswers.join(" / ")
                      : "Chưa có đáp án công bố"}
                  </dd>
                </div>
              </dl>
            </section>
            <section className={styles.detailSection}>
              <h3>Ghi nhớ cách làm</h3>
              <p>
                {review.data.explanation ||
                  "Câu hỏi chưa có giải thích được công bố."}
              </p>
              {!!review.data.reasoningSteps.length && (
                <ol>
                  {review.data.reasoningSteps.map((step, i) => (
                    <li key={`${i}:${step}`}>{step}</li>
                  ))}
                </ol>
              )}
              <p className={styles.caption}>
                Nội dung ôn tập:{" "}
                {mistake.componentName ?? "Chưa phân loại"}.
              </p>
              <Link
                className={styles.inlineLink}
                href={`/student/reading/attempts/${mistake.attemptId}/result#question-${encodeURIComponent(mistake.questionKey)}`}
              >
                Mở toàn bộ bài làm →
              </Link>
            </section>
            {journey.nextPractice?.componentCode === mistake.componentCode && (
              <section className={styles.detailSection}>
                <h3>Luyện tập tiếp theo</h3>
                <p>{adaptiveReasonText(journey.nextPractice)}</p>
                <button
                  className={styles.primaryButton}
                  onClick={start}
                  disabled={busy}
                >
                  Luyện bài được đề xuất
                </button>
              </section>
            )}
          </>
        ) : (
          <div className={styles.empty}>
            <h3>Kết quả chưa được phép xem</h3>
            <p>
              Quyền xem kết quả hiện tại không cho phép mở đáp án hoặc lời giải
              của bài này. Bạn có thể xem lại tại đây khi giáo viên mở quyền xem kết quả.
            </p>
          </div>
        ))}
      </div>
    </JourneyDrawer>
  );
}
