"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarBlank, Target, Certificate } from "@phosphor-icons/react";
import { apiFetch } from "@/lib/api";
import styles from "./LearningJourney.module.css";

interface Gap {
  bandStatus: "UNVERIFIED" | "VERIFIED"; bandSource: string | null;
  readingBand: number | null; targetType: "READING"; targetBand: number | null;
  gap: number | null; examDate: string | null; daysRemaining: number | null;
  timeZone: string; weakestKnowledge: {code:string;name:string;mastery:number|null;status:string}[];
}
export function ReadingGoalGap({ compact = false }: { compact?: boolean }) {
  const [data,setData] = useState<Gap | null>(null);
  const [error,setError] = useState(false);
  const load = () => {
    setError(false);
    apiFetch<Gap>("/student/placement-tests/goal-gap").then(setData).catch(() => setError(true));
  };
  useEffect(load, []);
  return <section aria-label="Mục tiêu Reading" className={styles.goalSummary}>
    <div className={styles.goalHeading}><h2><Target size={20} />Mục tiêu Reading</h2><Link href="/student/settings">Cập nhật mục tiêu <ArrowUpRight size={15}/></Link></div>
    {error ? <p role="alert">Không tải được mục tiêu. <button onClick={load}>Thử lại</button></p>
      : !data ? <p role="status">Đang tải mục tiêu…</p> : compact ? (
        <div className={styles.goalPath}>
          <div>
            <span>Band đầu vào</span>
            <strong>{data.bandStatus === "VERIFIED" && data.readingBand != null ? data.readingBand.toFixed(1) : "Chưa xác minh"}</strong>
          </div>
          <div className={styles.goalDistance}>
            <span>{data.gap == null ? "Reading" : data.gap > 0 ? `+${data.gap.toFixed(1)} band` : "Đã đạt"}</span>
            <i aria-hidden />
          </div>
          <div>
            <span>Band mục tiêu</span>
            <strong>{data.targetBand == null ? "Chưa đặt" : data.targetBand.toFixed(1)}</strong>
          </div>
          <footer><CalendarBlank size={18} weight="duotone" />
            {data.examDate ? new Date(data.examDate + "T00:00:00+07:00").toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "Chưa đặt ngày thi"}
            {data.daysRemaining != null && <b>{data.daysRemaining > 0 ? `Còn ${data.daysRemaining} ngày` : "Đến hạn"}</b>}
          </footer>
        </div>
      ) : <>
        <div className={styles.goalGrid}>
          <div><span><Certificate size={19} weight="duotone" aria-hidden="true"/>Band Reading đầu vào</span><strong>{data.bandStatus === "VERIFIED" && data.readingBand != null ? data.readingBand.toFixed(1) : "Chưa xác minh"}</strong><small>{data.bandStatus === "VERIFIED" ? "Nguồn: bài đầu vào đã xác minh và chấm" : "Chưa có kết quả đầu vào được xác minh"}</small></div>
          <div><span><Target size={19} weight="duotone" aria-hidden="true"/>Mục tiêu Reading</span><strong>{data.targetBand == null ? "Chưa thiết lập" : data.targetBand.toFixed(1)}</strong><small>{data.gap == null ? "So sánh với band mục tiêu Reading" : data.gap > 0 ? `Còn ${data.gap.toFixed(1)} band để đạt mục tiêu Reading` : "Đã đạt band mục tiêu Reading ở bài đầu vào"}</small></div>
          <div><span><CalendarBlank size={15}/>Thời gian đến kỳ thi</span><strong>{data.daysRemaining == null ? "Chưa đặt ngày thi" : `${data.daysRemaining} ngày`}</strong><small>{data.examDate ? `Ngày thi: ${new Date(`${data.examDate}T00:00:00+07:00`).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} · Múi giờ Việt Nam` : "Cập nhật ngày thi để theo dõi thời gian"}</small></div>
        </div>
      </>}
  </section>;
}
