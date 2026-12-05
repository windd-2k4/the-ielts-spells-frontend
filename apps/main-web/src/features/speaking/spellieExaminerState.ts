import type { SpeakingExamState } from "@ielts/contracts";

export type SpellieExaminerState = "idle" | "talking" | "listening" | "thinking";
export type SpellieAnimationClipName = "Idle" | "Talking";
export type SpeakingCaptureStatus = "READY" | "RECORDING" | "RECORDED" | "UPLOADING" | "PROCESSING";
export type CallPresentationPhase =
  | "ASKING"
  | "LISTENING"
  | "PREPARING"
  | "PROCESSING"
  | "CONCLUDING"
  | "RECOVERABLE_ERROR"
  | "FINISHED";

export interface DeriveSpellieStateInput {
  examState?: SpeakingExamState | null;
  captureStatus: SpeakingCaptureStatus;
  promptPlaying: boolean;
  playbackBlocked?: boolean;
  hasError?: boolean;
}

export interface DeriveCallPresentationInput {
  examState?: SpeakingExamState | null;
  captureStatus: SpeakingCaptureStatus;
  promptPlaying: boolean;
  playbackBlocked: boolean;
  hasError: boolean;
}

/** Map live IELTS Speaking session and audio flags into Spellie 3D/2D examiner state. */
export function deriveSpellieExaminerState({
  examState,
  captureStatus,
  promptPlaying,
  playbackBlocked = false,
  hasError = false,
}: DeriveSpellieStateInput): SpellieExaminerState {
  if (examState === "EVALUATION_QUEUED" || examState === "ABORTED") return "idle";
  if (playbackBlocked) return "idle";
  if (captureStatus === "UPLOADING" || captureStatus === "PROCESSING") return "thinking";
  if (hasError && captureStatus !== "RECORDING") return "idle";
  if (captureStatus === "RECORDING") return "listening";
  if (examState === "PART_2_PREPARATION") return "idle";
  if (promptPlaying) return "talking";
  return "idle";
}

/**
 * Derive the call room presentation phase directly from backend session state and audio/capture flags
 * so the UI never drifts into an independent state machine.
 */
export function deriveCallPresentationPhase({
  examState,
  captureStatus,
  promptPlaying,
  playbackBlocked,
  hasError,
}: DeriveCallPresentationInput): CallPresentationPhase {
  if (examState === "EVALUATION_QUEUED" || examState === "ABORTED") return "FINISHED";
  if (playbackBlocked) return "RECOVERABLE_ERROR";
  if (captureStatus === "UPLOADING" || captureStatus === "PROCESSING") return "PROCESSING";
  if (hasError && captureStatus !== "RECORDING") return "RECOVERABLE_ERROR";
  if (captureStatus === "RECORDING") return "LISTENING";
  if (examState === "PART_2_PREPARATION") return "PREPARING";
  if (examState === "CLOSING") return "CONCLUDING";
  if (promptPlaying) return "ASKING";
  return "ASKING";
}

export function callPresentationLabel(
  phase: CallPresentationPhase,
  options: { promptPlaying?: boolean; captureStatus?: SpeakingCaptureStatus } = {},
): string {
  switch (phase) {
    case "ASKING":
      if (options.captureStatus === "RECORDED") return "Đã ghi âm câu trả lời";
      return options.promptPlaying ? "Spellie đang hỏi" : "Spellie sẵn sàng";
    case "LISTENING":
      return "Đang nghe bạn";
    case "PREPARING":
      return "Đang chuẩn bị Part 2";
    case "PROCESSING":
      return "Spellie đang suy nghĩ";
    case "CONCLUDING":
      return "Spellie đang kết thúc";
    case "RECOVERABLE_ERROR":
      return "Cần thao tác tiếp tục";
    case "FINISHED":
      return "Đã kết thúc";
  }
}

/** Map examiner behavioral state to one of the two validated glTF animation clips. */
export function mapStateToAnimationClip(state: SpellieExaminerState): SpellieAnimationClipName {
  return state === "talking" ? "Talking" : "Idle";
}

export interface SpellieMotionProfile {
  clip: SpellieAnimationClipName;
  timeScale: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  bobAmplitude: number;
  bobFrequency: number;
  nodAmplitude: number;
  nodFrequency: number;
}

/**
 * Return subtle procedural posture and rhythm offsets layered smoothly over Idle/Talking clips
 * so listening, thinking, asking, and idle read distinctly on the 3D examiner without fighting clip tracks.
 */
export function getSpellieMotionProfile(state: SpellieExaminerState): SpellieMotionProfile {
  switch (state) {
    case "talking":
      return {
        clip: "Talking",
        timeScale: 1.0,
        rotX: 0.015,
        rotY: 0.0,
        rotZ: 0.0,
        bobAmplitude: 0.014,
        bobFrequency: 2.6,
        nodAmplitude: 0.022,
        nodFrequency: 3.1,
      };
    case "listening":
      return {
        clip: "Idle",
        timeScale: 0.95,
        rotX: 0.048,
        rotY: -0.045,
        rotZ: 0.018,
        bobAmplitude: 0.009,
        bobFrequency: 1.7,
        nodAmplitude: 0.026,
        nodFrequency: 2.0,
      };
    case "thinking":
      return {
        clip: "Idle",
        timeScale: 0.82,
        rotX: -0.036,
        rotY: 0.065,
        rotZ: 0.052,
        bobAmplitude: 0.016,
        bobFrequency: 1.25,
        nodAmplitude: 0.008,
        nodFrequency: 1.1,
      };
    case "idle":
    default:
      return {
        clip: "Idle",
        timeScale: 1.0,
        rotX: 0.0,
        rotY: 0.0,
        rotZ: 0.0,
        bobAmplitude: 0.008,
        bobFrequency: 1.4,
        nodAmplitude: 0.006,
        nodFrequency: 1.2,
      };
  }
}

/** Frame-rate independent exponential damper for procedural posture transitions. */
export function stepMotionValue(current: number, target: number, dtSec: number, rate = 5.5): number {
  const safeDt = Math.max(0, Math.min(0.1, dtSec));
  const alpha = 1 - Math.exp(-Math.max(0.1, rate) * safeDt);
  const next = current + (target - current) * alpha;
  return Math.abs(target - next) < 0.0002 ? target : next;
}

/**
 * Compute normalized target Mouth_Speak intensity [0..1] from time-domain PCM samples.
 * Applies a silence gate so low room/codec floor stays strictly closed at 0.
 */
export function computeRmsMouthTarget(
  samples: ArrayLike<number>,
  silenceThreshold = 0.025,
  gain = 4.2,
): number {
  if (!samples.length) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  if (rms <= silenceThreshold) return 0;
  const scaled = ((rms - silenceThreshold) * gain) / Math.max(0.15, 1 - silenceThreshold);
  return Math.max(0, Math.min(1, scaled));
}

/** Smoothly advance Mouth_Speak intensity using asymmetric attack/release rates. */
export function stepMouthEnvelope(
  current: number,
  target: number,
  dtSec: number,
  attackRate = 9.5,
  releaseRate = 6.0,
): number {
  const safeTarget = Math.max(0, Math.min(1, target));
  const safeDt = Math.max(0, Math.min(0.1, dtSec));
  const rate = safeTarget > current ? attackRate : releaseRate;
  const next = current + (safeTarget - current) * Math.min(1, rate * safeDt);
  if (safeTarget === 0 && next < 0.01) return 0;
  return Math.max(0, Math.min(1, next));
}

/** Check whether an audio source URL can safely feed a Web Audio AnalyserNode without CORS muting. */
export function classifyAudioOrigin(audioUrl: string, pageOrigin: string): "none" | "same-origin" | "cross-origin" {
  if (!audioUrl) return "none";
  if (audioUrl.startsWith("blob:") || audioUrl.startsWith("data:")) return "same-origin";
  try {
    const resolved = new URL(audioUrl, pageOrigin);
    return resolved.origin === pageOrigin ? "same-origin" : "cross-origin";
  } catch {
    return "none";
  }
}

export interface VadTurnPolicy {
  enabled: boolean;
  silenceMs: number;
  minTurnMs: number;
  minSpeechSegments: number;
}

export type InterimTurnSignal = "EXPLICIT_END" | "REPEAT_REQUEST" | "HESITATING" | "NONE";

/**
 * Classify a best-effort browser transcript used only for turn-taking.
 * Explicit endings must be at the stable tail so phrases such as
 * "that's all I remember, but nowadays..." do not end the turn early.
 */
export function classifyInterimTurnSignal(transcript: string): InterimTurnSignal {
  const normalized = transcript
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?,;:]+$/g, "")
    .trim();

  if (!normalized) return "NONE";
  if (/(?:^|\s)(?:(?:could|can|would) you (?:please )?repeat (?:the|that) question|(?:please )?(?:repeat|say) (?:that|the question) again)$/.test(normalized)) {
    return "REPEAT_REQUEST";
  }
  if (/(?:^|\s)that(?:'s| is) (?:about it|all(?: i wanted to say)?)$/.test(normalized)) {
    return "EXPLICIT_END";
  }
  if (/(?:^|\s)(?:um+|uh+|erm+|er+|hmm+)$/.test(normalized)) {
    return "HESITATING";
  }
  return "NONE";
}

/** Return the total silence window for the current interim turn-taking signal. */
export function interimTurnSilenceMs(
  signal: InterimTurnSignal,
  examState: SpeakingExamState | null | undefined,
  defaultSilenceMs: number,
): number {
  if (signal === "EXPLICIT_END") return 700;
  if (signal === "HESITATING") return examState === "PART_3" ? 3_800 : 3_200;
  return defaultSilenceMs;
}

export type VadStopDecision =
  | { action: "ignore" }
  | { action: "stop_now" }
  | { action: "delay"; delayMs: number };

export function isAutomaticExamTurn(examState?: SpeakingExamState | null): boolean {
  return (
    examState === "IDENTITY_CHECK" ||
    examState === "PART_1" ||
    examState === "PART_2_LONG_TURN" ||
    examState === "PART_2_FOLLOW_UP" ||
    examState === "PART_3"
  );
}

/**
 * Determine part-aware VAD auto-stop rules.
 * Part 2 long turn never auto-stops on silence; Part 3 allows longer thinking pauses than Part 1.
 */
export function getVadTurnPolicy(
  examState?: SpeakingExamState | null,
  baseSilenceMs = 2_000,
): VadTurnPolicy {
  const safeBase = Math.max(1_500, baseSilenceMs);
  if (examState === "IDENTITY_CHECK") {
    return {
      enabled: true,
      silenceMs: safeBase,
      minTurnMs: 2_500,
      minSpeechSegments: 1,
    };
  }
  if (examState === "PART_1") {
    return {
      enabled: true,
      silenceMs: safeBase,
      minTurnMs: 5_000,
      minSpeechSegments: 1,
    };
  }
  if (examState === "PART_3") {
    return {
      enabled: true,
      silenceMs: Math.max(2_800, safeBase + 800),
      minTurnMs: 8_000,
      minSpeechSegments: 1,
    };
  }
  if (examState === "PART_2_FOLLOW_UP") {
    return {
      enabled: true,
      silenceMs: safeBase,
      minTurnMs: 4_000,
      minSpeechSegments: 1,
    };
  }
  return {
    enabled: false,
    silenceMs: 0,
    minTurnMs: 0,
    minSpeechSegments: 0,
  };
}

/** Decide whether a VAD speech-end event should stop immediately, wait for thinking guard, or be ignored. */
export function evaluateVadSpeechEnd({
  elapsedMs,
  speechSegmentsCount,
  micMuted,
  policy,
}: {
  elapsedMs: number;
  speechSegmentsCount: number;
  micMuted: boolean;
  policy: VadTurnPolicy;
}): VadStopDecision {
  if (!policy.enabled || micMuted || speechSegmentsCount < policy.minSpeechSegments) {
    return { action: "ignore" };
  }
  if (elapsedMs < policy.minTurnMs) {
    return { action: "delay", delayMs: Math.max(0, policy.minTurnMs - elapsedMs) };
  }
  return { action: "stop_now" };
}
