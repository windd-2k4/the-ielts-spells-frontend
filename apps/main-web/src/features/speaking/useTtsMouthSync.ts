"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { classifyAudioOrigin, computeRmsMouthTarget, stepMouthEnvelope } from "./spellieExaminerState";

export type TtsLipSyncMode = "inactive" | "analyser" | "cors-blocked" | "error";

interface AudioGraphEntry {
  context: AudioContext;
  source: MediaElementAudioSourceNode;
  analyser: AnalyserNode;
  samples: Float32Array<ArrayBuffer>;
}

const audioGraphCache = new WeakMap<HTMLAudioElement, AudioGraphEntry>();
let sharedAudioContext: AudioContext | null = null;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext || win.webkitAudioContext || null;
}

function getSharedAudioContext(): AudioContext | null {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return null;
  if (!sharedAudioContext || sharedAudioContext.state === "closed") {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
}

function getOrCreateAudioGraph(audioEl: HTMLAudioElement): AudioGraphEntry | null {
  const existing = audioGraphCache.get(audioEl);
  if (existing) {
    if (existing.context.state === "closed") {
      audioGraphCache.delete(audioEl);
    } else {
      return existing;
    }
  }

  const context = getSharedAudioContext();
  if (!context) return null;

  const source = context.createMediaElementSource(audioEl);
  const analyser = context.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.25;

  // Keep output connected through destination so examiner audio stays audible with zero echo.
  source.connect(analyser);
  analyser.connect(context.destination);

  const samples = new Float32Array(new ArrayBuffer(analyser.fftSize * Float32Array.BYTES_PER_ELEMENT));
  const entry: AudioGraphEntry = { context, source, analyser, samples };
  audioGraphCache.set(audioEl, entry);
  return entry;
}

export interface UseTtsMouthSyncResult {
  mouthLevelRef: RefObject<number>;
  lipSyncMode: TtsLipSyncMode;
  resumeAudioGraph: () => Promise<void>;
}

/**
 * Synchronize Spellie's Mouth_Speak intensity strictly with the AI examiner's <audio> element.
 * Never connects to the student's microphone stream, and avoids muting cross-origin audio.
 */
export function useTtsMouthSync(
  audioRef: RefObject<HTMLAudioElement | null>,
  audioUrl: string,
  isPlaying: boolean,
): UseTtsMouthSyncResult {
  const mouthLevelRef = useRef<number>(0);
  const [lipSyncMode, setLipSyncMode] = useState<TtsLipSyncMode>("inactive");

  const resumeAudioGraph = useCallback(async () => {
    try {
      const ctx = getSharedAudioContext();
      if (ctx && ctx.state === "suspended") {
        await ctx.resume();
      }
      const audioEl = audioRef.current;
      if (!audioEl || !audioUrl) return;
      const originKind = classifyAudioOrigin(audioUrl, window.location.origin);
      if (originKind !== "same-origin") return;
      const entry = getOrCreateAudioGraph(audioEl);
      if (entry && entry.context.state === "suspended") {
        await entry.context.resume();
      }
    } catch {
      setLipSyncMode("error");
    }
  }, [audioRef, audioUrl]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!isPlaying || !audioEl || !audioUrl) {
      mouthLevelRef.current = 0;
      setLipSyncMode("inactive");
      return undefined;
    }

    const originKind = classifyAudioOrigin(audioUrl, window.location.origin);
    if (originKind === "none") {
      mouthLevelRef.current = 0;
      setLipSyncMode("inactive");
      return undefined;
    }

    let entry: AudioGraphEntry | null = null;
    let activeMode: TtsLipSyncMode = "cors-blocked";

    if (originKind === "same-origin") {
      try {
        entry = getOrCreateAudioGraph(audioEl);
        if (entry) {
          activeMode = "analyser";
          if (entry.context.state === "suspended") {
            void entry.context.resume().catch(() => undefined);
          }
        } else {
          activeMode = "error";
        }
      } catch {
        activeMode = "error";
      }
    } else if (process.env.NODE_ENV !== "production") {
      console.warn(
        "[Spellie3D] Cross-origin TTS audio detected; keeping native audio playback unmuted and using safe Talking fallback without AnalyserNode.",
      );
    }

    setLipSyncMode(activeMode);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsedFallback = 0;
    let active = true;

    const tick = (now: number) => {
      if (!active) return;
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let target = 0;
      if (activeMode === "analyser" && entry && !audioEl.paused && !audioEl.ended) {
        entry.analyser.getFloatTimeDomainData(entry.samples);
        target = computeRmsMouthTarget(entry.samples);
      } else if (activeMode === "cors-blocked" && !audioEl.paused && !audioEl.ended) {
        // Safe non-intrusive cadence fallback only while examiner TTS is actively playing.
        elapsedFallback += dt;
        target = 0.22 + 0.18 * (0.5 + 0.5 * Math.sin(elapsedFallback * 11.5));
      }

      mouthLevelRef.current = stepMouthEnvelope(mouthLevelRef.current, target, dt);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
      mouthLevelRef.current = 0;
    };
  }, [audioRef, audioUrl, isPlaying]);

  return { mouthLevelRef, lipSyncMode, resumeAudioGraph };
}
