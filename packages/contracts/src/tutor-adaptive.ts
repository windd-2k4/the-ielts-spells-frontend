export interface TutorAdaptiveComponent {
  code: string; name: string; description: string; mastery: number | null;
  assessmentStatus: "UNASSESSED" | "PROVISIONAL" | "ASSESSED";
  evidenceCount: number; correctCount: number; evidenceSupport: number | null;
  supportKind: "EVIDENCE_SUPPORT_NOT_CALIBRATED"; supportLevel: string;
  thresholdReached: boolean; confirmationThreshold: number; modelVersion: string | null;
  assessedAt: string | null; questionTypeMappings: string[];
}
export interface TutorAdaptiveRecommendation {
  id: string; componentCode: string; title: string; status: "ACTIVE"; decisionSource: string;
  masteryAtDecision: number; evidenceAtDecision: number; priority: number | null; factors: Record<string, number>;
  policyVersion: string | null; modelVersion: string | null; officialReason: string; teacherReason: string | null;
  createdAt: string; questions: number; suggestedMinutes: number | null; href: "/student/journey?view=practice";
}
export interface TutorAdaptiveData {
  enabled: boolean; skill: "READING"; selectedComponent: string | null; componentTotal: number; componentsTruncated: boolean;
  components: TutorAdaptiveComponent[]; sourceAttempts: number; lastEvidenceAt: string | null;
  relationships: { from: string; to: string; type: string }[]; relationshipsTruncated: boolean;
  graphRole: "DESCRIPTIVE_ONLY_NOT_USED_IN_RANKING"; recommendation: TutorAdaptiveRecommendation | null;
  recommendationStatus: string; revision: string; numericPolicy: Record<string, unknown>; provenance: string[]; limitations: string[];
}
export interface TutorStudyGoal { overall: number | null; reading: number | null; href: "/student/settings" }
