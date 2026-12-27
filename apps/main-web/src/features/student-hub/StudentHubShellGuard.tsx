"use client";

import { useEffect, useRef } from "react";
import { useStudentSession } from "@/features/student-auth/StudentSessionProvider";
import { recordStudentVisit } from "./studentPortalApi";
import { usePathname } from "next/navigation";
import { StudentHubLayout } from "@/features/student-hub/StudentHubLayout";
import { StudentPortalProvider } from "@/features/student-hub/StudentPortalProvider";
import { StudentNotificationProvider } from "./StudentNotificationProvider";
import { WritingEvaluationNotifier } from "./WritingEvaluationNotifier";
import { StudentPlanProvider } from "@/features/student-plans/StudentPlanProvider";

export function StudentHubShellGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const isAuthPage =
    pathname.startsWith("/student/login") ||
    pathname.startsWith("/student/register") ||
    pathname.startsWith("/student/activate") ||
    pathname.startsWith("/student/auth");

  useStudentVisit(isAuthPage ? null : pathname);

  // The test player, result and explanation views are focused workspaces. They
  // own a compact toolbar, so the learning-hub navigation must not wrap them.
  const isExamWorkspacePage =
    /^\/student\/(?:reading|listening|writing)\/attempts\/[^/]+(?:\/(?:result|explanations))?$/.test(pathname);

  if (isAuthPage) {
    return <>{children}</>;
  }

  return (
    <StudentPlanProvider><StudentNotificationProvider>
      {isExamWorkspacePage ? (
        <>
          {children}
          <WritingEvaluationNotifier />
        </>
      ) : (
        <StudentPortalProvider>
          <StudentHubLayout>{children}</StudentHubLayout>
          <WritingEvaluationNotifier />
        </StudentPortalProvider>
      )}
    </StudentNotificationProvider></StudentPlanProvider>
  );
}

function useStudentVisit(pathname: string | null) {
  const { session } = useStudentSession();
  const lastVisit = useRef<{ userId: string; time: number } | null>(null);
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId || !pathname) return;
    // Session refreshes and idle background tabs are not student activity.
    function record() {
      if (!userId || document.visibilityState !== "visible") return;
      const time = Date.now();
      if (lastVisit.current?.userId === userId && time - lastVisit.current.time < 60_000) return;
      lastVisit.current = { userId, time };
      void recordStudentVisit().catch(() => {
        // Keep studying available during outages and retain the one-minute retry limit.
      });
    }
    record();
    document.addEventListener("visibilitychange", record);
    document.addEventListener("pointerdown", record);
    document.addEventListener("keydown", record);
    return () => {
      document.removeEventListener("visibilitychange", record);
      document.removeEventListener("pointerdown", record);
      document.removeEventListener("keydown", record);
    };
  }, [pathname, userId]);
}
