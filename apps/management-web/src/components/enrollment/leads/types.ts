import type { ConsultingLead } from "../AdmissionsLeads";

export type LeadStatus = ConsultingLead["status"];
export type StatusFilter = LeadStatus | "ALL";
export type WorkspaceSubTab = "leads" | "schedule";

export interface PipelineCounts {
  ALL: number;
  NEW: number;
  CONTACTED: number;
  QUALIFIED: number;
  CONVERTED: number;
  LOST: number;
}

export const STAGE_LABELS: Record<LeadStatus, string> = {
  NEW: "Mới tiếp nhận",
  CONTACTED: "Đã liên hệ",
  QUALIFIED: "Đủ điều kiện",
  CONVERTED: "Đã nhập học",
  LOST: "Không theo đuổi",
};

export const STAGE_INDICATOR: Record<
  LeadStatus,
  { dotClass: string; textClass: string; avatarClass: string }
> = {
  NEW: {
    dotClass: "bg-primary",
    textClass: "text-on-surface",
    avatarClass: "bg-primary-fixed/70 text-on-primary-fixed-variant border-primary/20",
  },
  CONTACTED: {
    dotClass: "bg-amber-500",
    textClass: "text-on-surface",
    avatarClass: "bg-amber-100/80 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/60",
  },
  QUALIFIED: {
    dotClass: "bg-emerald-600",
    textClass: "text-emerald-800 dark:text-emerald-300",
    avatarClass: "bg-emerald-100/80 text-emerald-900 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800/60",
  },
  CONVERTED: {
    dotClass: "bg-violet-600",
    textClass: "text-violet-800 dark:text-violet-300",
    avatarClass: "bg-violet-100/80 text-violet-900 border-violet-200 dark:bg-violet-950/50 dark:text-violet-200 dark:border-violet-800/60",
  },
  LOST: {
    dotClass: "bg-outline",
    textClass: "text-on-surface-variant",
    avatarClass: "bg-surface-container text-on-surface-variant border-outline-variant/60",
  },
};

export const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "KH";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function bandGapLabel(currentBand: number | null, targetBand: number | null): string | null {
  if (currentBand == null || targetBand == null) return null;
  const gap = targetBand - currentBand;
  if (gap <= 0) return "Đạt mục tiêu";
  return `+${gap.toFixed(1)} band`;
}
