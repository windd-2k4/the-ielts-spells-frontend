import { useState } from "react";
import { createRoot } from "react-dom/client";
import "@ielts/design-tokens/theme.css";
import "../../src/styles.css";
import { WritingWordReviewModal, type TeacherAnnotation, type WritingEvaluation } from "../../src/components/writing/WritingWordReviewModal";

// Explicit local fixture: no API calls, auth bypass, or production data mutations.
const prompt = "The chart shows the percentages of students who travelled to campus by car, bus and bicycle in 2010, 2015 and 2020. Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.";
const essay = [
  "The bar chart compares the proportions of students using three types of transport to reach campus in 2010, 2015 and 2020.",
  "Overall, cars remained the most common means of transport throughout the period, although their share declined. By contrast, cycling have become more popular, while the proportion of bus users fell slightly.",
  "In 2010, half of the students travelled by car, compared with 40% who used the bus and only 10% who cycled. Five years later, the figure for cars had dropped to 45%. Bus travel also decreased, reaching 38%, whereas the share of cyclists rose to 17%.",
  "By 2020, car use had fallen further to 40%, but it was still five percentage points higher than bus use. Meanwhile, the percentage travelling by bicycle increased by 15 percent over the decade, ending at 25%. This means that one in four students cycled to campus at the end of the period, compared with one in ten at the beginning.",
].join("\n\n");
const annotation = (id: string, quote: string, replacement: string, criterion: string, comment: string): TeacherAnnotation => {
  const start = essay.indexOf(quote);
  if (start < 0) throw new Error(`Fixture quote is missing: ${quote}`);
  return { id, start, end: start + quote.length, selectedText: quote, replacement, criterion, comment, kind: "REPLACE", severity: "SUGGESTION" };
};
const initialAnnotations = [
  annotation("demo-grammar", "cycling have become", "cycling has become", "grammatical_range_accuracy", "Chủ ngữ “cycling” là danh động từ số ít; dùng “has become” để bảo đảm hòa hợp chủ ngữ và động từ."),
  annotation("demo-data", "increased by 15 percent", "increased by 15 percentage points", "task_achievement", "Từ 10% lên 25% là tăng 15 điểm phần trăm. Dùng “percentage points” để mô tả đúng chênh lệch trên biểu đồ."),
];
const initialBands = { task_achievement: "6.5", coherence_cohesion: "7.0", lexical_resource: "6.5", grammatical_range_accuracy: "6.5" };
const initialFeedback = {
  task_achievement: "Có overview rõ và số liệu chính khớp biểu đồ. Cần phân biệt phần trăm với điểm phần trăm khi mô tả mức tăng từ 10% lên 25%.",
  coherence_cohesion: "Bố cục introduction – overview – details hợp lý. Các mốc thời gian và phép so sánh giúp người đọc theo dõi xu hướng.",
  lexical_resource: "Dùng phù hợp các cụm “remained the most common” và “fell slightly”. Chỉnh cách diễn đạt mức thay đổi để tăng độ chính xác.",
  grammatical_range_accuracy: "Có câu ghép và mệnh đề tương phản. Sửa “cycling have become” thành “cycling has become”; kiểm tra hòa hợp chủ ngữ – động từ.",
};
const evaluation: WritingEvaluation = {
  id: "paper-review-demo", studentName: "Học viên minh họa", studentCode: "DEMO-001", testTitle: "Campus transport · Task 1", taskKey: "task_1", taskType: "academic_task_1",
  essayText: essay, attemptOrigin: "SELF_PRACTICE", courseCode: null, courseName: null, courseSkillPair: null,
  status: "AI_COMPLETED", teacherStatus: "REVIEWED", overallBandAi: 7, overallBandTeacher: 6.5,
  criteria: Object.fromEntries(Object.entries(initialBands).map(([key, value]) => [key, { aiBand: key === "grammatical_range_accuracy" ? 6.5 : 7, teacherBand: Number(value), aiFeedback: initialFeedback[key as keyof typeof initialFeedback], teacherFeedback: initialFeedback[key as keyof typeof initialFeedback] }])),
  aiStrengths: ["Overview nêu được hai xu hướng chính."], aiImprovements: ["Kiểm tra cách diễn đạt thay đổi theo điểm phần trăm."],
  strengths: ["Overview rõ, chọn đúng số liệu nổi bật."], improvements: ["Chỉnh đơn vị so sánh và hòa hợp chủ ngữ – động từ."], errorMessage: null, createdAt: "2026-12-04T02:00:00Z",
  teacherEditedText: essay, teacherEditedHtml: null, teacherAnnotations: initialAnnotations, teacherRevision: 1,
  taskContext: { promptHtml: prompt, imageUrl: new URL("./chart.svg", window.location.href).href, imageAltText: "Biểu đồ dữ liệu minh họa: Car 50–45–40%, Bus 40–38–35%, Bicycle 10–17–25%, năm 2010–2015–2020." },
};

function Preview() {
  const [editedText, setEditedText] = useState(essay);
  const [editedHtml, setEditedHtml] = useState("");
  const [annotations, setAnnotations] = useState(initialAnnotations);
  const [bands, setBands] = useState<Record<string, string>>(initialBands);
  const [feedback, setFeedback] = useState<Record<string, string>>(initialFeedback);
  const [strengths, setStrengths] = useState(evaluation.strengths.join("\n"));
  const [improvements, setImprovements] = useState(evaluation.improvements.join("\n"));
  const [notice, setNotice] = useState("DEMO · Dữ liệu minh họa · Chỉ lưu trong bộ nhớ · Chưa công bố");
  const overallBand = (Math.round(Object.values(bands).reduce((sum, value) => sum + Number(value), 0) / 4 * 2) / 2).toFixed(1);
  return <>
    <WritingWordReviewModal isOpen onClose={() => setNotice("Bản demo đang mở để xem trước; không có dữ liệu thật được thay đổi.")} evaluation={evaluation} prompt={prompt}
      editedText={editedText} setEditedText={setEditedText} editedHtml={editedHtml} setEditedHtml={setEditedHtml}
      annotations={annotations} setAnnotations={setAnnotations} draftStatus="saved" overallBand={overallBand} bands={bands} setBands={setBands}
      feedback={feedback} setFeedback={setFeedback} strengths={strengths} setStrengths={setStrengths} improvements={improvements} setImprovements={setImprovements}
      gradingDirty={false} gradingComplete missingCriteriaCount={0} saving={false} published={false}
      onSave={async () => setNotice("DEMO · Thao tác chỉ áp dụng trong bộ nhớ · Không gọi API, không công bố thật")}/>
    <div role="status" style={{ position: "fixed", zIndex: 100, bottom: 0, left: 0, right: 0, padding: "5px 16px", background: "#fff8e8", color: "#71501b", borderTop: "1px solid #e8d5a5", font: "600 11px Segoe UI, sans-serif", textAlign: "center" }}>{notice}</div>
  </>;
}

createRoot(document.getElementById("root")!).render(<Preview />);
