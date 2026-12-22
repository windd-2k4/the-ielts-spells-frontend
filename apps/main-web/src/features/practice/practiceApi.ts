"use client";

import type {
  IeltsSkill,
  PageResponse,
  PracticeProgressFilter,
  StudentPracticeCatalogItem,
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
  collection?: "INTENSIVE" | "FREE" | "VOL";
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
  return apiFetch<PageResponse<StudentPracticeCatalogItem>>(`/student/practice-tests?${params.toString()}`);
}

export function getPracticeCollectionCovers() {
  return apiFetch<TestCollectionCover[]>("/practice-collections");
}

export async function getAllIntensiveCatalog(filters: Omit<PracticeCatalogQuery, "collection" | "page" | "size">) {
  const items: StudentPracticeCatalogItem[] = [];
  let page = 0;
  while (true) {
    const response = await getPracticeCatalog({ ...filters, collection: "INTENSIVE", page, size: 48 });
    items.push(...response.content);
    if (response.last || response.content.length === 0) return items;
    page += 1;
  }
}
