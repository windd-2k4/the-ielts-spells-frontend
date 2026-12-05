"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import type { CompanionGuidance, CompanionMood } from "./journeyData";
import styles from "./LearningJourney.module.css";

const poses: Record<CompanionMood, string> = {
  greeting: "greeting",
  guiding: "teacher",
  thinking: "thinking",
  analyzing: "thinking",
  encouraging: "encouraging",
  reviewing: "reading",
  celebrating: "celebration",
  waiting: "idle",
  empty: "greeting",
};
export function SpellieCompanion({
  guidance,
  action,
  compact = false,
  collapsible = true,
}: {
  guidance: CompanionGuidance;
  action?: ReactNode;
  compact?: boolean;
  collapsible?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <section
      className={`${styles.companion} ${compact ? styles.companionCompact : ""}`}
      data-mood={guidance.mood}
      aria-label="Spellie đồng hành"
    >
      <Image
        src={`/images/spellie-v2/spellie_owl_${poses[guidance.mood]}.webp`}
        alt={`Spellie ${guidance.mood === "celebrating" ? "chúc mừng bạn" : "đồng hành cùng bạn"}`}
        width={160}
        height={160}
        className={styles.mascot}
      />
      <div className={styles.speech}>
        <span className={styles.eyebrow}>Spellie · Bạn đồng hành</span>
        <h2>{guidance.title}</h2>
        {!collapsed && <p>{guidance.message}</p>}
        {action}
        {collapsible && (
          <button
            type="button"
            className={styles.textButton}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? "Hiện gợi ý" : "Thu gọn gợi ý"}
          </button>
        )}
      </div>
    </section>
  );
}
