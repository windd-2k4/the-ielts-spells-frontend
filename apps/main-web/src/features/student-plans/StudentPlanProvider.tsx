"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { StudentAccessPlan } from "@ielts/contracts";
import { useStudentSession } from "@/features/student-auth/StudentSessionProvider";
import { apiFetch } from "@/lib/api";

type State = { data: StudentAccessPlan | null; loading: boolean; error: string; refresh: () => void };
const Context = createContext<State | null>(null);
export function StudentPlanProvider({ children }: { children: ReactNode }) {
  const { session } = useStudentSession();
  const studentId = session?.user.id;
  const pathname = usePathname();
  const [data, setData] = useState<StudentAccessPlan | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    let current = true;
    setData(null); setError(""); setLoading(Boolean(studentId));
    if (studentId) void apiFetch<StudentAccessPlan>("/student/access-plan")
      .then(value => { if (current) setData(value); })
      .catch(value => { if (current) setError(value instanceof Error ? value.message : "Không tải được gói học tập."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [studentId, pathname, revision]);
  useEffect(() => { window.addEventListener("focus", refresh); return () => window.removeEventListener("focus", refresh); }, [refresh]);
  return <Context.Provider value={{ data, loading, error, refresh }}>{children}</Context.Provider>;
}
export function useStudentPlan() {
  const value = useContext(Context);
  if (!value) throw new Error("StudentPlanProvider is required");
  return value;
}
