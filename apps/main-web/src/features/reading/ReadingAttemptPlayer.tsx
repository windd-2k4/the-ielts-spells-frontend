"use client";

import { useTheme } from "@/features/theme/ThemeContext";

import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import type { ReadingAnnotation, ReadingAnnotationColor, ReadingAnswer, ReadingQuestion, ReadingSection, SaveReadingResponseItem, StudentReadingAttempt } from "@ielts/contracts";
import {
  ArrowLeft, ArrowRight, ArrowsHorizontal, CaretLeft, CaretRight, Check, CheckCircle, CircleNotch, Clock,
  CornersIn, CornersOut, Eye, Flag, FloppyDisk, PaperPlaneTilt, WarningCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StudentSessionGate } from "@/features/student-auth/StudentSessionGate";
import { ReadingQuestionGroup } from "./ReadingQuestionGroup";
import { ReadingAnnotations, ReadingQuestionText, type ReadingTextAnchor } from "./ReadingAnnotations";
import { ExamBottomBar, ExamPartBanner, ExamTopBar } from "./ExamChrome";
import {
  PracticeBottomBar,
  PracticeExitConfirmModal,
  PracticeTopBar,
  PracticeToolsRail,
  VocabLookupModal,
  type PracticeColorTheme,
  type PracticeToolMode,
} from "./PracticeChrome";
import { ReadingStatePanel } from "./ReadingStatePanel";
import { allReadingQuestions, formatDuration, isAnswered, requestMessage } from "./readingFormat";
import {
  isReadingFontScale,
  migrateLegacyReadingFontScale,
  READING_FONT_SCALE_OPTIONS,
  READING_FONT_SCALE_STORAGE_KEY,
  type ReadingFontScale,
} from "./readingFontScale";
import { getReadingAttempt, shouldUseExamInterface, requiresExamInterface, pauseReadingAttempt, resumeReadingAttempt, saveReadingResponses, submitReadingAttempt } from "./readingApi";
import {
  readCachedStudentPreferences,
  STUDENT_PREFERENCES_EVENT,
} from "@/features/student-hub/studentPortalPreferences";
import styles from "./ReadingAttemptPlayer.module.css";

type SaveState = "idle" | "saving" | "saved" | "failed";
type ColorTheme = "standard" | "eye-care" | "dark";

type LocalReadingDraft = {
  attemptId: string;
  savedAt: string;
  responses: SaveReadingResponseItem[];
};

function localDraftKey(attemptId: string) {
  return `reading-attempt-draft:${attemptId}`;
}

function readLocalDraft(attemptId: string): LocalReadingDraft | null {
  try {
    const raw = localStorage.getItem(localDraftKey(attemptId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalReadingDraft>;
    if (parsed.attemptId !== attemptId || !Array.isArray(parsed.responses)) return null;
    const responses = parsed.responses.filter((item): item is SaveReadingResponseItem => Boolean(
      item && typeof item === "object" && typeof item.questionKey === "string"
      && typeof item.clientRevision === "number" && item.answer && typeof item.answer === "object"
    ));
    return responses.length ? { attemptId, savedAt: parsed.savedAt ?? new Date().toISOString(), responses } : null;
  } catch {
    return null;
  }
}

function writeLocalDraft(attemptId: string, responses: SaveReadingResponseItem[]) {
  try {
    if (!responses.length) {
      localStorage.removeItem(localDraftKey(attemptId));
      return;
    }
    const draft: LocalReadingDraft = { attemptId, savedAt: new Date().toISOString(), responses };
    localStorage.setItem(localDraftKey(attemptId), JSON.stringify(draft));
  } catch {
    // localStorage may be unavailable in private browsing; server autosave remains the source of truth.
  }
}

function clearLocalDraft(attemptId: string) {
  try { localStorage.removeItem(localDraftKey(attemptId)); } catch {}
}

export function ReadingAttemptPlayer({ attemptId }: { attemptId: string }) {
  return (
    <Suspense fallback={<main className={styles.statePage} aria-busy="true"><span><CircleNotch size={21} className={styles.spin} aria-hidden="true" />Đang chuẩn bị phòng thi Reading</span></main>}>
      <StudentSessionGate>
        <ReadingAttemptContent attemptId={attemptId} />
      </StudentSessionGate>
    </Suspense>
  );
}

function ReadingAttemptContent({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isExamMode, setIsExamMode] = useState(() => {
    if (searchParams.get("mode") === "exam") return true;
    if (typeof window !== "undefined") {
      return localStorage.getItem(`ielts_attempt_mode_${attemptId}`) === "exam";
    }
    return false;
  });

  useEffect(() => {
    if (isExamMode && typeof window !== "undefined") {
      try {
        localStorage.setItem(`ielts_attempt_mode_${attemptId}`, "exam");
      } catch {}
    }
  }, [isExamMode, attemptId]);
  const [attempt, setAttempt] = useState<StudentReadingAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, ReadingAnswer>>({});
  const [activeSectionKey, setActiveSectionKey] = useState("");
  const [activeQuestionKey, setActiveQuestionKey] = useState("");
  const [flaggedKeys, setFlaggedKeys] = useState<Set<string>>(new Set());
  const [fontScale, setFontScale] = useState<ReadingFontScale>("large");
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(true);
  const [countdownWarningEnabled, setCountdownWarningEnabled] = useState(true);
  const [colorTheme, setColorTheme] = useState<ColorTheme>("standard");
  const { theme: workspaceTheme, setTheme: setWorkspaceTheme } = useTheme();
  const effectiveColorTheme: PracticeColorTheme = workspaceTheme === "dark" ? "dark" : colorTheme === "dark" ? "standard" : colorTheme;
  const [annotations, setAnnotations] = useState<ReadingAnnotation[]>([]);
  const [notesOpen, setNotesOpen] = useState(false);
  const [hideTimer, setHideTimer] = useState(false);
  const [activeTool, setActiveTool] = useState<PracticeToolMode>("cursor");
  const [activeHighlightColor, setActiveHighlightColor] = useState<ReadingAnnotationColor>("YELLOW");
  const [pendingNoteAnchor, setPendingNoteAnchor] = useState<ReadingTextAnchor | null>(null);
  const [vocabLookup, setVocabLookup] = useState<{ open: boolean; term: string; context: string }>({
    open: false,
    term: "",
    context: "",
  });
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  useEffect(() => {
    const syncPreferences = () => {
      const prefs = readCachedStudentPreferences();
      setAutoSaveEnabled(prefs.autoSaveAnswers);
      setCountdownWarningEnabled(prefs.countdownWarning);
    };
    syncPreferences();
    window.addEventListener(STUDENT_PREFERENCES_EVENT, syncPreferences);
    try {
      const savedScale = localStorage.getItem(READING_FONT_SCALE_STORAGE_KEY);
      if (isReadingFontScale(savedScale)) {
        setFontScale(savedScale);
      } else {
        const legacyScale = localStorage.getItem("ielts_exam_font_scale");
        const migratedScale = legacyScale ? migrateLegacyReadingFontScale(legacyScale) : "large";
        setFontScale(migratedScale);
        localStorage.setItem(READING_FONT_SCALE_STORAGE_KEY, migratedScale);
      }
      const savedTheme = localStorage.getItem("ielts_exam_color_theme") as ColorTheme | null;
      if (savedTheme && ["standard", "eye-care", "dark"].includes(savedTheme)) setColorTheme(savedTheme);
    } catch {}
    return () => window.removeEventListener(STUDENT_PREFERENCES_EVENT, syncPreferences);
  }, []);

  function changeFontScale(scale: ReadingFontScale) {
    setFontScale(scale);
    try { localStorage.setItem(READING_FONT_SCALE_STORAGE_KEY, scale); } catch {}
  }

  function changeColorTheme(next: PracticeColorTheme) {
    setColorTheme(next);
    setWorkspaceTheme(next === "dark" ? "dark" : "light");
    try { localStorage.setItem("ielts_exam_color_theme", next); } catch {}
  }

  function cycleTheme() {
    const next: PracticeColorTheme =
      effectiveColorTheme === "standard" ? "eye-care" : effectiveColorTheme === "eye-care" ? "dark" : "standard";
    changeColorTheme(next);
  }

  const openVocabLookupModal = useCallback((term = "", context = "") => {
    const browserSelection = typeof window !== "undefined" ? window.getSelection()?.toString().trim() ?? "" : "";
    const resolvedTerm = term.trim() || (browserSelection.length <= 60 ? browserSelection : "");
    setVocabLookup({ open: true, term: resolvedTerm, context });
  }, []);

  useEffect(() => {
    if (isExamMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "escape") {
        setActiveTool("cursor");
      } else if (key === "h") {
        event.preventDefault();
        setActiveTool((curr) => (curr === "highlight" ? "cursor" : "highlight"));
      } else if (key === "n") {
        event.preventDefault();
        setNotesOpen((open) => {
          const nextOpen = !open;
          setActiveTool(nextOpen ? "note" : "cursor");
          return nextOpen;
        });
      } else if (key === "t") {
        event.preventDefault();
        setActiveTool("vocab");
        openVocabLookupModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isExamMode, openVocabLookupModal]);
  const [leftPanePercent, setLeftPanePercent] = useState(50);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [pendingCount, setPendingCount] = useState(0);
  const [showSubmitConfirmation, setShowSubmitConfirmation] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const pendingRef = useRef(new Map<string, SaveReadingResponseItem>());
  const revisionsRef = useRef(new Map<string, number>());
  const saveTimerRef = useRef<number | undefined>(undefined);
  const savePromiseRef = useRef<Promise<boolean> | null>(null);
  const flushRef = useRef<() => Promise<boolean>>(async () => true);
  const autoSubmitTriedRef = useRef(false);
  const timerDeadlineRef = useRef(0);
  const workspaceRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    let navigating = false;
    setLoading(true);
    setLoadError("");
    try {
      const current = await getReadingAttempt(attemptId, "reading");
      if (signal?.aborted) return;
      const value = current.status === "IN_PROGRESS"
        ? await resumeReadingAttempt(attemptId, "reading", isExamMode ? "EXAM" : undefined)
        : current;
      if (signal?.aborted) return;
      if (value.status !== "IN_PROGRESS") {
        clearLocalDraft(attemptId);
        const fromPlacement = searchParams?.get("from") === "placement";
        router.replace(fromPlacement
          ? "/student/placement-test/mocktest"
          : `/student/reading/attempts/${attemptId}/result`);
        navigating = true;
        return;
      }
      const firstQuestion = allReadingQuestions(value.sections)[0]?.question.key ?? "";
      const localDraft = readLocalDraft(attemptId);
      const serverResponses = new Map(value.responses.map((response) => [response.questionKey, response]));
      const localResponses = localDraft?.responses.filter((response) => {
        const serverResponse = serverResponses.get(response.questionKey);
        return !serverResponse || response.clientRevision > serverResponse.clientRevision;
      }) ?? [];
      const mergedAnswers = Object.fromEntries(value.responses.map((response) => [response.questionKey, response.answer]));
      for (const response of localResponses) mergedAnswers[response.questionKey] = response.answer;

      setAttempt(value);
      const savedMode = typeof window !== "undefined"
        ? localStorage.getItem(`ielts_attempt_mode_${attemptId}`) || localStorage.getItem(`ielts_test_mode_${value.testVersionId}`)
        : null;
      setIsExamMode(shouldUseExamInterface(value, searchParams.get("mode"), savedMode));
      timerDeadlineRef.current = performance.now() + value.remainingSeconds * 1000;
      setRemainingSeconds(value.remainingSeconds);
      setActiveSectionKey(value.sections[0]?.key ?? "");
      setActiveQuestionKey(firstQuestion);
      setAnswers(mergedAnswers);
      setAnnotations(value.annotations ?? []);
      revisionsRef.current = new Map(value.responses.map((response) => [response.questionKey, response.clientRevision]));
      pendingRef.current = new Map(localResponses.map((response) => [response.questionKey, response]));
      for (const response of localResponses) revisionsRef.current.set(response.questionKey, response.clientRevision);
      setPendingCount(localResponses.length);
      setSaveState("idle");
      if (localResponses.length) {
        setSaveError("Có đáp án chưa đồng bộ từ lần trước. Hệ thống sẽ tự lưu lại.");
        window.setTimeout(() => { void flushRef.current(); }, 0);
      }
    } catch (failure) {
      if (!signal?.aborted) setLoadError(requestMessage(failure));
    } finally {
      if (!signal?.aborted && !navigating) setLoading(false);
    }
  }, [attemptId, router, isExamMode]);

  useEffect(() => { setIsOnline(navigator.onLine); }, []);
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (pendingRef.current.size > 0) void flushRef.current();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);
  useEffect(() => {
    // A stale load must not start a second navigation during a dev remount.
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  useEffect(() => {
    const requestPause = () => { if (!isExamMode) void pauseReadingAttempt(attemptId).catch(() => undefined); };
    const pauseTimer = () => {
      setTimerRunning(false);
      requestPause();
    };
    const syncVisibility = () => {
      if (document.visibilityState === "hidden") {
        if (!isExamMode) pauseTimer();
        return;
      }
      void resumeReadingAttempt(attemptId, "reading", isExamMode ? "EXAM" : undefined).then((value) => {
        if (value.status !== "IN_PROGRESS") {
          const fromPlacement = searchParams?.get("from") === "placement";
      if (fromPlacement) {
        router.replace("/student/placement-test/mocktest");
      } else {
        router.replace(`/student/reading/attempts/${attemptId}/result`);
      }
          return;
        }
        setAttempt(value);
        timerDeadlineRef.current = performance.now() + value.remainingSeconds * 1000;
        setRemainingSeconds(value.remainingSeconds);
        setTimerRunning(true);
      }).catch(() => setTimerRunning(isExamMode));
    };
    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("pagehide", requestPause);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      window.removeEventListener("pagehide", requestPause);
      requestPause();
    };
  }, [attemptId, router, isExamMode]);

  const flushPending = useCallback(async () => {
    if (savePromiseRef.current) return savePromiseRef.current;
    if (pendingRef.current.size === 0) return true;
    const snapshot = Array.from(pendingRef.current.values()).slice(0, 50);
    const task = (async () => {
      setSaveState("saving");
      setSaveError("");
      try {
        const savedAttempt = await saveReadingResponses(attemptId, { responses: snapshot });
        for (const item of snapshot) {
          if (pendingRef.current.get(item.questionKey)?.clientRevision === item.clientRevision) pendingRef.current.delete(item.questionKey);
        }
        writeLocalDraft(attemptId, Array.from(pendingRef.current.values()));
        setAttempt(savedAttempt);
        setPendingCount(pendingRef.current.size);
        setSaveState(pendingRef.current.size === 0 ? "saved" : "idle");
        return true;
      } catch (failure) {
        for (const item of snapshot) {
          const current = pendingRef.current.get(item.questionKey);
          if (!current || current.clientRevision <= item.clientRevision) pendingRef.current.set(item.questionKey, item);
        }
        setPendingCount(pendingRef.current.size);
        writeLocalDraft(attemptId, Array.from(pendingRef.current.values()));
        setSaveError(requestMessage(failure));
        setSaveState("failed");
        return false;
      } finally {
        savePromiseRef.current = null;
        if (pendingRef.current.size > 0) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = window.setTimeout(() => { void flushRef.current(); }, 1200);
        }
      }
    })();
    savePromiseRef.current = task;
    return task;
  }, [attemptId]);

  useEffect(() => { flushRef.current = flushPending; }, [flushPending]);
  useEffect(() => () => window.clearTimeout(saveTimerRef.current), []);
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (pendingRef.current.size > 0) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);
  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const updateAnswer = useCallback((questionKey: string, answer: ReadingAnswer) => {
    const nextRevision = (revisionsRef.current.get(questionKey) ?? 0) + 1;
    revisionsRef.current.set(questionKey, nextRevision);
    pendingRef.current.set(questionKey, { questionKey, answer, clientRevision: nextRevision });
    writeLocalDraft(attemptId, Array.from(pendingRef.current.values()));
    setPendingCount(pendingRef.current.size);
    setSaveState("idle");
    setSaveError("");
    setAnswers((current) => ({ ...current, [questionKey]: answer }));
    window.clearTimeout(saveTimerRef.current);
    if (autoSaveEnabled) {
      saveTimerRef.current = window.setTimeout(() => { void flushRef.current(); }, 900);
    }
  }, [attemptId, autoSaveEnabled]);

  useEffect(() => {
    if (!attempt || !timerRunning) return undefined;
    const interval = window.setInterval(() => setRemainingSeconds(Math.max(0, Math.ceil((timerDeadlineRef.current - performance.now()) / 1000))), 250);
    return () => window.clearInterval(interval);
  }, [attempt?.status, timerRunning, attemptId]);

  const submit = useCallback(async (automatic: boolean) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setSaveError("");
    const saved = await flushRef.current();
    if (!saved && !automatic) {
      setSaveError("Không thể lưu hết đáp án trước khi nộp. Vui lòng thử lưu lại.");
      setIsSubmitting(false);
      return;
    }
    try {
      await submitReadingAttempt(attemptId);
      clearLocalDraft(attemptId);
      pendingRef.current.clear();
      setPendingCount(0);
      const fromPlacement = searchParams?.get("from") === "placement";
      if (fromPlacement) {
        router.replace("/student/placement-test/mocktest");
      } else {
        router.replace(`/student/reading/attempts/${attemptId}/result`);
      }
    } catch (failure) {
      setSaveError(requestMessage(failure));
      setIsSubmitting(false);
    }
  }, [attemptId, isSubmitting, router]);

  useEffect(() => {
    if (attempt && remainingSeconds === 0 && !autoSubmitTriedRef.current) {
      autoSubmitTriedRef.current = true;
      void submit(true);
    }
  }, [attempt, remainingSeconds, submit]);

  const questions = useMemo(() => attempt ? allReadingQuestions(attempt.sections) : [], [attempt]);
  const answeredCount = useMemo(() => questions.filter(({ question }) => isAnswered(answers[question.key])).length, [answers, questions]);
  const activeSection = attempt?.sections.find((section) => section.key === activeSectionKey) ?? attempt?.sections[0];
  const locatedQuestionIndex = questions.findIndex(({ question }) => question.key === activeQuestionKey);
  const activeQuestionIndex = locatedQuestionIndex >= 0 ? locatedQuestionIndex : 0;
  const currentQuestion = questions[activeQuestionIndex];

  // Group questions for Bottom Bar (supporting multi-choice ranges like 20-21)
  const examQuestionItems = useMemo(() => {
    if (!activeSection) return [];
    const items: {
      key: string;
      label: string;
      questionKeys: string[];
      firstQuestion: ReadingQuestion;
      isAnswered: boolean;
      isActive: boolean;
      isFlagged: boolean;
    }[] = [];

    for (const group of activeSection.questionGroups) {
      if (group.typeFormat === "MULTIPLE_ANSWERS") {
        const k = typeof group.answerConfig?.requiredAnswerCount === "number" && group.answerConfig.requiredAnswerCount > 1
          ? group.answerConfig.requiredAnswerCount
          : 2;
        for (let i = 0; i < group.questions.length; i += k) {
          const cluster = group.questions.slice(i, i + k);
          const first = cluster[0];
          const last = cluster[cluster.length - 1];
          const startNum = first.number;
          const endNum = last.number;
          const label = startNum !== endNum ? `${startNum}-${endNum}` : String(startNum);
          const qKeys = cluster.map((q) => q.key);
          const answered = cluster.some((q) => isAnswered(answers[q.key]));
          const active = cluster.some((q) => q.key === activeQuestionKey);
          const flagged = cluster.some((q) => flaggedKeys.has(q.key));

          items.push({
            key: `cluster-${first.key}`,
            label,
            questionKeys: qKeys,
            firstQuestion: first,
            isAnswered: answered,
            isActive: active,
            isFlagged: flagged,
          });
        }
      } else {
        for (const q of group.questions) {
          items.push({
            key: q.key,
            label: String(q.number),
            questionKeys: [q.key],
            firstQuestion: q,
            isAnswered: isAnswered(answers[q.key]),
            isActive: q.key === activeQuestionKey,
            isFlagged: flaggedKeys.has(q.key),
          });
        }
      }
    }
    return items;
  }, [activeSection, answers, activeQuestionKey, flaggedKeys]);

  const currentExamItemIndex = examQuestionItems.findIndex((item) => item.isActive || item.questionKeys.includes(activeQuestionKey));

  const handlePrevExamItem = () => {
    if (currentExamItemIndex > 0) {
      const prevItem = examQuestionItems[currentExamItemIndex - 1];
      if (prevItem && activeSection) {
        goToQuestion(activeSection, prevItem.firstQuestion);
      }
    }
  };

  const handleNextExamItem = () => {
    if (currentExamItemIndex >= 0 && currentExamItemIndex < examQuestionItems.length - 1) {
      const nextItem = examQuestionItems[currentExamItemIndex + 1];
      if (nextItem && activeSection) {
        goToQuestion(activeSection, nextItem.firstQuestion);
      }
    }
  };

  const currentSectionIndex = attempt?.sections.findIndex((s) => s.key === activeSection?.key) ?? 0;
  const nextSection = attempt?.sections[currentSectionIndex + 1] ?? null;

  const handleNextPart = () => {
    if (nextSection) {
      selectSection(nextSection);
      const firstQ = nextSection.questionGroups[0]?.questions[0];
      if (firstQ) goToQuestion(nextSection, firstQ);
    }
  };

  function selectSection(section: ReadingSection) {
    setActiveSectionKey(section.key);
    const firstQuestion = section.questionGroups.flatMap((group) => group.questions)[0];
    if (firstQuestion) setActiveQuestionKey(firstQuestion.key);
  }

  function goToQuestion(section: ReadingSection, question: ReadingQuestion) {
    setActiveSectionKey(section.key);
    setActiveQuestionKey(question.key);
    window.setTimeout(() => document.getElementById(`reading-question-${question.key}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  }

  function moveQuestion(offset: number) {
    const next = questions[Math.min(questions.length - 1, Math.max(0, activeQuestionIndex + offset))];
    if (next) goToQuestion(next.section, next.question);
  }

  function toggleFlag(questionKey: string) {
    setFlaggedKeys((current) => {
      const next = new Set(current);
      if (next.has(questionKey)) next.delete(questionKey); else next.add(questionKey);
      return next;
    });
  }

  function startDividerDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const bounds = workspaceRef.current?.getBoundingClientRect();
    if (!bounds) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const update = (clientX: number) => setLeftPanePercent(Math.min(68, Math.max(32, ((clientX - bounds.left) / bounds.width) * 100)));
    update(event.clientX);
    const onMove = (moveEvent: PointerEvent) => update(moveEvent.clientX);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }

  async function confirmExitPlayer() {
    setTimerRunning(false);
    try {
      if (!isExamMode) await pauseReadingAttempt(attemptId);
    } catch {
      // Navigation still proceeds; pagehide keeps a second chance to persist the pause.
    } finally {
      router.push("/student/practice?skill=READING");
    }
  }

  async function exitPlayer(event: ReactMouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    await confirmExitPlayer();
  }

  function switchToExamMode() {
    setIsExamMode(true);
    setActiveTool("cursor");
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`ielts_attempt_mode_${attemptId}`, "exam");
        if (attempt?.testVersionId) {
          localStorage.setItem(`ielts_test_mode_${attempt.testVersionId}`, "exam");
        }
      } catch {}
    }
  }

  function switchToPracticeMode() {
    if (requiresExamInterface(attempt)) return;
    setIsExamMode(false);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`ielts_attempt_mode_${attemptId}`, "practice");
        if (attempt?.testVersionId) {
          localStorage.setItem(`ielts_test_mode_${attempt.testVersionId}`, "practice");
        }
      } catch {}
    }
  }

  if (loading) {
    return <main className={styles.statePage} aria-busy="true"><span><CircleNotch size={21} className={styles.spin} aria-hidden="true" />Đang chuẩn bị phòng thi Reading</span></main>;
  }
  if (loadError || !attempt || !activeSection) {
    return <main className={styles.statePage}><div><ReadingStatePanel title="Không thể mở bài Reading" message={loadError || "Bài Reading không có nội dung để hiển thị."} actionLabel="Thử lại" onAction={() => void load()} tone="error" /></div></main>;
  }

  const activeFontScale = READING_FONT_SCALE_OPTIONS.find((option) => option.value === fontScale) ?? READING_FONT_SCALE_OPTIONS[0];
  const examStyle = {
    "--exam-content-size": `${activeFontScale.pixels}px`,
    "--exam-content-line-height": activeFontScale.lineHeight,
  } as CSSProperties;
  const workspaceStyle = { "--left-pane": `${leftPanePercent}%` } as CSSProperties;
  const fontClass = fontScale === "standard" ? styles.fontStandard : fontScale === "large" ? styles.fontLarge : styles.fontExtraLarge;
  const themeClass = effectiveColorTheme === "eye-care" ? styles.themeEyeCare : effectiveColorTheme === "dark" ? styles.themeDark : styles.themeStandard;
  const themeLabel = effectiveColorTheme === "eye-care" ? "Chế độ Bảo vệ mắt (Giấy vàng dịu)" : effectiveColorTheme === "dark" ? "Chế độ Ban đêm (Tối)" : "Chế độ Chuẩn (Nền trắng)";
  const themeShortLabel = effectiveColorTheme === "eye-care" ? "Bảo vệ mắt" : effectiveColorTheme === "dark" ? "Chế độ tối" : "Màu chuẩn";

  const activeSectionQuestions = activeSection.questionGroups.flatMap((group) => group.questions);
  const firstQ = activeSectionQuestions[0]?.number;
  const lastQ = activeSectionQuestions[activeSectionQuestions.length - 1]?.number;
  const questionRangeText = firstQ && lastQ ? `${firstQ}–${lastQ}` : "các câu hỏi";

  return <div className={`${styles.examShell} ${isExamMode ? styles.cbtExamShell : styles.ypPracticeShell} ${fontClass} ${themeClass}`} style={examStyle}>
    <a href="#reading-workspace" className="student-skip-link">Đến nội dung bài thi</a>
    {isExamMode ? (
      <>
        <ExamTopBar
          title={attempt.title}
          skill="READING"
          remainingSeconds={remainingSeconds}
          hideTimer={hideTimer}
          onToggleHideTimer={() => setHideTimer((prev) => !prev)}
          countdownWarning={countdownWarningEnabled}
          saveState={saveState}
          isOnline={isOnline}
          onRetrySave={() => void flushRef.current()}
          notesOpen={notesOpen}
          annotationsCount={annotations.length}
          onToggleNotes={() => setNotesOpen((prev) => !prev)}
          colorTheme={effectiveColorTheme}
          onChangeColorTheme={changeColorTheme}
          fontScale={fontScale}
          onChangeFontScale={changeFontScale}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => void toggleFullscreen()}
          allowPracticeMode={!requiresExamInterface(attempt)}
          onSwitchToPracticeMode={switchToPracticeMode}
          onRequestExit={() => setShowExitConfirm(true)}
          onRequestSubmit={() => setShowSubmitConfirmation(true)}
          isSubmitting={isSubmitting}
        />

        <ExamPartBanner
          partNumber={activeSection.sectionNo}
          skill="READING"
          questionRangeText={questionRangeText}
        />
      </>
    ) : (
      <PracticeTopBar
        title={attempt.title}
        remainingSeconds={remainingSeconds}
        hideTimer={hideTimer}
        onToggleHideTimer={() => setHideTimer((prev) => !prev)}
        countdownWarning={countdownWarningEnabled}
        saveState={saveState}
        isOnline={isOnline}
        onRetrySave={() => void flushRef.current()}
        notesOpen={notesOpen}
        annotationsCount={annotations.length}
        onToggleNotes={() => setNotesOpen((prev) => !prev)}
        colorTheme={effectiveColorTheme}
        onChangeColorTheme={changeColorTheme}
        fontScale={fontScale}
        onChangeFontScale={changeFontScale}
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => void toggleFullscreen()}
        onSwitchToExamMode={switchToExamMode}
        onRequestExit={() => setShowExitConfirm(true)}
      />
    )}

    {saveError ? <div className={styles.saveError} role="alert"><WarningCircle size={18} weight="fill" aria-hidden="true" />{saveError}<button type="button" onClick={() => void flushRef.current()}>Thử lưu lại</button></div> : null}

    <div className={styles.workspaceContainer}>
      {!isExamMode ? (
        <PracticeToolsRail
          activeTool={activeTool}
          onChangeTool={setActiveTool}
          activeHighlightColor={activeHighlightColor}
          onChangeHighlightColor={setActiveHighlightColor}
          onOpenNotes={() => setNotesOpen(true)}
          onOpenVocabLookup={() => openVocabLookupModal()}
        />
      ) : null}

      <main id="reading-workspace" ref={workspaceRef} className={styles.workspace} style={workspaceStyle}>
        <article className={`${styles.passagePane} ${fontClass}`} aria-label={`Reading Passage ${activeSection.sectionNo}`}>
          <div className={isExamMode ? styles.paneInner : styles.ypPassageInner}>
            <p className={styles.passageKicker}>Reading Passage {activeSection.sectionNo}</p>
            <h1>{activeSection.title}</h1>
            {activeSection.contentHtml ? <ReadingAnnotations
              attemptId={attemptId}
              sectionKey={activeSection.key}
              html={activeSection.contentHtml}
              contentClassName={styles.passageContent}
              annotations={annotations}
              notesOpen={notesOpen}
              onNotesOpenChange={setNotesOpen}
              onAnnotationsChange={setAnnotations}
              activeTool={isExamMode ? "cursor" : activeTool}
              activeHighlightColor={activeHighlightColor}
              examMode={isExamMode}
              onLookupVocab={isExamMode ? undefined : openVocabLookupModal}
              pendingAnchor={pendingNoteAnchor}
              onPendingAnchorChange={setPendingNoteAnchor}
            /> : <p className={styles.emptyPassage}>Passage này chưa có nội dung.</p>}
          </div>
        </article>

        <button type="button" className={styles.divider} onPointerDown={startDividerDrag} aria-label="Kéo để thay đổi độ rộng bài đọc và câu hỏi"><ArrowsHorizontal size={18} aria-hidden="true" /></button>

        <section className={`${styles.questionsPane} ${fontClass}`} aria-label={`Câu hỏi passage ${activeSection.sectionNo}`}>
          <div className={isExamMode ? styles.paneInner : styles.ypQuestionsInner}>
            {activeSection.questionGroups.map((group) => (
              <ReadingQuestionGroup
                key={group.key}
                group={group}
                answers={answers}
                onAnswer={updateAnswer}
                activeQuestionKey={activeQuestionKey}
                flaggedKeys={flaggedKeys}
                onQuestionFocus={setActiveQuestionKey}
                onToggleFlag={toggleFlag}
                skill="READING"
                isExamMode={isExamMode}
                renderQuestionPrompt={(question, displayedText) => {
                  const text = displayedText ?? question.prompt;
                  return text ? <ReadingQuestionText
                    attemptId={attemptId}
                    sectionKey={activeSection.key}
                    questionNumber={question.number}
                    text={text}
                    annotations={annotations}
                    onAnnotationsChange={setAnnotations}
                    activeTool={isExamMode ? "cursor" : activeTool}
                    activeHighlightColor={activeHighlightColor}
                    examMode={isExamMode}
                    onLookupVocab={isExamMode ? undefined : openVocabLookupModal}
                    onRequestNote={(anchor) => {
                      setPendingNoteAnchor(anchor);
                      setNotesOpen(true);
                    }}
                  /> : null;
                }}
                renderQuestionText={(text, group, segmentOffset, key) => {
                  const firstQuestionNo = group.questions[0]?.number ?? 0;
                  return <ReadingQuestionText
                    key={key}
                    attemptId={attemptId}
                    sectionKey={activeSection.key}
                    questionNumber={firstQuestionNo}
                    text={text}
                    annotations={annotations}
                    onAnnotationsChange={setAnnotations}
                    activeTool={isExamMode ? "cursor" : activeTool}
                    activeHighlightColor={activeHighlightColor}
                    examMode={isExamMode}
                    annotationOffsetBase={100_000_000 + firstQuestionNo * 1_000_000}
                    annotationOffsetStart={segmentOffset}
                    onLookupVocab={isExamMode ? undefined : openVocabLookupModal}
                    onRequestNote={(anchor) => {
                      setPendingNoteAnchor(anchor);
                      setNotesOpen(true);
                    }}
                  />;
                }}
              />
            ))}

            {isExamMode && nextSection ? (
              <div className={styles.examPartTransitionCard}>
                <h4 className={styles.examPartTransitionTitle}>Cuối Passage {activeSection.sectionNo}</h4>
                <p className={styles.examPartTransitionNotice}>Nhấn &quot;Tiếp tục&quot; để chuyển sang phần thi tiếp theo.</p>
                <button
                  type="button"
                  onClick={handleNextPart}
                  className={styles.examPartTransitionBtn}
                >
                  <span>Tiếp tục sang Passage {nextSection.sectionNo}</span>
                  <ArrowRight size={16} weight="bold" />
                </button>
              </div>
            ) : null}
          </div>
        </section>
      </main>
    </div>

    {isExamMode ? (
      <ExamBottomBar
        sections={attempt.sections}
        activeSectionKey={activeSection.key}
        answers={answers}
        navItems={examQuestionItems}
        onSelectSection={selectSection}
        onGoToQuestion={goToQuestion}
        onPrev={handlePrevExamItem}
        onNext={handleNextExamItem}
        canPrev={currentExamItemIndex > 0}
        canNext={currentExamItemIndex >= 0 && currentExamItemIndex < examQuestionItems.length - 1}
        currentQuestionNumber={currentQuestion?.question.number ?? null}
        currentQuestionFlagged={currentQuestion ? flaggedKeys.has(currentQuestion.question.key) : false}
        onToggleCurrentFlag={() => {
          if (currentQuestion?.question.key) toggleFlag(currentQuestion.question.key);
        }}
        onRequestSubmit={() => setShowSubmitConfirmation(true)}
        isSubmitting={isSubmitting}
      />
    ) : (
      <PracticeBottomBar
        sections={attempt.sections}
        activeSectionKey={activeSection.key}
        activeQuestionKey={activeQuestionKey}
        answers={answers}
        flaggedKeys={flaggedKeys}
        onSelectSection={selectSection}
        onGoToQuestion={goToQuestion}
        onPrevQuestion={() => moveQuestion(-1)}
        onNextQuestion={() => moveQuestion(1)}
        canPrev={activeQuestionIndex > 0}
        canNext={activeQuestionIndex < questions.length - 1}
        onToggleCurrentFlag={() => {
          if (currentQuestion?.question.key) toggleFlag(currentQuestion.question.key);
        }}
        currentQuestionNumber={currentQuestion?.question.number ?? null}
        currentQuestionFlagged={currentQuestion ? flaggedKeys.has(currentQuestion.question.key) : false}
        onRequestSubmit={() => setShowSubmitConfirmation(true)}
        isSubmitting={isSubmitting}
      />
    )}

    <PracticeExitConfirmModal
      open={showExitConfirm}
      continuousTimer={isExamMode}
      onCancel={() => setShowExitConfirm(false)}
      onConfirmExit={() => {
        setShowExitConfirm(false);
        void confirmExitPlayer();
      }}
    />

    {!isExamMode ? (
      <VocabLookupModal
        open={vocabLookup.open}
        initialTerm={vocabLookup.term}
        contextSentence={vocabLookup.context}
        sourceLabel={attempt.title}
        onClose={() => {
          setVocabLookup((prev) => ({ ...prev, open: false }));
          setActiveTool((curr) => (curr === "vocab" ? "cursor" : curr));
        }}
      />
    ) : null}

    {showSubmitConfirmation ? <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSubmitting) setShowSubmitConfirmation(false); }}>
      <section className={styles.submitDialog} role="dialog" aria-modal="true" aria-labelledby="submit-confirmation-title">
        <span className={styles.dialogIcon}><PaperPlaneTilt size={25} weight="fill" aria-hidden="true" /></span>
        <p className={styles.eyebrow}>Xác nhận nộp bài</p>
        <h2 id="submit-confirmation-title">Bạn đã hoàn thành bài thi?</h2>
        <p>Bạn đã trả lời <strong>{answeredCount}/{questions.length}</strong> câu và còn <strong>{formatDuration(remainingSeconds)}</strong>. Sau khi nộp, đáp án không thể chỉnh sửa.</p>
        {flaggedKeys.size > 0 ? <div className={styles.flagNotice}><Flag size={18} weight="fill" aria-hidden="true" />Bạn còn {flaggedKeys.size} câu đã đánh dấu cần kiểm tra.</div> : null}
        <div className={styles.dialogActions}><button type="button" onClick={() => setShowSubmitConfirmation(false)} disabled={isSubmitting}>Tiếp tục kiểm tra</button><button type="button" onClick={() => void submit(false)} disabled={isSubmitting}>{isSubmitting ? <CircleNotch size={18} className={styles.spin} /> : <PaperPlaneTilt size={18} />}{isSubmitting ? "Đang nộp" : "Nộp bài"}</button></div>
      </section>
    </div> : null}
  </div>;
}

function SaveStatus({ state, pendingCount, isOnline }: { state: SaveState; pendingCount: number; isOnline: boolean }) {
  if (!isOnline) return <span className={`${styles.saveStatus} ${styles.failed}`}><WarningCircle size={16} weight="fill" aria-hidden="true" />Ngoại tuyến · giữ cục bộ</span>;
  if (state === "saving") return <span className={styles.saveStatus}><CircleNotch size={16} className={styles.spin} aria-hidden="true" />Đang lưu</span>;
  if (state === "saved") return <span className={`${styles.saveStatus} ${styles.saved}`}><CheckCircle size={16} weight="fill" aria-hidden="true" />Đã lưu</span>;
  if (state === "failed") return <span className={`${styles.saveStatus} ${styles.failed}`}><WarningCircle size={16} weight="fill" aria-hidden="true" />Lỗi lưu</span>;
  if (pendingCount > 0) return <span className={styles.saveStatus}><Clock size={16} aria-hidden="true" />Sẽ tự lưu</span>;
  return <span className={styles.saveStatus}><CheckCircle size={16} aria-hidden="true" />Tự động lưu</span>;
}
