export interface AdaptiveReason {
  componentCode: string;
  componentName: string;
  mastery: number;
  evidenceSupportScore: number;
  evidenceSupportLevel: "LOW" | "MEDIUM" | "HIGH";
  evidenceCount: number;
  assessmentStatus: "UNASSESSED" | "PROVISIONAL" | "ASSESSED";
  daysSincePractice: number;
  reviewReason: string | null;
  weakness: number;
  impactWeight: number;
  reviewBonus: number;
  priorityScore: number;
  policyVersion: string;
  masteryVersion: string;
  skippedContent: {componentCode: string; contentMappingId: string | null; code: string}[];
  teacherReason: string | null;
}

export function adaptiveReasonText(value: {reason?: string; reasonDetails?: AdaptiveReason | null}): string {
  const r = value.reasonDetails;
  if (!r) return value.reason || "Đề xuất cũ chưa lưu giải thích chi tiết.";
  const support = {LOW: "thấp", MEDIUM: "vừa", HIGH: "cao"}[r.evidenceSupportLevel];
  const intro = r.assessmentStatus === "PROVISIONAL"
    ? `${r.componentName}: kết quả sơ bộ từ ${r.evidenceCount} câu, cần bổ sung bằng chứng.`
    : `${r.componentName}: mức thành thạo ước lượng ${Math.round(r.mastery * 100)}% từ ${r.evidenceCount} câu.`;
  return [intro, `Độ chắc chắn ${support}; ${r.daysSincePractice} ngày chưa luyện.`,
    r.reviewReason ? "Ôn lại kiến thức đã đạt ngưỡng để giữ nhịp học." : "",
    r.impactWeight > 1 ? "Dạng câu này có trọng số ưu tiên cao hơn trong chính sách hiện tại." : "",
    r.teacherReason ? `Giáo viên ưu tiên: ${r.teacherReason}` : "",
    r.skippedContent.length ? "Một số nội dung ưu tiên trước chưa có nhóm câu phù hợp, nên hệ thống chọn bài tiếp theo." : "",
  ].filter(Boolean).join(" ");
}

export const adaptiveSelectionLabels: Record<string,string> = {
  NO_EVIDENCE: "Chưa đủ bằng chứng để chọn bài luyện.",
  NO_CONTENT: "Chưa có nhóm câu đã xuất bản phù hợp với các kiến thức ưu tiên. Giáo viên cần bổ sung học liệu.",
  NO_PRIORITY: "Hiện chưa có kiến thức cần luyện hoặc đến lượt ôn lại.",
  LOCKED: "Giáo viên đang giữ bài ưu tiên trong thời gian đã chọn.",
  DISABLED: "Đề xuất học tập đang tạm tắt.",
};
