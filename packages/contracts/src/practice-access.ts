export type PracticeCodeKind = "CLASS" | "INTERNAL";

export interface PracticeAccessStatus {
  hasAccess: boolean;
  className: string | null;
  kind: PracticeCodeKind | null;
  expiresAt: string | null;
}

export interface PracticeAccessCodeSummary {
  id: string;
  codePrefix: string;
  className: string;
  kind: PracticeCodeKind;
  durationMonths: number | null;
  maxUsers: number;
  activeUsers: number;
  firstActivatedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface PracticeAccessCodeUser {
  userId: string;
  fullName: string;
  email: string | null;
  redeemedAt: string;
  revokedAt: string | null;
}

export interface PracticeAccessCodeDetail {
  details: PracticeAccessCodeSummary;
  users: PracticeAccessCodeUser[];
}

export interface CreatedPracticeAccessCode {
  details: PracticeAccessCodeSummary;
  code: string;
}

export interface CreatePracticeAccessCode {
  className: string;
  kind: PracticeCodeKind;
  durationMonths: number | null;
  maxUsers: number;
}
