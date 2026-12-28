"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Key, Microphone, PencilLine, Sparkle, X } from "@phosphor-icons/react";
import type { AiBusinessAccessStatus } from "@ielts/contracts";
import { apiFetch } from "@/lib/api";
import { useStudentPlan } from "./StudentPlanProvider";
import styles from "./AssessmentSuggestion.module.css";

type Skill = "writing" | "speaking";

export function AssessmentSuggestion({ skill, attemptId }: { skill: Skill; attemptId: string }) {
  const { data, loading, error } = useStudentPlan();
  const [dismissed, setDismissed] = useState(false);
  const [access, setAccess] = useState<AiBusinessAccessStatus | null>(null);
  const basic = !loading && !error && data?.plan === "BASIC";
  useEffect(() => {
    if (!basic || dismissed) return;
    let active = true;
    void apiFetch<AiBusinessAccessStatus>(`/student/${skill}/attempts/${attemptId}/ai-access`)
      .then(value => { if (active) setAccess(value); })
      .catch(() => { if (active) setAccess(null); });
    return () => { active = false; };
  }, [basic, dismissed, skill, attemptId]);

  const writing = skill === "writing";
  if (!basic || dismissed || !access || access.official ||
      access.feature !== (writing ? "WRITING_SELF" : "SPEAKING_SELF") ||
      (access.source === "PERSONAL" && access.ready)) return null;

  const Icon = writing ? PencilLine : Microphone;
  return (
    <aside className={styles.suggestion} aria-labelledby="assessment-suggestion">
      <span className={styles.icon} aria-hidden="true"><Icon size={24} weight="duotone" /><Sparkle size={14} weight="fill" /></span>
      <div className={styles.copy}>
        <h2 id="assessment-suggestion">Bạn muốn AI {writing ? "sửa bài Writing" : "nhận xét bài Speaking"}?</h2>
        <p>{writing ? "Xem nhận xét theo 4 tiêu chí IELTS và gợi ý sửa từng câu."
          : "Xem nhận xét về phát âm, độ trôi chảy, từ vựng và ngữ pháp."}</p>
      </div>
      <div className={styles.actions}>
        <Link href={`/student/plans?feature=${skill}`} className={styles.pro}><Sparkle size={17} weight="fill" />Xem gói Pro<ArrowRight size={15} /></Link>
        <Link href="/student/settings/ai-connections" className={styles.personal}><Key size={17} weight="bold" />{access.source === "PERSONAL" ? "Kiểm tra API cá nhân" : "Dùng API cá nhân"}</Link>
      </div>
      <button type="button" aria-label="Đóng gợi ý chấm bài AI" className={styles.close} onClick={() => setDismissed(true)}><X size={17} /></button>
    </aside>
  );
}
