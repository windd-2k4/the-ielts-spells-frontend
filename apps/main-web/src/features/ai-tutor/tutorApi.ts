"use client";

import { apiFetch, apiStreamFetch } from "@/lib/api";
import type { TutorConversation, TutorConversationPage, TutorGeneration, TutorHistory, TutorOptions, TutorSelection, TutorContextRef, TutorContextOption, TutorLearningContext } from "@ielts/contracts";

const base = "/student/ai";
export async function tutorOptions(conversationId?: string) {
  const result = await apiFetch<TutorOptions>(`${base}/tutor/options${conversationId ? `?conversationId=${encodeURIComponent(conversationId)}` : ""}`);
  return result;
}
export const conversations = (query = "", archived = false, page = 0) => apiFetch<TutorConversationPage>(`${base}/conversations?${new URLSearchParams({ query, archived: String(archived), page: String(page), size: "30" })}`);
export const createConversation = () => apiFetch<TutorConversation>(`${base}/conversations`, { method: "POST", body: "{}" });
export const conversationHistory = (id: string, before?: number) => apiFetch<TutorHistory>(`${base}/conversations/${id}${before ? `?before=${before}` : ""}`);
export const updateConversation = (c: TutorConversation, title: string, archived: boolean) => apiFetch<TutorConversation>(`${base}/conversations/${c.id}`, { method: "PATCH", body: JSON.stringify({ title, archived, revision: c.revision }) });
export const deleteConversation = (id: string) => apiFetch<void>(`${base}/conversations/${id}`, { method: "DELETE" });
export const sendTutorMessage = (id: string, text: string, clientRequestId: string, selection: TutorSelection, consentProvider?: string, toolsEnabled = false) => apiFetch<TutorGeneration>(`${base}/conversations/${id}/messages`, { method: "POST", body: JSON.stringify({ text, clientRequestId, selection, learningConsentVersion: consentProvider ? "learning-context-v1" : null, learningConsentProvider: consentProvider, toolsEnabled }) });
export const regenerateTutorMessage = (id: string, clientRequestId: string, selection: TutorSelection, consentProvider?: string) => apiFetch<TutorGeneration>(`${base}/generations/${id}/regenerate`, { method: "POST", body: JSON.stringify({ clientRequestId, selection, learningConsentVersion: consentProvider ? "learning-context-v1" : null, learningConsentProvider: consentProvider }) });
export const tutorContexts = () => apiFetch<TutorContextOption[]>(`${base}/tutor/contexts`);
export const tutorContextItems = (ref: TutorContextRef) => apiFetch<TutorContextOption[]>(`${base}/tutor/contexts/items`, { method: "POST", body: JSON.stringify(ref) });
export const resolveTutorContext = (ref: TutorContextRef) => apiFetch<TutorLearningContext>(`${base}/tutor/contexts/resolve`, { method: "POST", body: JSON.stringify(ref) });
export const changeTutorContext = (id: string, ref: TutorContextRef) => apiFetch<TutorLearningContext | null>(`${base}/conversations/${id}/context`, { method: "PUT", body: JSON.stringify(ref) });
export const tutorGeneration = (id: string) => apiFetch<TutorGeneration>(`${base}/generations/${id}`);
export const cancelTutorGeneration = (id: string) => apiFetch<TutorGeneration>(`${base}/generations/${id}/cancel`, { method: "POST" });
export const tutorFeedback = (id: string, value: "HELPFUL" | "NOT_HELPFUL" | null) => apiFetch<void>(`${base}/messages/${id}/feedback`, { method: "PUT", body: JSON.stringify({ value }) });

export interface TutorStreamEvent { sequence: number; type: string; data: Record<string, unknown> }
export async function subscribeTutorGeneration(id: string, signal: AbortSignal, onEvent: (e: TutorStreamEvent) => void) {
  const response = await apiStreamFetch(`${base}/generations/${id}/events?after=0`, signal);
  if (!response.body) throw new Error("Trình duyệt chưa hỗ trợ nhận phản hồi trực tiếp.");
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let pending = "";
  try {
    while (!signal.aborted) {
      const chunk = await reader.read();
      if (chunk.done) break;
      pending += decoder.decode(chunk.value, { stream: true });
      pending = pending.replace(/\r\n/g, "\n");
      let end: number;
      while ((end = pending.indexOf("\n\n")) >= 0) {
        const frame = pending.slice(0, end); pending = pending.slice(end + 2);
        const lines = frame.split("\n");
        const type = lines.find(l => l.startsWith("event:"))?.slice(6).trim() ?? "message";
        const sequence = Number(lines.find(l => l.startsWith("id:"))?.slice(3).trim());
        const data = lines.filter(l => l.startsWith("data:")).map(l => l.slice(5).trimStart()).join("\n");
        if (data && Number.isFinite(sequence)) onEvent({ sequence, type, data: JSON.parse(data) as Record<string, unknown> });
      }
    }
  } finally { reader.releaseLock(); }
}
