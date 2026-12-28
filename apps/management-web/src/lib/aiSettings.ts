import { apiFetch } from "./api";

export type AiProvider = "GEMINI" | "NVIDIA" | "OPENAI" | "ANTHROPIC" | "OPENROUTER" | "BEEKNOEE" | `CUSTOM_${string}`;
export const aiProviders: AiProvider[] = ["OPENAI", "GEMINI", "ANTHROPIC", "OPENROUTER", "NVIDIA", "BEEKNOEE"];
export const aiProviderLabels: Partial<Record<AiProvider, string>> = { OPENAI: "OpenAI", GEMINI: "Google Gemini", ANTHROPIC: "Anthropic", OPENROUTER: "OpenRouter", BEEKNOEE: "Beeknoee", NVIDIA: "NVIDIA" };
export type AiTask = "IMPORT" | "CHAT" | "QUIZ" | "WRITING" | "SPEAKING" | "DICTIONARY" | "SPEAKING_FOLLOW_UP";
export type AiRoute = { provider: AiProvider; model: string };
export const aiTaskLabels: Record<AiTask, string> = {
  IMPORT: "Nhập đề bằng AI", CHAT: "AI Tutor", QUIZ: "Tạo câu hỏi",
  WRITING: "Chấm Writing", SPEAKING: "Chấm Speaking", DICTIONARY: "Từ điển & từ vựng",
  SPEAKING_FOLLOW_UP: "Câu hỏi tiếp nối Speaking",
};
export type AiSettings = {
  revision: number; encryptionReady: boolean;
  providers: Record<AiProvider, { enabled: boolean; keyConfigured: boolean; keySource: "ENVIRONMENT" | "DATABASE"; registered: boolean; baseUrl: string; models: string[]; name?: string; custom?: boolean }>;
  tasks: Record<AiTask, AiRoute[]>;
  taskEnabled: Record<AiTask, boolean>;
  policy: AiOperatingPolicy;
  providerDetails: Partial<Record<AiProvider, { updatedAt: string | null; updatedBy: string | null; updatedByName: string | null; authentication: AiProbe | null; inference: AiProbe | null }>>;
  capabilities: Record<AiProvider, { text: boolean; image: boolean; audio: boolean; source: "ADAPTER" }>;
  requirements: Record<AiTask, { required: string[]; optional: string[]; structuredOutput: boolean; note: string }>;
};
export type AiOperatingPolicy = { requestTimeoutSeconds: number | null; totalBudgetSeconds: number; maxRetries: number; initialBackoffMs: number; maxBackoffMs: number; fallbackTransient: boolean; fallbackUnavailable: boolean; fallbackAuth: boolean; fallbackInvalidResponse: boolean };
export type AiProviderUpdate = { enabled: boolean; registered: boolean; models: string[]; keyAction: "KEEP" | "REPLACE" | "CLEAR"; apiKey?: string };
export type AiChange = { objectType: "PROVIDER" | "TASK" | "POLICY"; objectId: string; action: string; before: unknown; after: unknown };
export type AiHistory = { id: number; revision: number; actorId: string; actorName: string; changes: string[]; createdAt: string; details: AiChange[] };
export type AiHistoryPage = { content: AiHistory[]; page: number; totalPages: number; totalElements: number; first: boolean; last: boolean };
export type AiProbe = { success: boolean; message: string; latencyMs: number; checkedAt: string; model: string | null; models: string[]; scope?: "AUTHENTICATION" | "INFERENCE" | "PUBLIC_CATALOG" };
export type AiUpdate = { revision: number; providers: Record<AiProvider, AiProviderUpdate>; tasks: Record<AiTask, AiRoute[]>; taskEnabled: Record<AiTask, boolean>; policy: AiOperatingPolicy };
export type AiTrial = { success: boolean; message: string; provider: AiProvider | null; model: string | null; fallbackUsed: boolean; latencyMs: number };
const path = "/admin/settings/ai";
export const getAiSettings = () => apiFetch<AiSettings>(path);
export const saveAiSettings = (input: AiUpdate) =>
  apiFetch<AiSettings>(path, { method: "PUT", body: JSON.stringify(input) });
export const getAiSettingsHistory = (page: number, filters: Record<string, string> = {}) => apiFetch<AiHistoryPage>(`${path}/history?${new URLSearchParams({ page: String(page), size: "10", ...Object.fromEntries(Object.entries(filters).filter(([, value]) => !!value)) })}`);
export const testAiConnection = (route: AiRoute) => apiFetch<AiProbe>(`${path}/test`, { method: "POST", body: JSON.stringify(route) });
export const authenticateAiProvider = (provider: AiProvider) => apiFetch<AiProbe>(`${path}/providers/${provider}/authenticate`, { method: "POST" });
export const saveAiCredential = (provider: AiProvider, revision: number, keyAction: "REPLACE" | "CLEAR", apiKey?: string) => apiFetch<AiSettings>(`${path}/providers/${provider}/credential`, { method: "PUT", body: JSON.stringify({ revision, keyAction, apiKey }) });
export const trialAiSettings = (task: AiTask, configuration: AiUpdate) => apiFetch<AiTrial>(`${path}/trial`, { method: "POST", body: JSON.stringify({ task, configuration }) });
export const getAiAuditActors = () => apiFetch<{ id: string; name: string }[]>(`${path}/history/actors`);
export const aiTasks = (Object.keys(aiTaskLabels) as AiTask[]).filter(task => task !== "QUIZ");
export const providerIds = (data: AiSettings): AiProvider[] => [...aiProviders.filter(p => data.providers[p]), ...(Object.keys(data.providers) as AiProvider[]).filter(p => p.startsWith("CUSTOM_"))];
export const providerName = (provider: AiProvider, data?: AiSettings | null) => aiProviderLabels[provider] ?? data?.providers[provider]?.name ?? "Nhà cung cấp tùy chỉnh";
export type AiCustomProvider = { revision: number; name: string; baseUrl: string; keyAction: "REPLACE" | "KEEP"; apiKey?: string; models: string[] };
export const saveCustomAiProvider = (input: AiCustomProvider, provider?: AiProvider) => apiFetch<AiSettings>(provider ? `${path}/providers/${provider}/custom` : `${path}/providers/custom`, { method: provider ? "PUT" : "POST", body: JSON.stringify(input) });
export function aiUpdate(data: AiSettings): AiUpdate {
  return { revision: data.revision, providers: Object.fromEntries(providerIds(data).map(p => [p, { enabled: data.providers[p].enabled, registered: data.providers[p].registered, models: data.providers[p].models, keyAction: "KEEP" } satisfies AiProviderUpdate])) as Record<AiProvider, AiProviderUpdate>, tasks: data.tasks, taskEnabled: data.taskEnabled, policy: data.policy };
}
export function taskIssues(data: AiSettings, task: AiTask): string[] {
  const routes = data.tasks[task];
  const issues: string[] = [];
  if (!routes.length || routes.length > 8) issues.push("Cần từ 1 đến 8 model.");
  if (routes.some(r => !/^[A-Za-z0-9][A-Za-z0-9._/:-]{0,159}$/.test(r.model))) issues.push("Mã model không hợp lệ.");
  if (new Set(routes.map(r => `${r.provider}:${r.model}`)).size !== routes.length) issues.push("Chuỗi có model trùng lặp.");
  if (!data.taskEnabled[task]) return issues;
  const audio = data.requirements[task].required.includes("AUDIO");
  if (audio && routes.some(r => !data.capabilities[r.provider].audio)) issues.push("Có nhà cung cấp không hỗ trợ audio bắt buộc.");
  if (!routes.some(r => data.providers[r.provider].enabled && data.providers[r.provider].registered && data.providers[r.provider].keyConfigured && (!audio || data.capabilities[r.provider].audio))) issues.push("Không có tuyến sẵn sàng phục vụ chức năng.");
  return issues;
}
