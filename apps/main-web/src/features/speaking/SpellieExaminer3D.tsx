"use client";

import { Spellie3DExaminer, type Spellie3DExaminerProps, type SpellieExaminerPose } from "./Spellie3DExaminer";

export type { SpellieExaminerPose };

export interface SpellieExaminer3DProps extends Spellie3DExaminerProps {
  /** Backward-compatible boolean alias mapped to state="talking" | "idle" when state is omitted. */
  speaking?: boolean;
}

/**
 * Backward-compatible wrapper preserving existing SpellieExaminer3D imports while
 * delegating rendering to the Three.js Spellie3DExaminer component.
 */
export function SpellieExaminer3D({ speaking = false, state, ...rest }: SpellieExaminer3DProps) {
  return <Spellie3DExaminer state={state ?? (speaking ? "talking" : "idle")} {...rest} />;
}
