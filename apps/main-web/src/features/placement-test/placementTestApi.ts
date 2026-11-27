import { supabase } from "@/lib/supabase";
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

export async function fetchCurrentPlacementTest(studentId: string): Promise<StudentPlacementTestRecord | null> {
  const { data, error } = await supabase
    .from("student_placement_tests")
    .select("*")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error("Không thể tải bài test đầu vào: " + error.message);
  if (!data) return null;

  // Merge cached attempt IDs if any
  let readingAttemptId = data.reading_attempt_id;
  let listeningAttemptId = data.listening_attempt_id;
  let writingT1AttemptId = data.writing_t1_attempt_id;
  let writingT2AttemptId = data.writing_t2_attempt_id;
  let speakingAttemptId = data.speaking_attempt_id;

  if (typeof window !== "undefined") {
    try {
      const cacheKey = `placement-attempts-${data.id}`;
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "{}");
      if (cached.reading_attempt_id) readingAttemptId = cached.reading_attempt_id;
      if (cached.listening_attempt_id) listeningAttemptId = cached.listening_attempt_id;
      if (cached.writing_t1_attempt_id) writingT1AttemptId = cached.writing_t1_attempt_id;
      if (cached.writing_t2_attempt_id) writingT2AttemptId = cached.writing_t2_attempt_id;
      if (cached.speaking_attempt_id) speakingAttemptId = cached.speaking_attempt_id;
    } catch {}
  }

  return {
    id: data.id,
    studentId: data.student_id,
    status: data.status,
    targetBand: Number(data.target_band || 6.5),
    examDate: data.exam_date,
    studyHoursPerWeek: data.study_hours_per_week || 10,
    readingAttemptId,
    listeningAttemptId,
    writingT1AttemptId,
    writingT2AttemptId,
    speakingAttemptId,
    estimatedOverallBand: data.estimated_overall_band ? Number(data.estimated_overall_band) : null,
    estimatedReadingBand: data.estimated_reading_band ? Number(data.estimated_reading_band) : null,
    estimatedListeningBand: data.estimated_listening_band ? Number(data.estimated_listening_band) : null,
    estimatedWritingBand: data.estimated_writing_band ? Number(data.estimated_writing_band) : null,
    estimatedSpeakingBand: data.estimated_speaking_band ? Number(data.estimated_speaking_band) : null,
    detailedReport: data.detailed_report as DetailedPlacementReport | null,
    startedAt: data.started_at,
    completedAt: data.completed_at,
  };
}

export async function startOrRestartPlacementTest(
  studentId: string,
  survey: PlacementSurveyData
): Promise<StudentPlacementTestRecord> {
  // Update student profile with target band and exam date
  await supabase
    .from("student_profiles")
    .update({
      target_band: survey.targetBand,
      planned_exam_date: survey.examDate || null,
      exam_plan_status: survey.examDate ? "PLANNED" : "NONE",
    })
    .eq("user_id", studentId);

  // Insert a new placement test record
  const { data, error } = await supabase
    .from("student_placement_tests")
    .insert({
      student_id: studentId,
      status: "IN_PROGRESS",
      target_band: survey.targetBand,
      exam_date: survey.examDate || null,
      study_hours_per_week: survey.studyHoursPerWeek,
      started_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    throw new Error("Không thể khởi tạo bài kiểm tra đầu vào: " + error.message);
  }

  return {
    id: data.id,
    studentId: data.student_id,
    status: data.status,
    targetBand: Number(data.target_band),
    examDate: data.exam_date,
    studyHoursPerWeek: data.study_hours_per_week,
    readingAttemptId: data.reading_attempt_id,
    listeningAttemptId: data.listening_attempt_id,
    writingT1AttemptId: data.writing_t1_attempt_id,
    writingT2AttemptId: data.writing_t2_attempt_id,
    speakingAttemptId: data.speaking_attempt_id,
    estimatedOverallBand: null,
    estimatedReadingBand: null,
    estimatedListeningBand: null,
    estimatedWritingBand: null,
    estimatedSpeakingBand: null,
    detailedReport: null,
    startedAt: data.started_at,
    completedAt: null,
  };
}

export async function linkPlacementAttempt(
  placementTestId: string,
  skillKey: "reading" | "listening" | "writingT1" | "writingT2" | "speaking",
  attemptId: string
): Promise<void> {
  const columnMap = {
    reading: "reading_attempt_id",
    listening: "listening_attempt_id",
    writingT1: "writing_t1_attempt_id",
    writingT2: "writing_t2_attempt_id",
    speaking: "speaking_attempt_id",
  };

  const column = columnMap[skillKey];
  if (typeof window !== "undefined") {
    try {
      const cacheKey = `placement-attempts-${placementTestId}`;
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "{}");
      cached[column] = attemptId;
      localStorage.setItem(cacheKey, JSON.stringify(cached));
    } catch {}
  }
  const { error } = await supabase
    .from("student_placement_tests")
    .update({ [column]: attemptId, updated_at: new Date().toISOString() })
    .eq("id", placementTestId);

  if (error) {
    throw new Error("Không thể liên kết phần thi với bài test đầu vào: " + error.message);
  }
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
  try {
    const { data } = await supabase
      .from("test_attempts")
      .select("id, status, started_at, submitted_at, final_score, auto_score")
      .eq("id", attemptId)
      .maybeSingle();
    if (data) return data;
  } catch {}

  // Fallback to backend API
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

  // Overall calculations
  const writingOverallBand = roundIeltsBand((w1Band + 2 * w2Band) / 3);
  const overallBand = roundIeltsBand((rBand + lBand + writingOverallBand + sBand) / 4);

  const detailedReport: DetailedPlacementReport = {
    reading: readingReport,
    listening: listeningReport,
    writingTask1: writingT1Report,
    writingTask2: writingT2Report,
    speaking: speakingReport,
  };

  // Update placement record with final evaluation
  const nowIso = new Date().toISOString();
  const { error: placementUpdateError } = await supabase
    .from("student_placement_tests")
    .update({
      status: "COMPLETED",
      estimated_overall_band: overallBand,
      estimated_reading_band: rBand,
      estimated_listening_band: lBand,
      estimated_writing_band: writingOverallBand,
      estimated_speaking_band: sBand,
      detailed_report: detailedReport,
      completed_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", placement.id);

  if (placementUpdateError) {
    throw new Error("Không thể lưu kết quả test đầu vào: " + placementUpdateError.message);
  }

  // Sync back to student profile
  const { error: profileUpdateError } = await supabase
    .from("student_profiles")
    .update({
      current_band: overallBand,
      target_band: placement.targetBand,
      target_reading_band: placement.targetBand,
      target_listening_band: placement.targetBand,
      target_writing_band: placement.targetBand,
      target_speaking_band: placement.targetBand,
    })
    .eq("user_id", placement.studentId);

  if (profileUpdateError) {
    throw new Error("Đã chấm xong nhưng chưa thể đồng bộ hồ sơ học tập: " + profileUpdateError.message);
  }

  return {
    ...placement,
    status: "COMPLETED",
    estimatedOverallBand: overallBand,
    estimatedReadingBand: rBand,
    estimatedListeningBand: lBand,
    estimatedWritingBand: writingOverallBand,
    estimatedSpeakingBand: sBand,
    detailedReport,
    completedAt: nowIso,
  };
}
