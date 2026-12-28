"use client";

import type {
  IeltsSkill,
  PageResponse,
  PracticeProgressFilter,
  StudentPracticeCatalogItem,
  PracticeAccessStatus,
} from "@ielts/contracts";
import type { TestCollectionCover } from "@ielts/contracts";
import { apiFetch } from "@/lib/api";

export interface PracticeCatalogQuery {
  skill: IeltsSkill;
  query?: string;
  testType?: "ALL" | "FULL_TEST" | "SINGLE_SKILL";
  format?: string;
  questionTypes?: string[];
  progress?: PracticeProgressFilter;
  collection?: string;
  session?: number;
  page?: number;
  size?: number;
}

export function getPracticeCatalog(filters: PracticeCatalogQuery) {
  const params = new URLSearchParams({
    skill: filters.skill,
    testType: filters.testType ?? "ALL",
    format: filters.format ?? "ALL",
    progress: filters.progress ?? "ALL",
    page: String(filters.page ?? 0),
    size: String(filters.size ?? 24),
  });
  if (filters.query?.trim()) params.set("query", filters.query.trim());
  if (filters.questionTypes?.length) params.set("questionTypes", filters.questionTypes.join(","));
  if (filters.collection) params.set("collection", filters.collection);
  if (filters.session) params.set("session", String(filters.session));
  return apiFetch<PageResponse<StudentPracticeCatalogItem>>(`/student/practice-tests?${params.toString()}`);
}

export function getPracticeCollectionCovers() {
  const now = Date.now();
  if (collectionCoversCache && collectionCoversCache.expiresAt > now) return collectionCoversCache.request;
  const request = apiFetch<TestCollectionCover[]>("/practice-collections");
  collectionCoversCache = { expiresAt: now + 5 * 60_000, request };
  void request.catch(() => {
    if (collectionCoversCache?.request === request) collectionCoversCache = null;
  });
  return request;
}

export function getIntensiveSessions(skill: IeltsSkill) {
  return apiFetch<Array<{ number: number; count: number }>>(`/student/practice-tests/sessions?skill=${skill}`);
}

let collectionCoversCache: { expiresAt: number; request: Promise<TestCollectionCover[]> } | null = null;

export function getPracticeAccessStatus() {
  return apiFetch<PracticeAccessStatus>("/student/practice-access");
}

export function redeemPracticeAccessCode(code: string) {
  return apiFetch<PracticeAccessStatus>("/student/practice-access/redeem", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}
