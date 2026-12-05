import assert from "node:assert/strict";
import test from "node:test";
import {
  callPresentationLabel,
  classifyAudioOrigin,
  classifyInterimTurnSignal,
  computeRmsMouthTarget,
  deriveCallPresentationPhase,
  deriveSpellieExaminerState,
  evaluateVadSpeechEnd,
  getSpellieMotionProfile,
  getVadTurnPolicy,
  interimTurnSilenceMs,
  isAutomaticExamTurn,
  mapStateToAnimationClip,
  stepMotionValue,
  stepMouthEnvelope,
} from "../src/features/speaking/spellieExaminerState.ts";

test("deriveSpellieExaminerState prioritizes TTS playback, then mic recording, then upload/processing", () => {
  assert.equal(deriveSpellieExaminerState({ examState: "PART_1", captureStatus: "READY", promptPlaying: true }), "talking");
  assert.equal(deriveSpellieExaminerState({ examState: "PART_1", captureStatus: "RECORDING", promptPlaying: false }), "listening");
  assert.equal(deriveSpellieExaminerState({ examState: "PART_2_LONG_TURN", captureStatus: "UPLOADING", promptPlaying: false }), "thinking");
  assert.equal(deriveSpellieExaminerState({ examState: "PART_3", captureStatus: "PROCESSING", promptPlaying: false }), "thinking");
  assert.equal(deriveSpellieExaminerState({ examState: "PART_2_PREPARATION", captureStatus: "READY", promptPlaying: false }), "idle");
  assert.equal(deriveSpellieExaminerState({ examState: "PART_1", captureStatus: "READY", promptPlaying: false }), "idle");
  assert.equal(deriveSpellieExaminerState({ examState: "PART_1", captureStatus: "READY", promptPlaying: true, playbackBlocked: true }), "idle");
  assert.equal(deriveSpellieExaminerState({ examState: "PART_1", captureStatus: "RECORDED", promptPlaying: false, hasError: true }), "idle");
  assert.equal(deriveSpellieExaminerState({ examState: "PART_1", captureStatus: "RECORDING", promptPlaying: false, hasError: true }), "listening");
  assert.equal(deriveSpellieExaminerState({ examState: "EVALUATION_QUEUED", captureStatus: "READY", promptPlaying: true }), "idle");
});

test("getSpellieMotionProfile gives distinct postures for asking, listening, thinking, and idle", () => {
  const talking = getSpellieMotionProfile("talking");
  const listening = getSpellieMotionProfile("listening");
  const thinking = getSpellieMotionProfile("thinking");
  const idle = getSpellieMotionProfile("idle");

  assert.equal(talking.clip, "Talking");
  assert.equal(listening.clip, "Idle");
  assert.equal(thinking.clip, "Idle");
  assert.equal(idle.clip, "Idle");

  assert.ok(listening.rotX > 0 && listening.rotY < 0);
  assert.ok(thinking.rotX < 0 && thinking.rotZ > 0);
  assert.ok(thinking.timeScale < idle.timeScale);

  const damped = stepMotionValue(0, 0.05, 0.05, 5);
  assert.ok(damped > 0 && damped < 0.05);
  assert.equal(stepMotionValue(0.0499, 0.05, 0.05, 5), 0.05);
});

test("mapStateToAnimationClip maps talking to Talking and non-talking states to Idle", () => {
  assert.equal(mapStateToAnimationClip("talking"), "Talking");
  assert.equal(mapStateToAnimationClip("idle"), "Idle");
  assert.equal(mapStateToAnimationClip("listening"), "Idle");
  assert.equal(mapStateToAnimationClip("thinking"), "Idle");
});

test("computeRmsMouthTarget enforces silence threshold and clamps loud signals", () => {
  assert.equal(computeRmsMouthTarget([]), 0);
  const noiseFloor = new Float32Array(256).fill(0.015);
  assert.equal(computeRmsMouthTarget(noiseFloor), 0);

  const moderateSpeech = new Float32Array(256).fill(0.14);
  const moderateLevel = computeRmsMouthTarget(moderateSpeech);
  assert.ok(moderateLevel > 0.3 && moderateLevel < 0.85, `Expected mid mouth level, got ${moderateLevel}`);

  const loudSpeech = new Float32Array(256).fill(0.95);
  assert.equal(computeRmsMouthTarget(loudSpeech), 1);
});

test("stepMouthEnvelope applies smooth attack/release and snaps tiny tails to zero", () => {
  const attacking = stepMouthEnvelope(0, 0.8, 1 / 60);
  assert.ok(attacking > 0 && attacking < 0.8);

  const releasing = stepMouthEnvelope(0.6, 0, 1 / 60);
  assert.ok(releasing > 0 && releasing < 0.6);

  assert.equal(stepMouthEnvelope(0.008, 0, 1 / 60), 0);
});

test("classifyAudioOrigin distinguishes blob/same-origin from cross-origin safely", () => {
  assert.equal(classifyAudioOrigin("", "http://localhost:3000"), "none");
  assert.equal(classifyAudioOrigin("blob:http://localhost:3000/1234", "http://localhost:3000"), "same-origin");
  assert.equal(classifyAudioOrigin("data:audio/wav;base64,AAA=", "http://localhost:3000"), "same-origin");
  assert.equal(classifyAudioOrigin("/media/tts/q1.mp3", "http://localhost:3000"), "same-origin");
  assert.equal(classifyAudioOrigin("https://cdn.storage.example.com/q1.mp3", "http://localhost:3000"), "cross-origin");
});

test("deriveCallPresentationPhase maps backend state and audio flags without drifting", () => {
  assert.equal(deriveCallPresentationPhase({
    examState: "PART_1",
    captureStatus: "READY",
    promptPlaying: true,
    playbackBlocked: false,
    hasError: false,
  }), "ASKING");

  assert.equal(deriveCallPresentationPhase({
    examState: "PART_1",
    captureStatus: "RECORDING",
    promptPlaying: false,
    playbackBlocked: false,
    hasError: false,
  }), "LISTENING");

  assert.equal(deriveCallPresentationPhase({
    examState: "PART_2_PREPARATION",
    captureStatus: "READY",
    promptPlaying: false,
    playbackBlocked: false,
    hasError: false,
  }), "PREPARING");

  assert.equal(deriveCallPresentationPhase({
    examState: "PART_1",
    captureStatus: "UPLOADING",
    promptPlaying: false,
    playbackBlocked: false,
    hasError: false,
  }), "PROCESSING");

  assert.equal(deriveCallPresentationPhase({
    examState: "CLOSING",
    captureStatus: "READY",
    promptPlaying: true,
    playbackBlocked: false,
    hasError: false,
  }), "CONCLUDING");

  assert.equal(deriveCallPresentationPhase({
    examState: "PART_1",
    captureStatus: "READY",
    promptPlaying: false,
    playbackBlocked: true,
    hasError: false,
  }), "RECOVERABLE_ERROR");

  assert.equal(deriveCallPresentationPhase({
    examState: "PART_1",
    captureStatus: "RECORDED",
    promptPlaying: false,
    playbackBlocked: false,
    hasError: true,
  }), "RECOVERABLE_ERROR");

  assert.equal(deriveCallPresentationPhase({
    examState: "EVALUATION_QUEUED",
    captureStatus: "READY",
    promptPlaying: false,
    playbackBlocked: false,
    hasError: false,
  }), "FINISHED");

  assert.equal(callPresentationLabel("ASKING", { promptPlaying: true, captureStatus: "READY" }), "Spellie đang hỏi");
  assert.equal(callPresentationLabel("LISTENING"), "Đang nghe bạn");
  assert.equal(callPresentationLabel("PREPARING"), "Đang chuẩn bị Part 2");
  assert.equal(callPresentationLabel("CONCLUDING"), "Spellie đang kết thúc");
});

test("getVadTurnPolicy disables auto-stop in Part 2 long turn and protects Part 3 thinking pauses", () => {
  const part1 = getVadTurnPolicy("PART_1", 1_800);
  assert.equal(part1.enabled, true);
  assert.equal(part1.silenceMs, 1_800);
  assert.equal(part1.minTurnMs, 5_000);

  const part3 = getVadTurnPolicy("PART_3", 1_800);
  assert.equal(part3.enabled, true);
  assert.equal(part3.silenceMs, 2_800);
  assert.equal(part3.minTurnMs, 8_000);

  const identityCheck = getVadTurnPolicy("IDENTITY_CHECK", 1_800);
  assert.equal(identityCheck.enabled, true);
  assert.equal(identityCheck.minTurnMs, 2_500);

  const longTurn = getVadTurnPolicy("PART_2_LONG_TURN", 1_800);
  assert.equal(longTurn.enabled, false);

  assert.equal(isAutomaticExamTurn("IDENTITY_CHECK"), true);
  assert.equal(isAutomaticExamTurn("PART_1"), true);
  assert.equal(isAutomaticExamTurn("PART_2_LONG_TURN"), true);
  assert.equal(isAutomaticExamTurn("PART_2_FOLLOW_UP"), true);
  assert.equal(isAutomaticExamTurn("PART_3"), true);
  assert.equal(isAutomaticExamTurn("PART_2_PREPARATION"), false);
  assert.equal(isAutomaticExamTurn("MIC_CHECK"), false);
  assert.equal(isAutomaticExamTurn("CLOSING"), false);
});

test("evaluateVadSpeechEnd ignores muted/empty speech and delays early thinking pauses", () => {
  const part1 = getVadTurnPolicy("PART_1", 2_000);
  assert.deepEqual(
    evaluateVadSpeechEnd({ elapsedMs: 2_200, speechSegmentsCount: 1, micMuted: true, policy: part1 }),
    { action: "ignore" },
  );
  assert.deepEqual(
    evaluateVadSpeechEnd({ elapsedMs: 2_200, speechSegmentsCount: 0, micMuted: false, policy: part1 }),
    { action: "ignore" },
  );
  assert.deepEqual(
    evaluateVadSpeechEnd({ elapsedMs: 2_200, speechSegmentsCount: 1, micMuted: false, policy: part1 }),
    { action: "delay", delayMs: 2_800 },
  );
  assert.deepEqual(
    evaluateVadSpeechEnd({ elapsedMs: 6_500, speechSegmentsCount: 1, micMuted: false, policy: part1 }),
    { action: "stop_now" },
  );
});

test("interim transcript only treats stable sentence-tail phrases as explicit endings", () => {
  assert.equal(classifyInterimTurnSignal("That's all."), "EXPLICIT_END");
  assert.equal(classifyInterimTurnSignal("Well, that is about it"), "EXPLICIT_END");
  assert.equal(classifyInterimTurnSignal("That's all I wanted to say!"), "EXPLICIT_END");
  assert.equal(classifyInterimTurnSignal("That's all I remember, but nowadays I travel more"), "NONE");
  assert.equal(classifyInterimTurnSignal("I think so"), "NONE");
  assert.equal(classifyInterimTurnSignal("Thank you"), "NONE");
});

test("interim hesitation signals extend silence without changing ordinary turn timing", () => {
  assert.equal(classifyInterimTurnSignal("I usually go there, um..."), "HESITATING");
  assert.equal(classifyInterimTurnSignal("uh"), "HESITATING");
  assert.equal(classifyInterimTurnSignal("I live near her"), "NONE");
  assert.equal(interimTurnSilenceMs("EXPLICIT_END", "PART_1", 2_200), 700);
  assert.equal(interimTurnSilenceMs("HESITATING", "PART_1", 2_200), 3_200);
  assert.equal(interimTurnSilenceMs("HESITATING", "PART_3", 3_000), 3_800);
  assert.equal(interimTurnSilenceMs("NONE", "PART_1", 2_200), 2_200);
});

test("interim transcript recognizes explicit repeat requests without matching ordinary answers", () => {
  assert.equal(classifyInterimTurnSignal("Could you repeat the question?"), "REPEAT_REQUEST");
  assert.equal(classifyInterimTurnSignal("Please say that again"), "REPEAT_REQUEST");
  assert.equal(classifyInterimTurnSignal("People repeat the same journey every day"), "NONE");
});
