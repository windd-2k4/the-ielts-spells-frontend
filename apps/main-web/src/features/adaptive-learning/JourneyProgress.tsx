"use client";
import { adaptiveReasonText, adaptiveSelectionLabels } from "@ielts/contracts";

import { ArrowRight, Check, Flag, MapTrifold, Play, Star } from "@phosphor-icons/react";
import { hasReachedThreshold } from "@ielts/contracts";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import type {
  AdaptiveJourney,
  AdaptiveJourneyDecision,
} from "@ielts/contracts";
import {
  journeyApi,
  journeyDate,
  mastery,
  useJourneyRequest,
  type JourneyPage,
} from "./journeyData";
import { JourneyPagination, RequestState } from "./MistakeNotebook";
import { SpellieCompanion } from "./SpellieCompanion";
import { journeyGuidance } from "./journeyData";
import styles from "./LearningJourney.module.css";

export function JourneyProgress({ journey }: { journey: AdaptiveJourney }) {
  const params = useSearchParams();
  const [page, setPage] = useState(0);
  const [component, setComponent] = useState(params.get("component") ?? "");
  const [revision, setRevision] = useState(0);
  const history = useJourneyRequest<JourneyPage<AdaptiveJourneyDecision>>(
    `${journeyApi}/decisions?page=${page}&size=20`,
    revision,
  );
  const rows =
    history.data?.content.filter(
      (r) => !component || r.componentCode === component,
    ) ?? [];
  const selectedCompletion = history.data?.content.find(
    (r) =>
      r.practiceAttemptId === params.get("attemptId") &&
      r.status === "COMPLETED",
  );
  const known = journey.profile.knowledgeStates.filter(
    (s) => s.evidenceCount >= 2,
  );
  const stages = [...rows].filter((r) => r.status === "COMPLETED" || r.status === "ACTIVE").sort((a, b) => Date.parse(a.completedAt ?? a.createdAt) - Date.parse(b.completedAt ?? b.createdAt));
  const reached = known.filter((s) => hasReachedThreshold(s,s.masteryProbability,journey.graph.threshold)).length;
  return (
    <section className={styles.progress}>
      <header className={styles.sectionHeading}>
        <div><span className={styles.eyebrow}>Từng bước một, mỗi ngày tốt hơn</span><h2>Hành trình tiến bộ</h2><p>Mỗi chặng là một bài luyện được đề xuất từ kết quả của bạn.</p></div>
        <Link className={styles.inlineLink} href="/student/history">Lịch sử bài làm →</Link>
      </header>
      {selectedCompletion && <div className={styles.outcomeCompanion}><SpellieCompanion guidance={journeyGuidance(journey, selectedCompletion)} compact /></div>}
      <div className={styles.questLayout}>
        <div className={styles.questMain}>
          <div className={styles.questToolbar}>
            <label>Nội dung luyện<select value={component} onChange={(e) => setComponent(e.target.value)}><option value="">Tất cả nội dung</option>{journey.graph.components.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
            <span className={styles.caption}>Các chặng trên trang {page + 1}</span>
          </div>
          <RequestState {...history} retry={() => setRevision((v) => v + 1)} />
          {history.data && !history.error && !history.loading && <>
            {!stages.length ? <div className={styles.questEmpty}><Flag size={34} /><h3>Hành trình đang chờ bước đầu tiên</h3><p>Hoàn thành bài luyện được đề xuất để ghi lại chặng của bạn tại đây.</p><Link className={styles.primaryButton} href="/student/journey?view=practice">Chọn bài luyện <ArrowRight size={16} /></Link></div> :
              <ol className={styles.questPath} aria-label="Các chặng luyện tập">
                {stages.map((r) => {
                  const done = r.status === "COMPLETED";
                  const milestone = (r.evidenceCountAfter ?? 0) >= (r.confirmationEvidenceThreshold ?? 5) && done && r.masteryBefore != null && r.masteryAfter != null && r.masteryBefore < journey.graph.threshold && r.masteryAfter >= journey.graph.threshold;
                  return <li key={r.id} className={`${styles.questStop} ${done ? styles.questDone : styles.questCurrent}`}>
                    <span className={styles.questNode} aria-hidden="true">{milestone ? <Star size={25} weight="fill" /> : done ? <Check size={26} weight="bold" /> : <Play size={22} weight="fill" />}</span>
                    <article className={styles.questCard}>
                      <div className={styles.questStatus}>{done ? "Đã hoàn thành" : "Bạn đang ở đây"}<time>{journeyDate(done ? r.completedAt ?? r.createdAt : r.createdAt)}</time></div>
                      <h3>{r.componentName}</h3><p>{r.title}</p>
                      {done && r.masteryBefore != null && r.masteryAfter != null && <div className={styles.questScore}><span>Trước <strong>{mastery(r.masteryBefore)}</strong></span><ArrowRight size={16} /><span>Sau <strong>{mastery(r.masteryAfter)}</strong></span><b>{r.masteryAfter === r.masteryBefore ? "Giữ mức đánh giá" : `${r.masteryAfter > r.masteryBefore ? "+" : ""}${((r.masteryAfter-r.masteryBefore)*100).toLocaleString("vi-VN",{maximumFractionDigits:2})} điểm %`}</b></div>}
                      {done && (r.masteryBefore == null || r.masteryAfter == null) && <p className={styles.caption}>Chặng này chưa có đủ dữ liệu so sánh trước và sau.</p>}
                      {milestone && <div className={styles.questMilestone}><Star size={16} weight="fill" />Đã đạt mức {mastery(journey.graph.threshold)} sau bài luyện này</div>}
                      <div className={styles.questCardActions}><details><summary>{done ? "Xem lại gợi ý" : "Vì sao luyện bài này?"}</summary><p>{adaptiveReasonText(r)}</p></details>{done && r.practiceAttemptId ? <Link className={styles.inlineLink} href={`/student/reading/attempts/${r.practiceAttemptId}/result`}>Xem kết quả →</Link> : !done ? <Link className={styles.inlineLink} href="/student/journey?view=practice">Đến bài luyện →</Link> : null}</div>
                    </article>
                  </li>;
                })}
              </ol>}
            <JourneyPagination data={history.data} change={setPage} />
            <details className={styles.pastSuggestions}><summary>Những gợi ý đã ghi nhận ({rows.length})</summary><ol>{rows.map((r) => <li key={r.id}><span>{journeyDate(r.createdAt)}</span><strong>{r.title}</strong><small>{r.status === "COMPLETED" ? "Đã hoàn thành" : r.status === "ACTIVE" ? "Đang ưu tiên" : r.status === "SUPERSEDED" ? "Đã thay thế" : "Đã ghi nhận"}</small></li>)}</ol><p className={styles.caption}>Bộ lọc áp dụng trên trang lịch sử đang xem.</p></details>
          </>}
        </div>
        <aside className={styles.questAside}>
          <img src="/images/spellie-v2/spellie_owl_teacher.webp" alt="Spellie đồng hành cùng bạn" width="100" height="100" />
          <h3>Hành trang của bạn</h3><p>Những nội dung đã được đánh giá qua bài làm Reading.</p>
          <div className={styles.questStat}><Star size={20} /><strong>{reached}</strong><span>Nội dung đạt mức {mastery(journey.graph.threshold)}</span></div>
          <div className={styles.questStat}><Flag size={20} /><strong>{known.length - reached}</strong><span>Nội dung cần luyện thêm</span></div>
          <div className={styles.questStat}><MapTrifold size={20} /><strong>{journey.graph.components.filter((c) => !known.some((s) => s.componentCode === c.code)).length}</strong><span>Nội dung chưa được đánh giá</span></div>
          <p className={styles.caption}>Phần trăm là mức đánh giá hiện tại, không phải điểm kinh nghiệm hay band IELTS. Các chặng chỉ xuất hiện khi có bài luyện thật.</p>
          <Link className={styles.button} href="/student/journey?view=progress">Xem kiến thức</Link>
        </aside>
      </div>
    </section>
  );
}
