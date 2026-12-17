"use client";

import { AiAssessmentAccessNotice } from "../ai-connections/AiFeatureAccessNotice";
import { AttemptAnnotationsProvider } from "@/features/reading/AttemptAnnotations";
import { VocabularySelection } from "@/features/flashcards/VocabularySelection";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleNotch,
  ClosedCaptioning,
  Headphones,
  Microphone,
  MicrophoneSlash,
  Pause,
  Play,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Stop,
  VideoCamera,
  VideoCameraSlash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { ApiClientError } from "@ielts/api-client";
import type {
  SpeakingExamState,
  SpeakingExaminerSession,
  SpeakingSessionVariant,
  SpeakingTurnEndReason,
} from "@ielts/contracts";
import type { MicVAD as MicVadInstance } from "@ricky0123/vad-web";
import { apiMediaUrl, revokeMediaUrl } from "@/lib/api";
import {
  abortSpeakingExamSession,
  closeSpeakingExamSession,
  createOrResumeSpeakingExaminerSession,
  getSpeakingAttempt,
  getSpeakingExaminerSession,
  markSpeakingExamPartTwoReady,
  startOrResumeSpeakingSelfPractice,
  submitSpeakingExaminerTurn,
  requestSpeakingSupportPrompt,
  uploadSpeakingAudio,
} from "./speakingApi";
import {
  callPresentationLabel,
  deriveCallPresentationPhase,
  deriveSpellieExaminerState,
  evaluateVadSpeechEnd,
  getVadTurnPolicy,
  classifyInterimTurnSignal,
  interimTurnSilenceMs,
  isAutomaticExamTurn,
  type InterimTurnSignal,
} from "./spellieExaminerState";
import {
  DEFAULT_EXAMINER_MODEL_ID,
  EXAMINER_MODELS,
  getExaminerModelById,
  readSelectedExaminerModel,
  saveSelectedExaminerModel,
  type ExaminerModelId,
} from "./examinerModels";
import { ExaminerModelSelectModal } from "./ExaminerModelSelectModal";
import { SpeakingExaminerAvatar } from "./SpeakingExaminerAvatar";
import { useTtsMouthSync } from "./useTtsMouthSync";
import styles from "./SpeakingExaminerPlayer.module.css";

interface SpeakingExaminerPlayerProps {
  attemptId: string;
}

type CaptureStatus = "READY" | "RECORDING" | "RECORDED" | "UPLOADING" | "PROCESSING";
type Recording = {
  blob: Blob;
  url: string;
  durationMs: number;
  clientTurnId: string;
  storageKey?: string;
  endReason: SpeakingTurnEndReason;
  stoppedAtMs: number;
};

const VAD_ASSET_PATH = (process.env.NEXT_PUBLIC_VAD_ASSET_BASE_PATH
  || "https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.31/dist/").replace(/\/?$/, "/");
const VAD_WASM_PATH = (process.env.NEXT_PUBLIC_VAD_ONNX_WASM_BASE_PATH
  || "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/").replace(/\/?$/, "/");
const VAD_SILENCE_MS = Math.max(1_800,
  Number(process.env.NEXT_PUBLIC_SPEAKING_VAD_SILENCE_MS || 2_200) || 2_200);

type BrowserSpeechRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: {
    results: ArrayLike<{ [index: number]: { transcript: string } }>;
  }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};

function sessionSteps(partsIncluded: number[]) {
  return ["Kiểm tra", ...partsIncluded.map((part) => `Part ${part}`), "Hoàn tất"];
}

function stepIndex(state: SpeakingExamState, partsIncluded: number[]) {
  if (["CREATED", "MIC_CHECK", "IDENTITY_CHECK"].includes(state)) return 0;
  const partNo = state === "PART_1" ? 1
    : ["PART_2_PREPARATION", "PART_2_LONG_TURN", "PART_2_FOLLOW_UP"].includes(state) ? 2
      : state === "PART_3" ? 3 : null;
  return partNo == null ? partsIncluded.length + 1 : Math.max(1, partsIncluded.indexOf(partNo) + 1);
}

function stateLabel(state: SpeakingExamState) {
  const labels: Record<SpeakingExamState, string> = {
    CREATED: "Chuẩn bị",
    MIC_CHECK: "Kiểm tra microphone",
    IDENTITY_CHECK: "Giới thiệu bản thân",
    PART_1: "Part 1 · Chủ đề quen thuộc",
    PART_2_PREPARATION: "Part 2 · Chuẩn bị",
    PART_2_LONG_TURN: "Part 2 · Bài nói dài",
    PART_2_FOLLOW_UP: "Part 2 · Câu hỏi tiếp nối",
    PART_3: "Part 3 · Thảo luận",
    CLOSING: "Xác nhận kết thúc",
    EVALUATION_QUEUED: "Đã hoàn tất",
    ABORTED: "Phiên đã kết thúc",
  };
  return labels[state];
}

function formatSeconds(seconds: number) {
  const safe = Math.max(0, seconds);
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function requestedSpeakingVariant(value: string | null): SpeakingSessionVariant {
  return value === "PART_1" || value === "PART_2" || value === "PART_3" ? value : "FULL_MOCK";
}

function variantLabel(variant: SpeakingSessionVariant) {
  return variant === "FULL_MOCK" ? "Full Mock · Parts 1, 2 & 3" : variant.replace("_", " ").replace("PART ", "Part ");
}

function briefingCopy(variant: SpeakingSessionVariant, state: SpeakingExamState) {
  if (state !== "MIC_CHECK") {
    return {
      title: "Tiếp tục phiên thi Speaking",
      lead: `Phiên đang dừng ở ${stateLabel(state)}. Nhấn để tiếp tục đúng câu hỏi đã lưu.`,
    };
  }
  switch (variant) {
    case "PART_1":
      return {
        title: "Phòng thi IELTS Speaking · Part 1",
        lead: "Phỏng vấn ngắn với giám khảo AI và chấm điểm theo 4 tiêu chí IELTS.",
      };
    case "PART_2":
      return {
        title: "Phòng thi IELTS Speaking · Part 2",
        lead: "1 phút chuẩn bị Cue Card và trình bày bài nói dài cùng giám khảo AI.",
      };
    case "PART_3":
      return {
        title: "Phòng thi IELTS Speaking · Part 3",
        lead: "Thảo luận chuyên sâu và đánh giá năng lực lập luận học thuật.",
      };
    default:
      return {
        title: "Phòng thi IELTS Speaking · Full Mock",
        lead: "Mô phỏng trọn vẹn 3 phần thi vấn đáp chuẩn IELTS cùng giám khảo AI.",
      };
  }
}

function partShortLabel(part: number) {
  if (part === 1) return "Introduction & Interview";
  if (part === 2) return "Cue Card · Long Turn";
  return "Two-way Discussion";
}

export function SpeakingExaminerPlayer({ attemptId }: SpeakingExaminerPlayerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedVariant = requestedSpeakingVariant(searchParams.get("variant"));
  const [session, setSession] = useState<SpeakingExaminerSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [entered, setEntered] = useState(false);
  const [error, setError] = useState("");
  const [captureStatus, setCaptureStatus] = useState<CaptureStatus>("READY");
  const [recording, setRecording] = useState<Recording | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [waveform, setWaveform] = useState<number[]>(new Array(20).fill(12));
  const [promptMedia, setPromptMedia] = useState<{
    turnId: string;
    audioUrl: string;
    objectUrl: string;
  } | null>(null);
  const [promptPlaying, setPromptPlaying] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [showAbort, setShowAbort] = useState(false);
  const [prepRemaining, setPrepRemaining] = useState<number | null>(null);
  const [prepRecovery, setPrepRecovery] = useState(false);
  const [readySubmitting, setReadySubmitting] = useState(false);
  const [vadActivity, setVadActivity] = useState<"SILENT" | "SPEAKING">("SILENT");
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [selectedModelId, setSelectedModelId] = useState<ExaminerModelId>(DEFAULT_EXAMINER_MODEL_ID);
  const [modelModalOpen, setModelModalOpen] = useState(false);

  const selectedModel = useMemo(() => getExaminerModelById(selectedModelId), [selectedModelId]);

  useEffect(() => {
    setSelectedModelId(readSelectedExaminerModel());
  }, []);

  const handleSelectExaminerModel = useCallback((nextModelId: ExaminerModelId) => {
    setSelectedModelId(nextModelId);
    saveSelectedExaminerModel(nextModelId);
  }, []);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraVideoElRef = useRef<HTMLVideoElement | null>(null);
  const recordingStartedRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const animationRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const vadRef = useRef<MicVadInstance | null>(null);
  const promptAudioRef = useRef<HTMLAudioElement | null>(null);
  const answerAudioRef = useRef<HTMLAudioElement | null>(null);
  const stopRecordingRef = useRef<(reason?: SpeakingTurnEndReason) => void>(() => undefined);
  const sessionRef = useRef<SpeakingExaminerSession | null>(null);
  const readyRequestInFlightRef = useRef(false);
  const autoReadyVersionRef = useRef<number | null>(null);
  const initializedPrepVersionRef = useRef<string | null>(null);
  const prepDeadlineMsRef = useRef<number | null>(null);
  const autoPlayedTurnKeyRef = useRef<string | null>(null);
  const autoSubmittedRecordingRef = useRef<string | null>(null);
  const submitInFlightRef = useRef(false);
  const closeInFlightRef = useRef(false);
  const vadSpeechActiveRef = useRef(false);
  const shortSpeechStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noSpeechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const explicitEndStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechRecognitionRestartRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechRecognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const interimTurnSignalRef = useRef<InterimTurnSignal>("NONE");
  const heardSpeechRef = useRef(false);
  const discardRecordingRef = useRef(false);
  const afterDiscardRef = useRef<(() => void) | null>(null);
  const supportRequestInFlightRef = useRef(false);
  const requestSupportWhileRecordingRef = useRef<(type: "SILENCE_REMINDER" | "REPEAT_REQUEST") => void>(
    () => undefined,
  );
  const endReasonRef = useRef<SpeakingTurnEndReason>("MANUAL_STOP");
  const endReasonLockedRef = useRef(false);
  const speechSegmentsCountRef = useRef(0);
  const micMutedRef = useRef(false);
  const promptAudioCacheRef = useRef<Map<string, Promise<string>>>(new Map());
  const cachedPromptUrlsRef = useRef<Set<string>>(new Set());

  const currentTurn = session?.currentTurn ?? null;
  const activePromptAudioUrl = currentTurn?.supportAudioUrl || currentTurn?.audioUrl || null;
  const activePromptText = currentTurn?.supportPromptText || currentTurn?.promptText || "";
  const promptUrl =
    currentTurn
    && promptMedia?.turnId === currentTurn.turnId
    && promptMedia.audioUrl === activePromptAudioUrl
      ? promptMedia.objectUrl
      : "";
  sessionRef.current = session;
  micMutedRef.current = micMuted;
  const { mouthLevelRef, lipSyncMode, resumeAudioGraph } = useTtsMouthSync(promptAudioRef, promptUrl, promptPlaying);
  const examinerState = deriveSpellieExaminerState({
    examState: session?.state,
    captureStatus,
    promptPlaying,
    playbackBlocked,
    hasError: Boolean(error),
  });
  const presentationPhase = deriveCallPresentationPhase({
    examState: session?.state,
    captureStatus,
    promptPlaying,
    playbackBlocked,
    hasError: Boolean(error),
  });
  const presentationLabel = callPresentationLabel(presentationPhase, {
    promptPlaying,
    captureStatus,
  });
  const isPartTwoLongTurn = session?.state === "PART_2_LONG_TURN";
  const partsIncluded = session?.partsIncluded?.length
    ? session.partsIncluded
    : (session?.variant ?? requestedVariant) === "PART_1" ? [1]
      : (session?.variant ?? requestedVariant) === "PART_2" ? [2]
        : (session?.variant ?? requestedVariant) === "PART_3" ? [3] : [1, 2, 3];
  const steps = sessionSteps(partsIncluded);
  const currentStep = session ? stepIndex(session.state, partsIncluded) : 0;
  const maxAnswerSeconds = currentTurn?.answerTimeSeconds ?? 45;
  const preparationSeconds = currentTurn?.preparationTimeSeconds ?? 60;
  const isAutomaticTurn = isAutomaticExamTurn(session?.state);

  const attachCameraVideo = useCallback((node: HTMLVideoElement | null) => {
    cameraVideoElRef.current = node;
    if (node && cameraStreamRef.current) {
      if (node.srcObject !== cameraStreamRef.current) {
        node.srcObject = cameraStreamRef.current;
      }
      void node.play().catch(() => undefined);
    }
  }, []);

  const stopCamera = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    if (cameraVideoElRef.current) {
      cameraVideoElRef.current.srcObject = null;
    }
    setCameraEnabled(false);
  }, []);

  const stopInterimRecognition = useCallback(() => {
    if (explicitEndStopRef.current) clearTimeout(explicitEndStopRef.current);
    explicitEndStopRef.current = null;
    if (speechRecognitionRestartRef.current) clearTimeout(speechRecognitionRestartRef.current);
    speechRecognitionRestartRef.current = null;
    interimTurnSignalRef.current = "NONE";
    const recognition = speechRecognitionRef.current;
    speechRecognitionRef.current = null;
    if (!recognition) return;
    recognition.onend = null;
    recognition.onresult = null;
    recognition.onerror = null;
    try {
      recognition.abort();
    } catch {
      // Best-effort cleanup for browsers that already ended recognition.
    }
  }, []);

  const stopTurnCapture = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (shortSpeechStopRef.current) clearTimeout(shortSpeechStopRef.current);
    shortSpeechStopRef.current = null;
    if (noSpeechTimerRef.current) clearTimeout(noSpeechTimerRef.current);
    noSpeechTimerRef.current = null;
    stopInterimRecognition();
    vadSpeechActiveRef.current = false;
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    animationRef.current = null;
    void vadRef.current?.pause().catch(() => undefined);
    void vadRef.current?.destroy().catch((reason) => {
      console.warn("[speaking-examiner-vad] cleanup failed", reason);
    });
    vadRef.current = null;
    void audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
    setVadActivity("SILENT");
  }, [stopInterimRecognition]);

  const discardRecording = useCallback((afterDiscard?: () => void) => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      afterDiscard?.();
      return;
    }
    discardRecordingRef.current = true;
    afterDiscardRef.current = afterDiscard ?? null;
    recorder.stop();
  }, []);

  const cleanupCapture = useCallback(() => {
    stopTurnCapture();
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.onstop = null;
        recorder.stop();
      } catch {
        // Best-effort recorder stop during room exit/unmount.
      }
    }
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    stopCamera();
    if (promptAudioRef.current) {
      promptAudioRef.current.pause();
    }
    if (answerAudioRef.current) {
      answerAudioRef.current.pause();
    }
    cachedPromptUrlsRef.current.forEach((url) => revokeMediaUrl(url));
    cachedPromptUrlsRef.current.clear();
    promptAudioCacheRef.current.clear();
    setPromptPlaying(false);
  }, [stopCamera, stopTurnCapture]);

  const preloadPromptAudio = useCallback((audioPath: string): Promise<string> => {
    const cached = promptAudioCacheRef.current.get(audioPath);
    if (cached) return cached;
    const started = performance.now();
    const request = apiMediaUrl(audioPath)
      .then((objectUrl) => {
        cachedPromptUrlsRef.current.add(objectUrl);
        console.info("[speaking-examiner-timing] prompt-audio-ready", {
          audioPath,
          fetchMs: Math.round(performance.now() - started),
        });
        return objectUrl;
      })
      .catch((reason) => {
        promptAudioCacheRef.current.delete(audioPath);
        throw reason;
      });
    promptAudioCacheRef.current.set(audioPath, request);
    return request;
  }, []);

  const resetRecording = useCallback(() => {
    setRecording((previous) => {
      if (previous) revokeMediaUrl(previous.url);
      return null;
    });
    setCaptureStatus("READY");
    setRecordingSeconds(0);
    setWaveform(new Array(20).fill(12));
  }, []);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const loaded = await createOrResumeSpeakingExaminerSession(attemptId, requestedVariant);
      setSession(loaded);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể mở phiên AI Speaking Examiner.");
    } finally {
      setLoading(false);
    }
  }, [attemptId, requestedVariant]);

  useEffect(() => {
    void loadSession();
    window.addEventListener("pagehide", cleanupCapture);
    return () => {
      window.removeEventListener("pagehide", cleanupCapture);
      cleanupCapture();
    };
  }, [cleanupCapture, loadSession]);

  useEffect(() => {
    if (promptAudioRef.current) {
      promptAudioRef.current.muted = speakerMuted;
    }
  }, [entered, promptUrl, speakerMuted]);

  async function startNewVariantAttempt() {
    setLoading(true);
    setError("");
    const targetVariant = searchParams.get("variant") ? requestedVariant : (session?.variant ?? requestedVariant);
    try {
      const currentAttempt = await getSpeakingAttempt(attemptId);
      const nextAttempt = await startOrResumeSpeakingSelfPractice(currentAttempt.testVersionId, true);
      localStorage.setItem(`ielts_speaking_mode_${nextAttempt.attemptId}`, "ai_examiner");
      localStorage.setItem(`ielts_speaking_variant_${nextAttempt.attemptId}`, targetVariant);
      setEntered(false);
      setSession(null);
      router.replace(`/student/speaking/attempts/${nextAttempt.attemptId}/examiner?variant=${targetVariant}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể tạo bài luyện mới.");
      setLoading(false);
    }
  }

  useEffect(() => {
    resetRecording();
    setError("");
  }, [currentTurn?.turnId, resetRecording]);

  useEffect(() => {
    if (captureStatus !== "PROCESSING" || !session) return undefined;
    let active = true;
    let syncing = false;
    const syncCommittedTurn = async () => {
      if (syncing) return;
      syncing = true;
      try {
        const refreshed = await getSpeakingExaminerSession(session.sessionId);
        if (active) {
          setSession((current) => {
            if (!current
              || refreshed.stateVersion > current.stateVersion
              || refreshed.currentTurn?.turnId !== current.currentTurn?.turnId) {
              return refreshed;
            }
            return current;
          });
        }
      } catch {
        // The original submit request still owns error reporting and retry state.
      } finally {
        syncing = false;
      }
    };
    void syncCommittedTurn();
    const timer = window.setInterval(() => void syncCommittedTurn(), 2_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [captureStatus, session?.sessionId, session?.stateVersion]);

  useEffect(() => {
    let active = true;
    setPromptPlaying(false);
    setPlaybackBlocked(false);
    if (!currentTurn?.turnId || !activePromptAudioUrl) {
      setPromptMedia(null);
      return undefined;
    }
    const targetTurnId = currentTurn.turnId;
    const targetAudioUrl = activePromptAudioUrl;
    void preloadPromptAudio(targetAudioUrl)
      .then((objectUrl) => {
        if (!active) return;
        setPromptMedia({ turnId: targetTurnId, audioUrl: targetAudioUrl, objectUrl });
      })
      .catch(() => {
        if (!active) return;
        setPlaybackBlocked(true);
      });
    return () => {
      active = false;
    };
  }, [activePromptAudioUrl, currentTurn?.turnId, preloadPromptAudio]);

  useEffect(() => {
    if (session?.state !== "PART_2_PREPARATION" || prepDeadlineMsRef.current == null || prepRemaining === 0) {
      return undefined;
    }
    const tick = () => {
      if (prepDeadlineMsRef.current == null) return;
      const remaining = Math.max(0, Math.ceil((prepDeadlineMsRef.current - Date.now()) / 1_000));
      setPrepRemaining((prev) => (prev === remaining ? prev : remaining));
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [prepRemaining, session?.state]);

  useEffect(() => {
    if (!session || session.state !== "PART_2_PREPARATION") {
      initializedPrepVersionRef.current = null;
      prepDeadlineMsRef.current = null;
      setPrepRemaining(null);
      setPrepRecovery(false);
      return;
    }

    const versionKey = `${session.sessionId}-${session.stateVersion}-${session.part2PrepDeadlineAt ?? ""}`;
    if (initializedPrepVersionRef.current === versionKey) return;
    initializedPrepVersionRef.current = versionKey;

    if (session.part2PrepRemainingSeconds != null) {
      const remaining = Math.max(0, session.part2PrepRemainingSeconds);
      prepDeadlineMsRef.current = Date.now() + remaining * 1_000;
      setPrepRecovery(false);
      setPrepRemaining(remaining);
      return;
    }

    prepDeadlineMsRef.current = null;
    setPrepRecovery(true);
    setPrepRemaining(null);
  }, [
    session?.part2PrepDeadlineAt,
    session?.part2PrepRemainingSeconds,
    session?.sessionId,
    session?.state,
    session?.stateVersion,
  ]);

  const stopRecording = useCallback((reason: SpeakingTurnEndReason = "MANUAL_STOP") => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    if (!endReasonLockedRef.current) {
      endReasonRef.current = reason;
      endReasonLockedRef.current = true;
    }
    recorder.stop();
  }, []);
  stopRecordingRef.current = stopRecording;

  const ensureMicrophone = useCallback(async () => {
    const existing = streamRef.current;
    if (existing?.getAudioTracks().some((track) => track.readyState === "live")) return existing;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !micMuted;
    });
    streamRef.current = stream;
    return stream;
  }, [micMuted]);

  const startWaveform = useCallback((stream: MediaStream) => {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 64;
    context.createMediaStreamSource(stream).connect(analyser);
    audioContextRef.current = context;
    const data = new Uint8Array(analyser.frequencyBinCount);
    const draw = () => {
      analyser.getByteFrequencyData(data);
      setWaveform(Array.from(data.slice(0, 20), (value) => Math.max(8, Math.round(value / 4))));
      animationRef.current = requestAnimationFrame(draw);
    };
    draw();
  }, []);

  const requestSupportPrompt = useCallback(async (type: "SILENCE_REMINDER" | "REPEAT_REQUEST") => {
    const activeSession = sessionRef.current;
    const activeTurn = activeSession?.currentTurn;
    if (!activeSession || !activeTurn || supportRequestInFlightRef.current) return;
    supportRequestInFlightRef.current = true;
    setError("");
    try {
      const updated = await requestSpeakingSupportPrompt(activeSession.sessionId, {
        clientPromptId: crypto.randomUUID(),
        examinerTurnId: activeTurn.turnId,
        stateVersion: activeSession.stateVersion,
        type,
      });
      setSession(updated);
    } catch (reason) {
      if (reason instanceof ApiClientError && reason.status === 409) {
        const refreshed = await getSpeakingExaminerSession(activeSession.sessionId);
        setSession(refreshed);
      } else {
        setError(reason instanceof Error ? reason.message : "Không thể phát lời nhắc. Hãy thử trả lời lại.");
      }
    } finally {
      supportRequestInFlightRef.current = false;
    }
  }, []);

  const requestSupportWhileRecording = useCallback((type: "SILENCE_REMINDER" | "REPEAT_REQUEST") => {
    const activeTurn = sessionRef.current?.currentTurn;
    if (activeTurn?.supportPromptType) {
      if (type === "SILENCE_REMINDER") stopRecordingRef.current("NO_RESPONSE");
      return;
    }
    discardRecording(() => void requestSupportPrompt(type));
  }, [discardRecording, requestSupportPrompt]);
  requestSupportWhileRecordingRef.current = requestSupportWhileRecording;

  const startInterimRecognition = useCallback(() => {
    const speechWindow = window as typeof window & {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.info("[speaking-examiner-turn-signal] browser interim transcript unavailable");
      return;
    }

    stopInterimRecognition();
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = 0; index < event.results.length; index += 1) {
        transcript += ` ${event.results[index]?.[0]?.transcript ?? ""}`;
      }
      if (transcript.trim()) {
        heardSpeechRef.current = true;
        if (noSpeechTimerRef.current) clearTimeout(noSpeechTimerRef.current);
        noSpeechTimerRef.current = null;
      }
      const signal = classifyInterimTurnSignal(transcript);
      interimTurnSignalRef.current = signal;
      if (explicitEndStopRef.current) clearTimeout(explicitEndStopRef.current);
      explicitEndStopRef.current = null;

      if (signal === "EXPLICIT_END") {
        explicitEndStopRef.current = setTimeout(() => {
          explicitEndStopRef.current = null;
          if (interimTurnSignalRef.current !== "EXPLICIT_END"
            || recorderRef.current?.state !== "recording") return;
          console.info("[speaking-examiner-turn-signal] explicit ending confirmed", {
            state: sessionRef.current?.state,
            confirmationMs: 700,
          });
          stopRecordingRef.current("EXPLICIT_END_SIGNAL");
        }, 700);
      } else if (signal === "REPEAT_REQUEST") {
        explicitEndStopRef.current = setTimeout(() => {
          explicitEndStopRef.current = null;
          if (interimTurnSignalRef.current !== "REPEAT_REQUEST"
            || recorderRef.current?.state !== "recording") return;
          requestSupportWhileRecordingRef.current("REPEAT_REQUEST");
        }, 700);
      }
    };
    recognition.onerror = (event) => {
      if (event.error !== "aborted" && event.error !== "no-speech") {
        console.info("[speaking-examiner-turn-signal] interim transcript paused", { error: event.error });
      }
    };
    recognition.onend = () => {
      if (speechRecognitionRef.current !== recognition
        || recorderRef.current?.state !== "recording") return;
      speechRecognitionRestartRef.current = setTimeout(() => {
        speechRecognitionRestartRef.current = null;
        if (speechRecognitionRef.current !== recognition
          || recorderRef.current?.state !== "recording") return;
        try {
          recognition.start();
        } catch {
          // VAD/manual stop remains available if the browser refuses a restart.
        }
      }, 100);
    };
    speechRecognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      speechRecognitionRef.current = null;
    }
  }, [stopInterimRecognition]);

  const startVad = useCallback(async (stream: MediaStream) => {
    const vadPolicy = getVadTurnPolicy(session?.state, VAD_SILENCE_MS);
    if (!vadPolicy.enabled) return;
    try {
      const { MicVAD } = await import("@ricky0123/vad-web");
      const vad = await MicVAD.new({
        model: "legacy",
        baseAssetPath: VAD_ASSET_PATH,
        onnxWASMBasePath: VAD_WASM_PATH,
        getStream: async () => stream,
        pauseStream: async () => {
          // MediaRecorder owns the stream and stops it after the audio is saved.
        },
        resumeStream: async () => stream,
        startOnLoad: false,
        processorType: "auto",
        positiveSpeechThreshold: 0.72,
        negativeSpeechThreshold: 0.48,
        redemptionMs: vadPolicy.silenceMs,
        minSpeechMs: 300,
        submitUserSpeechOnPause: false,
        onSpeechStart: () => {
          vadSpeechActiveRef.current = true;
          heardSpeechRef.current = true;
          speechSegmentsCountRef.current += 1;
          if (noSpeechTimerRef.current) clearTimeout(noSpeechTimerRef.current);
          noSpeechTimerRef.current = null;
          if (shortSpeechStopRef.current) clearTimeout(shortSpeechStopRef.current);
          shortSpeechStopRef.current = null;
          if (explicitEndStopRef.current) clearTimeout(explicitEndStopRef.current);
          explicitEndStopRef.current = null;
          interimTurnSignalRef.current = "NONE";
          setVadActivity("SPEAKING");
        },
        onSpeechEnd: () => {
          vadSpeechActiveRef.current = false;
          setVadActivity("SILENT");
          const elapsedMs = Date.now() - recordingStartedRef.current;
          const decision = evaluateVadSpeechEnd({
            elapsedMs,
            speechSegmentsCount: speechSegmentsCountRef.current,
            micMuted: micMutedRef.current,
            policy: vadPolicy,
          });
          if (decision.action === "ignore") return;
          const signalSilenceMs = interimTurnSilenceMs(
            interimTurnSignalRef.current,
            session?.state,
            vadPolicy.silenceMs,
          );
          const signalDelayMs = Math.max(0, signalSilenceMs - vadPolicy.silenceMs);
          const delayMs = Math.max(decision.action === "delay" ? decision.delayMs : 0, signalDelayMs);
          if (delayMs > 0) {
            console.info("[speaking-examiner-vad] thinking-guard-delay", {
              state: session?.state,
              elapsedMs,
              delayMs,
              silenceMs: vadPolicy.silenceMs,
              interimSignal: interimTurnSignalRef.current,
              speechSegmentsCount: speechSegmentsCountRef.current,
            });
            shortSpeechStopRef.current = setTimeout(() => {
              shortSpeechStopRef.current = null;
              if (!vadSpeechActiveRef.current && !micMutedRef.current) {
                stopRecordingRef.current("VAD_SILENCE");
              }
            }, delayMs);
            return;
          }
          stopRecordingRef.current("VAD_SILENCE");
        },
        onVADMisfire: () => setVadActivity("SILENT"),
      });
      vadRef.current = vad;
      await vad.start();
    } catch (reason) {
      console.warn("Browser VAD is unavailable; manual stop remains enabled", reason);
    }
  }, [session?.state]);

  const startRecording = useCallback(async () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") return;
    setError("");
    try {
      const stream = await ensureMicrophone();
      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      endReasonRef.current = "MANUAL_STOP";
      endReasonLockedRef.current = false;
      speechSegmentsCountRef.current = 0;
      heardSpeechRef.current = false;
      discardRecordingRef.current = false;
      afterDiscardRef.current = null;
      const audioTracks = stream.getAudioTracks();
      const handleTrackEnded = () => {
        if (recorderRef.current !== recorder || recorder.state !== "recording") return;
        discardRecording(() => {
          setError("Microphone đã mất kết nối. Hãy khôi phục thiết bị rồi trả lời lại.");
        });
      };
      audioTracks.forEach((track) => track.addEventListener("ended", handleTrackEnded));
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        audioTracks.forEach((track) => track.removeEventListener("ended", handleTrackEnded));
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const durationMs = Math.max(1, Date.now() - recordingStartedRef.current);
        const endReason = endReasonRef.current;
        const stoppedAtMs = performance.now();
        stopTurnCapture();
        if (discardRecordingRef.current) {
          discardRecordingRef.current = false;
          chunksRef.current = [];
          setRecording(null);
          setRecordingSeconds(0);
          setWaveform(new Array(20).fill(12));
          setCaptureStatus("READY");
          const afterDiscard = afterDiscardRef.current;
          afterDiscardRef.current = null;
          queueMicrotask(() => afterDiscard?.());
          return;
        }
        setRecording({
          blob,
          durationMs,
          clientTurnId: crypto.randomUUID(),
          url: URL.createObjectURL(blob),
          endReason,
          stoppedAtMs,
        });
        setRecordingSeconds(Math.ceil(durationMs / 1_000));
        setCaptureStatus("RECORDED");
      };
      recordingStartedRef.current = Date.now();
      recorder.start(250);
      startInterimRecognition();
      setCaptureStatus("RECORDING");
      setRecordingSeconds(0);
      startWaveform(stream);
      void startVad(stream);
      noSpeechTimerRef.current = setTimeout(() => {
        noSpeechTimerRef.current = null;
        if (heardSpeechRef.current || recorderRef.current?.state !== "recording") return;
        const hasLiveMicrophone = streamRef.current?.getAudioTracks()
          .some((track) => track.readyState === "live" && track.enabled);
        if (micMutedRef.current || !hasLiveMicrophone) {
          discardRecording(() => {
            setError("Microphone đang tắt hoặc mất kết nối. Hãy khôi phục thiết bị rồi thử lại.");
          });
          return;
        }
        requestSupportWhileRecordingRef.current("SILENCE_REMINDER");
      }, 9_000);
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartedRef.current) / 1_000);
        setRecordingSeconds(elapsed);
        if (elapsed >= maxAnswerSeconds && !micMutedRef.current) stopRecordingRef.current("MAX_DURATION");
      }, 250);
    } catch (reason) {
      stopTurnCapture();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setError(reason instanceof DOMException && reason.name === "NotAllowedError"
        ? "Microphone đang bị chặn. Hãy cho phép truy cập rồi thử lại."
        : "Không thể mở microphone. Hãy kiểm tra thiết bị và thử lại.");
    }
  }, [discardRecording, ensureMicrophone, maxAnswerSeconds, startInterimRecognition, startVad,
    startWaveform, stopTurnCapture]);

  const handlePromptEnded = useCallback(() => {
    setPromptPlaying(false);
    if (session?.state === "CLOSING") {
      void completeSession();
      return;
    }
    if (isAutomaticTurn && captureStatus === "READY") void startRecording();
  }, [captureStatus, isAutomaticTurn, session?.state, startRecording]);

  const toggleMicrophone = useCallback(() => {
    setMicMuted((muted) => {
      const next = !muted;
      streamRef.current?.getAudioTracks().forEach((track) => {
        track.enabled = !next;
      });
      return next;
    });
  }, []);

  const toggleSpeakerMute = useCallback(() => {
    setSpeakerMuted((muted) => !muted);
  }, []);

  const toggleCamera = useCallback(async () => {
    if (cameraStreamRef.current || cameraEnabled) {
      stopCamera();
      setCameraError("");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Trình duyệt không hỗ trợ bật camera xem trước.");
      return;
    }
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      if (cameraVideoElRef.current) {
        cameraVideoElRef.current.srcObject = stream;
        void cameraVideoElRef.current.play().catch(() => undefined);
      }
      setCameraEnabled(true);
    } catch (reason) {
      stopCamera();
      setCameraError(reason instanceof DOMException && reason.name === "NotAllowedError"
        ? "Quyền camera bị từ chối — bạn vẫn có thể thi bình thường bằng micro."
        : "Không tìm thấy hoặc không thể mở camera — bạn vẫn có thể thi bình thường.");
    }
  }, [cameraEnabled, stopCamera]);

  const playPrompt = useCallback(async () => {
    if (!promptUrl || !promptAudioRef.current) {
      setPlaybackBlocked(true);
      return;
    }
    try {
      await resumeAudioGraph();
      if (promptPlaying) {
        promptAudioRef.current.pause();
        setPromptPlaying(false);
        return;
      }
      promptAudioRef.current.currentTime = 0;
      promptAudioRef.current.muted = speakerMuted;
      await promptAudioRef.current.play();
      setPromptPlaying(true);
      setPlaybackBlocked(false);
    } catch {
      setPlaybackBlocked(true);
    }
  }, [promptPlaying, promptUrl, resumeAudioGraph, speakerMuted]);

  useEffect(() => {
    if (!entered || !promptUrl || !promptAudioRef.current || !session || !currentTurn) return;
    if (session.state === "PART_2_PREPARATION") return;
    const playKey = `${session.state}:${currentTurn.turnId}:${currentTurn.supportPromptType ?? "QUESTION"}:${session.stateVersion}`;
    if (autoPlayedTurnKeyRef.current === playKey) return;
    autoPlayedTurnKeyRef.current = playKey;
    promptAudioRef.current.currentTime = 0;
    promptAudioRef.current.muted = speakerMuted;
    void promptAudioRef.current.play()
      .then(() => {
        setPromptPlaying(true);
        setPlaybackBlocked(false);
      })
      .catch(() => {
        setPlaybackBlocked(true);
      });
  }, [currentTurn?.supportPromptType, currentTurn?.turnId, entered, promptUrl, session?.state,
    session?.stateVersion, speakerMuted]);

  async function refreshAfterConflict(message = "Phiên đã được cập nhật. Nội dung mới nhất đã được tải lại.") {
    if (!session) return;
    const refreshed = await getSpeakingExaminerSession(session.sessionId);
    setSession(refreshed);
    resetRecording();
    setError(message);
  }

  async function submitAnswer() {
    if (!session || !recording || submitInFlightRef.current
      || captureStatus === "UPLOADING" || captureStatus === "PROCESSING") return;
    if (!currentTurn) {
      setError("Không tìm thấy lượt kiểm tra hiện tại. Hãy tải lại trang để đồng bộ phiên.");
      return;
    }
    submitInFlightRef.current = true;
    setError("");
    try {
      let storageKey = recording.storageKey;
      let uploadMs = 0;
      if (!storageKey) {
        setCaptureStatus("UPLOADING");
        const uploadStarted = performance.now();
        const uploaded = await uploadSpeakingAudio(attemptId, currentTurn.turnId, recording.blob);
        uploadMs = Math.round(performance.now() - uploadStarted);
        storageKey = uploaded.storageKey;
        setRecording((value) => value ? { ...value, storageKey } : value);
      }
      setCaptureStatus("PROCESSING");
      const submitStarted = performance.now();
      const result = await submitSpeakingExaminerTurn(session.sessionId, {
        clientTurnId: recording.clientTurnId,
        examinerTurnId: currentTurn.turnId,
        stateVersion: session.stateVersion,
        storageKey,
        durationMs: recording.durationMs,
        endReason: recording.endReason,
        clientUploadMs: uploadMs,
      });
      const submitMs = Math.round(performance.now() - submitStarted);
      const totalSinceStopMs = Math.round(performance.now() - recording.stoppedAtMs);
      console.info("[speaking-examiner-timing] turn-submitted", {
        turnId: currentTurn.turnId,
        state: session.state,
        nextState: result.state,
        endReason: recording.endReason,
        audioDurationMs: recording.durationMs,
        uploadMs,
        submitMs,
        totalSinceStopMs,
        serverLatency: result.latency ?? null,
      });
      const nextPromptAudio = result.nextTurn?.supportAudioUrl || result.nextTurn?.audioUrl;
      if (nextPromptAudio) {
        void preloadPromptAudio(nextPromptAudio).catch(() => undefined);
      }
      const nextSession: SpeakingExaminerSession = {
        ...session,
        state: result.state,
        stateVersion: result.stateVersion,
        adaptiveFollowUpsUsed: result.adaptiveFollowUpsUsed,
        currentTurn: result.nextTurn,
        completedAt: result.examCompleted ? new Date().toISOString() : session.completedAt,
        part2PrepDeadlineAt: result.part2PrepDeadlineAt ?? null,
        part2PrepRemainingSeconds: result.part2PrepRemainingSeconds ?? null,
      };
      resetRecording();
      setSession(nextSession);
      if (session.state === "MIC_CHECK" && result.state !== "MIC_CHECK") {
        setEntered(true);
      }
    } catch (reason) {
      if ((sessionRef.current?.stateVersion ?? 0) > session.stateVersion) return;
      if (reason instanceof ApiClientError && reason.status === 409) {
        await refreshAfterConflict();
        return;
      }
      setCaptureStatus("RECORDED");
      setError(reason instanceof Error ? reason.message : "Không thể gửi câu trả lời. Bản ghi vẫn được giữ để thử lại.");
    } finally {
      submitInFlightRef.current = false;
    }
  }

  async function completeSession() {
    if (!session || session.state !== "CLOSING" || closeInFlightRef.current) return;
    closeInFlightRef.current = true;
    setError("");
    try {
      const completed = await closeSpeakingExamSession(session.sessionId, session.stateVersion);
      setSession(completed);
    } catch (reason) {
      if (reason instanceof ApiClientError && reason.status === 409) {
        await refreshAfterConflict();
        return;
      }
      setError(reason instanceof Error ? reason.message : "Không thể hoàn tất phiên. Hãy nhấn thử lại.");
    } finally {
      closeInFlightRef.current = false;
    }
  }

  useEffect(() => {
    if ((session?.state !== "MIC_CHECK" && !isAutomaticTurn)
      || captureStatus !== "RECORDED" || !recording
      || autoSubmittedRecordingRef.current === recording.clientTurnId) return;
    autoSubmittedRecordingRef.current = recording.clientTurnId;
    void submitAnswer();
  }, [captureStatus, isAutomaticTurn, recording, session?.state]);

  useEffect(() => {
    if (session?.state !== "EVALUATION_QUEUED" && session?.state !== "ABORTED") return;
    cleanupCapture();
  }, [cleanupCapture, session?.state]);

  async function markReady() {
    if (!session || readyRequestInFlightRef.current) return;
    readyRequestInFlightRef.current = true;
    setReadySubmitting(true);
    setError("");
    try {
      const updated = await markSpeakingExamPartTwoReady(session.sessionId, { stateVersion: session.stateVersion });
      setSession(updated);
    } catch (reason) {
      if (reason instanceof ApiClientError && reason.status === 409) {
        await refreshAfterConflict();
        return;
      }
      setError(reason instanceof Error ? reason.message : "Không thể chuyển sang bài nói Part 2.");
    } finally {
      readyRequestInFlightRef.current = false;
      setReadySubmitting(false);
    }
  }

  useEffect(() => {
    if (session?.state !== "PART_2_PREPARATION"
      || prepRemaining !== 0
      || prepRecovery
      || autoReadyVersionRef.current === session.stateVersion) return;
    autoReadyVersionRef.current = session.stateVersion;
    void markReady();
  }, [prepRecovery, prepRemaining, session?.state, session?.stateVersion]);

  async function abortSession() {
    if (!session) return;
    setError("");
    try {
      const aborted = await abortSpeakingExamSession(session.sessionId, { stateVersion: session.stateVersion });
      cleanupCapture();
      setShowAbort(false);
      setSession(aborted);
    } catch (reason) {
      if (reason instanceof ApiClientError && reason.status === 409) {
        setShowAbort(false);
        await refreshAfterConflict();
        return;
      }
      setError(reason instanceof Error ? reason.message : "Không thể kết thúc phiên lúc này.");
    }
  }

  const cueCard = useMemo(() => {
    if (!currentTurn || (currentTurn.kind !== "CUE_CARD" && session?.state !== "PART_2_PREPARATION")) return null;
    const [title, details = ""] = currentTurn.promptText.split(/\s+You should say:\s+/i);
    return { title, bullets: details.replace(/\.$/, "").split(";").map((item) => item.trim()).filter(Boolean) };
  }, [currentTurn, session?.state]);

  if (loading) {
    return <main className={styles.statePage}><CircleNotch size={30} className={styles.spin} /><p>Đang mở phòng luyện nói…</p></main>;
  }

  if (!session) {
    const variantConflict = error.includes("không thể đổi chế độ");
    return <main className={styles.statePage}>
      <WarningCircle size={38} weight="duotone" />
      <h1>Không thể mở AI Examiner</h1>
      <p>{error || "Phiên luyện nói chưa sẵn sàng."}</p>
      {variantConflict
        ? <button type="button" onClick={() => void startNewVariantAttempt()}>Bắt đầu bài {variantLabel(requestedVariant)} mới</button>
        : <button type="button" onClick={() => void loadSession()}>Thử lại</button>}
      <Link href="/student/practice?skill=SPEAKING">Về trang Speaking</Link>
    </main>;
  }

  if (session.state === "EVALUATION_QUEUED" || session.state === "ABORTED") {
    const completed = session.state === "EVALUATION_QUEUED";
    return <main className={styles.completionPage}>
      <SpeakingExaminerAvatar
        modelId={selectedModelId}
        pose={completed ? "feedback" : "brand"}
        completed={completed}
        examState={session.state}
        force3DEnabled={false}
        className={styles.completionMascot}
      />
      <p className={styles.eyebrow}>{completed ? "Phiên đánh giá đã lưu" : "Phiên thi đã kết thúc"}</p>
      <h1>{completed ? "Bài thi IELTS Speaking đã được ghi nhận" : "Bạn đã dừng phiên đánh giá Speaking"}</h1>
      <p>{completed
        ? "Các bản ghi âm đã được chuyển tới hệ thống phân tích theo bốn tiêu chí IELTS Band Descriptors."
        : "Bạn có thể bắt đầu lượt thi mới hoặc quay lại thư viện Speaking để lựa chọn bài thi khác."}</p>
      {error ? <div className={styles.errorBanner} role="alert"><WarningCircle size={18} weight="fill" /><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Đóng"><X size={15} /></button></div> : null}
      {completed ? <div className={styles.resultNotice}>
        <strong>{session.overallBandAvailable ? "Đang ước lượng Overall Band" : `Đang chấm điểm ${variantLabel(session.variant)}`}</strong>
        <span>{session.overallBandAvailable
          ? "Band điểm AI mang tính tham chiếu học thuật dựa trên bốn tiêu chuẩn khảo thí."
          : "Kết quả chi tiết gồm bốn tiêu chí đánh giá; bài thi từng phần lẻ không tính Overall Band."}</span>
      </div> : null}
      {completed ? <button type="button" onClick={() => router.push(`/student/speaking/attempts/${attemptId}/result`)}>Xem báo cáo kết quả <ArrowRight size={17} /></button>
        : <div className={styles.recoveryActionsRow}>
          <button type="button" className={styles.primaryButton} onClick={() => void startNewVariantAttempt()}>
            Bắt đầu lượt thi mới <ArrowRight size={17} />
          </button>
          <button type="button" className={styles.secondaryButton} onClick={() => router.push("/student/practice?skill=SPEAKING&experience=AI_EXAMINER")}>
            Về danh mục Speaking
          </button>
        </div>}
    </main>;
  }

  if (!entered) {
    const copy = briefingCopy(session.variant, session.state);
    return <main className={styles.welcomePage}>
      <div className={styles.welcomeTopBar}>
        <Link href="/student/practice?skill=SPEAKING" className={styles.backLink}>
          <ArrowLeft size={15} /> Speaking
        </Link>
        <span className={styles.formatPill}>{variantLabel(session.variant)}</span>
      </div>

      <div className={styles.welcomeGrid}>
        <section className={styles.welcomePanel}>
          <p className={styles.eyebrow}>AI Speaking Examiner</p>
          <h1>{copy.title}</h1>
          <p className={styles.welcomeLead}>{copy.lead}</p>

          <div className={styles.partPreview}>
            {partsIncluded.map((part) => (
              <div key={part}>
                <span>{String(part).padStart(2, "0")}</span>
                <strong>Part {part}</strong>
                <small>{partShortLabel(part)}</small>
              </div>
            ))}
          </div>

          <div className={styles.equipmentCard} aria-label="Kiểm tra thiết bị trước khi vào phòng">
            <div className={styles.equipmentHeader}>
              <strong>Kiểm tra thiết bị</strong>
              <span>Camera tùy chọn, chỉ xem trước tại máy</span>
            </div>
            <div className={styles.equipmentGrid}>
              <div className={styles.equipmentItem}>
                <SpeakerHigh size={16} weight="fill" />
                <div>
                  <strong>Loa / Âm thanh</strong>
                  <small>{promptPlaying ? "Đang phát âm thanh mẫu" : promptUrl ? "Âm thanh sẵn sàng" : "Đang tải âm thanh"}</small>
                </div>
              </div>
              <div className={styles.equipmentItem}>
                <Microphone size={16} weight="fill" />
                <div>
                  <strong>Microphone</strong>
                  <small>{session.state === "MIC_CHECK"
                    ? captureStatus === "RECORDING" ? "Đang thu âm kiểm tra" : captureStatus === "RECORDED" ? "Đã ghi âm mẫu" : "Chờ kiểm tra"
                    : "Sẵn sàng ghi âm"}</small>
                </div>
              </div>
              <div className={styles.equipmentItem}>
                {cameraEnabled ? <VideoCamera size={16} weight="fill" /> : <VideoCameraSlash size={16} />}
                <div>
                  <strong>Camera (tùy chọn)</strong>
                  <small>{cameraEnabled ? "Đang bật tại máy" : "Mặc định tắt"}</small>
                </div>
                <button type="button" className={styles.equipmentToggle} onClick={() => void toggleCamera()} aria-pressed={cameraEnabled}>
                  {cameraEnabled ? "Tắt camera" : "Bật camera"}
                </button>
              </div>
              <div className={styles.equipmentItem}>
                <Check size={16} weight="bold" />
                <div>
                  <strong>Phiên thi</strong>
                  <small>Đã kết nối</small>
                </div>
              </div>
            </div>
            {cameraEnabled ? (
              <div className={styles.equipPreviewWrap}>
                <video ref={attachCameraVideo} autoPlay muted playsInline className={styles.equipPreviewVideo} />
                <span>Xem trước camera tại máy (không ghi hay tải lên)</span>
              </div>
            ) : null}
            {cameraError ? <p className={styles.cameraWarning} role="status">{cameraError}</p> : null}
          </div>

          {error ? <div className={styles.errorBanner} role="alert">
            <WarningCircle size={17} weight="fill" />
            <span>{error}</span>
          </div> : null}

          <div className={styles.welcomeActions}>
            {session.state === "MIC_CHECK" ? <>
              <button type="button" onClick={() => void playPrompt()}
                disabled={!promptUrl || captureStatus === "RECORDING" || captureStatus === "UPLOADING" || captureStatus === "PROCESSING"}>
                <SpeakerHigh size={17} weight="fill" /> {promptPlaying ? "Đang phát loa" : "Kiểm tra loa"}
              </button>
              {captureStatus === "READY" ? <button type="button" onClick={() => {
                void resumeAudioGraph();
                void startRecording();
              }} disabled={promptPlaying}>
                <Microphone size={17} weight="fill" /> Kiểm tra microphone
              </button> : null}
              {captureStatus === "RECORDING" ? <button type="button" onClick={() => {
                void resumeAudioGraph();
                stopRecording("MANUAL_STOP");
              }}>
                <Stop size={17} weight="fill" /> Dừng kiểm tra
              </button> : null}
              {captureStatus === "RECORDED" && recording ? <button type="button" onClick={() => {
                void resumeAudioGraph();
                void submitAnswer();
              }}>
                <Check size={17} weight="bold" /> Hoàn tất kiểm tra
              </button> : null}
              {captureStatus === "UPLOADING" || captureStatus === "PROCESSING" ? <button type="button" disabled>
                <CircleNotch size={17} className={styles.spin} /> Đang xác nhận thiết bị
              </button> : null}
            </> : <button
              type="button"
              onClick={() => {
                void resumeAudioGraph();
                setEntered(true);
              }}
            >
              {session.stateVersion <= 2 ? "Vào phòng" : "Tiếp tục phiên"}
              <ArrowRight size={16} />
            </button>}
            <span>
              <Headphones size={16} />
              {session.state === "MIC_CHECK" && captureStatus === "RECORDING"
                ? "Hãy nói một câu ngắn rồi dừng kiểm tra"
                : "Nên dùng tai nghe & chọn nơi yên tĩnh"}
            </span>
          </div>
          <audio ref={promptAudioRef} src={promptUrl || undefined} onEnded={handlePromptEnded} onPause={() => setPromptPlaying(false)} />
        </section>

        <aside
          className={styles.examinerShowcase}
          style={{ "--model-accent": selectedModel.accentColor } as CSSProperties}
          aria-label={`Giám khảo ${selectedModel.name}`}
        >
          <div className={styles.examinerHalo} aria-hidden="true">
            <span className={styles.examinerRing} />
            <span className={styles.examinerRingDelayed} />
          </div>
          <span className={`${styles.sparkleAccent} ${styles.sparkleTop}`} aria-hidden="true">
            <Sparkle size={16} weight="fill" />
          </span>
          <span className={`${styles.sparkleAccent} ${styles.sparkleBottom}`} aria-hidden="true">
            <Sparkle size={13} weight="fill" />
          </span>

          <div className={styles.welcomeMascotWrap}>
            <SpeakingExaminerAvatar
              key={selectedModelId}
              modelId={selectedModelId}
              pose="examiner"
              state="idle"
              poseOverride2D="welcome"
              showQuill
              className={styles.welcomeMascot}
            />
          </div>

          <div className={styles.examinerPill}>
            <span className={styles.liveDot} />
            <strong>{selectedModel.name}</strong>
            <span>{selectedModel.epithet}</span>
          </div>

          <div className={styles.quickRosterBar} role="group" aria-label="Chọn nhanh mô hình giám khảo">
            <div className={styles.quickRosterThumbList}>
              {EXAMINER_MODELS.map((model) => {
                const active = model.id === selectedModelId;
                return (
                  <button
                    key={model.id}
                    type="button"
                    className={`${styles.quickRosterChip} ${active ? styles.quickRosterChipActive : ""}`}
                    onClick={() => handleSelectExaminerModel(model.id)}
                    title={`${model.name} — ${model.epithet}`}
                    aria-pressed={active}
                  >
                    <img src={model.avatarUrl} alt={model.name} />
                    <span>{model.rendererType === "2d" ? (model.pack === "primary" ? "2D Mới" : "2D Cổ điển") : "3D"}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className={styles.openArenaButton}
              onClick={() => setModelModalOpen(true)}
            >
              <Sparkle size={14} weight="fill" /> Chọn giám khảo
            </button>
          </div>
        </aside>
      </div>

      <p className={styles.quietNote}>
        Không ngắt lời giữa bài · Kết quả AI chỉ mang tính tham khảo.
      </p>

      <ExaminerModelSelectModal
        open={modelModalOpen}
        selectedModelId={selectedModelId}
        onSelectModel={handleSelectExaminerModel}
        onClose={() => setModelModalOpen(false)}
      />
    </main>;
  }

  return <div className={styles.examShell}>
    <header className={styles.header}>
      <div className={styles.brandBlock}>
        <img
          src={selectedModel.avatarUrl}
          alt={selectedModel.name}
          className={styles.brandAvatar}
        />
        <div><strong>The IELTS Spells</strong><small>AI Speaking Examiner · Spellie</small></div>
      </div>
      <ol className={styles.stepper} aria-label="Tiến trình bài Speaking">
        {steps.map((step, index) => <li key={step} className={index === currentStep ? styles.activeStep : index < currentStep ? styles.doneStep : ""}>
          <span>{index < currentStep ? <Check size={13} weight="bold" /> : index + 1}</span><em>{step}</em>
        </li>)}
      </ol>
      <button type="button" className={styles.abortButton} onClick={() => setShowAbort(true)}>Thoát phòng</button>
    </header>

    <AttemptAnnotationsProvider attemptId={attemptId}>
    <main className={styles.workspace}>
      <details><summary>Nguồn AI và hạn mức</summary><AiAssessmentAccessNotice attemptId={attemptId} skill="speaking" examiner /></details>
      <audio ref={promptAudioRef} src={promptUrl || undefined} onEnded={handlePromptEnded} onPause={() => setPromptPlaying(false)} className={styles.hiddenAudio} />

      {error ? <div className={styles.errorBanner} role="alert"><WarningCircle size={18} weight="fill" /><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Đóng"><X size={15} /></button></div> : null}

      {cueCard || currentTurn ? (
        <section className={styles.callRoom}>
          {cueCard ? (
            <div className={styles.part2Grid}>
              <div className={styles.part2MainColumn}>
                <VocabularySelection sectionKey={`surface:speaking:${currentTurn?.turnId ?? "cue"}:prompt`} sourceLabel="Speaking" examMode={session.variant === "FULL_MOCK" || searchParams.get("mode") === "exam"}><CueCard title={cueCard.title} bullets={cueCard.bullets} /></VocabularySelection>

                <div className={styles.part2StatusBar} data-recording={captureStatus === "RECORDING"}>
                  {session.state === "PART_2_PREPARATION" ? (
                    <>
                      <div className={styles.part2TimerInfo}>
                        {prepRecovery ? (
                          <div className={styles.part2RecoveryCopy}>
                            <strong>Không thể khôi phục đồng hồ chuẩn bị.</strong>
                            <span>Cue card vẫn được giữ nguyên. Bắt đầu khi bạn đã sẵn sàng.</span>
                          </div>
                        ) : (
                          <>
                            <span className={styles.part2TimerLabel}>Chuẩn bị Part 2</span>
                            <strong className={styles.part2TimerValue}>
                              {formatSeconds(prepRemaining ?? preparationSeconds)}
                            </strong>
                            <small>Microphone chưa ghi âm trong bước này</small>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        className={styles.primaryButton}
                        onClick={() => {
                          void resumeAudioGraph();
                          void markReady();
                        }}
                        disabled={readySubmitting}
                      >
                        {readySubmitting ? <CircleNotch size={17} className={styles.spin} /> : <ArrowRight size={17} />}
                        {readySubmitting ? "Đang bắt đầu" : prepRemaining === 0 ? "Bắt đầu trả lời" : "Tôi đã sẵn sàng"}
                      </button>
                    </>
                  ) : (
                    <>
                      <div className={styles.part2LongTurnStatus}>
                        <div className={styles.part2TimerInfo}>
                          <span className={styles.part2TimerLabel}>
                            {captureStatus === "RECORDING"
                              ? "Đang ghi âm bài nói Part 2"
                              : captureStatus === "UPLOADING" || captureStatus === "PROCESSING"
                                ? "Spellie đang suy nghĩ"
                                : promptPlaying
                                  ? "Spellie đang mời bắt đầu"
                                  : "Sẵn sàng bài nói độc thoại"}
                          </span>
                          <strong className={styles.part2TimerValue}>
                            {formatSeconds(recordingSeconds)} <small>/ {formatSeconds(maxAnswerSeconds)}</small>
                          </strong>
                        </div>
                        {captureStatus === "RECORDING" ? (
                          <div className={styles.liveListeningRow}>
                            <div className={styles.compactWaveform} aria-label="Mức âm thanh microphone">
                              {waveform.slice(0, 14).map((height, index) => (
                                <i key={index} style={{ height: `${Math.max(6, Math.round(height * 0.68))}px` }} />
                              ))}
                            </div>
                            <span className={styles.part2Hint}>
                              {micMuted
                                ? "Micro đang tắt — hãy bật lại mic để nói"
                                : "Ngừng suy nghĩ ngắn sẽ không tự ngắt bài"}
                            </span>
                          </div>
                        ) : captureStatus === "UPLOADING" || captureStatus === "PROCESSING" ? (
                          <div className={styles.conversationBridge} aria-hidden="true">
                            <i />
                            <i />
                            <i />
                          </div>
                        ) : captureStatus === "RECORDED" && recording ? (
                          <div className={styles.recoveryActionsRow}>
                            <audio ref={answerAudioRef} src={recording.url} onEnded={() => undefined} />
                            <button type="button" className={styles.secondaryButton} onClick={() => void answerAudioRef.current?.play()}>
                              <Play size={16} weight="fill" /> Nghe lại
                            </button>
                            <button type="button" className={styles.textButton} onClick={resetRecording}>Ghi lại</button>
                            <button type="button" className={styles.primaryButton} onClick={() => void submitAnswer()}>
                              {presentationPhase === "RECOVERABLE_ERROR" ? "Thử lưu lại" : "Gửi câu trả lời"} <ArrowRight size={16} />
                            </button>
                          </div>
                        ) : !promptPlaying && (Boolean(error) || playbackBlocked) ? (
                          <div className={styles.recoveryActionsRow}>
                            {promptUrl ? (
                              <button type="button" className={styles.secondaryButton} onClick={() => void playPrompt()}>
                                <SpeakerHigh size={16} weight="fill" /> {playbackBlocked ? "Tiếp tục cuộc gọi" : "Nghe lời mời"}
                              </button>
                            ) : null}
                            <button type="button" className={styles.primaryButton} onClick={() => void startRecording()}>
                              <Microphone size={17} weight="fill" /> Bắt đầu trả lời
                            </button>
                          </div>
                        ) : (
                          <span className={styles.part2Hint}>
                            {promptPlaying
                              ? "Spellie đang mời bắt đầu, micro sẽ tự mở ngay sau đó."
                              : "Cue card luôn hiển thị trong suốt bài nói."}
                          </span>
                        )}
                      </div>
                      {captureStatus === "RECORDING" ? (
                        <button type="button" className={styles.stopButton} onClick={() => stopRecording("MANUAL_STOP")}>
                          <Stop size={17} weight="fill" /> Dừng trả lời
                        </button>
                      ) : null}
                    </>
                  )}
                </div>
              </div>

              <aside
                className={styles.part2ExaminerCorner}
                data-phase={presentationPhase}
                data-lipsync-mode={lipSyncMode}
                data-examiner-state={examinerState}
                aria-label="Giám khảo AI Spellie"
              >
                <div className={styles.viewportHud}>
                  <div className={styles.hudLeft}>
                    <span className={styles.partBadge}>{stateLabel(session.state)}</span>
                    <span className={styles.statusBadge} data-phase={presentationPhase} aria-live="polite">
                      <span className={styles.statusDot} />
                      {presentationLabel}
                    </span>
                  </div>
                </div>

                <div className={styles.part2ExaminerStage}>
                  <div className={styles.callHalo} data-phase={presentationPhase}>
                    <SpeakingExaminerAvatar
                      modelId={selectedModelId}
                      pose="examiner"
                      state={examinerState}
                      examState={session.state}
                      presentationPhase={presentationPhase}
                      mouthLevelRef={mouthLevelRef}
                      showQuill
                      className={styles.part2ExaminerModel}
                    />
                  </div>
                  <div className={styles.examinerNameTag}>
                    <strong>Spellie</strong>
                    {session.state === "PART_2_PREPARATION" ? <span>Đợi chuẩn bị</span> : null}
                  </div>
                </div>

                {showCaptions && session.state === "PART_2_LONG_TURN" ? (
                  <div className={styles.part2CaptionPill} role="region" aria-label="Phụ đề lời mời Part 2">
                    <p>Your one minute of preparation time is up. Please start speaking now.</p>
                  </div>
                ) : null}

                {playbackBlocked && session.state === "PART_2_LONG_TURN" ? (
                  <div className={styles.autoplayOverlay}>
                    <p>Trình duyệt đang tạm dừng âm thanh.</p>
                    <button type="button" className={styles.primaryButton} onClick={() => void playPrompt()}>
                      <Play size={16} weight="fill" /> Tiếp tục cuộc gọi
                    </button>
                  </div>
                ) : null}

                <div className={`${styles.studentPip} ${styles.part2StudentPip} ${cameraEnabled ? styles.studentPipActive : ""}`}>
                  {cameraEnabled ? (
                    <>
                      <video ref={attachCameraVideo} autoPlay muted playsInline className={styles.pipVideo} />
                      <span className={styles.pipTag}>
                        {micMuted ? <MicrophoneSlash size={12} /> : <span className={styles.pipMicDot} />}
                        Bạn
                      </span>
                    </>
                  ) : (
                    <div className={styles.pipOffChip}>
                      {micMuted ? <MicrophoneSlash size={13} /> : <span className={styles.pipMicDot} />}
                      <span>Bạn · Cam tắt</span>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          ) : currentTurn ? (
            <>
              <div
                className={styles.examinerViewport}
                data-phase={presentationPhase}
                data-lipsync-mode={lipSyncMode}
                data-examiner-state={examinerState}
              >
                <div className={styles.viewportHud}>
                  <div className={styles.hudLeft}>
                    <span className={styles.partBadge}>{stateLabel(session.state)}</span>
                    <span className={styles.statusBadge} data-phase={presentationPhase} aria-live="polite">
                      <span className={styles.statusDot} />
                      {presentationLabel}
                    </span>
                  </div>
                  <div className={styles.hudRight}>
                    <span className={styles.timerBadge}>
                      {captureStatus === "RECORDING" || captureStatus === "RECORDED"
                        ? `${formatSeconds(recordingSeconds)} / ${formatSeconds(maxAnswerSeconds)}`
                        : speakerMuted
                          ? "Loa đang tắt"
                          : promptPlaying
                            ? "Đang phát câu hỏi"
                            : "Đã kết nối"}
                    </span>
                  </div>
                </div>

                <div className={styles.viewportCenter}>
                  <div className={styles.callHalo} data-phase={presentationPhase}>
                    <SpeakingExaminerAvatar
                      modelId={selectedModelId}
                      pose="examiner"
                      state={examinerState}
                      examState={session.state}
                      presentationPhase={presentationPhase}
                      mouthLevelRef={mouthLevelRef}
                      showQuill
                      className={styles.callExaminerModel}
                    />
                  </div>
                  <div className={styles.examinerNameTag}>
                    <strong>Spellie</strong>
                  </div>
                </div>

                {showCaptions ? (
                  <div className={styles.captionsBar} role="region" aria-label="Phụ đề câu hỏi của Spellie">
                    <VocabularySelection sectionKey={`surface:speaking:${currentTurn.turnId}:prompt`} sourceLabel="Speaking" examMode={session.variant === "FULL_MOCK" || searchParams.get("mode") === "exam"}><p>{activePromptText}</p></VocabularySelection>
                  </div>
                ) : null}

                {playbackBlocked ? (
                  <div className={styles.autoplayOverlay}>
                    <p>Trình duyệt đang tạm dừng âm thanh. Nhấn để nghe Spellie tiếp tục.</p>
                    <button type="button" className={styles.primaryButton} onClick={() => void playPrompt()}>
                      <Play size={16} weight="fill" /> Tiếp tục cuộc gọi
                    </button>
                  </div>
                ) : null}

                <div className={`${styles.studentPip} ${cameraEnabled ? styles.studentPipActive : ""}`}>
                  {cameraEnabled ? (
                    <>
                      <video ref={attachCameraVideo} autoPlay muted playsInline className={styles.pipVideo} />
                      <span className={styles.pipTag}>
                        {micMuted ? <MicrophoneSlash size={12} /> : <span className={styles.pipMicDot} />}
                        Bạn
                      </span>
                    </>
                  ) : (
                    <div className={styles.pipOffChip}>
                      {micMuted ? <MicrophoneSlash size={13} /> : <span className={styles.pipMicDot} />}
                      <span>Bạn · Cam tắt</span>
                    </div>
                  )}
                </div>
              </div>

              <div className={styles.callActivityStrip}>
                {captureStatus === "RECORDING" ? (
                  <div className={styles.liveListeningRow}>
                    <div className={styles.compactWaveform} aria-label="Mức âm thanh microphone">
                      {waveform.slice(0, 14).map((height, index) => (
                        <i key={index} style={{ height: `${Math.max(6, Math.round(height * 0.68))}px` }} />
                      ))}
                    </div>
                    <span className={styles.liveActivityText}>
                      {micMuted
                        ? "Micro đang tắt — hãy bật lại mic để trả lời"
                        : isAutomaticTurn
                          ? vadActivity === "SPEAKING" ? "Đang nghe bạn nói" : "Tự chuyển lượt sau khoảng im lặng"
                          : "Hãy trả lời bằng tiếng Anh"}
                    </span>
                  </div>
                ) : captureStatus === "UPLOADING" || captureStatus === "PROCESSING" ? (
                  <div className={styles.conversationBridge} aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </div>
                ) : captureStatus === "RECORDED" && recording ? (
                  <div className={styles.recoveryActionsRow}>
                    <audio ref={answerAudioRef} src={recording.url} onEnded={() => undefined} />
                    <button type="button" className={styles.secondaryButton} onClick={() => void answerAudioRef.current?.play()}>
                      <Play size={16} weight="fill" /> Nghe lại
                    </button>
                    <button type="button" className={styles.textButton} onClick={resetRecording}>Ghi lại</button>
                    <button type="button" className={styles.primaryButton} onClick={() => void submitAnswer()}>
                      {presentationPhase === "RECOVERABLE_ERROR" ? "Thử lưu lại" : "Gửi câu trả lời"} <ArrowRight size={16} />
                    </button>
                  </div>
                ) : session.state === "CLOSING" && error ? (
                  <div className={styles.recoveryActionsRow}>
                    <button type="button" className={styles.primaryButton} onClick={() => void completeSession()}>
                      Thử hoàn tất lại <ArrowRight size={16} />
                    </button>
                  </div>
                ) : captureStatus === "READY" && !promptPlaying && (!isAutomaticTurn || Boolean(error) || playbackBlocked) ? (
                  <div className={styles.recoveryActionsRow}>
                    {promptUrl ? (
                      <button type="button" className={styles.secondaryButton} onClick={() => void playPrompt()}>
                        <SpeakerHigh size={16} weight="fill" /> Nghe lại câu hỏi
                      </button>
                    ) : null}
                    {session.state !== "CLOSING" ? (
                      <button type="button" className={styles.primaryButton} onClick={() => void startRecording()}>
                        <Microphone size={17} weight="fill" /> Bắt đầu trả lời
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <p className={styles.callIdleHint}>
                    {session.state === "CLOSING"
                      ? "Spellie đang đọc lời chào kết thúc bài thi…"
                      : promptPlaying
                        ? "Nghe xong câu hỏi, micro sẽ tự động mở."
                        : "Đang chuẩn bị lượt tiếp theo…"}
                  </p>
                )}
              </div>
            </>
          ) : null}

          <div className={styles.callControlDock} role="toolbar" aria-label="Điều khiển phòng thi Speaking">
            <button
              type="button"
              className={`${styles.dockButton} ${micMuted ? styles.dockButtonMuted : ""}`}
              onClick={toggleMicrophone}
              aria-pressed={micMuted}
              disabled={session.state === "PART_2_PREPARATION"}
            >
              {micMuted ? <MicrophoneSlash size={18} /> : <Microphone size={18} weight="fill" />}
              <span>{micMuted ? "Bật mic" : "Tắt mic"}</span>
            </button>

            <button
              type="button"
              className={`${styles.dockButton} ${speakerMuted ? styles.dockButtonMuted : ""}`}
              onClick={toggleSpeakerMute}
              aria-pressed={speakerMuted}
            >
              {speakerMuted ? <SpeakerSlash size={18} /> : <SpeakerHigh size={18} weight="fill" />}
              <span>{speakerMuted ? "Bật loa" : "Tắt loa"}</span>
            </button>

            <button
              type="button"
              className={`${styles.dockButton} ${cameraEnabled ? styles.dockButtonActive : ""}`}
              onClick={() => void toggleCamera()}
              aria-pressed={cameraEnabled}
            >
              {cameraEnabled ? <VideoCamera size={18} weight="fill" /> : <VideoCameraSlash size={18} />}
              <span>{cameraEnabled ? "Tắt cam" : "Camera"}</span>
            </button>

            <button
              type="button"
              className={`${styles.dockButton} ${showCaptions ? styles.dockButtonActive : ""}`}
              onClick={() => setShowCaptions((value) => !value)}
              aria-pressed={showCaptions}
            >
              <ClosedCaptioning size={18} weight={showCaptions ? "fill" : "regular"} />
              <span>{showCaptions ? "Ẩn phụ đề" : "Phụ đề"}</span>
            </button>

            <button
              type="button"
              className={`${styles.dockButton} ${styles.dockStopButton}`}
              onClick={() => stopRecording("MANUAL_STOP")}
              disabled={captureStatus !== "RECORDING"}
              title="Dừng trả lời thủ công nếu muốn kết thúc lượt ngay"
            >
              <Stop size={17} weight="fill" />
              <span>Dừng trả lời</span>
            </button>

            <button
              type="button"
              className={`${styles.dockButton} ${styles.dockExitButton}`}
              onClick={() => setShowAbort(true)}
            >
              <X size={18} />
              <span>Thoát phòng</span>
            </button>
          </div>

          {cameraError ? (
            <p className={styles.cameraWarningCenter} role="status">{cameraError}</p>
          ) : null}
        </section>
      ) : null}
    </main>
    </AttemptAnnotationsProvider>

    {showAbort ? <div className={styles.dialogBackdrop} role="presentation" onMouseDown={() => setShowAbort(false)}>
      <section role="dialog" aria-modal="true" aria-labelledby="abort-title" className={styles.dialog} onMouseDown={(event) => event.stopPropagation()}>
        <button type="button" className={styles.dialogClose} onClick={() => setShowAbort(false)} aria-label="Đóng"><X size={18} /></button>
        <span className={styles.dialogIcon}><WarningCircle size={27} /></span>
        <h2 id="abort-title">Kết thúc phiên luyện nói?</h2>
        <p>Phiên này sẽ kết thúc và bạn không thể tiếp tục trả lời.</p>
        <div><button type="button" className={styles.secondaryButton} onClick={() => setShowAbort(false)} autoFocus>Tiếp tục làm bài</button>
          <button type="button" className={styles.dangerButton} onClick={() => void abortSession()}>Kết thúc phiên</button></div>
      </section>
    </div> : null}
  </div>;
}

function CueCard({ title, bullets }: { title: string; bullets: string[] }) {
  return <article className={styles.cueCard}>
    <p>Cue card</p>
    <h2>{title}</h2>
    {bullets.length ? <><span>You should say:</span><ul>{bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul></> : null}
  </article>;
}
