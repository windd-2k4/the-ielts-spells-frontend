"use client";

import type { MutableRefObject } from "react";
import type { SpeakingExamState } from "@ielts/contracts";
import { Spellie3DExaminer, type SpellieExaminerPose } from "./Spellie3DExaminer";
import { Spellie2DExaminer } from "./Spellie2DExaminer";
import {
  getExaminerModelById,
  type ExaminerModelId,
  type Spellie2DPoseKey,
} from "./examinerModels";
import type { CallPresentationPhase, SpellieExaminerState } from "./spellieExaminerState";

export interface SpeakingExaminerAvatarProps {
  modelId: ExaminerModelId;
  state?: SpellieExaminerState;
  examState?: SpeakingExamState | null;
  presentationPhase?: CallPresentationPhase;
  completed?: boolean;
  pose?: SpellieExaminerPose;
  poseOverride2D?: Spellie2DPoseKey | null;
  mouthLevelRef?: MutableRefObject<number>;
  showQuill?: boolean;
  force3DEnabled?: boolean;
  className?: string;
  alt?: string;
}

/**
 * Unified Speaking Examiner renderer supporting both the animated 20-pose 2D Spellie packs
 * and the realtime Three.js 3D Spellie examiner from a single selected model ID.
 */
export function SpeakingExaminerAvatar({
  modelId,
  state = "idle",
  examState,
  presentationPhase,
  completed = false,
  pose = "examiner",
  poseOverride2D = null,
  mouthLevelRef,
  showQuill = true,
  force3DEnabled,
  className = "",
  alt,
}: SpeakingExaminerAvatarProps) {
  const model = getExaminerModelById(modelId);

  if (model.rendererType === "2d" && model.pack) {
    return (
      <Spellie2DExaminer
        pack={model.pack}
        state={state}
        examState={examState}
        presentationPhase={presentationPhase}
        completed={completed}
        poseOverride={poseOverride2D}
        mouthLevelRef={mouthLevelRef}
        className={className}
        alt={alt ?? `${model.name} · ${model.epithet}`}
      />
    );
  }

  return (
    <Spellie3DExaminer
      pose={pose}
      state={state}
      mouthLevelRef={mouthLevelRef}
      showQuill={showQuill}
      enabled={force3DEnabled}
      className={className}
    />
  );
}
