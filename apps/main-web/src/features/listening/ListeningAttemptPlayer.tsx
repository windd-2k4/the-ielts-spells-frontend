"use client";
import { shouldUseExamInterface, requiresExamInterface } from "../reading/readingApi";

import { configureListeningTiming, finishListeningAudio } from "@/features/reading/readingApi";

import { useTheme } from "@/features/theme/ThemeContext";

import type { ReadingAnnotation, ReadingAnnotationColor, ReadingAnswer, ReadingQuestion, ReadingSection, SaveReadingResponseItem, StudentReadingAttempt } from "@ielts/contracts";
import {
  ArrowLeft, ArrowRight, CaretLeft, CaretRight, Check, CircleNotch, Headphones,
  PaperPlaneTilt, Pause, Play, SpeakerHigh, SpeakerLow, SpeakerSlash, WarningCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import { apiMediaUrl, revokeMediaUrl } from "@/lib/api";
import { StudentSessionGate } from "@/features/student-auth/StudentSessionGate";
import { PracticeNotesDrawer, ReadingQuestionText, type ReadingTextAnchor } from "@/features/reading/ReadingAnnotations";
import { ExamBottomBar, ExamPartBanner, ExamTopBar, type ExamNavItem } from "@/features/reading/ExamChrome";
import {
  PracticeBottomBar,
  PracticeExitConfirmModal,
  PracticeTopBar,
  PracticeToolsRail,
  VocabLookupModal,
  type PracticeColorTheme,
  type PracticeToolMode,
} from "@/features/reading/PracticeChrome";
import { ReadingQuestionGroup } from "@/features/reading/ReadingQuestionGroup";
import { ReadingStatePanel } from "@/features/reading/ReadingStatePanel";
import { allReadingQuestions, formatDuration, isAnswered, requestMessage } from "@/features/reading/readingFormat";
import {
  isReadingFontScale,
  migrateLegacyReadingFontScale,
  READING_FONT_SCALE_OPTIONS,
  READING_FONT_SCALE_STORAGE_KEY,
  type ReadingFontScale,
} from "@/features/reading/readingFontScale";
import { getReadingAttempt, pauseReadingAttempt, resumeReadingAttempt, saveReadingResponses, submitReadingAttempt } from "@/features/reading/readingApi";
import {
  readCachedStudentPreferences,
  STUDENT_PREFERENCES_EVENT,
} from "@/features/student-hub/studentPortalPreferences";
import styles from "./ListeningAttemptPlayer.module.css";

import { listeningExamTracks, listeningAudioDuration } from "./listeningExamAudio";

type SaveState = "idle" | "saving" | "saved" | "failed";
type ColorTheme = "standard" | "eye-care" | "dark";

function formatTime(seconds: number) {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const mins = Math.floor(safe / 60).toString().padStart(2, "0");
  const secs = Math.floor(safe % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

function parseTimestamp(ts?: string): number {
  if (!ts) return 0;
  const match = ts.trim().match(/^(\d{1,3}):(\d{2})$/);
  if (match) {
    return Number(match[1]) * 60 + Number(match[2]);
  }
  const numeric = Number(ts);
  return Number.isFinite(numeric) ? numeric : 0;
}

function RotateLeft5Icon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12a8 8 0 1 1 2.34 5.66" />
      <polyline points="4 6 4 12 10 12" />
      <text x="12" y="15.2" fontSize="8" fontWeight="800" textAnchor="middle" fill="currentColor" stroke="none" fontFamily="system-ui, -apple-system, sans-serif">5</text>
    </svg>
  );
}

function RotateRight5Icon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 12a8 8 0 1 0-2.34 5.66" />
      <polyline points="20 6 20 12 14 12" />
      <text x="12" y="15.2" fontSize="8" fontWeight="800" textAnchor="middle" fill="currentColor" stroke="none" fontFamily="system-ui, -apple-system, sans-serif">5</text>
    </svg>
  );
}

export function ListeningAttemptPlayer({ attemptId }: { attemptId: string }) {
  return (
    <StudentSessionGate>
      <Suspense fallback={<div className="p-8 text-center text-slate-500">Đang tải bài thi nghe...</div>}>
        <ListeningAttemptContent attemptId={attemptId} />
      </Suspense>
    </StudentSessionGate>
  );
}

function ListeningAttemptContent({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isExamMode, setIsExamMode] = useState(() => {
    if (searchParams.get("mode") === "exam") return true;
    if (typeof window !== "undefined") {
      return localStorage.getItem(`ielts_attempt_mode_${attemptId}`) === "exam";
    }
    return false;
  });
  const [hasStartedAudio, setHasStartedAudio] = useState(false);
  const [startingExam, setStartingExam] = useState(false);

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
  const [countdownWarningEnabled, setCountdownWarningEnabled] = useState(true);
  const [colorTheme, setColorTheme] = useState<ColorTheme>("standard");
  const { theme: workspaceTheme, setTheme: setWorkspaceTheme } = useTheme();
  const effectiveColorTheme: PracticeColorTheme = workspaceTheme === "dark" ? "dark" : colorTheme === "dark" ? "standard" : colorTheme;

  const [annotations, setAnnotations] = useState<ReadingAnnotation[]>([]);
  const [notesOpen, setNotesOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<PracticeToolMode>("cursor");
  const [activeHighlightColor, setActiveHighlightColor] = useState<ReadingAnnotationColor>("YELLOW");
  const [pendingNoteAnchor, setPendingNoteAnchor] = useState<ReadingTextAnchor | null>(null);
  const [vocabLookup, setVocabLookup] = useState<{ open: boolean; term: string; context: string }>({
    open: false,
    term: "",
    context: "",
  });
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [timerRunning, setTimerRunning] = useState(false);
  const countdownDeadline = useRef<number | null>(null);
  function syncRemaining(seconds: number) {
    countdownDeadline.current = Date.now() + seconds * 1000;
    setSecondsRemaining(seconds);
  }
  const [reviewSeconds, setReviewSeconds] = useState(120);
  const [examTrackIndex, setExamTrackIndex] = useState(0);
  const [totalAudioSeconds, setTotalAudioSeconds] = useState<number | null>(null);
  const [timingError, setTimingError] = useState("");
  const [timingRetry, setTimingRetry] = useState(0);
  const finishingAudio = useRef(false);
  const autoSubmitStarted = useRef(false);
  const expiredSubmission = useRef<{ id: string; promise: ReturnType<typeof submitReadingAttempt> } | null>(null);
  const [hideTimer, setHideTimer] = useState(false);

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioObjectUrl, setAudioObjectUrl] = useState("");
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const prevVolumeRef = useRef(0.8);

  // Appearance settings
  useEffect(() => {
    const syncPreferences = () => {
      setCountdownWarningEnabled(readCachedStudentPreferences().countdownWarning);
    };
    syncPreferences();
    window.addEventListener(STUDENT_PREFERENCES_EVENT, syncPreferences);
    try {
      const savedScale = localStorage.getItem(READING_FONT_SCALE_STORAGE_KEY);
      if (isReadingFontScale(savedScale)) {
        setFontScale(savedScale);
      } else {
        const legacyScale = localStorage.getItem("ielts_exam_font_scale");
        const migrated = legacyScale ? migrateLegacyReadingFontScale(legacyScale) : "large";
        setFontScale(migrated);
        localStorage.setItem(READING_FONT_SCALE_STORAGE_KEY, migrated);
      }
      const savedTheme = localStorage.getItem("ielts_exam_color_theme") as ColorTheme | null;
      if (savedTheme === "standard" || savedTheme === "eye-care" || savedTheme === "dark") {
        setColorTheme(savedTheme);
      }
    } catch {
      // Ignore localStorage issues
    }
    return () => window.removeEventListener(STUDENT_PREFERENCES_EVENT, syncPreferences);
  }, []);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  };

  const changeTheme = (next: PracticeColorTheme) => {
    setColorTheme(next);
    setWorkspaceTheme(next === "dark" ? "dark" : "light");
    try {
      localStorage.setItem("ielts_exam_color_theme", next);
    } catch {}
  };

  const changeFontScale = (next: ReadingFontScale) => {
    setFontScale(next);
    try {
      localStorage.setItem(READING_FONT_SCALE_STORAGE_KEY, next);
    } catch {}
  };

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

  // Load Attempt
  const loadAttempt = useCallback(async () => {
    setLoading(true);
    setError("");
    let navigating = false;
    try {
      const current = await getReadingAttempt(attemptId, "listening");
      if (current.status !== "IN_PROGRESS") {
        navigating = true;
        router.replace(`/student/listening/attempts/${attemptId}/result`);
        return;
      }
      const res = await resumeReadingAttempt(attemptId, "listening", isExamMode ? "EXAM" : undefined);
      if (res.status !== "IN_PROGRESS") {
        navigating = true;
        router.replace(`/student/listening/attempts/${attemptId}/result`);
        return;
      }
      if (res.remainingSeconds <= 0) {
        autoSubmitStarted.current = true;
        if (expiredSubmission.current?.id !== attemptId) {
          expiredSubmission.current = {
            id: attemptId,
            promise: submitReadingAttempt(attemptId, "listening").catch(failure => {
              expiredSubmission.current = null;
              autoSubmitStarted.current = false;
              throw failure;
            }),
          };
        }
        await expiredSubmission.current.promise;
        navigating = true;
        router.replace(`/student/listening/attempts/${attemptId}/result`);
        return;
      }
      setAttempt(res);
      setReviewSeconds(res.listeningReviewSeconds ?? 120);
      const tracks = listeningExamTracks(res.sections);
      try {
        const index = Number(sessionStorage.getItem(`listening-track:${attemptId}`));
        setExamTrackIndex(Number.isInteger(index) && index >= 0 && index < tracks.length ? index : 0);
      } catch { setExamTrackIndex(0); }
      setAnnotations(res.annotations ?? []);
      const fullAudioOnly = res.sections.some((sec) => sec.audioMode === "FULL_AUDIO");
      const savedMode = typeof window !== "undefined"
        ? localStorage.getItem(`ielts_attempt_mode_${attemptId}`) || localStorage.getItem(`ielts_test_mode_${res.testVersionId}`)
        : null;
      const examSelected = shouldUseExamInterface(res, searchParams.get("mode"), savedMode);
      setIsExamMode(examSelected || Boolean(res.listeningAudioFinished));
      if (examSelected && fullAudioOnly) {
        try {
          localStorage.setItem(`ielts_attempt_mode_${attemptId}`, "exam");
          localStorage.setItem(`ielts_test_mode_${res.testVersionId}`, "exam");
        } catch {}
      }
      const audioPreviouslyStarted = res.listeningReviewSeconds != null;
      const showExamIntro = examSelected && !audioPreviouslyStarted && !res.listeningAudioFinished;
      if (res.listeningAudioFinished || (examSelected && audioPreviouslyStarted)) setHasStartedAudio(true);

      // The candidate can check their headphones without spending the exam budget.
      if (showExamIntro) await pauseReadingAttempt(attemptId, "listening");
      setTimerRunning(!showExamIntro);

      if (res.sections.length > 0) {
        setActiveSectionKey((prev) => prev || res.sections[0].key);
        const firstQuestion = res.sections[0]?.questionGroups?.[0]?.questions?.[0];
        if (firstQuestion) {
          setActiveQuestionKey((prev) => prev || firstQuestion.key);
        }
      }

      // Initialize answers from saved responses
      const initialAnswers: Record<string, ReadingAnswer> = {};
      if (Array.isArray(res.responses)) {
        for (const item of res.responses) {
          if (item && item.questionKey) {
            initialAnswers[item.questionKey] = item.answer;
          }
        }
      }
      setAnswers(initialAnswers);

      syncRemaining(res.remainingSeconds);
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      if (!navigating) setLoading(false);
    }
  }, [attemptId, isExamMode, router, searchParams]);

  useEffect(() => {
    void loadAttempt();
  }, [loadAttempt]);

  useEffect(() => {
    if (isExamMode && !hasStartedAudio) return;
    const requestPause = () => { void pauseReadingAttempt(attemptId, "listening").catch(() => undefined); };
    const pauseTimer = () => {
      if (isExamMode) return;
      setTimerRunning(false);
      requestPause();
    };
    const syncVisibility = () => {
      if (document.visibilityState === "hidden") {
        pauseTimer();
        return;
      }
      const refresh = isExamMode ? getReadingAttempt : resumeReadingAttempt;
      void refresh(attemptId, "listening").then((value) => {
        setAttempt(value);
        syncRemaining(value.remainingSeconds);
        setTimerRunning(true);
      }).catch(() => setTimerRunning(false));
    };
    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("pagehide", pauseTimer);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      window.removeEventListener("pagehide", pauseTimer);
      if (!isExamMode) requestPause();
    };
  }, [attemptId, isExamMode, hasStartedAudio]);

  // Active section
  const activeSection = useMemo(() => {
    if (!attempt?.sections.length) return null;
    return attempt.sections.find((sec) => sec.key === activeSectionKey) ?? attempt.sections[0];
  }, [attempt, activeSectionKey]);

  const isFullAudioOnly = useMemo(
    () => Boolean(attempt?.sections.some((sec) => sec.audioMode === "FULL_AUDIO")),
    [attempt],
  );
  useEffect(() => {
    if (requiresExamInterface(attempt) && !isExamMode) {
      setIsExamMode(true);
    }
  }, [attempt, isExamMode]);
  const examTracks = useMemo(() => listeningExamTracks(attempt?.sections ?? []), [attempt?.sections]);
  const activeAudioUrl = isExamMode || isFullAudioOnly ? examTracks[examTrackIndex]?.url ?? "" : activeSection?.audioUrl ?? "";

  // Audio object URL management: only reload when the audio URL actually changes so
  // switching between sections sharing a single full audio track plays continuously.
  useEffect(() => {
    setCurrentTime(0);
    setIsPlaying(false);
    setAudioError("");
    setAudioDuration(0);

    if (!activeAudioUrl) {
      setAudioObjectUrl("");
      return undefined;
    }

    let disposed = false;
    let objectUrl = "";
    setAudioLoading(true);

    void apiMediaUrl(activeAudioUrl)
      .then((resolvedUrl) => {
        objectUrl = resolvedUrl;
        if (!disposed) {
          setAudioObjectUrl(objectUrl);
        } else revokeMediaUrl(objectUrl);
      })
      .catch((reason) => {
        if (!disposed) {
          setAudioError(reason instanceof Error ? reason.message : "Không thể tải file audio.");
        }
      })
      .finally(() => {
        if (!disposed) setAudioLoading(false);
      });

    return () => {
      disposed = true;
      if (objectUrl) revokeMediaUrl(objectUrl);
    };
  }, [activeAudioUrl]);

  // Timing is persisted when playback starts. A refresh/return resumes the
  // existing track checkpoint without presenting the start/configuration flow again.
  useEffect(() => {
    const player = audioRef.current;
    if (!player || !audioObjectUrl || !isExamMode || !hasStartedAudio || attempt?.listeningAudioFinished) return;
    let active = true;
    void player.play().catch(() => {
      if (active) setAudioError("Không thể tự tiếp tục audio. Hãy nhấn Thử lại để tiếp tục vị trí đã lưu.");
    });
    return () => { active = false; };
  }, [audioObjectUrl, isExamMode, hasStartedAudio, attempt?.listeningAudioFinished]);

  useEffect(() => {
    if (!isExamMode || hasStartedAudio || !examTracks.length) return;
    let active = true;
    setTotalAudioSeconds(null); setTimingError("");
    if (!audioDuration || audioDuration <= 0) return;
    void Promise.all(examTracks.map((track, index) => index === examTrackIndex ? Math.ceil(audioDuration)
      : track.durationSeconds && track.durationSeconds > 0 ? Math.ceil(track.durationSeconds) : listeningAudioDuration(track.url)))
      .then(durations => { if (active) setTotalAudioSeconds(durations.reduce((sum, duration) => sum + duration, 0)); })
      .catch(failure => { if (active) setTimingError(requestMessage(failure)); });
    return () => { active = false; };
  }, [isExamMode, hasStartedAudio, examTracks, examTrackIndex, audioDuration, timingRetry]);

  // Playback speed sync
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  // Audio seek helper
  const seekTo = useCallback((seconds: number) => {
    const player = audioRef.current;
    if (!player) return;
    const target = Math.max(0, Math.min(seconds, player.duration || seconds));
    player.currentTime = target;
    setCurrentTime(target);
  }, []);

  const togglePlay = useCallback(() => {
    const player = audioRef.current;
    if (!player) return;
    if (!audioObjectUrl && !activeSection?.audioUrl) {
      setAudioError("Bài nghe này chưa có file audio khả dụng.");
      return;
    }
    if (player.paused) {
      setAudioError("");
      void player.play().catch(() => {
        setIsPlaying(false);
        setAudioError("Không thể phát file audio này.");
      });
    } else {
      player.pause();
    }
  }, [activeSection?.audioUrl, audioObjectUrl]);

  const changeVolume = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolume(clamped);
    if (clamped > 0) {
      setIsMuted(false);
      prevVolumeRef.current = clamped;
    } else {
      setIsMuted(true);
    }
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = clamped === 0;
    }
  }, []);

  const toggleMute = useCallback(() => {
    if (isMuted || volume === 0) {
      const restore = prevVolumeRef.current > 0 ? prevVolumeRef.current : 0.8;
      setIsMuted(false);
      setVolume(restore);
      if (audioRef.current) {
        audioRef.current.volume = restore;
        audioRef.current.muted = false;
      }
    } else {
      prevVolumeRef.current = volume;
      setIsMuted(true);
      setVolume(0);
      if (audioRef.current) {
        audioRef.current.volume = 0;
        audioRef.current.muted = true;
      }
    }
  }, [isMuted, volume]);

  const cycleSpeed = useCallback(() => {
    const speeds = [1, 1.25, 1.5, 0.8];
    const nextIdx = (speeds.indexOf(playbackSpeed) + 1) % speeds.length;
    const next = speeds[nextIdx];
    setPlaybackSpeed(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  }, [playbackSpeed]);

  const jumpToTimestamp = useCallback((timestamp: string) => {
    const secs = parseTimestamp(timestamp);
    seekTo(secs);
    const player = audioRef.current;
    if (player && player.paused) {
      void player.play().catch(() => {
        setIsPlaying(false);
      });
    }
  }, [seekTo]);

  // All questions flattened
  const allQuestions = useMemo(() => {
    if (!attempt?.sections) return [];
    return allReadingQuestions(attempt.sections).map((item) => item.question);
  }, [attempt]);

  // Question navigation helper
  const selectQuestion = useCallback((q: ReadingQuestion) => {
    setActiveQuestionKey(q.key);
    // Find which section this question belongs to
    if (attempt?.sections) {
      for (const section of attempt.sections) {
        for (const group of section.questionGroups) {
          if (group.questions.some((item) => item.key === q.key)) {
            setActiveSectionKey(section.key);
            break;
          }
        }
      }
    }
    window.setTimeout(() => {
      const el = document.getElementById(`reading-question-${q.key}`) || document.getElementById(`question-card-${q.key}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 60);
  }, [attempt]);

  const currentIndex = allQuestions.findIndex((q) => q.key === activeQuestionKey);

  const handlePrevQuestion = useCallback(() => {
    if (currentIndex > 0) {
      selectQuestion(allQuestions[currentIndex - 1]);
    }
  }, [allQuestions, currentIndex, selectQuestion]);

  const handleNextQuestion = useCallback(() => {
    if (currentIndex >= 0 && currentIndex < allQuestions.length - 1) {
      selectQuestion(allQuestions[currentIndex + 1]);
    } else if (allQuestions.length > 0 && currentIndex === -1) {
      selectQuestion(allQuestions[0]);
    }
  }, [allQuestions, currentIndex, selectQuestion]);

  const currentSectionIndex = attempt?.sections.findIndex((s) => s.key === activeSection?.key) ?? 0;
  const nextSection = attempt?.sections ? attempt.sections[currentSectionIndex + 1] : null;

  const handleNextPart = useCallback(() => {
    if (nextSection) {
      setActiveSectionKey(nextSection.key);
      const firstQ = nextSection.questionGroups.flatMap((g) => g.questions)[0];
      if (firstQ) {
        selectQuestion(firstQ);
      }
    }
  }, [nextSection, selectQuestion]);

  const handleStartExam = useCallback(async () => {
    const player = audioRef.current;
    if (!player || audioLoading || startingExam) return;
    if (reviewSeconds > 0 && (!totalAudioSeconds || totalAudioSeconds <= 0)) {
      setAudioError("Chưa đọc được thời lượng audio. Vui lòng đợi tải xong rồi thử lại.");
      return;
    }
    setStartingExam(true);
    setAudioError("");
    try {
      const value = await configureListeningTiming(attemptId, totalAudioSeconds ?? 1, reviewSeconds);
      setAttempt(value);
      if (!value.listeningAudioFinished) await player.play();
      setReviewSeconds(value.listeningReviewSeconds ?? reviewSeconds);
      syncRemaining(value.remainingSeconds);
      setTimerRunning(true);
      setHasStartedAudio(true);
    } catch (failure) {
      player.pause();
      setTimerRunning(false);
      await pauseReadingAttempt(attemptId, "listening").catch(() => undefined);
      setAudioError(requestMessage(failure));
    } finally {
      setStartingExam(false);
    }
  }, [attemptId, audioLoading, reviewSeconds, startingExam, totalAudioSeconds]);

  function handleExamAudioEnded() {
    if (!attempt) return;
            setIsPlaying(false);
            if (!isExamMode || attempt.listeningAudioFinished || finishingAudio.current) return;
            if (examTrackIndex + 1 < examTracks.length) {
              const next = examTrackIndex + 1;
              try { sessionStorage.setItem(`listening-track:${attemptId}`, String(next)); } catch {}
              setExamTrackIndex(next);
              const section = attempt.sections.find(section => section.key === examTracks[next].sectionKey);
              if (section) { setActiveSectionKey(section.key); setActiveQuestionKey(section.questionGroups.flatMap(group => group.questions)[0]?.key ?? ""); }
              return;
            }
            if (reviewSeconds > 0) {
              finishingAudio.current = true;
              void finishListeningAudio(attemptId).then((value) => {
                setAttempt(value); syncRemaining(value.remainingSeconds); setTimerRunning(true);
              }).catch((failure) => setAudioError(requestMessage(failure)))
                .finally(() => { finishingAudio.current = false; });
            }
  }

  // Autosave answers
  const dirtyAnswersRef = useRef<Record<string, ReadingAnswer>>({});
  const clientRevisionRef = useRef(1);
  const saveTimerRef = useRef<number | undefined>(undefined);

  // Flush save
  const flushSave = useCallback(async () => {
    window.clearTimeout(saveTimerRef.current);
    const dirty = dirtyAnswersRef.current;
    const keys = Object.keys(dirty);
    if (!keys.length) return;

    dirtyAnswersRef.current = {};
    const items: SaveReadingResponseItem[] = keys.map((key) => ({
      questionKey: key,
      answer: dirty[key],
      clientRevision: clientRevisionRef.current++,
    }));

    try {
      await saveReadingResponses(attemptId, { responses: items }, "listening");
      setSaveState("saved");
    } catch {
      setSaveState("failed");
      // Re-queue failed items
      for (const key of keys) {
        dirtyAnswersRef.current[key] = dirty[key];
      }
    }
  }, [attemptId]);

  const handleAnswer = useCallback((questionKey: string, answer: ReadingAnswer) => {
    setAnswers((prev) => ({ ...prev, [questionKey]: answer }));
    dirtyAnswersRef.current[questionKey] = answer;
    setSaveState("saving");
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void flushSave();
    }, 900);
  }, [flushSave]);

  const handleToggleFlag = useCallback((questionKey: string) => {
    setFlaggedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(questionKey)) next.delete(questionKey);
      else next.add(questionKey);
      return next;
    });
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      void flushSave();
    }, 2500);
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (Object.keys(dirtyAnswersRef.current).length > 0) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      clearInterval(interval);
      window.clearTimeout(saveTimerRef.current);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [flushSave]);

  // Compare against the server-synchronised deadline so background throttling
  // or delayed React renders cannot stretch the review window.
  useEffect(() => {
    if (!timerRunning) return undefined;
    const tick = () => {
      if (countdownDeadline.current != null) setSecondsRemaining(Math.max(0, Math.ceil((countdownDeadline.current - Date.now()) / 1000)));
    };
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [timerRunning]);

  // Submit attempt
  const handleSubmit = useCallback(async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      await flushSave();
      await submitReadingAttempt(attemptId, "listening");
      router.push(`/student/listening/attempts/${attemptId}/result`);
    } catch (err) {
      setSubmitError(requestMessage(err));
      setSubmitting(false);
    }
  }, [attemptId, flushSave, router]);

  useEffect(() => {
    if (!attempt || (isExamMode && !hasStartedAudio) || secondsRemaining !== 0 || autoSubmitStarted.current) return;
    autoSubmitStarted.current = true;
    setTimerRunning(false);
    setShowSubmitModal(true);
    void handleSubmit();
  }, [attempt, handleSubmit, hasStartedAudio, isExamMode, secondsRemaining]);

  const confirmExitPlayer = useCallback(async () => {
    setTimerRunning(false);
    try {
      await flushSave();
      await pauseReadingAttempt(attemptId, "listening");
    } catch {
      // Navigation still proceeds; pagehide keeps a second chance to persist the pause.
    } finally {
      router.push("/student/practice?skill=LISTENING");
    }
  }, [attemptId, flushSave, router]);

  const exitPlayer = useCallback(async (event: ReactMouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    await confirmExitPlayer();
  }, [confirmExitPlayer]);

  const switchToExamMode = useCallback(() => {
    setIsExamMode(true);
    setHasStartedAudio(true);
    setActiveTool("cursor");
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`ielts_attempt_mode_${attemptId}`, "exam");
        if (attempt?.testVersionId) {
          localStorage.setItem(`ielts_test_mode_${attempt.testVersionId}`, "exam");
        }
      } catch {}
    }
  }, [attempt?.testVersionId, attemptId]);

  const switchToPracticeMode = useCallback(() => {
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
  }, [attempt, attemptId, isFullAudioOnly]);

  const handleSelectSection = useCallback((section: ReadingSection) => {
    setActiveSectionKey(section.key);
    const firstQ = section.questionGroups.flatMap((g) => g.questions)[0];
    if (firstQ) setActiveQuestionKey(firstQ.key);
  }, []);

  const examQuestionItems = useMemo(() => {
    if (!activeSection) return [];
    const items: Array<ExamNavItem & { questionKeys: string[] }> = [];
    for (const group of activeSection.questionGroups) {
      if (group.typeFormat === "MULTIPLE_ANSWERS") {
        const requiredCount =
          typeof group.answerConfig?.requiredAnswerCount === "number" && group.answerConfig.requiredAnswerCount > 1
            ? group.answerConfig.requiredAnswerCount
            : 2;
        for (let i = 0; i < group.questions.length; i += requiredCount) {
          const cluster = group.questions.slice(i, i + requiredCount);
          const first = cluster[0];
          const last = cluster.at(-1) ?? first;
          const label = first.number === last.number ? String(first.number) : `${first.number}–${last.number}`;
          const qKeys = cluster.map((q) => q.key);
          items.push({
            key: qKeys.join("-"),
            label,
            questionKeys: qKeys,
            firstQuestion: first,
            isAnswered: cluster.some((q) => isAnswered(answers[q.key])),
            isActive: qKeys.includes(activeQuestionKey),
            isFlagged: cluster.some((q) => flaggedKeys.has(q.key)),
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

  const currentExamItemIndex = examQuestionItems.findIndex(
    (item) => item.isActive || item.questionKeys.includes(activeQuestionKey),
  );

  const handlePrevExamItem = useCallback(() => {
    if (currentExamItemIndex > 0) {
      const prevItem = examQuestionItems[currentExamItemIndex - 1];
      if (prevItem) selectQuestion(prevItem.firstQuestion);
    }
  }, [currentExamItemIndex, examQuestionItems, selectQuestion]);

  const handleNextExamItem = useCallback(() => {
    if (currentExamItemIndex >= 0 && currentExamItemIndex < examQuestionItems.length - 1) {
      const nextItem = examQuestionItems[currentExamItemIndex + 1];
      if (nextItem) selectQuestion(nextItem.firstQuestion);
    }
  }, [currentExamItemIndex, examQuestionItems, selectQuestion]);

  // Statistics for submission
  const stats = useMemo(() => {
    let answered = 0;
    for (const q of allQuestions) {
      if (isAnswered(answers[q.key])) answered++;
    }
    return {
      total: allQuestions.length,
      answered,
      unanswered: allQuestions.length - answered,
    };
  }, [allQuestions, answers]);

  if (loading) {
    return (
      <main className={styles.examShell}>
        <header className={styles.header}>
          <div className={styles.headerLeft}>
            <span className={styles.skillBadge}><Headphones size={14} weight="fill" /> IELTS Listening</span>
          </div>
        </header>
        <div style={{ display: "grid", placeItems: "center", height: "100%" }}>
          <ReadingStatePanel title="Đang tải bài thi Listening..." message="Vui lòng chờ trong giây lát." tone="neutral" />
        </div>
      </main>
    );
  }

  if (error || !attempt) {
    return (
      <main className={styles.examShell}>
        <header className={styles.header}>
          <div className={styles.headerLeft}>
            <Link href="/student/practice?skill=LISTENING" onClick={exitPlayer} className={styles.backBtn}><ArrowLeft size={16} /></Link>
            <span className={styles.skillBadge}><Headphones size={14} weight="fill" /> IELTS Listening</span>
          </div>
        </header>
        <div style={{ display: "grid", placeItems: "center", height: "100%" }}>
          <ReadingStatePanel
            title="Không thể tải bài thi"
            message={error || "Không tìm thấy dữ liệu bài thi."}
            actionLabel="Thử lại"
            onAction={() => void loadAttempt()}
            tone="error"
          />
        </div>
      </main>
    );
  }

  const themeClass = effectiveColorTheme === "dark" ? styles.themeDark : effectiveColorTheme === "eye-care" ? styles.themeEyeCare : styles.themeStandard;
  const fontClass = fontScale === "extra-large" ? styles.fontExtraLarge : fontScale === "large" ? styles.fontLarge : styles.fontStandard;
  const activeFontScale = READING_FONT_SCALE_OPTIONS.find((option) => option.value === fontScale) ?? READING_FONT_SCALE_OPTIONS[0];
  const examStyle = {
    "--exam-content-size": `${activeFontScale.pixels}px`,
    "--exam-content-line-height": activeFontScale.lineHeight,
  } as CSSProperties;

  const currentDuration = audioDuration || (activeSection?.audioDurationSeconds ?? 0);
  const seekPercent = currentDuration > 0 ? Math.min(100, Math.max(0, (currentTime / currentDuration) * 100)) : 0;
  const volumePercent = (isMuted ? 0 : volume) * 100;
  const currentQuestion = allQuestions[currentIndex] ?? allQuestions[0] ?? null;
  const activeSectionQuestions = activeSection?.questionGroups.flatMap((g) => g.questions) ?? [];
  const activeSectionHasDiagram = activeSection?.questionGroups.some(
    (group) => group.typeFormat === "DIAGRAM_LABELING" && (group.sharedOptions?.length ?? 0) > 0,
  ) ?? false;
  const firstPartQ = activeSectionQuestions[0]?.number;
  const lastPartQ = activeSectionQuestions.at(-1)?.number;
  const partQuestionRange = firstPartQ && lastPartQ ? `${firstPartQ}–${lastPartQ}` : "các câu hỏi";
  const partAnswered = activeSectionQuestions.filter(question => isAnswered(answers[question.key])).length;

  return (
    <div className={`${styles.examShell} ${isExamMode ? styles.cbtExamShell : styles.ypListeningShell} ${themeClass} ${fontClass}`} style={examStyle}>
      {/* Hidden HTML5 Audio Element */}
      {audioObjectUrl ? (
        <audio
          ref={audioRef}
          src={audioObjectUrl}
          onTimeUpdate={(e) => {
            const time = e.currentTarget.currentTime;
            setCurrentTime(time);
            if (isExamMode && hasStartedAudio) {
              try { sessionStorage.setItem(`listening-progress:${attemptId}:${activeAudioUrl}`, String(Math.floor(time))); } catch {}
            }
          }}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d)) setAudioDuration(d);
            if (isExamMode && Number.isFinite(d)) {
              try {
                const saved = Number(sessionStorage.getItem(`listening-progress:${attemptId}:${activeAudioUrl}`));
                if (saved > 0 && saved < d) { e.currentTarget.currentTime = saved; setCurrentTime(saved); }
              } catch {}
            }
            e.currentTarget.volume = isMuted ? 0 : volume;
            e.currentTarget.muted = isMuted || volume === 0;
            e.currentTarget.playbackRate = isExamMode ? 1 : playbackSpeed;
            if (isExamMode && hasStartedAudio && !attempt.listeningAudioFinished) {
              void e.currentTarget.play().catch(() => setAudioError("Không thể tự phát Part tiếp theo. Hãy nhấn phát audio để tiếp tục."));
            }
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={handleExamAudioEnded}
        />
      ) : null}

      {/* Intro Overlay for Real Exam Mode */}
      {isExamMode && !hasStartedAudio ? (
        <div className={styles.examIntroOverlay} role="dialog" aria-modal="true" aria-labelledby="exam-intro-title">
          <div className={styles.examIntroCard}>
            <div className={styles.examIntroIcon}>
              <Headphones size={42} weight="duotone" />
            </div>
            <div>
              <span className={styles.examIntroBadge}>Mô phỏng bài thi IELTS Listening trên máy tính</span>
            </div>
            <h2 id="exam-intro-title" className={styles.examIntroTitle}>{attempt.title}</h2>

            <div className={styles.examIntroNotice}>
              <strong>Quy chế phòng thi IELTS Listening trên máy:</strong>
              <ul>
                <li>Bài nghe sẽ được phát <strong>duy nhất 1 lần</strong> và không thể tạm dừng hay tua lại.</li>
                <li>Bạn có thời gian đọc câu hỏi và kiểm tra câu trả lời theo từng phần (Part 1 – Part 4).</li>
                <li>Vui lòng kiểm tra tai nghe và điều chỉnh âm lượng phù hợp trước khi bấm Bắt đầu.</li>
              </ul>
            </div>

            {isExamMode ? (
              <label>
                Thời lượng làm bài
                <select
                  value={reviewSeconds}
                  onChange={(event) => setReviewSeconds(Number(event.target.value))}
                  disabled={startingExam || attempt.listeningReviewSeconds != null}
                  style={{ display: "block", width: "100%", padding: "10px", marginTop: "8px" }}
                >
                  <option value={0}>Thời lượng gốc của đề</option>
                  <option value={60}>Hết audio + 1 phút kiểm tra</option>
                  <option value={120}>Hết audio + 2 phút kiểm tra rồi tự nộp</option>
                </select>
                <p>Nghe hết toàn bộ audio của đề, kiểm tra câu trả lời rồi tự động nộp.</p>
                {timingError ? <p role="alert">{timingError} <button type="button" onClick={() => setTimingRetry(value => value + 1)}>Thử lại thời lượng</button></p> : reviewSeconds > 0 && !totalAudioSeconds ? <p role="status">Đang đọc thời lượng toàn bộ audio…</p> : null}
              </label>
            ) : null}

            <div className={styles.examIntroVolumeTest}>
              <span className={styles.examIntroVolumeLabel}>Âm lượng tai nghe:</span>
              <button
                type="button"
                onClick={toggleMute}
                style={{ background: "none", border: "none", cursor: "pointer", color: "inherit", display: "flex", alignItems: "center" }}
                title={isMuted || volume === 0 ? "Bật âm thanh" : "Tắt âm thanh"}
              >
                {isMuted || volume === 0 ? <SpeakerSlash size={20} /> : <SpeakerHigh size={20} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={isMuted ? 0 : volume}
                onChange={(e) => changeVolume(Number(e.target.value))}
                style={{ width: 140, accentColor: "#0f172a" }}
                aria-label="Thanh chỉnh âm lượng"
              />
              <span style={{ fontSize: 13, fontWeight: 700, width: 36, textAlign: "right" }}>
                {Math.round((isMuted ? 0 : volume) * 100)}%
              </span>
            </div>

            <button
              type="button"
              onClick={handleStartExam}
              disabled={audioLoading || !audioObjectUrl || startingExam || (reviewSeconds > 0 && !totalAudioSeconds)}
              className={styles.examIntroStartBtn}
            >
              <Play size={18} weight="fill" />
              <span>{startingExam ? "Đang bắt đầu..." : audioLoading ? "Đang tải audio..." : "Bắt đầu làm bài & Phát Audio"}</span>
            </button>
            {audioError ? <p role="alert">{audioError}</p> : null}
          </div>
        </div>
      ) : null}

      {isExamMode ? (
        <>
          {/* Official CBT Exam Header & Instruction Banner */}
          <ExamTopBar
            title={attempt.title}
            skill="LISTENING"
            remainingSeconds={secondsRemaining}
            hideTimer={hideTimer}
            onToggleHideTimer={() => setHideTimer((prev) => !prev)}
            countdownWarning={countdownWarningEnabled}
            saveState={saveState}
            onRetrySave={() => void flushSave()}
            notesOpen={notesOpen}
            annotationsCount={annotations.length}
            onToggleNotes={() => setNotesOpen((prev) => !prev)}
            colorTheme={effectiveColorTheme}
            onChangeColorTheme={changeTheme}
            fontScale={fontScale}
            onChangeFontScale={changeFontScale}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => void toggleFullscreen()}
            allowPracticeMode={!requiresExamInterface(attempt) && reviewSeconds === 0}
            onSwitchToPracticeMode={switchToPracticeMode}
            onRequestExit={() => setShowExitConfirm(true)}
            onRequestSubmit={() => setShowSubmitModal(true)}
            isSubmitting={submitting}
            audioPlaying={isPlaying}
            audioMuted={isMuted}
            audioVolume={volume}
            onToggleAudioMute={toggleMute}
            onChangeAudioVolume={changeVolume}
          />

          <div>
          <ExamPartBanner
            partNumber={activeSection?.sectionNo ?? currentSectionIndex + 1}
            skill="LISTENING"
            questionRangeText={partQuestionRange}
          />

          {attempt.listeningAudioFinished || audioError ? <div className={styles.reviewNotice} role={audioError ? "alert" : "status"}>
            {audioError || "Audio đã kết thúc. Kiểm tra câu trả lời; hệ thống tự nộp khi hết thời gian."}
            {audioError ? <button type="button" onClick={() => { setAudioError(""); if (audioRef.current?.ended) handleExamAudioEnded(); else void audioRef.current?.play().catch(() => setAudioError("Không thể phát audio. Hãy thử lại.")); }}>Thử lại</button> : null}
          </div> : null}

          </div>

          {/* Real Exam Workspace */}
          <main className={styles.examWorkspaceSingle}>
            <div className={`${styles.examWorkspaceInner} ${activeSectionHasDiagram ? styles.examWorkspaceInnerWithDiagram : ""}`}>
              {activeSection?.questionGroups.map((group) => (
                <div key={group.key} className={styles.groupWrapper}>
                  <ReadingQuestionGroup
                    group={group}
                    answers={answers}
                    onAnswer={handleAnswer}
                    activeQuestionKey={activeQuestionKey}
                    flaggedKeys={flaggedKeys}
                    onQuestionFocus={setActiveQuestionKey}
                    onToggleFlag={handleToggleFlag}
                    skill="LISTENING"
                    onSeekAudio={undefined}
                    isExamMode={true}
                    renderQuestionPrompt={(question, displayedText) => {
                      const text = displayedText ?? question.prompt;
                      return text ? (
                        <ReadingQuestionText
                          attemptId={attemptId}
                          sectionKey={activeSection.key}
                          questionNumber={question.number}
                          text={text}
                          annotations={annotations}
                          onAnnotationsChange={setAnnotations}
                          skill="listening"
                          examMode={true}
                          onRequestNote={(anchor) => {
                            setPendingNoteAnchor(anchor);
                            setNotesOpen(true);
                          }}
                        />
                      ) : null;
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
                        skill="listening"
                        examMode={true}
                        annotationOffsetBase={100_000_000 + firstQuestionNo * 1_000_000}
                        annotationOffsetStart={segmentOffset}
                        onRequestNote={(anchor) => {
                          setPendingNoteAnchor(anchor);
                          setNotesOpen(true);
                        }}
                      />;
                    }}
                  />
                </div>
              ))}

              {nextSection ? (
                <div className={styles.examPartTransitionCard}>
                  <h4 className={styles.examPartTransitionTitle}>Cuối {activeSection?.title || `Part ${currentSectionIndex + 1}`}</h4>
                  <p className={styles.examPartTransitionNotice}>Đã trả lời {partAnswered}/{activeSectionQuestions.length} câu. Bạn có thể chuyển Part và quay lại kiểm tra.</p>
                  <button
                    type="button"
                    onClick={handleNextPart}
                    className={styles.examPartTransitionBtn}
                  >
                    <span>Tiếp tục sang {nextSection.title || `Part ${currentSectionIndex + 2}`}</span>
                    <ArrowRight size={16} weight="bold" />
                  </button>
                </div>
              ) : null}
            </div>
          </main>

          {/* Official CBT Bottom Navigation Bar */}
          <ExamBottomBar
            sections={attempt.sections}
            activeSectionKey={activeSection?.key ?? ""}
            answers={answers}
            navItems={examQuestionItems}
            onSelectSection={handleSelectSection}
            onGoToQuestion={(_section, question) => selectQuestion(question)}
            onPrev={handlePrevExamItem}
            onNext={handleNextExamItem}
            canPrev={currentExamItemIndex > 0}
            canNext={currentExamItemIndex >= 0 && currentExamItemIndex < examQuestionItems.length - 1}
            currentQuestionNumber={currentQuestion?.number ?? null}
            currentQuestionFlagged={currentQuestion ? flaggedKeys.has(currentQuestion.key) : false}
            onToggleCurrentFlag={() => {
              if (currentQuestion?.key) handleToggleFlag(currentQuestion.key);
            }}
            onRequestSubmit={() => setShowSubmitModal(true)}
            isSubmitting={submitting}
          />
        </>
      ) : (
        <>
          <PracticeTopBar
            title={attempt.title}
            remainingSeconds={secondsRemaining}
            hideTimer={hideTimer}
            onToggleHideTimer={() => setHideTimer((prev) => !prev)}
            countdownWarning={countdownWarningEnabled}
            saveState={saveState}
            onRetrySave={() => void flushSave()}
            notesOpen={notesOpen}
            annotationsCount={annotations.length}
            onToggleNotes={() => setNotesOpen((prev) => !prev)}
            colorTheme={effectiveColorTheme}
            onChangeColorTheme={changeTheme}
            fontScale={fontScale}
            onChangeFontScale={changeFontScale}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => void toggleFullscreen()}
            onSwitchToExamMode={switchToExamMode}
            onRequestExit={() => setShowExitConfirm(true)}
          />

          <PracticeToolsRail
            activeTool={activeTool}
            onChangeTool={setActiveTool}
            activeHighlightColor={activeHighlightColor}
            onChangeHighlightColor={setActiveHighlightColor}
            onOpenNotes={() => setNotesOpen(true)}
            onOpenVocabLookup={() => openVocabLookupModal()}
          />

          {/* Spacious Centered Single-Column Workspace (YouPass Listening Practice) */}
          <main className={styles.ypListeningWorkspace}>
            <div className={styles.ypListeningInner}>
              {activeSection ? (
                <div className={styles.ypSectionHeader}>
                  <div className={styles.ypSectionTitleWrap}>
                    <span className={styles.ypSectionPill}>Part {activeSection.sectionNo}</span>
                    <h2 className={styles.ypSectionTitle}>{activeSection.title || `Part ${activeSection.sectionNo}`}</h2>
                  </div>
                  {activeSection.audioFilename ? (
                    <span style={{ fontSize: 12, color: "var(--exam-muted)", fontWeight: 600 }}>
                      {audioLoading ? "Đang tải audio..." : activeSection.audioFilename}
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className={styles.ypGroupsStack}>
                {activeSection?.questionGroups.map((group) => (
                  <div key={group.key}>
                    {group.answerConfig && typeof group.answerConfig.linkedAudioTimestamp === "string" && group.answerConfig.linkedAudioTimestamp ? (
                      <div style={{ marginBottom: 8, display: "flex", justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          onClick={() => jumpToTimestamp(String(group.answerConfig.linkedAudioTimestamp))}
                          className={styles.ypTimestampBtn}
                        >
                          <Play size={12} weight="fill" />
                          <span>[{String(group.answerConfig.linkedAudioTimestamp)}] Nghe đoạn này</span>
                        </button>
                      </div>
                    ) : null}
                    <ReadingQuestionGroup
                      group={group}
                      answers={answers}
                      onAnswer={handleAnswer}
                      activeQuestionKey={activeQuestionKey}
                      flaggedKeys={flaggedKeys}
                      onQuestionFocus={setActiveQuestionKey}
                      onToggleFlag={handleToggleFlag}
                      skill="LISTENING"
                      onSeekAudio={seekTo}
                      isExamMode={false}
                      renderQuestionPrompt={(question, displayedText) => {
                        const text = displayedText ?? question.prompt;
                        return text ? (
                          <ReadingQuestionText
                            attemptId={attemptId}
                            sectionKey={activeSection.key}
                            questionNumber={question.number}
                            text={text}
                            annotations={annotations}
                            onAnnotationsChange={setAnnotations}
                            skill="listening"
                            activeTool={activeTool}
                            activeHighlightColor={activeHighlightColor}
                            onLookupVocab={openVocabLookupModal}
                            onRequestNote={(anchor) => {
                              setPendingNoteAnchor(anchor);
                              setNotesOpen(true);
                            }}
                          />
                        ) : null;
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
                          skill="listening"
                          activeTool={activeTool}
                          activeHighlightColor={activeHighlightColor}
                          annotationOffsetBase={100_000_000 + firstQuestionNo * 1_000_000}
                          annotationOffsetStart={segmentOffset}
                          onLookupVocab={openVocabLookupModal}
                          onRequestNote={(anchor) => {
                            setPendingNoteAnchor(anchor);
                            setNotesOpen(true);
                          }}
                        />;
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </main>

          {/* Docked Bottom Audio Bar (YouPass Style) */}
          <section className={styles.ypDockedAudioBar} aria-label="Trình phát audio">
            <div className={styles.ypAudioSeekWrap}>
              <input
                type="range"
                min={0}
                max={Math.max(1, currentDuration)}
                step={0.1}
                value={Math.min(currentTime, currentDuration || currentTime)}
                onChange={(e) => seekTo(Number(e.target.value))}
                disabled={!audioObjectUrl}
                aria-label="Vị trí phát audio"
                className={styles.ypAudioSeekInput}
                style={{ "--audio-progress": `${seekPercent}%` } as CSSProperties}
              />
            </div>

            <div className={styles.ypAudioControlsGrid}>
              {/* Left: Time + Mute + Volume */}
              <div className={styles.ypAudioLeft}>
                <span className={styles.ypAudioTimeReadout}>
                  {formatTime(currentTime)} / {formatTime(currentDuration)}
                </span>
                <button
                  type="button"
                  className={styles.ypAudioIconBtn}
                  onClick={toggleMute}
                  title={isMuted || volume === 0 ? "Bật âm thanh" : "Tắt âm thanh"}
                  aria-label="Điều chỉnh âm lượng"
                >
                  {isMuted || volume === 0 ? (
                    <SpeakerSlash size={17} weight="bold" />
                  ) : volume < 0.4 ? (
                    <SpeakerLow size={17} weight="bold" />
                  ) : (
                    <SpeakerHigh size={17} weight="bold" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => changeVolume(Number(e.target.value))}
                  className={styles.ypAudioVolumeInput}
                  style={{ "--volume-progress": `${volumePercent}%` } as CSSProperties}
                  aria-label="Thanh âm lượng"
                />
                {audioError ? (
                  <button
                    type="button"
                    onClick={() => void loadAttempt()}
                    className={styles.ypAudioErrorPill}
                    title={audioError}
                  >
                    <WarningCircle size={13} weight="fill" />
                    <span>Lỗi audio</span>
                  </button>
                ) : null}
              </div>

              {/* Center: -5s / Play-Pause / +5s */}
              <div className={styles.ypAudioCenter}>
                <button
                  type="button"
                  disabled={!audioObjectUrl}
                  onClick={() => seekTo(currentTime - 5)}
                  aria-label="Lùi 5 giây"
                  className={styles.ypAudioSkipBtn}
                  title="Lùi 5 giây"
                >
                  <RotateLeft5Icon size={18} />
                </button>
                <button
                  type="button"
                  disabled={!audioObjectUrl}
                  onClick={togglePlay}
                  aria-label={isPlaying ? "Tạm dừng" : "Phát audio"}
                  className={styles.ypAudioPlayBtn}
                  title={isPlaying ? "Tạm dừng" : "Phát"}
                >
                  {isPlaying ? <Pause size={18} weight="fill" /> : <Play size={18} weight="fill" />}
                </button>
                <button
                  type="button"
                  disabled={!audioObjectUrl}
                  onClick={() => seekTo(currentTime + 5)}
                  aria-label="Tiến 5 giây"
                  className={styles.ypAudioSkipBtn}
                  title="Tiến 5 giây"
                >
                  <RotateRight5Icon size={18} />
                </button>
              </div>

              {/* Right: Playback Speed */}
              <div className={styles.ypAudioRight}>
                <button
                  type="button"
                  onClick={cycleSpeed}
                  className={styles.ypSpeedBtn}
                  title="Nhấn để đổi tốc độ phát"
                  aria-label={`Tốc độ phát ${playbackSpeed}x`}
                >
                  <span>Tốc độ: {playbackSpeed}x</span>
                </button>
              </div>
            </div>
          </section>

          <PracticeBottomBar
            sections={attempt.sections}
            activeSectionKey={activeSection?.key ?? ""}
            activeQuestionKey={activeQuestionKey}
            answers={answers}
            flaggedKeys={flaggedKeys}
            onSelectSection={handleSelectSection}
            onGoToQuestion={(_section, question) => selectQuestion(question)}
            onPrevQuestion={handlePrevQuestion}
            onNextQuestion={handleNextQuestion}
            canPrev={currentIndex > 0}
            canNext={currentIndex >= 0 ? currentIndex < allQuestions.length - 1 : allQuestions.length > 0}
            onToggleCurrentFlag={() => {
              if (currentQuestion?.key) handleToggleFlag(currentQuestion.key);
            }}
            currentQuestionNumber={currentQuestion?.number ?? null}
            currentQuestionFlagged={currentQuestion ? flaggedKeys.has(currentQuestion.key) : false}
            onRequestSubmit={() => setShowSubmitModal(true)}
            isSubmitting={submitting}
          />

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
        </>
      )}

      <PracticeNotesDrawer
        attemptId={attemptId}
        sectionKey={activeSection?.key ?? ""}
        skill="listening"
        annotations={annotations}
        open={notesOpen}
        onOpenChange={setNotesOpen}
        onAnnotationsChange={setAnnotations}
        pendingAnchor={pendingNoteAnchor}
        onPendingAnchorChange={setPendingNoteAnchor}
      />

      <PracticeExitConfirmModal
        open={showExitConfirm}
        continuousTimer={isExamMode}
        onCancel={() => setShowExitConfirm(false)}
        onConfirmExit={() => {
          setShowExitConfirm(false);
          void confirmExitPlayer();
        }}
      />

      {/* Confirmation Submit Modal */}
      {showSubmitModal ? (
        <div className={styles.modalBackdrop}>
          <div className={styles.modalCard} role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <h2 id="modal-title" className={styles.modalTitle}>Xác nhận nộp bài</h2>
            <p className={styles.modalMessage}>
              Bạn có chắc chắn muốn nộp bài Listening này không? Sau khi nộp bài, hệ thống sẽ chấm điểm và phân tích chi tiết.
            </p>

            <div className={styles.modalStats}>
              <div className={styles.statBox}>
                <span className={styles.statNumber} style={{ color: "#10b981" }}>{stats.answered}</span>
                <span className={styles.statLabel}>Đã trả lời</span>
              </div>
              <div className={styles.statBox}>
                <span className={styles.statNumber} style={{ color: "#f59e0b" }}>{stats.unanswered}</span>
                <span className={styles.statLabel}>Chưa trả lời</span>
              </div>
            </div>

            {submitError ? (
              <p role="alert" style={{ color: "#dc2626", fontSize: 13, marginBottom: 16 }}>
                {submitError}
              </p>
            ) : null}

            <div className={styles.modalActions}>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowSubmitModal(false)}
                className={styles.modalCancelBtn}
              >
                Làm tiếp
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className={styles.modalConfirmBtn}
              >
                {submitting ? <CircleNotch size={16} className="animate-spin" /> : <PaperPlaneTilt size={16} weight="fill" />}
                {submitting ? "Đang nộp..." : "Nộp bài ngay"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
