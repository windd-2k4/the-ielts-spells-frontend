import { apiFetch } from "@/lib/api";
import { getReadingAttempt, getReadingAttemptResult } from "@/features/reading/readingApi";
import { getWritingAttempt, getWritingAttemptResult } from "@/features/writing/writingApi";
import { getSpeakingAttempt, getSpeakingAttemptResult } from "@/features/speaking/speakingApi";
import type {
  DetailedPlacementReport,
  PlacementSurveyData,
  SkillReportSection,
  StudentPlacementTestRecord,
} from "./placementTestTypes";

export function roundIeltsBand(raw: number): number {
  const floor = Math.floor(raw);
  const remainder = raw - floor;
  if (remainder < 0.25) return floor;
  if (remainder < 0.75) return floor + 0.5;
  return floor + 1.0;
}

export function calculateRawToBand(rawCorrect: number, skill: "READING" | "LISTENING"): number {
  if (skill === "READING") {
    if (rawCorrect >= 39) return 9.0;
    if (rawCorrect >= 37) return 8.5;
    if (rawCorrect >= 35) return 8.0;
    if (rawCorrect >= 33) return 7.5;
    if (rawCorrect >= 30) return 7.0;
    if (rawCorrect >= 27) return 6.5;
    if (rawCorrect >= 23) return 6.0;
    if (rawCorrect >= 19) return 5.5;
    if (rawCorrect >= 15) return 5.0;
    if (rawCorrect >= 13) return 4.5;
    if (rawCorrect >= 10) return 4.0;
    if (rawCorrect >= 8) return 3.5;
    if (rawCorrect >= 6) return 3.0;
    if (rawCorrect >= 4) return 2.5;
    return 2.0;
  } else {
    // Listening
    if (rawCorrect >= 39) return 9.0;
    if (rawCorrect >= 37) return 8.5;
    if (rawCorrect >= 35) return 8.0;
    if (rawCorrect >= 32) return 7.5;
    if (rawCorrect >= 30) return 7.0;
    if (rawCorrect >= 26) return 6.5;
    if (rawCorrect >= 23) return 6.0;
    if (rawCorrect >= 18) return 5.5;
    if (rawCorrect >= 16) return 5.0;
    if (rawCorrect >= 13) return 4.5;
    if (rawCorrect >= 10) return 4.0;
    if (rawCorrect >= 8) return 3.5;
    if (rawCorrect >= 6) return 3.0;
    if (rawCorrect >= 4) return 2.5;
    return 2.0;
  }
}

export async function fetchCurrentPlacementTest(_studentId: string): Promise<StudentPlacementTestRecord | null> {
  return apiFetch<StudentPlacementTestRecord | null>("/student/placement-tests/current");
}

export async function startOrRestartPlacementTest(
  _studentId: string,
  survey: PlacementSurveyData
): Promise<StudentPlacementTestRecord> {
  return apiFetch<StudentPlacementTestRecord>("/student/placement-tests", {
    method: "POST",
    body: JSON.stringify(survey),
  });
}

export async function linkPlacementAttempt(
  placementTestId: string,
  skillKey: "reading" | "listening" | "writingT1" | "writingT2" | "speaking",
  attemptId: string
): Promise<void> {
  await apiFetch<void>(`/student/placement-tests/${placementTestId}/attempts`, {
    method: "POST",
    body: JSON.stringify({ part: skillKey, attemptId }),
  });
}

export async function getAttemptDetails(
  attemptId: string,
  skill?: "reading" | "listening" | "writing" | "speaking"
): Promise<{
  id: string;
  status: string;
  started_at?: string | null;
  submitted_at?: string | null;
  final_score?: number | null;
  auto_score?: number | null;
} | null> {
  // The backend owns attempt state; do not read business tables through Supabase.
  if (skill === "reading" || skill === "listening") {
    try {
      const att = await getReadingAttempt(attemptId, skill);
      const isDone = att.status !== "IN_PROGRESS";
      const result = isDone ? await getReadingAttemptResult(attemptId, skill) : null;
      return {
        id: att.attemptId,
        status: att.status,
        started_at: att.startedAt,
        submitted_at: result?.submittedAt ?? null,
        final_score: result?.autoScore ?? att.finalScore ?? att.autoScore,
        auto_score: result?.autoScore ?? att.autoScore,
      };
    } catch {}
  } else if (skill === "writing") {
    try {
      const att = await getWritingAttempt(attemptId);
      const isDone = att.status !== "IN_PROGRESS";
      const result = isDone ? await getWritingAttemptResult(attemptId) : null;
      return {
        id: att.attemptId,
        status: att.status,
        started_at: att.startedAt,
        submitted_at: result?.submittedAt ?? null,
        final_score: result?.overallBandTeacher ?? result?.overallBandAi ?? null,
        auto_score: null,
      };
    } catch {}
  } else if (skill === "speaking") {
    try {
      const att = await getSpeakingAttempt(attemptId);
      const isDone = att.status.toUpperCase() !== "IN_PROGRESS";
      const result = isDone ? await getSpeakingAttemptResult(attemptId) : null;
      const evaluation = result?.evaluations.find((item) => item.overallBandTeacher != null || item.overallBand != null);
      return {
        id: att.attemptId,
        status: att.status,
        started_at: att.startedAt,
        submitted_at: result?.submittedAt ?? null,
        final_score: evaluation?.overallBandTeacher ?? evaluation?.overallBand ?? null,
        auto_score: null,
      };
    } catch {}
  }
  return null;
}

function criteriaFromEvaluation(
  bands: Record<string, number>,
  feedback: Record<string, string>,
  fallbackBand: number,
): SkillReportSection["criteriaAnalysis"] {
  const keys = Array.from(new Set([...Object.keys(bands), ...Object.keys(feedback)]));
  if (keys.length === 0) {
    return [{
      criterion: "Kết quả chấm",
      score: fallbackBand,
      detailedFeedback: "Hệ thống đã ghi nhận band thực tế nhưng chưa có nhận xét chi tiết cho tiêu chí này.",
    }];
  }
  return keys.map((key) => ({
    criterion: key.replaceAll("_", " "),
    score: bands[key] ?? fallbackBand,
    detailedFeedback: feedback[key] || "Chưa có nhận xét chi tiết.",
  }));
}

function knowledgeFromImprovements(items: string[]) {
  const values = items.filter(Boolean);
  return (values.length ? values : ["Xem lại phản hồi chấm chi tiết và luyện lại phần còn yếu."])
    .map((description, index) => ({ title: `Ưu tiên ${index + 1}`, description }));
}

export async function evaluatePlacementTest(
  placement: StudentPlacementTestRecord
): Promise<StudentPlacementTestRecord> {
  if (
    !placement.readingAttemptId
    || !placement.listeningAttemptId
    || !placement.writingT1AttemptId
    || !placement.writingT2AttemptId
    || !placement.speakingAttemptId
  ) {
    throw new Error("Bạn cần hoàn thành đủ 5 phần thi trước khi tổng hợp kết quả.");
  }

  // 1. Reading
  let rCorrect = 0;
  if (placement.readingAttemptId) {
    const result = await getReadingAttemptResult(placement.readingAttemptId, "reading");
    rCorrect = result.correctCount;
  }
  const rBand = calculateRawToBand(rCorrect, "READING");

  const readingReport: SkillReportSection = {
    skill: "READING",
    band: rBand,
    overallComment: `Bạn trả lời đúng ${rCorrect}/40 câu Reading, tương ứng Band ${rBand.toFixed(1)}. Báo cáo chỉ sử dụng số câu đúng thực tế; hệ thống không tự suy đoán dạng bài yếu khi chưa có dữ liệu phân loại lỗi.`,
    criteriaAnalysis: [
      {
        criterion: "Độ chính xác tổng thể",
        score: rBand,
        detailedFeedback: `${rCorrect} câu đúng và ${40 - rCorrect} câu sai hoặc bỏ trống trên tổng số 40 câu.`,
      },
      {
        criterion: "Câu cần xem lại",
        badge: rCorrect < 40 ? "Cần cải thiện" : undefined,
        detailedFeedback: rCorrect < 40
          ? "Mở phần giải thích của bài Reading để xem đáp án, bằng chứng trong bài đọc và nguyên nhân từng câu sai."
          : "Bạn đã trả lời đúng toàn bộ câu hỏi Reading.",
      },
    ],
    knowledgeToLearn: [
      { title: "Đối chiếu câu sai", description: "Xem lại lời giải và vị trí bằng chứng của từng câu chưa đúng." },
      { title: "Luyện lại có chọn lọc", description: "Ưu tiên đúng dạng câu hỏi xuất hiện nhiều trong danh sách câu sai của bài vừa làm." },
    ],
  };

  // 2. Listening
  let lCorrect = 0;
  if (placement.listeningAttemptId) {
    const result = await getReadingAttemptResult(placement.listeningAttemptId, "listening");
    lCorrect = result.correctCount;
  }
  const lBand = calculateRawToBand(lCorrect, "LISTENING");

  const listeningReport: SkillReportSection = {
    skill: "LISTENING",
    band: lBand,
    overallComment: `Bạn trả lời đúng ${lCorrect}/40 câu Listening, tương ứng Band ${lBand.toFixed(1)}. Báo cáo chỉ sử dụng số câu đúng thực tế; hệ thống không gán nguyên nhân nghe sai khi chưa có dữ liệu review của từng câu.`,
    criteriaAnalysis: [
      {
        criterion: "Độ chính xác tổng thể",
        score: lBand,
        detailedFeedback: `${lCorrect} câu đúng và ${40 - lCorrect} câu sai hoặc bỏ trống trên tổng số 40 câu.`,
      },
      {
        criterion: "Câu cần nghe lại",
        badge: lCorrect < 40 ? "Cần cải thiện" : undefined,
        detailedFeedback: lCorrect < 40
          ? "Mở phần giải thích của bài Listening để nghe lại đoạn chứa đáp án và đối chiếu transcript của từng câu chưa đúng."
          : "Bạn đã trả lời đúng toàn bộ câu hỏi Listening.",
      },
    ],
    knowledgeToLearn: [
      { title: "Nghe lại câu sai", description: "Dùng transcript và lời giải để xác định chính xác đoạn âm thanh bị bỏ lỡ." },
      { title: "Luyện lại có chọn lọc", description: "Ưu tiên đúng dạng câu hỏi xuất hiện nhiều trong danh sách câu sai của bài vừa làm." },
    ],
  };

  // 3. Writing Task 1
  const w1Result = await getWritingAttemptResult(placement.writingT1AttemptId);
  const w1Text = w1Result.responses[0]?.text ?? "";
  const w1Words = w1Text.trim().split(/\s+/).filter(Boolean).length;
  const w1HasOverview = /overall|in general|to summarize|to sum up/i.test(w1Text);
  const w1Evaluation = w1Result.evaluations.find((item) => item.overallBandTeacher != null || item.overallBandAi != null);
  const w1Band = w1Evaluation?.overallBandTeacher ?? w1Evaluation?.overallBandAi;
  if (!w1Evaluation || w1Band == null) {
    throw new Error("Writing Task 1 đang được chấm. Hãy kiểm tra lại sau ít phút.");
  }

  const writingT1Report: SkillReportSection = {
    skill: "WRITING_T1",
    band: w1Band,
    overallComment: `Bài Writing Task 1 có ${w1Words} từ và được hệ thống chấm Band ${w1Band.toFixed(1)}. ${w1HasOverview ? "Bài có dấu hiệu nhận diện được đoạn Overview." : "Không tìm thấy cụm báo hiệu Overview trong nội dung đã nộp."}`,
    criteriaAnalysis: criteriaFromEvaluation(
      w1Evaluation.overallBandTeacher != null ? w1Evaluation.teacherCriterionBands : w1Evaluation.aiCriterionBands,
      w1Evaluation.aiCriterionFeedback,
      w1Band,
    ),
    knowledgeToLearn: knowledgeFromImprovements(
      w1Evaluation.teacherImprovements.length ? w1Evaluation.teacherImprovements : w1Evaluation.aiImprovements,
    ),
  };

  // 4. Writing Task 2
  const w2Result = await getWritingAttemptResult(placement.writingT2AttemptId);
  const w2Text = w2Result.responses[0]?.text ?? "";
  const w2Words = w2Text.trim().split(/\s+/).filter(Boolean).length;
  const w2Evaluation = w2Result.evaluations.find((item) => item.overallBandTeacher != null || item.overallBandAi != null);
  const w2Band = w2Evaluation?.overallBandTeacher ?? w2Evaluation?.overallBandAi;
  if (!w2Evaluation || w2Band == null) {
    throw new Error("Writing Task 2 đang được chấm. Hãy kiểm tra lại sau ít phút.");
  }

  const writingT2Report: SkillReportSection = {
    skill: "WRITING_T2",
    band: w2Band,
    overallComment: `Bài Writing Task 2 có ${w2Words} từ và được hệ thống chấm Band ${w2Band.toFixed(1)}. ${w2Words >= 250 ? "Bài đã đạt yêu cầu tối thiểu 250 từ." : "Bài chưa đạt yêu cầu tối thiểu 250 từ."}`,
    criteriaAnalysis: criteriaFromEvaluation(
      w2Evaluation.overallBandTeacher != null ? w2Evaluation.teacherCriterionBands : w2Evaluation.aiCriterionBands,
      w2Evaluation.aiCriterionFeedback,
      w2Band,
    ),
    knowledgeToLearn: knowledgeFromImprovements(
      w2Evaluation.teacherImprovements.length ? w2Evaluation.teacherImprovements : w2Evaluation.aiImprovements,
    ),
  };

  // 5. Speaking
  const speakingResult = await getSpeakingAttemptResult(placement.speakingAttemptId);
  const answeredSpeakingResponses = speakingResult.responses.filter((item) => item.audioUrl || item.transcript?.trim());
  const spkCount = answeredSpeakingResponses.length;
  const spkTotalWords = answeredSpeakingResponses.reduce(
    (total, item) => total + (item.transcript?.trim().split(/\s+/).filter(Boolean).length ?? 0),
    0,
  );
  const avgWords = spkCount > 0 ? spkTotalWords / spkCount : 0;
  const speakingEvaluation = speakingResult.evaluations.find(
    (item) => item.overallBandTeacher != null || item.overallBand != null,
  );
  const sBand = speakingEvaluation?.overallBandTeacher ?? speakingEvaluation?.overallBand;
  if (!speakingEvaluation || sBand == null) {
    throw new Error("Speaking đang được chấm. Hãy kiểm tra lại sau ít phút.");
  }

  const speakingReport: SkillReportSection = {
    skill: "SPEAKING",
    band: sBand,
    overallComment: `Bạn đã nộp ${spkCount} câu trả lời Speaking và được hệ thống chấm Band ${sBand.toFixed(1)}.${spkCount > 0 ? ` Transcript ghi nhận trung bình ${avgWords.toFixed(1)} từ cho mỗi câu có lời.` : ""}`,
    criteriaAnalysis: criteriaFromEvaluation(
      speakingEvaluation.overallBandTeacher != null
        ? {
            fluency: speakingEvaluation.fluencyBandTeacher ?? sBand,
            lexical: speakingEvaluation.lexicalBandTeacher ?? sBand,
            grammar: speakingEvaluation.grammarBandTeacher ?? sBand,
            pronunciation: speakingEvaluation.pronunciationBandTeacher ?? sBand,
          }
        : Object.fromEntries(Object.entries(speakingEvaluation.criteria).filter((entry): entry is [string, number] => entry[1] != null)),
      speakingEvaluation.overallBandTeacher != null
        ? speakingEvaluation.teacherCriteriaFeedback
        : speakingEvaluation.criteriaFeedback,
      sBand,
    ),
    knowledgeToLearn: knowledgeFromImprovements(
      speakingEvaluation.teacherImprovements.length
        ? speakingEvaluation.teacherImprovements
        : speakingEvaluation.improvements,
    ),
  };

  const detailedReport: DetailedPlacementReport = {
    reading: readingReport,
    listening: listeningReport,
    writingTask1: writingT1Report,
    writingTask2: writingT2Report,
    speaking: speakingReport,
  };

  const result = await apiFetch<{
    estimatedOverallBand: number;
    estimatedReadingBand: number;
    estimatedListeningBand: number;
    estimatedWritingBand: number;
    estimatedSpeakingBand: number;
    detailedReport: DetailedPlacementReport;
    completedAt: string;
  }>(`/student/placement-tests/${placement.id}/complete`, {
    method: "POST",
    body: JSON.stringify({ detailedReport }),
  });

  return {
    ...placement,
    status: "COMPLETED",
    estimatedOverallBand: result.estimatedOverallBand,
    estimatedReadingBand: result.estimatedReadingBand,
    estimatedListeningBand: result.estimatedListeningBand,
    estimatedWritingBand: result.estimatedWritingBand,
    estimatedSpeakingBand: result.estimatedSpeakingBand,
    detailedReport: result.detailedReport,
    completedAt: result.completedAt,
  };
}
