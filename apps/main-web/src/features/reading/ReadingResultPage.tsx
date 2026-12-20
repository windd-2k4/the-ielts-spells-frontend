"use client";
import { ContextualTutor } from "@/features/ai-tutor/ContextualTutor";
import { AttemptAnnotationsProvider } from "./AttemptAnnotations";
import { VocabularySelection } from "@/features/flashcards/VocabularySelection";

import type {
  ReadingAttemptResult,
  ReadingQuestionType,
  SaveTestAttemptQuestionReviewRequest,
  StudentReadingAttempt,
  TestAttemptErrorReason,
  TestAttemptQuestionReview,
} from "@ielts/contracts";
import {
  ArrowLeft, CheckCircle, CircleNotch, Clock, ClockCountdown,
  FileText, ListChecks, Sparkle, Trophy, X, XCircle, ArrowRight, CaretDown,
  MinusCircle, Lightbulb, MagnifyingGlass, MapPin,
  ListBullets, Checks, CheckSquare, ListNumbers, TextAlignLeft, LinkSimple,
  TextT, PencilLine, Textbox, Article, NotePencil, Table, FlowArrow, ImageSquare
} from "@phosphor-icons/react";
import Link from "next/link";
import { calculateRawToBand } from "@/features/placement-test/placementTestApi";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StudentSessionGate } from "@/features/student-auth/StudentSessionGate";
import { AdaptivePracticeOutcome } from "@/features/adaptive-learning/AdaptivePracticeOutcome";
import { ReadingStatePanel } from "./ReadingStatePanel";
import { StudentPageHeader } from "./StudentPageHeader";
import {
  answerValues,
  buildReadingOptionMap,
  cleanDisplayText,
  formatDateTime,
  formatReadingAnswerList,
  groupQuestionLabel,
  requestMessage,
} from "./readingFormat";
import {
  deleteReadingAttemptReview,
  getReadingAttempt,
  getReadingAttemptResult,
  getReadingAttemptReviews,
  saveReadingAttemptReview,
} from "./readingApi";
import {
  fetchStudentCourseProgress,
  updateStudentProgressChecklist,
  updateStudentProgressSummary,
  type StudentProgressTask,
} from "@/features/student-hub/studentPortalApi";

import styles from "./ReadingResultPage.module.css";

const QUESTION_TYPE_ICONS: Record<ReadingQuestionType, typeof FileText> = {
  MULTIPLE_CHOICE: ListBullets, MULTIPLE_ANSWERS: Checks,
  TRUE_FALSE_NOT_GIVEN: CheckSquare, YES_NO_NOT_GIVEN: CheckCircle,
  MATCHING_HEADINGS: ListNumbers, MATCHING_INFORMATION: TextAlignLeft,
  MATCHING_FEATURES: LinkSimple, MATCHING_SENTENCE_ENDINGS: TextT,
  FILL_IN_BLANK: PencilLine, SHORT_ANSWER: Textbox, SENTENCE_COMPLETION: TextT,
  SUMMARY_COMPLETION: Article, NOTE_COMPLETION: NotePencil,
  TABLE_COMPLETION: Table, FLOW_CHART_COMPLETION: FlowArrow, DIAGRAM_LABELING: ImageSquare,
};

type QuestionFilter = "ALL" | "CORRECT" | "INCORRECT" | "UNANSWERED";

const ERROR_REASON_OPTIONS: Array<{ value: TestAttemptErrorReason; label: string }> = [
  { value: "UNKNOWN_VOCABULARY", label: "Không biết từ" },
  { value: "LOST_FOCUS", label: "Mất tập trung" },
  { value: "DISTRACTOR", label: "Bị distractor đánh lừa" },
  { value: "SPELLING", label: "Sai spelling" },
  { value: "MISHEARD", label: "Nghe nhầm" },
  { value: "QUESTION_MISUNDERSTOOD", label: "Hiểu sai câu hỏi" },
  { value: "OTHER", label: "Lý do khác" },
];

const REVIEW_REMINDERS_KEY = "student-progress-review-reminders";

function removeScheduledReviewReminder(attemptId: string) {
  try {
    const rows = JSON.parse(window.localStorage.getItem(REVIEW_REMINDERS_KEY) || "[]") as Array<{ id: string }>;
    window.localStorage.setItem(REVIEW_REMINDERS_KEY, JSON.stringify(rows.filter((item) => item.id !== `local-review-${attemptId}`)));
    window.dispatchEvent(new Event("student-review-reminders-changed"));
  } catch {
    // A malformed local reminder must never block saving progress.
  }
}

function scheduleReviewReminder({
  attemptId,
  title,
  skill,
  deadline,
}: {
  attemptId: string;
  title: string;
  skill: "READING" | "LISTENING";
  deadline: string | null;
}) {
  if (!deadline) return;
  const deadlineAt = Date.parse(deadline);
  if (!Number.isFinite(deadlineAt) || deadlineAt <= Date.now()) return;
  try {
    const rows = JSON.parse(window.localStorage.getItem(REVIEW_REMINDERS_KEY) || "[]") as Array<Record<string, unknown>>;
    const notifyAt = new Date(Math.max(Date.now(), deadlineAt - 60 * 60_000)).toISOString();
    const reminder = {
      id: `local-review-${attemptId}`,
      type: "ASSIGNMENT_REVIEW_REMINDER",
      title: "Bạn còn checklist sau bài làm",
      body: `Hoàn tất phân tích “${title}” trước khi bài đóng.`,
      attemptId,
      skill,
      createdAt: notifyAt,
      readAt: null,
      link: `/student/${skill.toLowerCase()}/attempts/${attemptId}/result?review=1`,
      notifyAt,
    };
    window.localStorage.setItem(REVIEW_REMINDERS_KEY, JSON.stringify([...rows.filter((item) => item.id !== reminder.id), reminder]));
    window.dispatchEvent(new Event("student-review-reminders-changed"));
  } catch {
    // The course detail fallback remains available if local storage is blocked.
  }
}

export function ReadingResultPage({
  attemptId,
  skill = "READING",
}: {
  attemptId: string;
  skill?: "READING" | "LISTENING";
}) {
  return (
    <StudentSessionGate>
      <ReadingResultContent attemptId={attemptId} skill={skill} />
    </StudentSessionGate>
  );
}

function ReadingResultContent({
  attemptId,
  skill = "READING",
}: {
  attemptId: string;
  skill?: "READING" | "LISTENING";
}) {
  const skillPath = skill.toLowerCase();
  const skillLabel = skill === "LISTENING" ? "Listening" : "Reading";
  const searchParams = useSearchParams();
  const fromPlacement = searchParams.get("from") === "placement";

  const [result, setResult] = useState<ReadingAttemptResult | null>(null);
  const [attempt, setAttempt] = useState<StudentReadingAttempt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<QuestionFilter>("ALL");
  const [reviews, setReviews] = useState<Record<string, TestAttemptQuestionReview>>({});
  const [progressTask, setProgressTask] = useState<StudentProgressTask | null>(null);
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressSaving, setProgressSaving] = useState(false);
  const [progressMessage, setProgressMessage] = useState("");
  const [comprehension, setComprehension] = useState("0");
  const [errorAnalysis, setErrorAnalysis] = useState("");
  const [checklistValues, setChecklistValues] = useState<Record<string, boolean>>({});
  const [showQuestionDetails, setShowQuestionDetails] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const progressModalPrompted = useRef(false);
  const isAssignedAttempt = attempt?.attemptOrigin === "ASSIGNMENT" || Boolean(attempt?.assignmentId);
  const catalogUrl = isAssignedAttempt
    ? "/student/assignments"
    : `/student/practice?skill=${skill}`;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [res, att, reviewRows] = await Promise.all([
        getReadingAttemptResult(attemptId, skillPath),
        getReadingAttempt(attemptId, skillPath).catch(() => null),
        getReadingAttemptReviews(attemptId, skillPath).catch(() => []),
      ]);
      setResult(res);
      setAttempt(att);
      setReviews(Object.fromEntries(reviewRows.map((review) => [review.questionKey, review])));
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      setLoading(false);
    }
  }, [attemptId, skillPath]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!attempt?.courseId || !attempt.classActivityId) {
      setProgressTask(null);
      return;
    }
    let active = true;
    setProgressLoading(true);
    void fetchStudentCourseProgress(attempt.courseId)
      .then((tasks) => {
        if (!active) return;
        const task = tasks.find((item) => item.classActivityId === attempt.classActivityId) ?? null;
        setProgressTask(task);
        setComprehension(task?.comprehensionPercent == null ? "0" : String(task.comprehensionPercent));
        setErrorAnalysis(task?.errorAnalysis ?? "");
        setChecklistValues(Object.fromEntries((task?.checklist ?? []).map((item) => [item.id, item.completed])));
      })
      .catch(() => {
        if (active) setProgressTask(null);
      })
      .finally(() => {
        if (active) setProgressLoading(false);
      });
    return () => { active = false; };
  }, [attempt?.classActivityId, attempt?.courseId]);

  async function saveProgressSummary() {
    if (!attempt?.courseId || !progressTask?.attemptId) return false;
    setProgressSaving(true);
    setProgressMessage("");
    try {
      await Promise.all([
        updateStudentProgressSummary(
          attempt.courseId,
          progressTask.attemptId,
          null,
          Number(comprehension),
          errorAnalysis.trim() || null,
        ),
        ...progressTask.checklist.map((item) => updateStudentProgressChecklist(
          attempt.courseId!,
          progressTask.attemptId!,
          item.id,
          Boolean(checklistValues[item.id]),
        )),
      ]);
      setProgressTask((current) => current ? {
        ...current,
        comprehensionPercent: Number(comprehension),
        errorAnalysis: errorAnalysis.trim() || null,
        checklist: current.checklist.map((item) => ({ ...item, completed: Boolean(checklistValues[item.id]) })),
      } : current);
      window.localStorage.removeItem(`post-attempt-review-deferred:${attemptId}`);
      removeScheduledReviewReminder(attemptId);
      setProgressMessage("Đã lưu báo cáo sau bài làm.");
      setShowProgressModal(false);
      return true;
    } catch (failure) {
      setProgressMessage(requestMessage(failure));
      return false;
    } finally {
      setProgressSaving(false);
    }
  }

  const optionMap = useMemo(() => buildReadingOptionMap(attempt?.sections), [attempt]);

  const typeBreakdown = useMemo(() => {
    if (!result) return [];
    const map = new Map<string, { typeName: string; typeFormat?: ReadingQuestionType; total: number; correct: number; incorrect: number; unanswered: number }>();

    const typeLabelMap = new Map<string, { label: string; typeFormat: ReadingQuestionType }>();
    if (attempt) {
      for (const section of attempt.sections) {
        for (const group of section.questionGroups) {
          const label = groupQuestionLabel(group);
          for (const q of group.questions) {
            typeLabelMap.set(q.key, { label, typeFormat: group.typeFormat });
          }
        }
      }
    }

    for (const q of result.questions) {
      const fallbackLabel = skill === "LISTENING" ? "Listening Questions" : "Reading Questions";
      const questionType = typeLabelMap.get(q.questionKey);
      const typeName = questionType?.label || fallbackLabel;
      const current = map.get(typeName) || { typeName, typeFormat: questionType?.typeFormat, total: 0, correct: 0, incorrect: 0, unanswered: 0 };
      current.total += 1;
      if (!q.answered) {
        current.unanswered += 1;
      } else if (q.correct) {
        current.correct += 1;
      } else {
        current.incorrect += 1;
      }
      map.set(typeName, current);
    }

    return Array.from(map.values());
  }, [attempt, result, skill]);

  useEffect(() => {
    if (!result || !progressTask || errorAnalysis.trim()) return;
    const weakestType = [...typeBreakdown]
      .sort((left, right) => (right.incorrect + right.unanswered) - (left.incorrect + left.unanswered))[0];
    const summary = [
      `Hệ thống ghi nhận ${result.incorrectCount} câu sai và ${result.unansweredCount} câu bỏ trống.`,
      weakestType && weakestType.incorrect + weakestType.unanswered > 0
        ? `Nhóm cần ưu tiên luyện lại: ${weakestType.typeName} (${weakestType.incorrect + weakestType.unanswered}/${weakestType.total} câu chưa đạt).`
        : "Chưa phát hiện nhóm câu hỏi cần ưu tiên.",
      "Hãy kiểm tra lại nguyên nhân và chọn bước tự học phù hợp trước lần làm tiếp theo.",
    ].join(" ");
    setErrorAnalysis(summary);
  }, [errorAnalysis, progressTask, result, typeBreakdown]);

  useEffect(() => {
    if (progressModalPrompted.current || !result?.resultVisible || !isAssignedAttempt || !progressTask?.attemptId) return;
    const requiredDone = progressTask.checklist.filter((item) => item.required).every((item) => item.completed);
    const reportDone = requiredDone && Boolean(progressTask.errorAnalysis?.trim());
    const deferred = window.localStorage.getItem(`post-attempt-review-deferred:${attemptId}`) === "1";
    if (searchParams.get("review") === "1" || (!reportDone && !deferred)) {
      progressModalPrompted.current = true;
      setShowProgressModal(true);
    }
  }, [attemptId, isAssignedAttempt, progressTask, result?.resultVisible, searchParams]);

  function deferProgressReview() {
    window.localStorage.setItem(`post-attempt-review-deferred:${attemptId}`, "1");
    scheduleReviewReminder({
      attemptId,
      title: attempt?.title ?? `Bài ${skillLabel}`,
      skill,
      deadline: progressTask?.effectiveDueAt ?? null,
    });
    setShowProgressModal(false);
  }

  if (loading) {
    return <main className="grid min-h-dvh place-items-center bg-[var(--student-canvas)] px-4" aria-busy="true"><span className="flex items-center gap-3 text-sm font-medium text-[var(--student-text-muted)]"><CircleNotch size={22} className="animate-spin text-[var(--student-accent)]" aria-hidden="true" />Đang tải kết quả bài làm...</span></main>;
  }

  if (error || !result) {
    return <main className="grid min-h-dvh place-items-center bg-[var(--student-canvas)] px-4"><div className="w-full max-w-xl"><ReadingStatePanel title="Chưa thể xem kết quả" message={error || "Kết quả chưa sẵn sàng."} actionLabel="Thử lại" onAction={() => void load()} tone="error" /><Link href={catalogUrl} className="mt-4 inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-bold text-[var(--student-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8f4458]">Quay lại danh sách bài thi {skillLabel}</Link></div></main>;
  }

  const totalQuestions = result.correctCount + result.incorrectCount + result.unansweredCount;
  const timeTaken = result.timeSpentSeconds != null
    ? formatElapsedSeconds(result.timeSpentSeconds)
    : formatDurationTime(attempt?.startedAt, result.submittedAt, attempt?.elapsedSeconds);

  const filteredQuestions = result.questions.filter((q) => {
    if (filter === "CORRECT") return q.correct === true;
    if (filter === "INCORRECT") return q.answered && q.correct === false;
    if (filter === "UNANSWERED") return !q.answered;
    return true;
  });

  const percentage = totalQuestions > 0 ? Math.round((result.correctCount / totalQuestions) * 100) : 0;
  const correctCountOnly = attempt?.title === "FINAL TEST - Kickstart";

  const equivalentRawScore = totalQuestions > 0 ? Math.round(result.correctCount * 40 / totalQuestions) : 0;
  const completeStructure = totalQuestions === 40 || (attempt?.sections.length ?? 0) >= (skill === "READING" ? 3 : 4);
  const estimatedBand = !correctCountOnly && !attempt?.adaptivePractice && totalQuestions > 0 && result.maxScore === totalQuestions && completeStructure
    ? calculateRawToBand(equivalentRawScore, skill)
    : null;
  const bandLabel = estimatedBand == null ? "—" : equivalentRawScore < 4 ? "< 2.5" : estimatedBand.toFixed(1);


  return <AttemptAnnotationsProvider attemptId={attemptId} initialAnnotations={attempt?.annotations}><div className={`${styles.page} min-h-dvh bg-[var(--student-canvas)] text-[var(--student-text)]`}>
    <a href="#test-result" className="student-skip-link">Đến kết quả bài thi {skillLabel}</a>

    {/* Clean Top Navigation Bar */}
    <div className="sticky top-0 z-30 border-b border-[var(--student-border)] bg-[var(--student-surface)] shadow-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href={catalogUrl} className="grid size-9 place-items-center rounded-lg border border-[var(--student-border)] text-[var(--student-text-muted)] transition hover:bg-[var(--student-surface-raised)] hover:text-[var(--student-text)]" aria-label="Thoát về danh sách đề">
            <X size={18} />
          </Link>
          <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--student-accent)]">The IELTS Spells</span>
          <span className="hidden text-slate-300 sm:inline">|</span>
          <span className="hidden truncate text-sm font-semibold text-[var(--student-text)] sm:inline max-w-md">{attempt?.title ?? `Kết quả bài ${skillLabel}`}</span>
          {attempt ? <span className="hidden rounded-full bg-[var(--student-accent-soft)] px-2 py-1 text-[10px] font-bold text-[var(--student-accent)] md:inline">{isAssignedAttempt ? "Bài được giao" : attempt.timerMode === "EXAM" ? "Thi thật" : "Tự luyện"}</span> : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[var(--student-text-muted)]">Nộp lúc: {formatDateTime(result.submittedAt)}</span>
        </div>
      </div>
    </div>

    <main id="test-result" className={styles.main}>

      {!result.resultVisible ? (
        <section className="rounded-2xl border border-[var(--student-border)] bg-[var(--student-surface)] p-8 text-center shadow-sm">
          <ListChecks size={36} className="mx-auto text-[var(--student-accent)]" weight="fill" aria-hidden="true" />
          <h2 className="mt-4 text-2xl font-bold text-[var(--student-text)]">Bài làm đã được ghi nhận</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[var(--student-text-muted)]">Giáo viên đã chọn không hiển thị đáp án chi tiết ngay sau khi nộp. Kết quả bài làm của bạn đã được lưu thành công trên hệ thống.</p>
        </section>
      ) : (
        <>
          <div className={styles.summaryGrid}>
            <section className={`${styles.card} ${styles.scoreCard}`} aria-label={correctCountOnly ? "Số câu đúng" : "Bảng điểm IELTS"}>
              <div className={styles.scoreHeading}><span className={styles.eyebrow}><Trophy size={16} weight="duotone" aria-hidden="true" />{skillLabel}</span>{!correctCountOnly && <span className={styles.estimateBadge} title="An estimate, not an official IELTS score.">{attempt?.adaptivePractice ? "Bài luyện nhỏ" : "Estimated band"}</span>}</div>
              <h1 className={styles.testTitle}>{attempt?.title ?? `${skillLabel} test`}</h1>
              <div className={styles.scoreHero}>
                {!correctCountOnly && <div className={styles.bandRow}><strong className={styles.band}>{bandLabel}</strong><span className={styles.bandMax}>/ 9.0</span></div>}
                <div className={styles.correctMetric}><strong>{result.correctCount}<span>/{totalQuestions}</span></strong><span><CheckCircle size={14} weight="fill" aria-hidden="true" />Câu đúng</span></div>
              </div>
              {!correctCountOnly && <div className={styles.scoreFooter}>
                <div className={styles.accuracyLabels}><span>Accuracy</span><strong>{percentage}%</strong></div>
                <div className={styles.accuracyTrack} role="progressbar" aria-label="Answer accuracy" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}>
                  {Array.from({ length: 20 }, (_, index) => <span key={index}><i style={{ width: `${Math.max(0, Math.min(100, (percentage / 5 - index) * 100))}%` }} /></span>)}
                </div>
                {estimatedBand == null ? <p className={styles.bandUnavailable}>{attempt?.adaptivePractice ? "Bài luyện nhỏ theo kiến thức; không quy đổi kết quả thành band." : "Band tham khảo cần đủ cấu trúc bài thi và mỗi câu 1 điểm."}</p>
                  : totalQuestions !== 40 ? <p className={styles.bandUnavailable}>Band tham khảo từ {totalQuestions} câu, quy đổi tỷ lệ đúng về thang 40 câu.</p> : null}
              </div>}
            </section>
            <section className={`${styles.card} ${styles.summaryCard}`} aria-label="Tổng kết bài làm">
              <header className={styles.cardHeader}><h2>Kết quả làm bài</h2>{timeTaken ? <span className={styles.time}><Clock size={14} aria-hidden="true" /> Thời gian <strong>{timeTaken}</strong></span> : null}</header>
              <div className={styles.chartRow}>
                <DonutChart correct={result.correctCount} incorrect={result.incorrectCount} unanswered={result.unansweredCount} />
                <dl className={styles.legend}>
                  <div><dt><CheckCircle size={16} weight="fill" className={styles.correct} aria-hidden="true" />Đúng</dt><dd>{result.correctCount}<span> câu</span></dd></div>
                  <div><dt><XCircle size={16} weight="fill" className={styles.incorrect} aria-hidden="true" />Sai</dt><dd>{result.incorrectCount}<span> câu</span></dd></div>
                  <div><dt><MinusCircle size={16} weight="fill" className={styles.unanswered} aria-hidden="true" />Bỏ qua</dt><dd>{result.unansweredCount}<span> câu</span></dd></div>
                </dl>
              </div>
              <Link className={styles.explanationLink} href={`/student/${skillPath}/attempts/${attemptId}/explanations#question-${result.questions[0]?.questionKey ?? "overview"}`}><MagnifyingGlass size={16} aria-hidden="true" />Xem đáp án và giải thích<ArrowRight size={15} aria-hidden="true" /></Link>
            </section>
          </div>

          <section className={`${styles.card} ${styles.breakdown}`} aria-labelledby="question-type-heading">
            <header className={styles.cardHeader}><div><h2 id="question-type-heading">Phân tích theo dạng bài</h2><p className={styles.caption}>{typeBreakdown.length} dạng bài · {totalQuestions} câu hỏi</p></div><span className={styles.tableBadge}><ListChecks size={16} aria-hidden="true" /> Bảng kỹ năng</span></header>
            <div className={styles.tableScroll} tabIndex={0} aria-label="Bảng kỹ năng theo dạng bài, có thể cuộn">
              <table className={styles.table}>
                <caption className="sr-only">Bảng dữ liệu chi tiết theo loại câu hỏi</caption>
                <thead><tr><th scope="col">Loại câu hỏi</th><th scope="col">Số câu</th><th scope="col" className={styles.correct}>Đúng</th><th scope="col" className={styles.incorrect}>Sai</th><th scope="col">Bỏ qua</th></tr></thead>
                <tbody>{typeBreakdown.map(row => {
                  const Icon = row.typeFormat ? QUESTION_TYPE_ICONS[row.typeFormat] : FileText;
                  return <tr key={row.typeName}><th scope="row"><span className={styles.typeCell}><span className={styles.typeIcon}><Icon size={17} aria-hidden="true" /></span>{row.typeName}</span></th><td>{row.total}</td><td className={styles.correct}>{row.correct}</td><td className={styles.incorrect}>{row.incorrect}</td><td className={styles.muted}>{row.unanswered}</td></tr>;
                })}{!typeBreakdown.length ? <tr><td colSpan={5} className={styles.empty}>Không có dữ liệu loại câu hỏi.</td></tr> : null}</tbody>
              </table>
            </div>
          </section>

          {skillPath === "reading" && <AdaptivePracticeOutcome attemptId={attemptId} />}
          {isAssignedAttempt && (progressLoading || progressTask) ? (
            <section className="relative overflow-hidden rounded-2xl border border-[#E8D5DC] dark:border-[var(--student-border)] bg-[var(--student-surface)] p-5 shadow-[0_12px_32px_rgba(136,68,88,0.08)]" aria-label="Báo cáo sau bài làm">
              <span className="absolute inset-y-0 left-0 w-1.5 bg-[#D96E91]" aria-hidden="true" />
              <div className="flex flex-wrap items-center justify-between gap-5 pl-2">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#FFE9F0] dark:bg-[#392630] text-[#B7476B] dark:text-[#DEAABB]"><ListChecks size={24} weight="fill" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold text-[var(--student-text)]">Báo cáo sau lần làm này</h3>
                      {progressTask ? <span className="rounded-full bg-[#EEF8F4] dark:bg-[#182C22] px-2.5 py-1 text-[11px] font-extrabold text-[#16715A] dark:text-[#9EEAD7]">{progressTask.checklist.filter((item) => checklistValues[item.id]).length}/{progressTask.checklist.length} mục</span> : null}
                    </div>
                    {progressTask ? <div className="mt-2 h-1.5 max-w-sm overflow-hidden rounded-full bg-[var(--student-surface-raised)]"><span className="block h-full rounded-full bg-[#D96E91] transition-all" style={{ width: `${progressTask.checklist.length ? Math.round((progressTask.checklist.filter((item) => checklistValues[item.id]).length / progressTask.checklist.length) * 100) : 0}%` }} /></div> : null}
                    {progressMessage ? <p role="status" className="mt-2 text-xs font-bold text-[#A33F60] dark:text-[#DEAABC]">{progressMessage}</p> : null}
                  </div>
                </div>
                <button type="button" disabled={progressLoading || !progressTask} onClick={() => setShowProgressModal(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#B7476B] px-5 text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(183,71,107,0.22)] transition hover:bg-[#A33F60] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7476B] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-55">
                  {progressLoading ? <CircleNotch size={17} className="animate-spin" /> : <ListChecks size={17} weight="bold" />} {progressLoading ? "Đang chuẩn bị…" : "Mở báo cáo"}
                </button>
              </div>
            </section>
          ) : null}

          {/* Detailed Question Review List with Explanations */}
          <section id="detailed-explanations" className="rounded-2xl border border-[var(--student-border)] bg-[var(--student-surface)] p-6 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--student-border)] pb-4">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-[#EEF6FF] dark:bg-[#1C2838] text-[#3976B8] dark:text-[#A5C3E3]"><Lightbulb size={20} weight="fill" /></span>
                <div><h3 className="text-lg font-extrabold text-[var(--student-text)]">Đáp án & phân tích từng câu</h3><span className="text-xs font-bold text-slate-400">{totalQuestions} câu</span></div>
              </div>

              {/* Filter Tabs */}
              {showQuestionDetails ? <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--student-border)] bg-[var(--student-canvas)] p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setFilter("ALL")}
                  className={`rounded-lg px-3 py-1.5 transition ${filter === "ALL" ? "bg-[var(--student-surface)] text-[var(--student-text)] shadow-sm" : "text-[var(--student-text-muted)] hover:text-[var(--student-text)]"}`}
                >
                  Tất cả ({totalQuestions})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter("CORRECT")}
                  className={`rounded-lg px-3 py-1.5 transition ${filter === "CORRECT" ? "bg-emerald-500 text-white shadow-sm" : "text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"}`}
                >
                  <CheckCircle size={14} weight="fill" aria-hidden="true" /> Đúng ({result.correctCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter("INCORRECT")}
                  className={`rounded-lg px-3 py-1.5 transition ${filter === "INCORRECT" ? "bg-rose-500 text-white shadow-sm" : "text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"}`}
                >
                  <XCircle size={14} weight="fill" aria-hidden="true" /> Sai ({result.incorrectCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter("UNANSWERED")}
                  className={`rounded-lg px-3 py-1.5 transition ${filter === "UNANSWERED" ? "bg-slate-700 text-white shadow-sm" : "text-[var(--student-text-muted)] hover:bg-[var(--student-surface-raised)]"}`}
                >
                  <MinusCircle size={14} weight="fill" aria-hidden="true" /> Bỏ qua ({result.unansweredCount})
                </button>
              </div> : <button type="button" onClick={() => setShowQuestionDetails(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#BCD8F3] dark:border-[var(--student-border)] bg-[#F4F9FF] dark:bg-[#1C2838] px-4 text-sm font-extrabold text-[#27679F] dark:text-[#A1C7E8] transition hover:bg-[#EAF4FF] dark:hover:bg-[#1C2838] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A8CC8]">
                <CaretDown size={16} weight="bold" /> Xem chi tiết
              </button>}
            </div>

            {showQuestionDetails ? <div className="space-y-3">
              <button type="button" onClick={() => setShowQuestionDetails(false)} className="text-xs font-bold text-[var(--student-text-muted)] hover:text-[var(--student-accent)]">Ẩn danh sách câu hỏi</button>
              {filteredQuestions.map((q) => (
                <article id={`question-${q.questionKey}`} key={q.questionKey} className="scroll-mt-24 rounded-xl border border-[var(--student-border)] bg-[var(--student-surface-raised)] p-4 transition hover:bg-[var(--student-surface-raised)]">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="font-extrabold text-[var(--student-text)] text-base">Câu {q.questionNo}</h4>
                    <ContextualTutor reference={{ type: skill === "LISTENING" ? "LISTENING_QUESTION" : "READING_QUESTION", resourceId: attemptId, questionKey: q.questionKey, testVersionId: attempt?.testVersionId }} /><QuestionStatusBadge correct={q.correct} answered={q.answered} score={q.score} maxScore={q.maxScore} />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      {q.correctAnswers.length > 0 ? (
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[var(--student-text)] shrink-0">Đáp án chuẩn:</span>
                          <span className="font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                            {formatReadingAnswerList(q.correctAnswers, optionMap)}
                          </span>
                        </div>
                      ) : null}

                      {!q.correct && q.answered ? (() => {
                        const studentResp = attempt?.responses.find((r) => r.questionKey === q.questionKey);
                        const studentVals = answerValues(studentResp?.answer);
                        if (studentVals.length === 0) return null;
                        return (
                          <div className="flex items-center gap-1.5 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 rounded-md border border-rose-200 dark:border-rose-800 font-medium">
                            <span>Bạn chọn:</span>
                            <span className="font-bold">{formatReadingAnswerList(studentVals, optionMap)}</span>
                          </div>
                        );
                      })() : null}
                    </div>

                    {(Array.isArray(q.evidenceSpans) && q.evidenceSpans.length > 0) || q.evidenceSpan ? (
                      <Link
                        href={`/student/${skillPath}/attempts/${attemptId}/explanations#question-${q.questionKey}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50/80 px-2.5 py-1 text-xs font-bold text-orange-800 transition hover:border-orange-300 hover:bg-orange-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                        title="Di chuyển tới đoạn bằng chứng được highlight trong bài"
                      >
                        <MagnifyingGlass size={13} weight="bold" />
                        <span>Xem vị trí</span>
                      </Link>
                    ) : null}
                  </div>

                  {q.explanation && (
                    <div className="mt-3 rounded-lg border border-[var(--student-border)] bg-[var(--student-surface)] p-3 text-xs leading-relaxed text-[var(--student-text)]">
                      <strong className="mb-1 flex items-center gap-1.5 font-bold text-[var(--student-text)]"><Lightbulb size={15} weight="fill" aria-hidden="true" /> Lời giải chi tiết:</strong>
                      <p className="whitespace-pre-wrap">{q.explanation}</p>
                    </div>
                  )}

                  {(!q.answered || q.correct === false) ? (
                    <MistakeReviewForm
                      attemptId={attemptId}
                      questionKey={q.questionKey}
                      skill={skillPath}
                      initialReview={reviews[q.questionKey]}
                      onSaved={(review) => setReviews((current) => ({ ...current, [review.questionKey]: review }))}
                      onDeleted={() => setReviews((current) => {
                        const next = { ...current };
                        delete next[q.questionKey];
                        return next;
                      })}
                    />
                  ) : null}
                </article>
              ))}

              {filteredQuestions.length === 0 && (
                <div className="py-8 text-center text-sm font-semibold text-[var(--student-text-muted)]">
                  Không có câu hỏi nào trong mục này.
                </div>
              )}
            </div> : null}
          </section>
        </>
      )}

      {result.resultVisible && attempt ? <details className="rounded-xl border border-[var(--student-border)] bg-[var(--student-surface)] p-5">
        <summary className="cursor-pointer font-semibold">Bài đọc, transcript và đánh dấu của lượt làm bài</summary>
        <div className="mt-4 space-y-6">{attempt.sections.map(section => <section key={section.key}>
          <h2 className="mb-3 text-lg font-semibold">{section.title}</h2>
          <VocabularySelection sectionKey={section.key} sourceLabel={`${skillLabel} · ${attempt.title} · ${section.title}`}>
            <div className="prose max-w-none text-[var(--student-text)]" dangerouslySetInnerHTML={{ __html: section.contentHtml ?? "" }} />
          </VocabularySelection>
          {section.questionGroups.flatMap(group => group.questions).map(question => <p key={question.key} className="mt-3">
            <span className="mr-2 font-semibold">{question.number}.</span>
            <VocabularySelection inline sectionKey={section.key} offsetBase={1_000_000 + question.number * 100_000} sourceLabel={`Câu ${question.number}`}>
              {cleanDisplayText(question.prompt) || `Câu hỏi ${question.number}`}
            </VocabularySelection>
          </p>)}
        </section>)}</div>
      </details> : null}

      {/* Return Buttons */}
      <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
        {fromPlacement && (
          <Link
            href="/student/placement-test/mocktest"
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#FF6B00] px-6 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#E65A00]"
          >
            <ArrowLeft size={18} weight="bold" />
            Tiếp tục bài Test đầu vào
          </Link>
        )}
        <Link
          href={catalogUrl}
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#8f4458] px-6 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#743447] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8f4458]"
        >
          <ArrowLeft size={18} />
          Về danh sách bài thi {skillLabel}
        </Link>
      </div>

    </main>
    {showProgressModal && progressTask ? <PostAttemptReviewModal
      task={progressTask}
      title={attempt?.title ?? `Bài ${skillLabel}`}
      correctCount={result.correctCount}
      incorrectCount={result.incorrectCount}
      unansweredCount={result.unansweredCount}
      typeBreakdown={typeBreakdown}
      comprehension={comprehension}
      errorAnalysis={errorAnalysis}
      checklistValues={checklistValues}
      saving={progressSaving}
      message={progressMessage}
      practiceUrl={catalogUrl}
      onComprehensionChange={setComprehension}
      onErrorAnalysisChange={setErrorAnalysis}
      onChecklistChange={(id, completed) => setChecklistValues((current) => ({ ...current, [id]: completed }))}
      onSave={saveProgressSummary}
      onDefer={deferProgressReview}
    /> : null}
  </div></AttemptAnnotationsProvider>;
}

function PostAttemptReviewModal({
  task,
  title,
  correctCount,
  incorrectCount,
  unansweredCount,
  typeBreakdown,
  comprehension,
  errorAnalysis,
  checklistValues,
  saving,
  message,
  practiceUrl,
  onComprehensionChange,
  onErrorAnalysisChange,
  onChecklistChange,
  onSave,
  onDefer,
}: {
  task: StudentProgressTask;
  title: string;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  typeBreakdown: Array<{ typeName: string; total: number; correct: number; incorrect: number; unanswered: number }>;
  comprehension: string;
  errorAnalysis: string;
  checklistValues: Record<string, boolean>;
  saving: boolean;
  message: string;
  practiceUrl: string;
  onComprehensionChange: (value: string) => void;
  onErrorAnalysisChange: (value: string) => void;
  onChecklistChange: (id: string, completed: boolean) => void;
  onSave: () => Promise<boolean>;
  onDefer: () => void;
}) {
  const total = correctCount + incorrectCount + unansweredCount;
  const percentage = total ? Math.round((correctCount / total) * 100) : 0;
  const weakGroups = typeBreakdown
    .filter((item) => item.incorrect + item.unanswered > 0)
    .sort((left, right) => (right.incorrect + right.unanswered) - (left.incorrect + left.unanswered))
    .slice(0, 3);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDefer();
    };
    document.addEventListener("keydown", closeOnEscape);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [onDefer]);

  return <div className="fixed inset-0 z-50 grid place-items-center bg-[#172033]/35 p-3 backdrop-blur-[3px] sm:p-6" role="presentation">
    <section role="dialog" aria-modal="true" aria-labelledby="post-attempt-review-title" className="flex h-[560px] min-h-0 max-h-[calc(100%-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#DDE7F0] dark:border-[var(--student-border)] bg-[#F7FAFD] dark:bg-[#1C2838] shadow-[0_28px_80px_rgba(31,41,55,0.22)] [@media(max-height:760px)]:h-[420px]">
      <header className="flex items-start justify-between gap-4 border-b border-[#E8EEF4] dark:border-[var(--student-border)] bg-[var(--student-surface)] px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="inline-flex rounded-full bg-[#FFEAF1] dark:bg-[#392630] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#A83F62] dark:text-[#DFAABB]">Sau lần làm này</p>
          <h2 id="post-attempt-review-title" className="mt-1 truncate text-xl font-extrabold text-[var(--student-text)]">Nhìn lại nhanh trước khi luyện tiếp</h2>
          <p className="mt-1 truncate text-sm text-[var(--student-text-muted)]">{title}</p>
        </div>
        <button type="button" onClick={onDefer} aria-label="Đóng và hoàn thành sau" className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#DDE7F0] dark:border-[var(--student-border)] bg-[#F8FBFF] dark:bg-[#1C2838] text-[var(--student-text-muted)] transition hover:border-[#B8D5EE] dark:hover:border-[var(--student-border)] hover:bg-[#EDF6FF] dark:hover:bg-[#1C2838] hover:text-[#27679F] dark:hover:text-[#A1C7E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A8CC8]"><X size={19} /></button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[0.92fr_1.08fr]">
          <div className="space-y-4">
            <section className="rounded-2xl border border-[#F0CDDA] dark:border-[var(--student-border)] bg-[#FFF7FA] dark:bg-[#392630] p-5">
              <div className="flex items-end justify-between gap-4">
                <div><span className="text-xs font-extrabold uppercase tracking-wide text-[#9A5C70] dark:text-[#D3B6BF]">Kết quả lần này</span><strong className="mt-1 block text-4xl font-black tracking-tight text-[#9F3E60] dark:text-[#DEABBD]">{correctCount}<span className="text-2xl text-[#C68A9D] dark:text-[#D9B0BD]">/{total}</span></strong></div>
                <span className="rounded-full border border-[#F0CDDA] dark:border-[var(--student-border)] bg-[var(--student-surface)] px-3 py-1.5 text-sm font-extrabold text-[#A83F62] dark:text-[#DFAABB] shadow-sm">{percentage}%</span>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-[#EAF9F3] dark:bg-[#182C22] px-2 py-3 text-center"><strong className="block text-lg text-[#14745A] dark:text-[#9EEAD6]">{correctCount}</strong><span className="text-[11px] font-bold text-[#438C78] dark:text-[#B0D9CE]">Đúng</span></div>
                <div className="rounded-xl bg-[#FFF0F2] dark:bg-[#392630] px-2 py-3 text-center"><strong className="block text-lg text-[#C4455C] dark:text-[#E3A6B1]">{incorrectCount}</strong><span className="text-[11px] font-bold text-[#B86673] dark:text-[#DAAFB6]">Sai</span></div>
                <div className="rounded-xl bg-[#FFF7E8] dark:bg-[#3A3222] px-2 py-3 text-center"><strong className="block text-lg text-[#A86B13] dark:text-[#EACB9E]">{unansweredCount}</strong><span className="text-[11px] font-bold text-[#A88145] dark:text-[#DDCAAC]">Bỏ trống</span></div>
              </div>
            </section>

            <section className="rounded-2xl border border-[#CFE4F5] dark:border-[var(--student-border)] bg-[#F5FAFF] dark:bg-[#1C2838] p-4">
              <div className="flex items-center gap-2 text-[#3976B8] dark:text-[#A5C3E3]"><Sparkle size={18} weight="fill" /><h3 className="text-sm font-extrabold text-[var(--student-text)]">Nhóm cần xem lại</h3></div>
              {weakGroups.length ? <div className="mt-3 grid gap-2">{weakGroups.map((group) => <div key={group.typeName} className="flex items-center justify-between gap-3 rounded-xl border border-[#DCEBF7] dark:border-[var(--student-border)] bg-[var(--student-surface)] px-3 py-2.5 text-sm shadow-sm"><span className="min-w-0 truncate font-semibold text-[var(--student-text)]">{group.typeName}</span><strong className="shrink-0 rounded-full bg-[#E9F4FF] dark:bg-[#1C2838] px-2.5 py-1 text-xs text-[#27679F] dark:text-[#A1C7E8]">{group.incorrect + group.unanswered}/{group.total}</strong></div>)}</div> : <p className="mt-3 text-sm font-semibold text-[#3976B8] dark:text-[#A5C3E3]">Không có nhóm câu nổi bật.</p>}
            </section>

            <section className="rounded-2xl border border-[#CFE9DF] dark:border-[var(--student-border)] bg-[#F3FBF7] dark:bg-[#182C22] p-4">
              <div className="flex items-center justify-between gap-3"><label htmlFor="review-comprehension" className="text-sm font-extrabold text-[var(--student-text)]">Mức độ thấu hiểu</label><strong className="text-xl text-[#16715A] dark:text-[#9EEAD7]">{comprehension}%</strong></div>
              <input id="review-comprehension" type="range" min="0" max="100" step="5" value={comprehension} onChange={(event) => onComprehensionChange(event.target.value)} className="mt-3 w-full accent-[#25A47C]" />
              <div className="mt-1 flex justify-between text-[10px] font-bold text-[#6E9A8D] dark:text-[#BACFC9]"><span>Cần luyện lại</span><span>Đã nắm chắc</span></div>
            </section>
          </div>

          <div className="space-y-4">
            <section className="rounded-2xl border border-[#E9D5DD] dark:border-[var(--student-border)] bg-[var(--student-surface)] p-4 shadow-[0_8px_24px_rgba(136,68,88,0.06)]">
              <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-extrabold text-[var(--student-text)]">Checklist sau bài làm</h3><span className="inline-flex items-center gap-1 rounded-full bg-[#FFEAF1] dark:bg-[#392630] px-2.5 py-1 text-xs font-extrabold text-[#A83F62] dark:text-[#DFAABB]"><ListChecks size={14} weight="fill" /> {task.checklist.filter((item) => checklistValues[item.id]).length}/{task.checklist.length}</span></div>
              <div className="mt-3 grid gap-2">{task.checklist.map((item) => <label key={item.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition ${checklistValues[item.id] ? "border-[#9BD9C4] dark:border-[var(--student-border)] bg-[#EEFBF6] dark:bg-[#182C22]" : "border-[#E4EAF0] dark:border-[var(--student-border)] bg-[#FAFCFE] dark:bg-[#1C2838] hover:border-[#E0B9C7] dark:hover:border-[var(--student-border)] hover:bg-[#FFF8FA] dark:hover:bg-[#392630]"}`}><input type="checkbox" checked={Boolean(checklistValues[item.id])} onChange={(event) => onChecklistChange(item.id, event.target.checked)} className="size-4 shrink-0 accent-[#25A47C]" /><span className="flex min-w-0 flex-1 items-center justify-between gap-2 text-sm font-semibold leading-5 text-[var(--student-text)]"><span>{item.label}</span>{item.required ? <small className="shrink-0 rounded-full bg-[#FFF0F3] dark:bg-[#392630] px-2 py-0.5 text-[10px] font-extrabold text-[#B7476B] dark:text-[#DEAABB]">Bắt buộc</small> : null}</span></label>)}</div>
            </section>

            <section className="rounded-2xl border border-[#F0DFC0] dark:border-[var(--student-border)] bg-[#FFFCF5] dark:bg-[#3A3222] p-4">
              <label htmlFor="review-error-analysis" className="text-sm font-extrabold text-[var(--student-text)]">Kết luận cho lần luyện tiếp theo</label>
              <textarea id="review-error-analysis" rows={5} value={errorAnalysis} onChange={(event) => onErrorAnalysisChange(event.target.value)} className="mt-3 w-full resize-y rounded-xl border border-[#E9D7B8] dark:border-[var(--student-border)] bg-[var(--student-surface)] px-3 py-2.5 text-sm leading-6 text-[var(--student-text)] outline-none transition focus:border-[#C38A34] focus:ring-2 focus:ring-[#F3DDAF]" />
            </section>
            {message ? <p role="status" className="rounded-xl border border-[#CFE9DF] dark:border-[var(--student-border)] bg-[#F0FBF6] dark:bg-[#182C22] px-3 py-2 text-xs font-bold text-[#16715A] dark:text-[#9EEAD7]">{message}</p> : null}
          </div>
        </div>
      </div>

      <footer className="flex flex-col-reverse gap-2 border-t border-[#E5EDF4] dark:border-[var(--student-border)] bg-[var(--student-surface)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Link href={practiceUrl} onClick={onDefer} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#CFE1F1] dark:border-[var(--student-border)] bg-[#F5FAFF] dark:bg-[#1C2838] px-4 text-sm font-extrabold text-[#27679F] dark:text-[#A1C7E8] transition hover:bg-[#EAF4FF] dark:hover:bg-[#1C2838] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A8CC8]">Để sau, luyện lại <ArrowRight size={16} /></Link>
        <button type="button" disabled={saving || !task.attemptId} onClick={() => void onSave()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#B7476B] px-5 text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(183,71,107,0.22)] transition hover:bg-[#A33F60] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7476B] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-55">{saving ? <CircleNotch size={17} className="animate-spin" /> : <CheckCircle size={17} weight="fill" />}{saving ? "Đang lưu…" : "Lưu vào tiến độ"}</button>
      </footer>
    </section>
  </div>;
}

function MistakeReviewForm({
  attemptId,
  questionKey,
  skill,
  initialReview,
  onSaved,
  onDeleted,
}: {
  attemptId: string;
  questionKey: string;
  skill: string;
  initialReview?: TestAttemptQuestionReview;
  onSaved: (review: TestAttemptQuestionReview) => void;
  onDeleted: () => void;
}) {
  const [reasonCode, setReasonCode] = useState<TestAttemptErrorReason>(initialReview?.reasonCode ?? "UNKNOWN_VOCABULARY");
  const [note, setNote] = useState(initialReview?.note ?? "");
  const [needsRetry, setNeedsRetry] = useState(initialReview?.needsRetry ?? false);
  const [vocabularyTerm, setVocabularyTerm] = useState(initialReview?.vocabularyTerm ?? "");
  const [vocabularyMeaning, setVocabularyMeaning] = useState(initialReview?.vocabularyMeaning ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const save = async () => {
    setSaving(true);
    setMessage("");
    const request: SaveTestAttemptQuestionReviewRequest = {
      reasonCode,
      note: note.trim() || null,
      needsRetry,
      vocabularyTerm: vocabularyTerm.trim() || null,
      vocabularyMeaning: vocabularyMeaning.trim() || null,
    };
    try {
      const saved = await saveReadingAttemptReview(attemptId, questionKey, request, skill);
      onSaved(saved);
      setMessage("Đã lưu");
    } catch (failure) {
      setMessage(requestMessage(failure));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    setMessage("");
    try {
      await deleteReadingAttemptReview(attemptId, questionKey, skill);
      onDeleted();
      setMessage("Đã bỏ review");
    } catch (failure) {
      setMessage(requestMessage(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-extrabold text-amber-950 dark:text-amber-300">Học từ lỗi sai</p>
          <p className="mt-0.5 text-xs text-amber-900/70 dark:text-amber-300">Ghi lại một lý do ngắn để lần sau biết cần sửa gì.</p>
        </div>
        {message ? <span className="text-xs font-bold text-amber-900 dark:text-amber-300">{message}</span> : null}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-[var(--student-text)]">
          Lý do sai
          <select
            value={reasonCode}
            onChange={(event) => setReasonCode(event.target.value as TestAttemptErrorReason)}
            className="mt-1.5 min-h-10 w-full rounded-lg border border-amber-200 dark:border-amber-800 bg-[var(--student-surface)] px-3 text-sm font-medium text-[var(--student-text)] outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          >
            {ERROR_REASON_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>

        <label className="flex items-end gap-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-[var(--student-surface)] px-3 py-2.5 text-xs font-bold text-[var(--student-text)]">
          <input type="checkbox" checked={needsRetry} onChange={(event) => setNeedsRetry(event.target.checked)} className="size-4 accent-[#8f4458]" />
          Cần làm lại câu này
        </label>
      </div>

      <label className="mt-3 block text-xs font-bold text-[var(--student-text)]">
        Ghi chú cá nhân
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={1000}
          rows={2}
          placeholder="Ví dụ: nghe thấy từ đúng nhưng bị distractor ở câu sau..."
          className="mt-1.5 w-full resize-y rounded-lg border border-amber-200 dark:border-amber-800 bg-[var(--student-surface)] px-3 py-2 text-sm font-medium text-[var(--student-text)] outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
        />
      </label>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-[var(--student-text)]">
          Từ mới (nếu có)
          <input value={vocabularyTerm} onChange={(event) => setVocabularyTerm(event.target.value)} maxLength={200} className="mt-1.5 min-h-10 w-full rounded-lg border border-amber-200 dark:border-amber-800 bg-[var(--student-surface)] px-3 text-sm font-medium text-[var(--student-text)] outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200" placeholder="Từ / cụm từ" />
        </label>
        <label className="text-xs font-bold text-[var(--student-text)]">
          Nghĩa / cách nhớ
          <input value={vocabularyMeaning} onChange={(event) => setVocabularyMeaning(event.target.value)} maxLength={500} className="mt-1.5 min-h-10 w-full rounded-lg border border-amber-200 dark:border-amber-800 bg-[var(--student-surface)] px-3 text-sm font-medium text-[var(--student-text)] outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200" placeholder="Nghĩa hoặc ghi chú nhớ" />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={saving} onClick={() => void save()} className="min-h-9 rounded-lg bg-[#8f4458] px-4 text-xs font-extrabold text-white transition hover:bg-[#743447] disabled:cursor-not-allowed disabled:opacity-60">
          {saving ? "Đang lưu..." : initialReview ? "Cập nhật review" : "Lưu review"}
        </button>
        {initialReview ? <button type="button" disabled={saving} onClick={() => void remove()} className="min-h-9 rounded-lg border border-amber-300 dark:border-amber-800 bg-[var(--student-surface)] px-4 text-xs font-extrabold text-amber-900 dark:text-amber-300 transition hover:bg-amber-100 dark:hover:bg-amber-950/40 disabled:cursor-not-allowed disabled:opacity-60">Bỏ review</button> : null}
      </div>
    </div>
  );
}

/** SVG Donut Chart Component */
function DonutChart({ correct, incorrect, unanswered }: { correct: number; incorrect: number; unanswered: number }) {
  const total = Math.max(1, correct + incorrect + unanswered);
  const size = 120;
  const strokeWidth = 11;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const correctArc = (correct / total) * circumference;
  const incorrectArc = (incorrect / total) * circumference;
  const unansweredArc = (unanswered / total) * circumference;

  const correctOffset = 0;
  const incorrectOffset = -correctArc;
  const unansweredOffset = -(correctArc + incorrectArc);

  return (
    <div className={styles.donut} role="img" aria-label={`${correct} câu đúng, ${incorrect} câu sai, ${unanswered} câu bỏ qua`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rotate-[-90deg]">
        {/* Background base circle */}
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--student-border)" strokeWidth={strokeWidth} />
        {/* Unanswered arc */}
        {unanswered > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--student-text-soft)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${unansweredArc} ${circumference - unansweredArc}`}
            strokeDashoffset={unansweredOffset}
          />
        )}
        {/* Incorrect arc */}
        {incorrect > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#ef4444"
            strokeWidth={strokeWidth}
            strokeDasharray={`${incorrectArc} ${circumference - incorrectArc}`}
            strokeDashoffset={incorrectOffset}
          />
        )}
        {/* Correct arc */}
        {correct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#22c55e"
            strokeWidth={strokeWidth}
            strokeDasharray={`${correctArc} ${circumference - correctArc}`}
            strokeDashoffset={correctOffset}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={styles.donutValue}>{correct}/{total}</span>
        <span className={styles.caption}>câu đúng</span>
      </div>
    </div>
  );
}

/** Formats duration between startedAt and submittedAt */
function formatDurationTime(startedAt?: string | null, submittedAt?: string | null, elapsedSeconds?: number) {
  if (!startedAt || !submittedAt) return null;
  const start = Date.parse(startedAt);
  const end = Date.parse(submittedAt);
  if (isNaN(start) || isNaN(end) || end <= start) return null;
  return formatElapsedSeconds(elapsedSeconds ?? Math.floor((end - start) / 1000));
}

function formatElapsedSeconds(value: number) {
  const seconds = Math.max(0, Math.floor(value));
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${hrs.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

/** Status Badge for Questions */
function QuestionStatusBadge({ correct, answered, score, maxScore }: { correct: boolean | null; answered: boolean; score: number; maxScore: number }) {
  if (!answered) {
    return <span className="rounded-full bg-[var(--student-border)] px-3 py-1 text-xs font-extrabold text-[var(--student-text-muted)]">⚪ Chưa trả lời</span>;
  }
  if (correct) {
    return <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/40 px-3 py-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300"><CheckCircle size={15} weight="fill" /> Đúng ({score}/{maxScore})</span>;
  }
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 dark:bg-rose-950/40 px-3 py-1 text-xs font-extrabold text-rose-700 dark:text-rose-300"><XCircle size={15} weight="fill" /> Chưa đúng ({score}/{maxScore})</span>;
}
