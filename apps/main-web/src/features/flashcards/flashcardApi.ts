"use client";

import { apiFetch } from "@/lib/api";

import type { VocabularyNotebook, VocabularyTopic, VocabularyCard, SaveVocabularyCardInput, VocabularyMasteryStatus, VocabularyStudyResponse, VocabularyStudyCard, ReviewVocabularyCardInput } from "@ielts/contracts";
export type { VocabularyNotebook, VocabularyTopic, VocabularyCard, SaveVocabularyCardInput, VocabularyMasteryStatus } from "@ielts/contracts";

export function getVocabularyNotebook() {
  return apiFetch<VocabularyNotebook>("/student/vocabulary");
}

export function createVocabularyTopic(name: string) {
  return apiFetch<VocabularyTopic>("/student/vocabulary/topics", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export function addVocabularyCard(input: SaveVocabularyCardInput) {
  return apiFetch<VocabularyCard>("/student/vocabulary/cards", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateVocabularyCard(cardId: string, input: SaveVocabularyCardInput) {
  return apiFetch<VocabularyCard>(`/student/vocabulary/cards/${cardId}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function updateVocabularyMastery(cardId: string, status: VocabularyMasteryStatus) {
  return apiFetch<VocabularyCard>(`/student/vocabulary/cards/${cardId}/mastery`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function deleteVocabularyCard(cardId: string) {
  return apiFetch<void>(`/student/vocabulary/cards/${cardId}`, { method: "DELETE" });
}


export function getVocabularyStudy(topicId?: string) {
  return apiFetch<VocabularyStudyResponse>(`/student/vocabulary/study${topicId ? `?topicId=${encodeURIComponent(topicId)}` : ""}`);
}

export function reviewVocabularyCard(cardId: string, input: ReviewVocabularyCardInput) {
  return apiFetch<VocabularyStudyCard>(`/student/vocabulary/cards/${cardId}/reviews`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
