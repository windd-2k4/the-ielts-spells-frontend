"use client";
import { adaptiveReasonText, adaptiveSelectionLabels } from "@ielts/contracts";
import { ArrowClockwise, ArrowRight, BookOpenText, ChartLineUp, Clock, Sparkle, GraduationCap, CalendarCheck, ArrowCounterClockwise, Lightbulb, Play, PencilLine, CheckCircle } from "@phosphor-icons/react";
import { LearningIllustration } from "@ielts/ui";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { AdaptiveJourney, AdaptiveJourneySkill } from "@ielts/contracts";
import { apiFetch } from "@/lib/api";
import { journeyApi, useJourneyRequest } from "./journeyData";
import { SkillDetail } from "./SkillExplorer";
import { RequestState } from "./MistakeNotebook";
import { ReadingGoalGap } from "./ReadingGoalGap";
import { JourneyKnowledgeProgress } from "./JourneyKnowledgeProgress";
import styles from "./LearningJourney.module.css";

const tabs = [["today", "Hôm nay", Sparkle], ["practice", "Luyện tập", BookOpenText], ["progress", "Tiến bộ", ChartLineUp]] as const;
export function LearningJourney({ embedded = false }: { embedded?: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const requested=params.get("view");
  const view=embedded ? "today" : tabs.some(t=>t[0]===requested) ? requested! : requested==="skills" || requested==="mistakes" ? "progress" : "today";
  const [revision,setRevision]=useState(0);
  // Changing views, including returning to Today, re-evaluates expired teacher locks server-side.
  const journey=useJourneyRequest<AdaptiveJourney>(`${journeyApi}/journey/refresh`,`${view}:${revision}`,"POST");
  const [selected,setSelected]=useState<AdaptiveJourneySkill>();
  const [starting,setStarting]=useState(false);
  const [startError,setStartError]=useState("");
  useEffect(()=>{
    if(embedded) return;
    if(requested==="progress" && params.has("attemptId") && !params.has("tab")) {
      const query=new URLSearchParams(params.toString());query.set("tab","history");router.replace(`/student/journey?${query.toString()}`);return;
    }
    if(!["skills","mistakes"].includes(requested??"")) return;
    const query=new URLSearchParams(params.toString());query.set("view","progress");query.set("tab",requested==="mistakes" ? "mistakes" : "knowledge");
    router.replace(`/student/journey?${query.toString()}`);
  },[requested,embedded,params,router]);
  const active=journey.data?.profile.recommendations.find(r=>r.status==="ACTIVE");
  async function start() {
    if(!active || starting) return;
    setStarting(true);setStartError("");
    try { const result=await apiFetch<{attemptId:string;href:string}>(`${journeyApi}/recommendations/${active.id}/start`,{method:"POST"});router.push(result.href); }
    catch(error) {setStartError(error instanceof Error ? error.message : "Chưa mở được bài luyện. Hãy thử lại.");}
    finally {setStarting(false);}
  }
  return <div data-journey="" data-view={view} className={`${styles.journey} ${embedded ? styles.embedded : ""}`}>
    <header className={styles.pageHeader}>
      <div className={styles.academicTitle}><span className={styles.titleIcon}><GraduationCap size={28} weight="duotone" aria-hidden="true"/></span><div><h1>{embedded ? "Bài luyện tiếp theo" : "Học tập Reading"}</h1>{!embedded && <p>Từng bài luyện, từng bước tiến bộ.</p>}</div></div>
      <div className={styles.headerActions}><button className={styles.iconButton} aria-label="Làm mới hành trình" onClick={()=>setRevision(r=>r+1)}><ArrowClockwise size={20}/></button>{embedded && <Link className={styles.inlineLink} href="/student/journey">Mở hành trình <ArrowRight size={16}/></Link>}</div>
    </header>
    {!embedded && <nav className={styles.journeyNav} aria-label="Hành trình học tập">{tabs.map(([key,label,Icon])=><Link key={key} href={`/student/journey?view=${key}`} aria-current={view===key ? "page" : undefined}><Icon size={18}/>{label}</Link>)}</nav>}
    {!embedded && view==="today" && <ReadingGoalGap key={revision}/>}
    <RequestState {...journey} retry={()=>setRevision(r=>r+1)}/>
    {startError && <div className={styles.error} role="alert">{startError}</div>}
    {journey.data && !journey.loading && !journey.error && <>
      {!journey.data.profile.enabled ? <div className={styles.empty}><h2>Học tập thích ứng đang tạm tắt</h2><Link className={styles.button} href="/student/practice?skill=READING">Chọn bài Reading</Link></div> : <>
        {(view==="today" || view==="practice") && <NextPractice journey={journey.data} busy={starting} start={()=>void start()}/>}
        {view==="today" && !embedded && <div className={styles.todaySecondary}>
          <section className={styles.weekSummary} aria-label="Tiến độ tuần"><h2><CalendarCheck size={24} weight="duotone" aria-hidden="true"/>Tuần này</h2><p><strong className={styles.weekCount}>{journey.data.weeklyProgress.gradedReadingAttempts}</strong> bài Reading đã ghi nhận · <strong>{journey.data.weeklyProgress.completedMicroPractices}</strong> bài luyện nhỏ hoàn thành</p><small>{journey.data.weeklyProgress.weekStart} – {journey.data.weeklyProgress.weekEnd} · Múi giờ Việt Nam</small><p className={styles.caption}>Số bài đã làm, không phải mức tăng mastery.</p></section>
          <section className={`${styles.weekSummary} ${styles.reviewSummary}`} aria-label="Ôn lại đến hạn"><h2><ArrowCounterClockwise size={24} weight="duotone" aria-hidden="true"/>Ôn lại đến hạn</h2>{journey.data.dueReview.length ? <ul>{journey.data.dueReview.map(code=><li key={code}><button className={styles.inlineLink} onClick={()=>setSelected(journey.data!.graph.components.find(c=>c.code===code))}>{journey.data!.graph.components.find(c=>c.code===code)?.name ?? code}</button></li>)}</ul> : <p>Chưa có kiến thức đạt ngưỡng đến hạn ôn lại.</p>}<Link className={styles.inlineLink} href="/student/journey?view=progress">Xem kiến thức theo ưu tiên <ArrowRight size={18}/></Link></section>
        </div>}
        {view==="practice" && !embedded && <aside className={styles.practiceGuide} aria-label="Cách luyện tập"><h2><GraduationCap size={25} weight="duotone" aria-hidden="true"/>Luyện tập theo từng bước</h2><ol><li><BookOpenText size={25} weight="duotone" aria-hidden="true"/><div><strong>Đọc lý do chọn bài</strong><p>Xem kiến thức được ưu tiên và phần bạn cần luyện.</p></div></li><li><PencilLine size={25} weight="duotone" aria-hidden="true"/><div><strong>Làm bài luyện nhỏ</strong><p>Tập trung vào nhóm câu Reading được đề xuất.</p></div></li><li><CheckCircle size={25} weight="duotone" aria-hidden="true"/><div><strong>Nộp bài và xem kết quả</strong><p>Kết quả được ghi nhận sau khi bài đã nộp và chấm.</p></div></li></ol></aside>}
        {view==="progress" && <JourneyKnowledgeProgress journey={journey.data} select={setSelected} start={()=>void start()} busy={starting}/>}
      </>}
      {selected && <SkillDetail key={selected.code} skill={selected} journey={journey.data} close={()=>setSelected(undefined)} busy={starting} start={()=>void start()}/>}
    </>}
  </div>;
}

export function NextPractice({
  journey,
  busy,
  start,
  className = "",
  spellie = false,
  startLabel = "Bắt đầu làm bài",
}: {
  journey: AdaptiveJourney;
  busy: boolean;
  start: () => void;
  className?: string;
  spellie?: boolean;
  startLabel?: string;
}) {
  const next = journey.nextPractice;
  const history = journey.profile.recommendations.find(
    (r) => r.id === next?.id,
  );

  return (
    <section className={`${styles.practiceRow} ${className}`} aria-labelledby="journey-next-title">
      <div className={styles.practiceCover} aria-hidden="true">{spellie
        ? <img src="/images/spellie-v2/spellie_owl_teacher.webp" alt="" width="104" height="104" />
        : <><LearningIllustration className={styles.studyIllustration}/><span><BookOpenText size={17} weight="duotone"/>READING</span></>}</div>
      <div className={styles.practiceBody}>
        <div className={styles.practiceLabel}><span><Sparkle size={16} weight="fill" aria-hidden="true"/>Spellie đề xuất</span>{history?.practiceAttemptId && <span>Đang làm</span>}</div>
        <h2 id="journey-next-title">{next?.title ?? "Chọn bài Reading đầu tiên"}</h2>
        <div className={styles.lessonMeta}>
          <span>Reading</span>
          {next?.durationMinutes != null && <span><Clock size={14} />{next.durationMinutes} phút</span>}
          {next?.difficulty && <span>{next.difficulty === "EASY" ? "Cơ bản" : next.difficulty === "MEDIUM" ? "Trung bình" : "Nâng cao"}</span>}
          <span>Tự luyện</span>
        </div>
        {next ? <details className={styles.practiceReason}><summary><Lightbulb size={19} weight="duotone" aria-hidden="true"/>Vì sao chọn bài này?</summary><p>{adaptiveReasonText(next)}</p></details> : <p className={styles.caption}>{adaptiveSelectionLabels[journey.profile.selection?.status ?? "NO_EVIDENCE"] ?? "Bạn có thể chọn bài luyện trong kho Reading."}</p>}
      </div>
      <div className={styles.practiceAction}>
        {next ? <button className={styles.primaryButton} disabled={busy} onClick={start}><Play size={19} weight="fill" aria-hidden="true"/>{busy ? "Đang mở bài…" : history?.practiceAttemptId ? "Tiếp tục làm bài" : startLabel}<ArrowRight size={19} /></button> : <Link className={styles.primaryButton} href="/student/practice?skill=READING">Chọn bài Reading <ArrowRight size={19} /></Link>}
      </div>
    </section>
  );
}
