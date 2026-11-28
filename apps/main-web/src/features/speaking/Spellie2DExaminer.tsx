"use client";

import { useEffect, useRef } from "react";
import type { MutableRefObject } from "react";
import type { SpeakingExamState } from "@ielts/contracts";
import type { CallPresentationPhase, SpellieExaminerState } from "./spellieExaminerState";
import {
  getSpellie2DPoseUrl,
  resolveRuntimeSpellie2DPose,
  type Spellie2DPack,
  type Spellie2DPoseKey,
} from "./examinerModels";
import styles from "./Spellie2DExaminer.module.css";

export interface Spellie2DExaminerProps {
  pack?: Spellie2DPack;
  state?: SpellieExaminerState;
  examState?: SpeakingExamState | null;
  presentationPhase?: CallPresentationPhase;
  completed?: boolean;
  poseOverride?: Spellie2DPoseKey | null;
  mouthLevelRef?: MutableRefObject<number>;
  className?: string;
  alt?: string;
}

/**
 * Pose-driven 2D Spellie Speaking Examiner supporting the Primary & Alternate 20-pose packs
 * with subtle idle/listening/thinking rhythms and optional TTS mouth-energy glow pulse.
 */
export function Spellie2DExaminer({
  pack = "primary",
  state = "idle",
  examState,
  presentationPhase,
  completed = false,
  poseOverride = null,
  mouthLevelRef,
  className = "",
  alt = "Spellie AI Speaking Examiner",
}: Spellie2DExaminerProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);

  const activePoseKey = resolveRuntimeSpellie2DPose({
    state,
    examState,
    presentationPhase,
    completed,
    poseOverride,
  });

  const spriteUrl = getSpellie2DPoseUrl(pack, activePoseKey);

  useEffect(() => {
    const node = stageRef.current;
    if (!node || !mouthLevelRef || state !== "talking") {
      node?.style.setProperty("--mouth-level", "0");
      return;
    }

    let frameId = 0;
    const syncGlow = () => {
      const level = Math.max(0, Math.min(1, mouthLevelRef.current || 0));
      node.style.setProperty("--mouth-level", level.toFixed(3));
      frameId = window.requestAnimationFrame(syncGlow);
    };

    frameId = window.requestAnimationFrame(syncGlow);
    return () => {
      window.cancelAnimationFrame(frameId);
      node.style.setProperty("--mouth-level", "0");
    };
  }, [mouthLevelRef, state]);

  return (
    <div
      ref={stageRef}
      className={`${styles.stage} ${className}`}
      data-pack={pack}
      data-state={state}
      data-pose={activePoseKey}
    >
      <span className={styles.aura} aria-hidden="true" />
      <div className={styles.spriteRig}>
        <div className={styles.mouthBounce}>
          <img
            key={`${pack}-${activePoseKey}`}
            src={spriteUrl}
            alt={alt}
            className={styles.sprite}
            draggable={false}
          />
        </div>
      </div>
    </div>
  );
}
