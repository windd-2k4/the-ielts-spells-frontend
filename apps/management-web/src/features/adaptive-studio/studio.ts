import { useEffect, useRef, useState } from "react";
import { apiFetch } from "../../lib/api";

export const base = "/admin/adaptive-learning";
export const studio = `${base}/studio`;
export type Component = {
  code: string;
  name: string;
  description: string | null;
  skill: string;
  active: boolean;
  questionTypeMappings: number;
  questionMappings: number;
  contentMappings: number;
  learnersWithEvidence: number;
};
export type Relation = {
  prerequisiteCode: string;
  targetCode: string;
  relationType: "PREREQUISITE" | "SUPPORTS";
};
export type Graph = {
  enabled: boolean;
  components: Component[];
  relations: Relation[];
};
export type Policy = {
  modelVersion: string;
  threshold: number;
  retainedWeight: number | null;
  evidenceWeight: number | null;
  confidenceEvidenceCap: number;
  selectionRule: string;
  prerequisitesAffectSelection: boolean;
  editable: boolean;
  parameters: {algorithm:string;initialAlpha:number;minimumAlpha:number;decay:number;guessRates:Record<string,number>;typeWeights:Record<string,number>};
  confidenceKind: string;
  minimumAssessmentEvidence: number;
  confirmationEvidenceThreshold: number;
  assessmentPolicyVersion: string;
  availableVersions: string[];
};
export type Overview = {
  enabled: boolean;
  learnersWithEvidence: number;
  processedEvents: number;
  activeRecommendations: number;
  acceptedRecommendations: number;
  knowledgeComponents: number;
  mappedQuestionTypes: number;
  activeContentMappings: number;
};
export type Activity = {
  id: string;
  componentCode: string;
  componentName: string;
  title: string;
  targetType:
    | "PRACTICE_FILTER"
    | "TEST_VERSION"
    | "EXERCISE_TEMPLATE"
    | "LEARNING_RESOURCE";
  targetId: string | null;
  href: string;
  durationMinutes: number | null;
  difficulty: "EASY" | "MEDIUM" | "HARD" | null;
  priority: number;
  active: boolean;
  availableContents: number | null;
  availability: string;
};
export type TestOption = {
  id: string;
  versionId: string;
  title: string;
  questionTypes: string[];
  ready: boolean;
};
export type Question = {
  key: string;
  number: number;
  type: string;
  prompt: string;
  componentCode: string | null;
  explicit: boolean;
};
export type MatrixState = {
  modelVersion?: string;
  confirmationEvidenceThreshold?: number;
  assessmentStatus?: "UNASSESSED" | "PROVISIONAL" | "ASSESSED";
  learnerId: string;
  componentCode: string;
  mastery: number;
  confidence: number;
  evidenceCount: number;
  correctCount: number;
  updatedAt: string;
};
export type Evidence = {
  attemptId: string;
  testVersionId: string;
  title: string;
  questionKey: string;
  questionType: string;
  componentCode: string | null;
  correct: boolean | null;
  answered: boolean;
  source: string;
  occurredAt: string;
};
export type Decision = {
  id: string;
  componentCode: string;
  componentName: string;
  title: string;
  reason: string;
  reasonDetails?: import("@ielts/contracts").AdaptiveReason | null;
  status: string;
  decisionSource: string;
  modelVersion: string;
  masteryAtDecision: number;
  confidenceAtDecision: number;
  confirmationEvidenceThreshold?: number;
  evidenceCountAtDecision?: number;
  durationMinutes: number | null;
  difficulty: string | null;
  sourceAttemptId: string | null;
  practiceAttemptId: string | null;
  createdAt: string;
  acceptedAt: string | null;
  completedAt: string | null;
  masteryBefore: number | null;
  masteryAfter: number | null;
  currentMappingPriority: number | null;
};
export type Audit = {
  id: string;
  actorId: string;
  action: string;
  objectType: string;
  objectKey: string;
  summary: string;
  beforeValue: Record<string, unknown> | null;
  afterValue: Record<string, unknown> | null;
  occurredAt: string;
};
export type Simulation = {
  modelVersion: string;
  threshold: number;
  retainedWeight: number | null;
  evidenceWeight: number | null;
  steps: {
    step: number;
    correct: boolean | null;
    mastery: number;
    confidence: number;
    evidenceCount: number;
    eligible: boolean;
    confirmationEvidenceThreshold?: number;
    assessmentStatus?: string;
    thresholdReached?: boolean;
  }[];
  activityTitle: string | null;
  componentActive: boolean;
  explanation: string;
};
export function useStudioData<T>(
  path: string | null,
  revision = 0,
  method = "GET",
) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const previousPath = useRef<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    if (previousPath.current !== path) setData(undefined);
    previousPath.current = path;
    setError("");
    if (!path) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void apiFetch<T>(path, { signal: controller.signal, method })
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch((value: unknown) => {
        if (!controller.signal.aborted)
          setError(
            value instanceof Error ? value.message : "Không tải được dữ liệu.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [path, revision, method]);
  return { data, loading, error };
}
export const percent = (value: number | null | undefined) =>
  value == null ? "—" : `${Math.round(value * 100)}%`;
export const date = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";
export const statusLabels: Record<string, string> = {
  ACTIVE: "Đang ưu tiên",
  COMPLETED: "Hoàn thành",
  SUPERSEDED: "Đã thay thế",
  DISMISSED: "Đã bỏ qua",
  ACCEPTED: "Đã tiếp nhận",
  AUTOMATIC: "Tự động",
  MANUAL: "Can thiệp",
  RECALCULATED: "Tính lại",
  AVAILABLE: "Có nội dung",
  NO_CONTENT: "Chưa có đề phù hợp",
  UNVERIFIED: "Chưa xác minh bộ lọc",
  REFERENCE: "Liên kết tham khảo",
  CREATE: "Tạo mới",
  UPDATE: "Cập nhật",
  REMOVE: "Gỡ liên kết",
};
