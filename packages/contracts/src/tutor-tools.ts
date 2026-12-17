import type { AiCredentialSource, PersonalAiProvider } from "./ai-access";

export type TutorToolStatus = "AWAITING_CONFIRMATION" | "EXECUTING" | "SUCCEEDED" | "FAILED" | "CANCELLED" | "EXPIRED" | "REQUIRES_RECONCILIATION";
export interface TutorToolAction {
  id: string; generationId: string | null; tool: string; schemaVersion: number;
  classification: "READ" | "WRITE"; status: TutorToolStatus; revision: number; expiresAt: string;
  preview: Record<string, unknown>; arguments: Record<string, string | number> | null;
  result: Record<string, unknown>; resourceKind: "VOCABULARY_CARD" | "READING_PRACTICE" | null;
  resourceId: string | null; errorCode: string | null; freshness: "CURRENT" | "STALE" | "DENIED";
  canConfirm: boolean; confirmedAt: string | null; finishedAt: string | null;
}
export interface TutorToolInventory {
  enabled: boolean; schemaVersion: number;
  models: { source: AiCredentialSource; provider: PersonalAiProvider; model: string; nativeTools: boolean }[];
  collections: { id: string; name: string }[];
}
