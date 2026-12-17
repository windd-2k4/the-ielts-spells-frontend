"use client";

import type { TutorLearningAnalysis, TutorAnalysisAccuracy } from "@ielts/contracts";
import styles from "./TutorAnalysisCards.module.css";

const count = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const list = (v: unknown, check: (item: unknown) => boolean) => Array.isArray(v) && v.every(check);
const numeric = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 9);
const date = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const link = (v: unknown) => typeof v === "string" && /^\/student\/(?:reading|listening|writing|speaking)\/attempts\/[a-f0-9-]{36}\/result$/.test(v);
const accuracy = (v: unknown) => record(v) && count(v.correct) && count(v.incorrect) && count(v.unknown) &&
  (v.percent === null ? v.correct + v.incorrect === 0 : typeof v.percent === "number" && Number.isFinite(v.percent) && v.percent >= 0 && v.percent <= 100 && v.correct + v.incorrect > 0);

/** Validate only structured server output. Never parse a model's Markdown/JSON into charts or actions. */
export function isTutorLearningAnalysis(v: unknown): v is TutorLearningAnalysis {
  return record(v) && date(v.from) && date(v.toExclusive) && v.timezone === "Asia/Ho_Chi_Minh" && v.snapshotScope === "CURRENT_STATE" &&
    count(v.attemptCount) && count(v.attemptLimit) && typeof v.truncated === "boolean" &&
    record(v.recordedTime) && (v.recordedTime.seconds === null || count(v.recordedTime.seconds)) && count(v.recordedTime.attempts) &&
    list(v.skills, s => record(s) && typeof s.skill === "string" && count(s.attempts) && accuracy(s.accuracy)) &&
    list(v.questionTypes, q => record(q) && typeof q.skill === "string" && typeof q.type === "string" && accuracy(q.accuracy)) &&
    list(v.completions, d => record(d) && date(d.date) && count(d.attempts)) &&
    list(v.sources, s => record(s) && typeof s.attemptId === "string" && typeof s.skill === "string" && date(s.date) && link(s.href)) &&
    list(v.assessments, s => record(s) && typeof s.attemptId === "string" && typeof s.skill === "string" && typeof s.scope === "string" && ["EXISTING_AI", "PUBLISHED_TEACHER"].includes(String(s.source)) && typeof s.band === "number" && numeric(s.band) && link(s.href)) &&
    list(v.courses, c => record(c) && typeof c.courseId === "string" && typeof c.skillPair === "string" && count(c.completedSessions) && count(c.totalSessions) && c.href === `/student/courses/${c.courseId}` && /^[a-f0-9-]{36}$/.test(c.courseId)) &&
    record(v.assignments) && count(v.assignments.available) && count(v.assignments.submitted) && v.assignments.href === "/student/assignments" &&
    record(v.vocabulary) && count(v.vocabulary.total) && count(v.vocabulary.scheduled) && (v.vocabulary.due === null || count(v.vocabulary.due)) && count(v.vocabulary.reviewsInWindow) && v.vocabulary.href === "/student/flashcards" &&
    record(v.goals) && [v.goals.overall, v.goals.listening, v.goals.reading, v.goals.writing, v.goals.speaking].every(numeric) && v.goals.href === "/student/settings" &&
    list(v.provenance, s => typeof s === "string") && list(v.limitations, s => typeof s === "string");
}

function percent(a: TutorAnalysisAccuracy) { return a.percent === null ? "Chưa có dữ liệu" : `${a.percent.toLocaleString("vi-VN")}%`; }
const skillLabels: Record<string, string> = { READING: "Reading", LISTENING: "Listening", WRITING: "Writing", SPEAKING: "Speaking" };
const questionLabels: Record<string, string> = { TRUE_FALSE_NOT_GIVEN: "True / False / Not Given", MULTIPLE_CHOICE: "Trắc nghiệm", MATCHING_HEADINGS: "Nối tiêu đề", SENTENCE_COMPLETION: "Điền câu", SUMMARY_COMPLETION: "Điền tóm tắt" };
const openSource = () => window.dispatchEvent(new Event("spellie-open-source"));

export function TutorAnalysisCards({ value }: { value: unknown }) {
  if (!isTutorLearningAnalysis(value)) return <p role="alert">Chưa xác minh được số liệu phân tích. Hãy tải lại ngữ cảnh.</p>;
  const a = value, max = Math.max(1, ...a.completions.map(d => d.attempts));
  return <section className={styles.analysis} aria-label="Phân tích học tập từ Backend" data-testid="learning-analysis">
    <header><strong>Số liệu học tập của bạn</strong><span>{a.from} → trước {a.toExclusive} · {a.timezone}</span></header>
    <p>{a.attemptCount} lượt hoàn tất được phép xem{a.truncated ? ` · mẫu tối đa ${a.attemptLimit} lượt gần nhất` : ""}. Số liệu Backend · nội dung AI được hiển thị riêng trong hội thoại.</p>
    <p>Thời lượng làm bài đã ghi nhận: {a.recordedTime.seconds === null ? "chưa có dữ liệu" : `${a.recordedTime.seconds.toLocaleString("vi-VN")} giây từ ${a.recordedTime.attempts}/${a.attemptCount} lượt trong mẫu`}; không phải toàn bộ thời gian học.</p>
    {!a.attemptCount && <p role="status">Chưa có bài làm đủ điều kiện trong khoảng thời gian này.</p>}
    <div className={styles.skills}>{a.skills.map(s => <div key={s.skill}><strong>{skillLabels[s.skill] ?? s.skill}</strong><span>{s.attempts} lượt</span>{["READING", "LISTENING"].includes(s.skill) && <><b>{percent(s.accuracy)}</b><small>{s.accuracy.correct} đúng / {s.accuracy.correct + s.accuracy.incorrect} đã chấm · {s.accuracy.unknown} chưa có kết quả</small></>}</div>)}</div>
    <details><summary>Biểu đồ hoạt động và phân bố lỗi</summary>
      <figure><figcaption>Lượt hoàn tất theo ngày · không phải xu hướng năng lực</figcaption><div className={styles.chart} role="img" aria-label={`${a.attemptCount} lượt hoàn tất trong ${a.completions.length} ngày`}>{a.completions.map(d => <span key={d.date} title={`${d.date}: ${d.attempts} lượt`} style={{ height: `${d.attempts / max * 100}%` }} />)}</div></figure>
      <div className={styles.table}><table><caption>Dữ liệu biểu đồ theo ngày</caption><thead><tr><th>Ngày</th><th>Lượt hoàn tất</th></tr></thead><tbody>{a.completions.map(d => <tr key={d.date}><td>{d.date}</td><td>{d.attempts}</td></tr>)}</tbody></table></div>
      {!!a.questionTypes.length && <div className={styles.table}><table><caption>Độ chính xác và phân bố sai theo dạng câu · chỉ câu thuộc lượt đã chọn</caption><thead><tr><th>Kỹ năng / dạng câu</th><th>Đúng</th><th>Sai</th><th>Chưa chấm</th><th>Accuracy</th></tr></thead><tbody>{a.questionTypes.map(q => <tr key={`${q.skill}/${q.type}`}><td>{skillLabels[q.skill]} · {questionLabels[q.type] ?? q.type.replaceAll("_", " ").toLowerCase()}</td><td>{q.accuracy.correct}</td><td>{q.accuracy.incorrect}</td><td>{q.accuracy.unknown}</td><td>{percent(q.accuracy)}</td></tr>)}</tbody></table></div>}
    </details>
    <details><summary>Band hiện có và bài làm nguồn</summary>
      {!a.assessments.length && <p>Chưa có band Writing/Speaking đủ điều kiện trong mẫu gần đây.</p>}
      {a.assessments.map((s, i) => <p key={`${s.attemptId}/${s.scope}/${s.source}/${i}`}><a href={s.href} onClick={openSource}>{skillLabels[s.skill]} · {s.scope === "__ATTEMPT__" ? "cả phiên" : s.scope}</a>: {s.band} · {s.source === "EXISTING_AI" ? "AI đã đánh giá trước đó" : "Giáo viên đã công bố"}</p>)}
      <ul>{a.sources.map(s => <li key={s.attemptId}><a href={s.href} onClick={openSource}>{skillLabels[s.skill]} · {s.date} · {s.attemptId.slice(0, 8)}</a></li>)}</ul>
      {a.attemptCount > a.sources.length && <p>Hiện {a.sources.length}/{a.attemptCount} liên kết gần nhất trong mẫu thống kê.</p>}
    </details>
    <details><summary>Mục tiêu, khóa học và lịch ôn hiện tại</summary>
      <p><a href={a.goals.href} onClick={openSource}>Mục tiêu đã lưu</a>: tổng {a.goals.overall ?? "—"} · L {a.goals.listening ?? "—"} / R {a.goals.reading ?? "—"} / W {a.goals.writing ?? "—"} / S {a.goals.speaking ?? "—"}</p>
      {!a.courses.length && <p>Chưa có khóa đang ghi danh hoạt động.</p>}
      {a.courses.map(c => <p key={c.courseId}><a href={c.href} onClick={openSource}>Khóa {c.courseId.slice(0, 8)}</a> · {c.skillPair === "LISTENING_READING" ? "Listening + Reading" : "Speaking + Writing"}: {c.completedSessions}/{c.totalSessions} buổi đã kết thúc theo lịch; không phải chuyên cần.</p>)}
      <p><a href={a.assignments.href} onClick={openSource}>Bài tập nộp bài trong khóa học</a>: {a.assignments.submitted}/{a.assignments.available} bài đã có lượt nộp; không đồng nghĩa đã được duyệt.</p>
      <p><a href={a.vocabulary.href} onClick={openSource}>Sổ từ và lịch ôn</a>: {a.vocabulary.total} từ · {a.vocabulary.scheduled} có lịch FSRS · đến hạn {a.vocabulary.due === null ? "chưa có lịch" : a.vocabulary.due} · {a.vocabulary.reviewsInWindow} lượt ôn trong cửa sổ.</p>
    </details>
    <details><summary>Nguồn và giới hạn số liệu</summary><ul>{a.provenance.map(s => <li key={s}>{s}</li>)}</ul>{a.limitations.map(s => <p key={s}>{s}</p>)}</details>
  </section>;
}
