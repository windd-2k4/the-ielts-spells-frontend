/** Presentation of server assessment metadata; numeric mastery remains unchanged. */
export interface AssessmentEvidence {
  evidenceCount: number;
  confirmationEvidenceThreshold?: number;
  assessmentStatus?: "UNASSESSED" | "PROVISIONAL" | "ASSESSED";
}
export const confirmationCount = (s?: AssessmentEvidence) => s?.confirmationEvidenceThreshold ?? 5;
export const isProvisional = (s?: AssessmentEvidence) => !!s && s.evidenceCount>=2 && s.evidenceCount<confirmationCount(s);
export const hasReachedThreshold = (s: AssessmentEvidence | undefined, mastery: number, threshold=.75) =>
  !!s && s.evidenceCount>=confirmationCount(s) && mastery>=threshold;
export const supportLabel = (s: {evidenceSupportLevel?:string;evidenceSupportScore?:number;confidence:number}) => {
  const score=s.evidenceSupportScore ?? s.confidence;
  const level=s.evidenceSupportLevel ?? (score<.3 ? "LOW" : score<.7 ? "MEDIUM" : "HIGH");
  return level==="HIGH" ? "Cao" : level==="MEDIUM" ? "Vừa" : "Thấp";
};
