"use client";

import Link from "next/link";
import { ArrowUpRight, Sparkle } from "@phosphor-icons/react";
import { useStudentPlan } from "./StudentPlanProvider";
import styles from "./StudentPlans.module.css";

export function PlanFeatureLink({ feature }: { feature: "examiner" | "speaking" | "writing" }) {
  const { data } = useStudentPlan();
  return <Link className={styles.featureLink} href={`/student/plans?feature=${feature}`}>
    <Sparkle size={16} weight="fill" /><span>{data?.plan === "BASIC" ? "Khám phá gói Pro" : data?.plan === "PRO" ? `Gói Pro · còn ${data.remainingThisWeek}/${data.weeklyLimit} lượt AI` : "Xem gói học tập và quyền AI"}</span><ArrowUpRight size={15} />
  </Link>;
}
