"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

export const journeyApi = "/student/adaptive-learning";
export type JourneyPage<T> = {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
};
export const journeyDate = (value: string) =>
  new Date(value).toLocaleDateString("vi-VN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function useJourneyRequest<T>(
  path: string | null,
  revision: string | number = 0,
  method = "GET",
) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(!!path);
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    setData(undefined);
    setError("");
    if (!path) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void apiFetch<T>(path, { method, signal: abort.signal })
      .then((value) => {
        if (!abort.signal.aborted) setData(value);
      })
      .catch((value: unknown) => {
        if (!abort.signal.aborted)
          setError(
            value instanceof Error
              ? value.message
              : "Chưa tải được dữ liệu học tập. Hãy thử lại.",
          );
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [path, revision, method]);
  return { data, loading, error };
}

export {
  mastery,
  journeyGuidance,
  type CompanionGuidance,
  type CompanionMood,
} from "./journeyGuidance";
