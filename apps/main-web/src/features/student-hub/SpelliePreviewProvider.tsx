"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import navbarMascotMapping from "./navbarMascotMapping.json";

export type SpelliePose =
  | "brand"
  | "welcome"
  | "teacher"
  | "examiner"
  | "feedback"
  | "celebration"
  | "reading"
  | "writing"
  | "listening";
export type SpellieNavId = "overview" | "placement" | "assignments" | "practice" | "vocabulary" | "courses" | "progress";

const validPoses = new Set<SpelliePose>([
  "brand",
  "welcome",
  "teacher",
  "examiner",
  "feedback",
  "celebration",
  "reading",
  "writing",
  "listening",
]);

function resolveNavPose(id: SpellieNavId): SpelliePose | null {
  const pose = navbarMascotMapping.navigation.find((item) => item.id === id)?.pose;
  return pose && validPoses.has(pose as SpelliePose) ? pose as SpelliePose : null;
}

interface SpelliePreviewContextValue {
  navPose: SpelliePose | null;
  previewNavPose: (id: SpellieNavId) => void;
  clearNavPreview: () => void;
}

const SpelliePreviewContext = createContext<SpelliePreviewContextValue | null>(null);

export function SpelliePreviewProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [navPose, setNavPose] = useState<SpelliePose | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function cancelPendingLeave() {
    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = null;
  }

  function previewNavPose(id: SpellieNavId) {
    cancelPendingLeave();
    setNavPose(resolveNavPose(id));
  }

  function clearNavPreview() {
    cancelPendingLeave();
    leaveTimerRef.current = setTimeout(() => setNavPose(null), navbarMascotMapping.animation.leave_delay_ms);
  }

  useEffect(() => {
    cancelPendingLeave();
    setNavPose(null);
  }, [pathname]);

  useEffect(() => () => cancelPendingLeave(), []);

  return (
    <SpelliePreviewContext.Provider value={{ navPose, previewNavPose, clearNavPreview }}>
      {children}
    </SpelliePreviewContext.Provider>
  );
}

export function useSpelliePreview() {
  const context = useContext(SpelliePreviewContext);
  if (!context) throw new Error("useSpelliePreview must be used within SpelliePreviewProvider");
  return context;
}
