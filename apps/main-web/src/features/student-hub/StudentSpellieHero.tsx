"use client";

import { ArrowRight, BookOpenText, Microphone, Sparkle, Target } from "@phosphor-icons/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type PointerEvent } from "react";
import { useSpelliePreview, type SpelliePose } from "./SpelliePreviewProvider";
import styles from "./StudentLearningOverview.module.css";

const poseSources: Record<SpelliePose, string> = {
  brand: "/images/spellie-v2/spellie_owl_idle.webp",
  welcome: "/images/spellie-v2/spellie_owl_greeting.webp",
  teacher: "/images/spellie-v2/spellie_owl_teacher.webp",
  examiner: "/images/spellie-v2/spellie_owl_thinking.webp",
  feedback: "/images/spellie-v2/spellie_owl_encouraging_v3.webp",
  celebration: "/images/spellie-v2/spellie_owl_celebration.webp",
  reading: "/images/spellie-v2/spellie_owl_reading.webp",
  writing: "/images/spellie-v2/spellie_owl_writing.webp",
  listening: "/images/spellie-v2/spellie_owl_ielts_listening.webp",
};

const loadedPoses = Object.keys(poseSources) as SpelliePose[];

interface StudentSpellieHeroProps {
  studentName: string;
  assignmentHref: string;
  hasAssignment: boolean;
  showSpeakingAction: boolean;
  celebrating: boolean;
}

export function StudentSpellieHero({
  studentName,
  assignmentHref,
  hasAssignment,
  showSpeakingAction,
  celebrating,
}: StudentSpellieHeroProps) {
  const { navPose } = useSpelliePreview();
  const idlePose: SpelliePose = celebrating ? "celebration" : "brand";
  const [pose, setPose] = useState<SpelliePose>(idlePose);
  const displayedPose = navPose ?? pose;

  useEffect(() => setPose(idlePose), [idlePose]);

  function setHoverPose(event: PointerEvent<HTMLElement>, nextPose: SpelliePose) {
    if (event.pointerType === "mouse") setPose(nextPose);
  }

  return (
    <section
      className={styles.heroBanner}
      aria-labelledby="student-welcome-title"
      onPointerEnter={(event) => setHoverPose(event, "welcome")}
      onPointerLeave={(event) => setHoverPose(event, idlePose)}
    >
      <div className={styles.heroLeft}>
        <div className={styles.heroGreetingRow}>
          <span className={styles.heroGreetingIcon} aria-hidden="true">
            <Target size={20} weight="bold" />
          </span>
          <h1 className={styles.heroTitle} id="student-welcome-title">Xin chào, {studentName}!</h1>
        </div>
        <p className={styles.heroSubtitle}>
          Spellie đã sẵn sàng đồng hành cùng bạn trên hành trình chinh phục IELTS.
        </p>
        <div className={styles.heroActions}>
          <Link
            href={assignmentHref}
            className={styles.heroActionBtn}
            onPointerEnter={(event) => setHoverPose(event, "teacher")}
            onPointerLeave={(event) => setHoverPose(event, "welcome")}
            onFocus={() => setPose("teacher")}
            onBlur={() => setPose(idlePose)}
          >
            <BookOpenText size={16} weight="bold" />
            {hasAssignment ? "Mở bài được giao" : "Tiếp tục học tập"}
            <ArrowRight size={15} weight="bold" />
          </Link>
          {showSpeakingAction && (
            <Link
              href="/student/practice?skill=SPEAKING&type=FULL_TEST&experience=AI_EXAMINER"
              className={styles.heroSpeakingBtn}
              onPointerEnter={(event) => setHoverPose(event, "examiner")}
              onPointerLeave={(event) => setHoverPose(event, "welcome")}
              onFocus={() => setPose("examiner")}
              onBlur={() => setPose(idlePose)}
            >
              <Microphone size={16} weight="bold" />
              Luyện Speaking cùng Spellie
            </Link>
          )}
        </div>
      </div>

      <div className={styles.heroIllustration} aria-hidden="true">
        <span className={`${styles.heroSparkle} ${styles.heroSparkleTop}`}><Sparkle weight="fill" /></span>
        <span className={`${styles.heroSparkle} ${styles.heroSparkleBottom}`}><Sparkle weight="fill" /></span>
        <div className={styles.spellieFloat}>
          <div className={styles.spellieStage}>
            {loadedPoses.map((loadedPose) => (
              <Image
                key={loadedPose}
                src={poseSources[loadedPose]}
                alt=""
                fill
                sizes="(max-width: 768px) 112px, 190px"
                priority={loadedPose === idlePose || loadedPose === "welcome"}
                className={`${styles.spellieImage} ${loadedPose === displayedPose ? styles.spellieImageActive : ""}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
