export interface AdaptiveKnowledgeState {
  componentCode: string;
  componentName: string;
  skill: string;
  masteryProbability: number;
  confidence: number;
  evidenceCount: number;
  correctCount: number;
  modelVersion: string;
  lastEvidenceAt: string | null;
}

export interface AdaptiveRecommendationHistory {
  id: string;
  componentCode: string;
  title: string;
  reason: string;
  status: "ACTIVE" | "SUPERSEDED" | "ACCEPTED" | "COMPLETED" | "DISMISSED";
  sourceAttemptId: string;
  modelVersion: string;
  createdAt: string;
  href: string;
  decisionSource: "AUTOMATIC" | "MANUAL" | "RECALCULATED";
  acceptedAt: string | null;
  practiceAttemptId: string | null;
  completedAt: string | null;
  masteryBefore: number | null;
  masteryAfter: number | null;
}

export interface AdaptiveLearnerProfile {
  enabled: boolean;
  learnerId: string;
  knowledgeStates: AdaptiveKnowledgeState[];
  recommendations: AdaptiveRecommendationHistory[];
  recentMistakes: Array<{
    attemptId: string;
    testTitle: string;
    questionKey: string;
    questionType: string;
    submittedAt: string;
  }>;
}

export const adaptiveQuestionLabels: Record<string, string> = {
  MATCHING_HEADINGS: "Ghép tiêu đề",
  MATCHING_INFORMATION: "Ghép thông tin",
  MATCHING_FEATURES: "Ghép đặc điểm",
  MATCHING_SENTENCE_ENDINGS: "Ghép phần cuối câu",
  MULTIPLE_CHOICE: "Trắc nghiệm",
  MULTIPLE_ANSWERS: "Chọn nhiều đáp án",
  FILL_IN_BLANK: "Điền từ",
  DIAGRAM_LABELING: "Điền nhãn sơ đồ",
  TRUE_FALSE_NOT_GIVEN: "Đúng / Sai / Không có thông tin",
  YES_NO_NOT_GIVEN: "Có / Không / Không có thông tin",
  SENTENCE_COMPLETION: "Hoàn thành câu",
  SUMMARY_COMPLETION: "Hoàn thành tóm tắt",
  SHORT_ANSWER: "Trả lời ngắn",
  NOTE_COMPLETION: "Hoàn thành ghi chú",
  TABLE_COMPLETION: "Hoàn thành bảng",
  FLOW_CHART_COMPLETION: "Hoàn thành lưu đồ",
  DIAGRAM_LABEL_COMPLETION: "Điền nhãn sơ đồ",
};

export interface AdaptiveJourneySkill {
  code: string;
  name: string;
  description: string | null;
  skill: string;
  active: boolean;
}
export interface AdaptiveJourney {
  profile: AdaptiveLearnerProfile;
  nextPractice: {
    id: string;
    componentCode: string;
    componentName: string;
    masteryProbability: number;
    confidence: number;
    evidenceCount: number;
    title: string;
    reason: string;
    durationMinutes: number | null;
    difficulty: string | null;
    href: string;
    createdAt: string;
  } | null;
  graph: {
    components: AdaptiveJourneySkill[];
    relations: {
      prerequisiteCode: string;
      targetCode: string;
      relationType: "PREREQUISITE" | "SUPPORTS";
    }[];
    threshold: number;
    modelVersion: string;
  };
}
export type AdaptiveMistakeGrouping =
  | "COMPONENT"
  | "QUESTION_TYPE"
  | "ATTEMPT"
  | "RECENT"
  | "SKILL";
export interface AdaptiveMistakeGroup {
  key: string;
  label: string;
  mistakeCount: number;
  latestAt: string;
}
export interface AdaptiveMistake {
  attemptId: string;
  questionKey: string;
  questionType: string;
  componentCode: string | null;
  componentName: string | null;
  testTitle: string;
  submittedAt: string;
}
export interface AdaptiveQuestionReview {
  attemptId: string;
  questionKey: string;
  questionNo: number;
  prompt: string;
  answer: Record<string, unknown>;
  correctAnswers: string[];
  explanation: string | null;
  reasoningSteps: string[];
  resultVisible: boolean;
}
export interface AdaptiveJourneyDecision {
  id: string;
  componentCode: string;
  componentName: string;
  title: string;
  reason: string;
  status: string;
  decisionSource: string;
  modelVersion: string;
  masteryAtDecision: number;
  confidenceAtDecision: number;
  durationMinutes: number | null;
  difficulty: string | null;
  sourceAttemptId: string | null;
  practiceAttemptId: string | null;
  createdAt: string;
  acceptedAt: string | null;
  completedAt: string | null;
  masteryBefore: number | null;
  masteryAfter: number | null;
}
