"use client";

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
