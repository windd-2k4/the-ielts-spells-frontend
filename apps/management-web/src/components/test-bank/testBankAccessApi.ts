import type {
  CreatePracticeAccessCode,
  CreatedPracticeAccessCode,
  PracticeAccessCodeDetail,
  PracticeAccessCodeSummary,
  PageResponse,
} from "@ielts/contracts";
import { apiFetch } from "../../lib/api";

const base = "/admin/test-bank/access-codes";

export function listPracticeAccessCodes(page = 0) {
  return apiFetch<PageResponse<PracticeAccessCodeSummary>>(`${base}?page=${page}&size=20`);
}

export function createPracticeAccessCode(input: CreatePracticeAccessCode) {
  return apiFetch<CreatedPracticeAccessCode>(base, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getPracticeAccessCode(id: string) {
  return apiFetch<PracticeAccessCodeDetail>(`${base}/${id}`);
}

export function revokePracticeAccessUser(codeId: string, userId: string) {
  return apiFetch<void>(`${base}/${codeId}/users/${userId}`, { method: "DELETE" });
}
