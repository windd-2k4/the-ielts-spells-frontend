import type { AiCredentialSource, PersonalAiProvider } from "./ai-access";

export type TutorGenerationStatus = "PENDING" | "STREAMING" | "COMPLETED" | "CANCELLED" | "FAILED" | "INTERRUPTED";
export interface TutorConversation { id: string; title: string; archived: boolean; revision: number; createdAt: string; updatedAt: string }
export interface TutorSelection { source?: AiCredentialSource; provider?: PersonalAiProvider; model?: string }
export interface TutorGeneration {
  id: string; conversationId: string; userMessageId: string; status: TutorGenerationStatus;
  source: AiCredentialSource | null; provider: string | null; model: string | null; usageRequestId: string | null;
  inputTokens: number | null; outputTokens: number | null; contextTruncated: boolean; errorCode: string | null;
  eventSequence: number; createdAt: string; finishedAt: string | null;
  toolsEnabled?: boolean;
  learningContext?: { context: TutorLearningContext | null; blocks: TutorContextBlock[]; allowed: boolean; freshness?: "CURRENT" | "STALE" | "DENIED" } | null;
}
export interface TutorMessage { id: string; role: "user" | "assistant"; content: string; feedback: "HELPFUL" | "NOT_HELPFUL" | null; position: number; createdAt: string; generation: TutorGeneration | null }
export interface TutorHistory { conversation: TutorConversation; messages: TutorMessage[]; earlierMessagesAvailable: boolean; context?: TutorLearningContext | null }
export interface TutorOptions { supportsDefaultModel?: boolean; enabled: boolean; maxInputChars: number; maxOutputTokens: number; policy: string; options: Required<TutorSelection>[] }
export interface TutorConversationPage { content: TutorConversation[]; page: number; size: number; totalElements: number; totalPages: number; first: boolean; last: boolean }
export type TutorContextType = "GENERAL" | "READING_QUESTION" | "LISTENING_QUESTION" | "WRITING_SUBMISSION" | "SPEAKING_SESSION" | "MISTAKE_ITEM" | "VOCABULARY_ITEM" | "LEARNING_ANALYSIS" | "ADAPTIVE_PROFILE" | "KNOWLEDGE_COMPONENT" | "ADAPTIVE_RECOMMENDATION";
export interface TutorContextRef { type: TutorContextType; resourceId?: string | null; questionKey?: string | null; testVersionId?: string | null }
export interface TutorContextOption { reference: TutorContextRef; label: string }
export interface TutorEvidence { id: string; sourceType: string; sourceId: string; testVersionId: string | null; sectionKey: string; paragraphKey: string | null; excerpt: string; start: number | null; end: number | null; timestamp: number | null; label: string; href: string }
export interface TutorLearningContext { schemaVersion: number; reference: TutorContextRef; label: string; authorization: string; availability: string; sizeBytes: number; href: string; data: Record<string, unknown>; evidence: TutorEvidence[]; limitations: string[] }
export interface TutorContextBlock { type: string; provenance: string; text: string | null; evidence: TutorEvidence | null }

export interface TutorAnalysisAccuracy { correct: number; incorrect: number; unknown: number; percent: number | null }
export interface TutorLearningAnalysis {
  from: string; toExclusive: string; timezone: string; snapshotScope: "CURRENT_STATE";
  attemptCount: number; attemptLimit: number; truncated: boolean;
  recordedTime: { seconds: number | null; attempts: number };
  skills: { skill: string; attempts: number; accuracy: TutorAnalysisAccuracy }[];
  questionTypes: { skill: string; type: string; accuracy: TutorAnalysisAccuracy }[];
  completions: { date: string; attempts: number }[];
  sources: { attemptId: string; skill: string; date: string; href: string }[];
  assessments: { attemptId: string; skill: string; scope: string; source: string; band: number; href: string }[];
  courses: { courseId: string; skillPair: string; completedSessions: number; totalSessions: number; href: string }[];
  assignments: { available: number; submitted: number; href: string };
  vocabulary: { total: number; scheduled: number; due: number | null; reviewsInWindow: number; href: string };
  goals: { overall: number | null; listening: number | null; reading: number | null; writing: number | null; speaking: number | null; href: string };
  provenance: string[]; limitations: string[];
}
