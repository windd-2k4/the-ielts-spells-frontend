"use client";
import { apiFetch } from "@/lib/api";
import type { TutorToolAction, TutorToolInventory } from "@ielts/contracts";

const base = "/student/ai";
export const tutorToolInventory = (conversation?: string) => apiFetch<TutorToolInventory>(`${base}/tutor/tools${conversation ? `?conversationId=${encodeURIComponent(conversation)}` : ""}`);
export const tutorToolActions = (generation: string) => apiFetch<TutorToolAction[]>(`${base}/generations/${generation}/tool-actions`);
export const confirmTutorTool = (action: TutorToolAction, requestId: string) => apiFetch<TutorToolAction>(`${base}/tool-actions/${action.id}/confirm`, { method: "POST", body: JSON.stringify({ revision: action.revision, requestId }) });
export const cancelTutorTool = (action: TutorToolAction) => apiFetch<TutorToolAction>(`${base}/tool-actions/${action.id}/cancel`, { method: "POST", body: JSON.stringify({ revision: action.revision }) });
export const reviseTutorTool = (action: TutorToolAction, args: Record<string, string | number>) => apiFetch<TutorToolAction>(`${base}/tool-actions/${action.id}/revise`, { method: "POST", body: JSON.stringify({ revision: action.revision, arguments: args }) });
