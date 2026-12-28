"use client";

import { apiFetch } from "@/lib/api";
import type { AiStudentAccess, AiAccessUsage, AiUserPreference, PersonalAiConnection, PersonalAiProvider, AiConnectionTestResult } from "@ielts/contracts";
import type { AiAccessFeature, AiMigrationRollout, AiLearningDataClass, AiLearningDataConsent } from "@ielts/contracts";

const path = "/student/ai";
export const getAiConnections = () => apiFetch<AiStudentAccess>(`${path}/connections`);
export const getAiAccessUsage = () => apiFetch<AiAccessUsage>(`${path}/usage`);
export const getAiMigration = () => apiFetch<AiMigrationRollout[]>(`${path}/migration`);
export const getAiDataConsents = () => apiFetch<AiLearningDataConsent[]>(`${path}/data-consents`);
export const consentAiLearningData = (feature: AiAccessFeature, provider: PersonalAiProvider, dataClasses: AiLearningDataClass[]) =>
  apiFetch<void>(`${path}/data-consents`, { method: "PUT", body: JSON.stringify({ feature, provider, dataClasses, consentVersion: "learning-ai-v2" }) });
export const revokeAiLearningData = (feature: AiAccessFeature, provider: PersonalAiProvider) =>
  apiFetch<void>(`${path}/data-consents/${feature}/${provider}`, { method: "DELETE" });
export const savePersonalAiConnection = (provider: PersonalAiProvider, apiKey: string, revision: number) =>
  apiFetch<PersonalAiConnection>(`${path}/connections/${provider}`, { method: "PUT", body: JSON.stringify({ apiKey, revision }) });
export const togglePersonalAiConnection = (connection: PersonalAiConnection) =>
  apiFetch<PersonalAiConnection>(`${path}/connections/${connection.id}`, { method: "PATCH", body: JSON.stringify({ enabled: !connection.enabled, revision: connection.revision }) });
export const deletePersonalAiConnection = (id: string) => apiFetch<void>(`${path}/connections/${id}`, { method: "DELETE" });
export const rotatePersonalAiEncryption = (id: string) => apiFetch<PersonalAiConnection>(`${path}/connections/${id}/rotate-encryption`, { method: "POST" });
export const testPersonalAiConnection = (id: string, model: string, consentVersion: string) =>
  apiFetch<AiConnectionTestResult>(`${path}/connections/${id}/test`, { method: "POST", body: JSON.stringify({ clientRequestId: crypto.randomUUID(), model, consentVersion }) });
export const saveAiPreference = (input: Pick<AiUserPreference, "feature" | "source" | "provider" | "consentVersion" | "model">) =>
  apiFetch<AiUserPreference>(`${path}/preferences`, { method: "PUT", body: JSON.stringify(input) });
