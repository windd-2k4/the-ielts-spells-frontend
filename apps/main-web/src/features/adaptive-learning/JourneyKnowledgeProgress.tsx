"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { AdaptiveJourney, AdaptiveJourneySkill } from "@ielts/contracts";
import { ArrowRight, BookOpenText, ChartBar, CheckCircle, CircleDashed, ClockCounterClockwise, Notebook, PencilLine, Plant, MagnifyingGlass } from "@phosphor-icons/react";
import { MistakeNotebook } from "./MistakeNotebook";
import { JourneyProgress } from "./JourneyProgress";
import { MasteryTrend } from "./MasteryTrend";
import styles from "./LearningJourney.module.css";

export function JourneyKnowledgeProgress({journey,select,start,busy}:{journey:AdaptiveJourney;select:(s:AdaptiveJourneySkill)=>void;start:()=>void;busy:boolean}) {
  const params=useSearchParams();
  const tab=params.get("tab")??"knowledge";
  const [query,setQuery]=useState("");
  const [showAll,setShowAll]=useState(false);
  const states=new Map(journey.profile.knowledgeStates.map(s=>[s.componentCode,s]));
  const priorities=new Map(journey.priorities.map((r,i)=>[r.componentCode,{reason:r,index:i}]));
  const skills=[...journey.graph.components].sort((a,b)=>(priorities.get(a.code)?.index??Infinity)-(priorities.get(b.code)?.index??Infinity)||a.name.localeCompare(b.name,"vi"))
    .filter(s=>s.name.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi")));
  return <section aria-label="Tiến bộ Reading">
    <nav className={styles.progressTabs} aria-label="Chi tiết tiến bộ">{([["knowledge","Kiến thức",BookOpenText],["mistakes","Sổ lỗi sai",Notebook],["history","Lịch sử",ClockCounterClockwise]] as const).map(([key,label,Icon])=><Link key={key} href={`/student/journey?view=progress&tab=${key}`} aria-current={tab===key ? "page" : undefined}><Icon size={21} weight="duotone" aria-hidden="true"/>{label}</Link>)}</nav>
    {tab==="mistakes" ? <MistakeNotebook journey={journey} start={start} busy={busy}/> : tab==="history" ? <JourneyProgress journey={journey}/> : <>
      <MasteryTrend />
      <div className={`${styles.sectionHeading} ${styles.knowledgeHeading}`}><div><h2><ChartBar size={25} weight="duotone" aria-hidden="true"/>Kiến thức theo thứ tự ưu tiên</h2><p className={styles.caption}>Ưu tiên nội dung cần luyện; kiến thức chưa đánh giá nằm cuối danh sách.</p></div><label className={styles.knowledgeSearch}><span><MagnifyingGlass size={17} aria-hidden="true"/>Tìm kiến thức</span><input value={query} onChange={e=>setQuery(e.target.value)} type="search"/></label></div>
      {!skills.length ? <div className={styles.empty}>Không có kiến thức phù hợp.</div> : <ol className={styles.priorityList}>{(showAll || query ? skills : skills.slice(0,6)).map((skill,index)=>{
        const state=states.get(skill.code), priority=priorities.get(skill.code)?.reason;
        const assessed=state!=null && state.evidenceCount>=2;
        const provisional=assessed && state.evidenceCount<(state.confirmationEvidenceThreshold??5);
        const reached=assessed && !provisional && state.thresholdReached;
        const status=!assessed ? "Chưa đánh giá" : provisional ? "Sơ bộ" : reached ? "Đạt ngưỡng" : "Cần luyện";
        const certainty=priority?.evidenceSupportLevel ?? state?.evidenceSupportLevel;
        const StatusIcon=!assessed ? CircleDashed : provisional ? Plant : reached ? CheckCircle : PencilLine;
        const masteryValue=priority?.mastery??state?.masteryProbability;
        return <li key={skill.code} data-component-code={skill.code}>
          <button className={styles.priorityRow} data-state={!assessed ? "unknown" : provisional ? "provisional" : reached ? "reached" : "weak"} onClick={()=>select(skill)}>
            <span className={styles.knowledgeNumber} aria-hidden="true">{String(index+1).padStart(2,"0")}</span>
            <span className={styles.knowledgeInfo}>
              <strong>{skill.name}</strong>
              <small><span className={styles.knowledgeStatus} data-state={!assessed ? "unknown" : provisional ? "provisional" : reached ? "reached" : "weak"}><StatusIcon size={17} aria-hidden="true"/>{status}</span>{assessed ? `${state.evidenceCount} câu làm bằng chứng` : "Chưa đủ 2 bằng chứng"}</small>
            </span>
            <span className={styles.priorityMeta}>
              {assessed && masteryValue!=null && <><strong>{Math.round(masteryValue*100)}% mastery</strong><meter className={styles.masteryMeter} min={0} max={1} value={masteryValue} aria-label={`Mastery của ${skill.name}`}/><small>Độ chắc chắn: {certainty==="HIGH" ? "Cao" : certainty==="MEDIUM" ? "Vừa" : "Thấp"}</small></>}
              <span>Xem chi tiết <ArrowRight size={17} aria-hidden="true"/></span>
            </span>
          </button>
        </li>;
      })}</ol>}
      {!query && skills.length>6 && <button type="button" className={styles.button} onClick={()=>setShowAll(value=>!value)}>{showAll ? "Thu gọn danh sách" : `Xem đủ ${skills.length} kiến thức`}</button>}
      <p className={styles.caption}>Mastery không phải band IELTS. Độ chắc chắn là chỉ báo hỗ trợ từ bằng chứng, chưa phải xác suất đã hiệu chuẩn.</p>
    </>}
  </section>;
}
