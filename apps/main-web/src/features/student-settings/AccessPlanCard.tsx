"use client";

import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react";
import { useStudentPlan } from "@/features/student-plans/StudentPlanProvider";

export function AccessPlanCard() {
  const { data, loading, error, refresh } = useStudentPlan();
  return <section className="mb-5 rounded-2xl border border-outline-variant/50 bg-surface p-5" aria-label="Gói học tập"><h2 className="text-xl font-bold">Gói học tập của bạn</h2>
    {loading ? <p role="status" className="mt-3">Đang tải gói học tập…</p> : error || !data ? <div className="mt-3"><p role="alert" className="text-error">{error || "Không tải được gói học tập."}</p><button className="mt-2 min-h-11 rounded-xl border px-4" onClick={refresh}>Thử lại</button></div> : <>
      <p className="mt-3 text-lg font-bold text-primary">{data.plan === "PRO" ? "Pro" : "Cơ bản"}</p>
      <p className="mt-1 text-sm text-on-surface-variant">{data.plan === "PRO" ? `Còn ${data.remainingThisWeek}/${data.weeklyLimit} lượt AI tuần này · đã dùng ${data.usedThisWeek} lượt` : "Khám phá ba công cụ AI bổ sung cho hành trình luyện thi của bạn."}</p>
    </>}
    <Link href="/student/plans" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant/50 px-4 text-sm font-semibold text-primary">{data?.plan === "BASIC" ? "Xem gói và nâng cấp Pro" : "Quản lý gói học tập"}<ArrowUpRight size={17} /></Link>
  </section>;
}
