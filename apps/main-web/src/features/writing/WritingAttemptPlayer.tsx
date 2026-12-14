"use client";
import { AttemptAnnotationsProvider } from "@/features/reading/AttemptAnnotations";
import { VocabularySelection } from "@/features/flashcards/VocabularySelection";

import type { SaveWritingResponseItem, StudentWritingAttempt, WritingTask } from "@ielts/contracts";
import { ArrowLeft, CaretDown, CaretUp, CheckCircle, CircleNotch, Clock, FloppyDisk, ListBullets, PaperPlaneTilt, WarningCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type CSSProperties, type MouseEvent as ReactMouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StudentSessionGate } from "@/features/student-auth/StudentSessionGate";
import { AuthenticatedDiagramImage } from "@/features/reading/AuthenticatedDiagramImage";
import {
  isReadingFontScale,
  migrateLegacyReadingFontScale,
  READING_FONT_SCALE_OPTIONS,
  READING_FONT_SCALE_STORAGE_KEY,
  type ReadingFontScale,
} from "@/features/reading/readingFontScale";
import { pauseWritingAttempt, resumeWritingAttempt, saveWritingResponses, submitWritingAttempt } from "./writingApi";
import styles from "./WritingAttemptPlayer.module.css";

type SaveState = "idle" | "saving" | "saved" | "offline" | "failed";
type WritingSectionSpec = { label: string; placeholder: string };

function writingSections(task: WritingTask): WritingSectionSpec[] {
  if (task.responseMode === "FREEFORM") return [{ label: "Bài viết", placeholder: "Nhập bài viết của bạn ở đây..." }];
  const taskText = `${task.title} ${task.promptHtml.replace(/<[^>]*>/g, " ")}`;
  if (task.taskNo === 1 && /\b(letter|email|e-mail)\b/i.test(taskText)) return [
    { label: "Lời chào & mở bài", placeholder: "Nêu người nhận và mục đích viết thư..." },
    { label: "Nội dung 1", placeholder: "Triển khai yêu cầu thứ nhất của đề..." },
    { label: "Nội dung 2", placeholder: "Triển khai các yêu cầu còn lại..." },
    { label: "Kết thư", placeholder: "Hoàn thiện lời kết phù hợp..." },
  ];
  if (task.taskNo === 1) return [
    { label: "Introduction", placeholder: "Paraphrase đề bài..." },
    { label: "Overview", placeholder: "Tóm tắt những đặc điểm nổi bật nhất..." },
    { label: "Body 1", placeholder: "Mô tả và so sánh nhóm thông tin đầu tiên..." },
    { label: "Body 2", placeholder: "Mô tả và so sánh nhóm thông tin còn lại..." },
  ];
  return [
    { label: "Introduction", placeholder: "Paraphrase đề bài và nêu quan điểm..." },
    { label: "Body 1", placeholder: "Triển khai luận điểm thứ nhất..." },
    { label: "Body 2", placeholder: "Triển khai luận điểm thứ hai..." },
    { label: "Conclusion", placeholder: "Tóm tắt lập luận và khẳng định quan điểm..." },
  ];
}

function splitResponse(text: string, sectionCount: number) {
  const values = Array.from({ length: sectionCount }, () => "");
  if (!text.trim()) return values;
  const paragraphs = text.trim().split(/\n\s*\n/);
  paragraphs.slice(0, sectionCount).forEach((paragraph, index) => { values[index] = paragraph; });
  if (paragraphs.length > sectionCount) values[sectionCount - 1] = paragraphs.slice(sectionCount - 1).join("\n\n");
  return values;
}

function wordCount(value: string) {
  const text = value.trim();
  return text ? text.split(/\s+/).length : 0;
}

function formatTime(total: number) {
  const safe = Math.max(0, total);
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function draftKey(attemptId: string) { return `writing-attempt-draft:${attemptId}`; }

function readDraft(attemptId: string): SaveWritingResponseItem[] {
  try {
    const value = JSON.parse(localStorage.getItem(draftKey(attemptId)) ?? "[]") as SaveWritingResponseItem[];
    return Array.isArray(value) ? value.filter((item) => item && typeof item.taskKey === "string" && typeof item.text === "string" && typeof item.clientRevision === "number") : [];
  } catch { return []; }
}

function storeDraft(attemptId: string, responses: SaveWritingResponseItem[]) {
  try { localStorage.setItem(draftKey(attemptId), JSON.stringify(responses)); } catch {}
}

function clearDraft(attemptId: string) {
  try { localStorage.removeItem(draftKey(attemptId)); } catch {}
}

export function WritingAttemptPlayer({ attemptId }: { attemptId: string }) {
  return <StudentSessionGate><WritingAttemptContent attemptId={attemptId} /></StudentSessionGate>;
}

function WritingAttemptContent({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [attempt, setAttempt] = useState<StudentWritingAttempt | null>(null);
  const [activeTaskKey, setActiveTaskKey] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [sectionAnswers, setSectionAnswers] = useState<Record<string, string[]>>({});
  const [revisions, setRevisions] = useState<Record<string, number>>({});
  const [dirtyKeys, setDirtyKeys] = useState<Set<string>>(new Set());
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [remaining, setRemaining] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showSubmitConfirmation, setShowSubmitConfirmation] = useState(false);
  const [fontScale, setFontScale] = useState<ReadingFontScale>("standard");
  const [outlineOpen, setOutlineOpen] = useState(false);
  const submitDialogRef = useRef<HTMLElement>(null);
  const cancelSubmitRef = useRef<HTMLButtonElement>(null);
  const submitStartedRef = useRef(false);
  const savePromiseRef = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    try {
      const savedScale = localStorage.getItem(READING_FONT_SCALE_STORAGE_KEY);
      if (isReadingFontScale(savedScale)) setFontScale(savedScale);
      else {
        const migrated = migrateLegacyReadingFontScale(localStorage.getItem("ielts_exam_font_scale"));
        setFontScale(migrated);
        localStorage.setItem(READING_FONT_SCALE_STORAGE_KEY, migrated);
      }
    } catch {}
  }, []);

  useEffect(() => {
    let active = true;
    void resumeWritingAttempt(attemptId)
      .then((value) => {
        if (!active) return;
        if (value.status !== "IN_PROGRESS") {
          router.replace(`/student/writing/attempts/${attemptId}/result`);
          return;
        }
        const nextAnswers: Record<string, string> = {};
        const nextRevisions: Record<string, number> = {};
        value.responses.forEach((response) => {
          nextAnswers[response.taskKey] = response.text;
          nextRevisions[response.taskKey] = response.clientRevision;
        });
        const local = readDraft(attemptId);
        const recovered = new Set<string>();
        local.forEach((response) => {
          if (response.clientRevision > (nextRevisions[response.taskKey] ?? -1)) {
            nextAnswers[response.taskKey] = response.text;
            nextRevisions[response.taskKey] = response.clientRevision;
            recovered.add(response.taskKey);
          }
        });
        setAttempt(value);
        setAnswers(nextAnswers);
        setSectionAnswers(Object.fromEntries(value.tasks.map((task) => [
          task.taskKey,
          splitResponse(nextAnswers[task.taskKey] ?? "", writingSections(task).length),
        ])));
        setRevisions(nextRevisions);
        setDirtyKeys(recovered);
        setActiveTaskKey(value.tasks[0]?.taskKey ?? "");
        setRemaining(value.remainingSeconds);
      })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Không thể tải bài Writing."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attemptId, router]);

  useEffect(() => {
    const requestPause = () => { void pauseWritingAttempt(attemptId).catch(() => undefined); };
    const pauseTimer = () => {
      setTimerRunning(false);
      requestPause();
    };
    const syncVisibility = () => {
      if (document.visibilityState === "hidden") {
        pauseTimer();
        return;
      }
      void resumeWritingAttempt(attemptId).then((value) => {
        if (value.status !== "IN_PROGRESS") {
          router.replace(`/student/writing/attempts/${attemptId}/result`);
          return;
        }
        setAttempt(value);
        setRemaining(value.remainingSeconds);
        setTimerRunning(true);
      }).catch(() => setTimerRunning(false));
    };
    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("pagehide", pauseTimer);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      window.removeEventListener("pagehide", pauseTimer);
      requestPause();
    };
  }, [attemptId, router]);

  const pendingPayload = useMemo(() => Array.from(dirtyKeys).map((taskKey) => ({
    taskKey,
    text: answers[taskKey] ?? "",
    clientRevision: revisions[taskKey] ?? 0,
  })), [answers, dirtyKeys, revisions]);

  const flush = useCallback(async () => {
    if (savePromiseRef.current) return savePromiseRef.current;
    if (!pendingPayload.length) return true;
    if (!navigator.onLine) { setSaveState("offline"); return false; }
    const snapshot = pendingPayload;
    setSaveState("saving");
    const operation = (async () => {
      try {
        await saveWritingResponses(attemptId, snapshot);
        setDirtyKeys((current) => {
          const next = new Set(current);
          snapshot.forEach((item) => {
            if ((revisions[item.taskKey] ?? 0) === item.clientRevision) next.delete(item.taskKey);
          });
          return next;
        });
        setSaveState("saved");
        return true;
      } catch (reason) {
        setSaveState(navigator.onLine ? "failed" : "offline");
        setError(reason instanceof Error ? reason.message : "Không thể tự động lưu bài viết.");
        return false;
      } finally {
        savePromiseRef.current = null;
      }
    })();
    savePromiseRef.current = operation;
    return operation;
  }, [attemptId, pendingPayload, revisions]);

  useEffect(() => {
    if (!pendingPayload.length || saveState === "saving") return;
    storeDraft(attemptId, pendingPayload);
    const timeout = window.setTimeout(() => { void flush(); }, 1200);
    return () => window.clearTimeout(timeout);
  }, [attemptId, flush, pendingPayload, saveState]);

  useEffect(() => {
    if (!dirtyKeys.size) clearDraft(attemptId);
  }, [attemptId, dirtyKeys.size]);

  useEffect(() => {
    const online = () => { if (dirtyKeys.size) void flush(); };
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [dirtyKeys.size, flush]);

  const submit = useCallback(async () => {
    if (submitStartedRef.current) return;
    submitStartedRef.current = true;
    setSubmitting(true);
    setError("");
    try {
      const saved = await flush();
      if (!saved && dirtyKeys.size) throw new Error("Bài còn thay đổi chưa đồng bộ. Hãy kiểm tra kết nối mạng rồi thử lại.");
      await submitWritingAttempt(attemptId);
      clearDraft(attemptId);
      const fromPlacement = searchParams?.get("from") === "placement";
      if (fromPlacement) {
        router.replace("/student/placement-test/mocktest");
      } else {
        router.replace(`/student/writing/attempts/${attemptId}/result`);
      }
    } catch (reason) {
      submitStartedRef.current = false;
      setSubmitting(false);
      setError(reason instanceof Error ? reason.message : "Không thể nộp bài Writing.");
    }
  }, [attemptId, dirtyKeys.size, flush, router, searchParams]);

  useEffect(() => {
    if (!showSubmitConfirmation) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelSubmitRef.current?.focus();

    function handleDialogKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitStartedRef.current) {
        setShowSubmitConfirmation(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = submitDialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)");
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleDialogKeyDown);
    return () => {
      document.removeEventListener("keydown", handleDialogKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [showSubmitConfirmation]);

  useEffect(() => {
    if (!attempt || !timerRunning) return;
    const timer = window.setInterval(() => {
      setRemaining((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          void submit();
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, submit, timerRunning]);

  if (loading) return <div className={styles.state}><CircleNotch size={26} className={styles.spin} /> Đang chuẩn bị phòng thi Writing...</div>;
  if (!attempt) return <div className={styles.state}><WarningCircle size={28} /><strong>Không thể mở bài Writing</strong><p>{error}</p><Link href="/student/practice?skill=WRITING">Quay lại danh mục</Link></div>;

  const activeTask = attempt.tasks.find((task) => task.taskKey === activeTaskKey) ?? attempt.tasks[0];
  if (!activeTask) return <div className={styles.state}>Đề Writing chưa có task hợp lệ.</div>;
  const currentText = answers[activeTask.taskKey] ?? "";
  const words = wordCount(currentText);
  const totalWords = attempt.tasks.reduce((total, task) => total + wordCount(answers[task.taskKey] ?? ""), 0);
  const tasksBelowMinimum = attempt.tasks.filter((task) => wordCount(answers[task.taskKey] ?? "") < task.minWords);
  const sectionSpecs = writingSections(activeTask);
  const activeSections = sectionAnswers[activeTask.taskKey] ?? splitResponse(currentText, sectionSpecs.length);
  const activeFontScale = READING_FONT_SCALE_OPTIONS.find((option) => option.value === fontScale) ?? READING_FONT_SCALE_OPTIONS[0];
  const examStyle = {
    "--exam-content-size": `${activeFontScale.pixels}px`,
    "--exam-content-line-height": activeFontScale.lineHeight,
  } as CSSProperties;

  function changeFontScale(next: ReadingFontScale) {
    setFontScale(next);
    try { localStorage.setItem(READING_FONT_SCALE_STORAGE_KEY, next); } catch {}
  }

  function updateAnswer(text: string) {
    const taskKey = activeTask.taskKey;
    const nextRevisions = { ...revisions, [taskKey]: (revisions[taskKey] ?? 0) + 1 };
    const nextAnswers = { ...answers, [taskKey]: text };
    setAnswers(nextAnswers);
    setRevisions(nextRevisions);
    setDirtyKeys((current) => new Set(current).add(taskKey));
    setSaveState(navigator.onLine ? "idle" : "offline");
    storeDraft(attemptId, Object.keys(nextAnswers).map((key) => ({ taskKey: key, text: nextAnswers[key] ?? "", clientRevision: nextRevisions[key] ?? 0 })));
  }

  function updateSection(index: number, text: string) {
    const next = [...activeSections];
    next[index] = text;
    setSectionAnswers((current) => ({ ...current, [activeTask.taskKey]: next }));
    updateAnswer(next.join("\n\n"));
  }

  async function exitPlayer(event: ReactMouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    setTimerRunning(false);
    try {
      await pauseWritingAttempt(attemptId);
    } catch {
      // Navigation still proceeds; pagehide keeps a second chance to persist the pause.
    } finally {
      router.push("/student/practice?skill=WRITING");
    }
  }

  return (
    <AttemptAnnotationsProvider attemptId={attemptId}>
    <main className={styles.examShell} style={examStyle}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <Link href="/student/practice?skill=WRITING" onClick={exitPlayer} aria-label="Thoát bài thi"><ArrowLeft size={20} /></Link>
          <div><span>Writing practice</span><strong>{attempt.title}</strong></div>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.saveState} aria-live="polite">
            {saveState === "saving" ? <CircleNotch className={styles.spin} /> : saveState === "saved" ? <CheckCircle /> : <FloppyDisk />}
            {saveState === "saving" ? "Đang lưu" : saveState === "saved" ? "Đã lưu" : saveState === "offline" ? "Đã lưu trên thiết bị" : saveState === "failed" ? "Lưu thất bại" : "Tự động lưu"}
          </span>
          <nav className={styles.taskTabs} aria-label="Writing tasks">
            {attempt.tasks.map((task) => {
              const count = wordCount(answers[task.taskKey] ?? "");
              return <button key={task.taskKey} type="button" onClick={() => setActiveTaskKey(task.taskKey)} aria-current={task.taskKey === activeTask.taskKey ? "page" : undefined}>
                <span>Task {task.taskNo}</span><small>{count}/{task.minWords}</small>
              </button>;
            })}
          </nav>
          <div className={styles.fontControls} role="group" aria-label="Cỡ chữ nội dung bài thi">
            {READING_FONT_SCALE_OPTIONS.map((option) => (
              <button key={option.value} type="button" onClick={() => changeFontScale(option.value)} aria-pressed={fontScale === option.value} aria-label={`Cỡ chữ ${option.label}, ${option.pixels} pixel`} title={`${option.label}: ${option.pixels} px`}>
                {option.glyph}
              </button>
            ))}
          </div>
          <div className={`${styles.timer} ${remaining < 300 ? styles.urgent : ""}`}><Clock size={18} /><span>{formatTime(remaining)}</span></div>
          <button type="button" onClick={() => { setError(""); setShowSubmitConfirmation(true); }} disabled={submitting} className={styles.submit}>
            {submitting ? <CircleNotch className={styles.spin} /> : <PaperPlaneTilt />} Nộp bài
          </button>
        </div>
      </header>

      {error ? <div role="alert" className={styles.error}><WarningCircle size={17} />{error}<button type="button" onClick={() => setError("")}>Đóng</button></div> : null}

      <section className={styles.workspace}>
        <article className={styles.promptPane}>
          <div className={styles.promptMeta}>
            <span className={styles.partLabel}>Writing Task {activeTask.taskNo}</span>
            <span>{activeTask.suggestedTimeMinutes} phút</span>
            <span>Tối thiểu {activeTask.minWords} từ</span>
          </div>
          <h1>{activeTask.title}</h1>
          <p className={styles.instruction}>You should spend about {activeTask.suggestedTimeMinutes} minutes on this task.</p>
          <VocabularySelection sectionKey={`surface:writing:${activeTask.taskKey}:prompt`} sourceLabel={`Writing Task ${activeTask.taskNo}`} examMode={searchParams.get("mode") === "exam" || searchParams.get("from") === "placement"}><div className={styles.promptHtml} dangerouslySetInnerHTML={{ __html: activeTask.promptHtml }} /></VocabularySelection>
          {activeTask.imageUrl ? <figure className={styles.imageFrame}><AuthenticatedDiagramImage src={activeTask.imageUrl} alt={activeTask.imageAltText ?? "Writing task material"} className={styles.taskImage} fallbackText="Không thể tải ảnh minh họa đề Writing." /></figure> : null}
          <p className={styles.minimum}>Write at least <strong>{activeTask.minWords} words.</strong></p>
        </article>

        <section className={styles.answerPane} aria-label={`Answer for Writing Task ${activeTask.taskNo}`}>
          <div className={styles.answerHeading}><div><span>Bài viết của bạn</span><small>{activeTask.responseMode === "STRUCTURED" ? "Viết theo từng phần" : `Writing Task ${activeTask.taskNo}`}</small></div><strong className={words < activeTask.minWords ? styles.belowMinimum : styles.metMinimum}>{words} từ</strong></div>
          <div className={styles.editorScroll}>
            {activeTask.responseMode === "STRUCTURED" ? sectionSpecs.map((section, index) => {
              const sectionWords = wordCount(activeSections[index] ?? "");
              const editorId = `writing-section-${activeTask.taskNo}-${index}`;
              const isBodySection = /^(Body|Nội dung)/.test(section.label);
              return <label key={section.label} className={`${styles.sectionEditor} ${isBodySection ? styles.bodyEditor : ""}`} htmlFor={editorId}>
                <span><strong>{section.label}</strong><small>{sectionWords} từ</small></span>
                <textarea id={editorId} value={activeSections[index] ?? ""} onChange={(event) => updateSection(index, event.target.value)} spellCheck aria-label={`${section.label}, Writing Task ${activeTask.taskNo}`} placeholder={section.placeholder} autoFocus={index === 0} />
              </label>;
            }) : <textarea className={styles.freeformEditor} value={currentText} onChange={(event) => updateAnswer(event.target.value)} spellCheck aria-label={`Writing Task ${activeTask.taskNo} answer`} placeholder="Nhập bài viết của bạn ở đây..." autoFocus />}
          </div>
          <footer><span>Bài viết được tự động lưu.</span><span>{words < activeTask.minWords ? `Nên viết thêm ${activeTask.minWords - words} từ` : "Đã đạt số từ tối thiểu"}</span></footer>
        </section>

      </section>

      <section className={`${styles.outlineDock} ${outlineOpen ? styles.outlineDockOpen : ""}`} aria-label="Bố cục bài viết">
        <button type="button" className={styles.outlineToggle} onClick={() => setOutlineOpen((open) => !open)} aria-expanded={outlineOpen} aria-controls="writing-outline-content">
          <ListBullets /><span>Bố cục bài viết</span><small>Task {activeTask.taskNo} · {sectionSpecs.length} phần</small>{outlineOpen ? <CaretDown /> : <CaretUp />}
        </button>
        {outlineOpen ? <div id="writing-outline-content" className={styles.outlineContent}>
          <div className={styles.outlineStats}><div><span>Thời gian gợi ý</span><strong>{activeTask.suggestedTimeMinutes} phút</strong></div><div><span>Mục tiêu</span><strong>{activeTask.minWords} từ</strong></div></div>
          <nav aria-label="Các phần bài viết">
            {sectionSpecs.map((section, index) => <button key={section.label} type="button" onClick={() => document.getElementById(`writing-section-${activeTask.taskNo}-${index}`)?.focus()} disabled={activeTask.responseMode === "FREEFORM"}>
              <span>{index + 1}</span><strong>{section.label}</strong><small>{wordCount(activeSections[index] ?? currentText)} từ</small>
            </button>)}
          </nav>
          <div className={styles.outlineNote}><CheckCircle size={17} /><span>Nội dung ở mọi phần được ghép thành một bài hoàn chỉnh khi lưu và nộp.</span></div>
        </div> : null}
      </section>

      {showSubmitConfirmation ? (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submitStartedRef.current) setShowSubmitConfirmation(false);
          }}
        >
          <section
            ref={submitDialogRef}
            className={styles.submitDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="writing-submit-title"
            aria-describedby="writing-submit-description"
          >
            <span className={styles.dialogIcon}>
              <PaperPlaneTilt size={24} weight="fill" aria-hidden="true" />
            </span>
            <p className={styles.dialogEyebrow}>Xác nhận nộp bài</p>
            <h2 id="writing-submit-title">Bạn đã sẵn sàng nộp bài?</h2>
            <p id="writing-submit-description">
              Hệ thống sẽ lưu thay đổi lần cuối trước khi nộp. Sau đó, bài viết không thể chỉnh sửa.
            </p>

            <dl className={styles.submissionSummary}>
              <div><dt>Số task</dt><dd>{attempt.tasks.length}</dd></div>
              <div><dt>Tổng số từ</dt><dd>{totalWords}</dd></div>
              <div><dt>Thời gian còn lại</dt><dd>{formatTime(remaining)}</dd></div>
            </dl>

            {tasksBelowMinimum.length ? (
              <div className={styles.wordWarning}>
                <WarningCircle size={18} weight="fill" aria-hidden="true" />
                <span>
                  {tasksBelowMinimum.map((task) => `Task ${task.taskNo}`).join(", ")} chưa đạt số từ tối thiểu.
                </span>
              </div>
            ) : null}

            {error ? <div className={styles.dialogError} role="alert"><WarningCircle size={18} weight="fill" />{error}</div> : null}

            <div className={styles.dialogActions}>
              <button ref={cancelSubmitRef} type="button" onClick={() => setShowSubmitConfirmation(false)} disabled={submitting}>
                Tiếp tục chỉnh sửa
              </button>
              <button type="button" onClick={() => void submit()} disabled={submitting}>
                {submitting ? <CircleNotch size={18} className={styles.spin} /> : <PaperPlaneTilt size={18} weight="fill" />}
                {submitting ? "Đang nộp bài" : "Nộp bài"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </main>
    </AttemptAnnotationsProvider>
  );
}
