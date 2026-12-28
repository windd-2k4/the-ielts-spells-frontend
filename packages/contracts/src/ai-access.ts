export type AiCredentialSource = "SYSTEM" | "PERSONAL";
export type AiLearningDataClass = "CHAT" | "LEARNING_TEXT" | "ESSAY" | "TRANSCRIPT" | "AUDIO" | "IMAGE";
export interface AiMigrationRollout { feature: AiAccessFeature; enabled: boolean; revision: number; implemented: boolean }
export interface AiLearningDataConsent {
  feature: AiAccessFeature; provider: PersonalAiProvider; data_class: AiLearningDataClass;
  consent_version: string; consent_at: string; expires_at: string;
}
export interface AiModelDataCapability {
  provider: PersonalAiProvider; model: string; task: string; data_class: AiLearningDataClass;
  enabled: boolean; evidence_url: string; reviewed_at: string;
}
export interface AiExecutionMetadata {
  source: AiCredentialSource; provider: string; model: string; businessRequestId: string;
  inferenceCount: number; governed: boolean;
}
export interface AiBusinessAccessStatus {
  feature: AiAccessFeature; source: AiCredentialSource; provider: string | null; model: string | null;
  governed: boolean; ready: boolean; reason: string | null; official: boolean;
}
export interface AiSystemPool {
  enabled: boolean; dailyRequests: number; dailyTokens: number; concurrentRequests: number;
  assessmentReservedRequests: number; assessmentReservedTokens: number; revision: number;
}
export type AiAccessPolicy = "SYSTEM_ONLY" | "PERSONAL_ONLY" | "SYSTEM_PREFERRED" | "PERSONAL_PREFERRED";
export type PersonalAiProvider = "GEMINI" | "NVIDIA" | "OPENAI" | "ANTHROPIC" | "OPENROUTER" | "BEEKNOEE";
export type AiAccessFeature = "CONNECTION_TEST" | "TUTOR" | "MISTAKE_EXPLANATION" | "MENTOR" | "QUICK_SPEAKING" | "WRITING_SELF" | "SPEAKING_SELF" | "EXAMINER_SELF" | "DICTIONARY_SELF" | "MANAGEMENT_IMPORT" | "MATERIAL_GENERATION" | "ASSIGNMENT_EVALUATION" | "OFFICIAL_PLACEMENT" | "OPERATIONS";
export interface AiAccessConfiguration {
  enabled: boolean; dailyRequests: number; dailyTokens: number; concurrentRequests: number;
  revision: number; encryptionReady: boolean; consentVersion: string; officialReservedRequests: number; officialReservedTokens: number;
}
export interface AiProviderApproval {
  provider: PersonalAiProvider; enabled: boolean; minimumAge: number; models: string[];
  termsUrl: string; dataPolicy: string; reviewedAt: string | null; revision: number; learningContextEnabled: boolean;
}
export interface AiFeaturePolicy {
  feature: AiAccessFeature; policy: AiAccessPolicy; enabled: boolean; official: boolean;
  dailyRequests: number; maxInputChars: number; maxOutputTokens: number; revision: number; integrated: boolean;
}
export interface PersonalAiConnection {
  id: string; provider: PersonalAiProvider; maskedKey: string; enabled: boolean;
  state: "UNTESTED" | "CONNECTED" | "INVALID_CREDENTIAL" | "DISABLED" | "ERROR";
  checkedAt: string | null; lastUsedAt: string | null; lastError: string | null; revision: number;
}
export interface AiUserPreference {
  model?: string | null;
  feature: AiAccessFeature; source: AiCredentialSource; provider: PersonalAiProvider | null;
  consentVersion: string | null; consentAt: string | null;
}
export interface AiStudentAccess {
  assessmentModels?: { provider: PersonalAiProvider; model: string; task: "WRITING" | "SPEAKING"; images: boolean }[];
  configuration: AiAccessConfiguration; providers: AiProviderApproval[]; policies: AiFeaturePolicy[];
  connections: PersonalAiConnection[]; preferences: AiUserPreference[];
}
export interface AiAccessAdministration {
  configuration: AiAccessConfiguration; providers: AiProviderApproval[]; policies: AiFeaturePolicy[];
}
export interface AiUsageGroup {
  feature: AiAccessFeature; provider: string; model: string; source: AiCredentialSource;
  attempts: number; inputTokens: number | null; outputTokens: number | null; unknownUsageAttempts: number;
}
export interface AiAccessUsage {
  spellieSystemUsed?: number; spellieSystemLimit?: number;
  requestsToday: number; reservedTokensToday: number; activeRequests: number; dailyRequestLimit: number;
  dailyTokenLimit: number; concurrencyLimit: number; dayTimezone: string; groups: AiUsageGroup[];
}
export interface AiConnectionTestResult {
  success: boolean; source: AiCredentialSource; provider: PersonalAiProvider; model: string;
  checkedAt: string; requestId: string; usageKnown: boolean; inputTokens: number | null; outputTokens: number | null;
}
export const aiAccessFeatureLabels: Record<AiAccessFeature, string> = {
  CONNECTION_TEST: "Kiểm tra kết nối", TUTOR: "Spellie AI Tutor", MISTAKE_EXPLANATION: "Giải thích lỗi sai",
  MENTOR: "AI Mentor", QUICK_SPEAKING: "Quick Speaking", WRITING_SELF: "Writing tự luyện", SPEAKING_SELF: "Speaking tự luyện",
  EXAMINER_SELF: "Speaking Examiner tự luyện", DICTIONARY_SELF: "Từ điển tự học", MANAGEMENT_IMPORT: "Nhập đề tại quản trị",
  MATERIAL_GENERATION: "Tạo học liệu", ASSIGNMENT_EVALUATION: "Đánh giá bài được giao", OFFICIAL_PLACEMENT: "Đánh giá đầu vào chính thức", OPERATIONS: "Tác vụ vận hành",
};
export const aiAccessPolicyLabels: Record<AiAccessPolicy, string> = {
  SYSTEM_ONLY: "Chỉ dùng khóa hệ thống", PERSONAL_ONLY: "Chỉ dùng khóa cá nhân",
  SYSTEM_PREFERRED: "Ưu tiên hệ thống", PERSONAL_PREFERRED: "Ưu tiên cá nhân",
};
