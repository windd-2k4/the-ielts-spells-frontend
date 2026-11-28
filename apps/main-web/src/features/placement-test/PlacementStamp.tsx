"use client";

import Image from "next/image";
import styles from "./PlacementStamp.module.css";

interface PlacementStampProps {
  type?: "FEASIBLE" | "CHALLENGING";
  className?: string;
}

export function PlacementStamp({ type = "FEASIBLE", className = "" }: PlacementStampProps) {
  return (
    <div
      className={`${styles.logoWrapper} ${type === "CHALLENGING" ? styles.logoChallenging : ""} ${className}`}
      aria-label="Spellie – linh vật học thuật của The IELTS Spells"
    >
      <Image
        src="/images/spellie-v2/spellie_owl_emblem.jpg"
        alt=""
        width={150}
        height={150}
        className={styles.logoImage}
        priority
      />
    </div>
  );
}
