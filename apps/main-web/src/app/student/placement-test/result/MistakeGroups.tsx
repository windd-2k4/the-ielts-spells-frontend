import Link from "next/link";
import { useEffect, useState } from "react";
import { CaretRight } from "@phosphor-icons/react";
import { getReadingAttempt, getReadingAttemptResult } from "@/features/reading/readingApi";
import { MistakeIllustration } from "@/features/adaptive-learning/MistakeNotebook";
import journey from "@/features/adaptive-learning/LearningJourney.module.css";
import styles from "./PlacementResultPage.module.css";

const names: Record<string, string> = {
  MULTIPLE_CHOICE: "Chọn một đáp án", MULTIPLE_ANSWERS: "Chọn nhiều đáp án",
  TRUE_FALSE_NOT_GIVEN: "Xác định đúng, sai hoặc không có thông tin",
  YES_NO_NOT_GIVEN: "Nhận diện quan điểm của tác giả",
  MATCHING_HEADINGS: "Xác định ý chính", MATCHING_INFORMATION: "Tìm vị trí thông tin",
  MATCHING_FEATURES: "Ghép đặc điểm với đối tượng", MATCHING_SENTENCE_ENDINGS: "Ghép phần kết câu",
  FILL_IN_BLANK: "Điền vào chỗ trống", SHORT_ANSWER: "Trả lời ngắn",
  SENTENCE_COMPLETION: "Hoàn thành câu", SUMMARY_COMPLETION: "Hoàn thành tóm tắt",
  NOTE_COMPLETION: "Hoàn thành ghi chú", TABLE_COMPLETION: "Hoàn thành bảng",
  FLOW_CHART_COMPLETION: "Hoàn thành lưu đồ", DIAGRAM_LABELING: "Điền nhãn sơ đồ",
};

type Group = { type: string; name: string; questions: { key: string; no: number }[]; skipped: number };

async function mistakes(id: string, skill: string) {
  const [attempt, result] = await Promise.all([getReadingAttempt(id, skill), getReadingAttemptResult(id, skill)]);
  if (!result.resultVisible || !result.questions.length) return null;
  const formats = new Map<string, string>();
  for (const section of attempt.sections) {
    for (const group of section.questionGroups) {
      for (const q of group.questions) formats.set(q.key, group.typeFormat);
    }
  }
  const groups = new Map<string, Group>();
  for (const q of result.questions) {
    if (q.answered && q.correct !== false) continue;
    const type = formats.get(q.questionKey) ?? "";
    const group = groups.get(type) ?? { type, name: names[type] ?? "Câu hỏi khác", questions: [], skipped: 0 };
    if (!q.answered) group.skipped++;
    group.questions.push({ key: q.questionKey, no: q.questionNo });
    groups.set(type, group);
  }
  return [...groups.values()].sort((a, b) => b.questions.length - a.questions.length);
}

export function MistakeGroups({ skill, attemptId, review }: {
  skill: "reading" | "listening"; attemptId: string; review: string;
}) {
  const [groups, setGroups] = useState<Group[] | null>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    mistakes(attemptId, skill).then(data => { if (active) setGroups(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attemptId, skill, retry]);
  if (failed) return <p className={styles.reportSubtitle} role="alert">Chưa tải được câu sai. <button onClick={() => { setFailed(false); setRetry(n => n + 1); }}>Thử lại</button></p>;
  if (groups === undefined) return <p role="status" className={styles.reportSubtitle}>Đang đối chiếu từng câu…</p>;
  if (!groups) return null;
  if (!groups.length) return <p className={styles.reportSubtitle}>Không có câu sai hoặc bỏ trống cần xem lại.</p>;
  return <section aria-label="Câu cần xem lại" className={journey.journey + " " + styles.mistakes}>
    {groups.map(({ type, name, questions, skipped }) => {
      const top = questions.length === groups[0].questions.length;
      const href = (key: string) => review + "/explanations#question-" + encodeURIComponent(key);
      return <article key={type} className={styles.mistake} data-priority={top}>
        <div className={styles.paper}><MistakeIllustration label={name} skill={skill.toUpperCase()} /></div>
        <div>
          <Link href={href(questions[0].key)} prefetch={false} className={styles.groupLink}>
            {name}<CaretRight weight="bold" aria-hidden />
          </Link>
          <p>{questions.length} câu cần xem lại{skipped > 0 && ` · ${skipped} bỏ trống`}{top && <b>Ưu tiên</b>}</p>
          <div className={styles.numbers}>
            {questions.map(q => <Link href={href(q.key)} prefetch={false} key={q.key} aria-label={`Xem giải thích câu ${q.no}`}>{q.no}</Link>)}
          </div>
        </div>
      </article>;
    })}
  </section>;
}
