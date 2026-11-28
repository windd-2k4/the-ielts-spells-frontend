"use client";

import { Bell, BookOpenText, ChartLineUp, CheckCircle, VideoCamera, X } from "@phosphor-icons/react";
import Link from "next/link";
import { useStudentNotifications, type StudentNotice } from "./StudentNotificationProvider";
import styles from "./StudentHubLayout.module.css";

function resolveNoticeMeta(notice: StudentNotice) {
  const type = notice.type || "";
  if (type === "SESSION_UPCOMING" || type.includes("SESSION")) {
    return { ctaLabel: "Xem lịch học", icon: VideoCamera };
  }
  if (type.startsWith("ASSIGNMENT_") && type !== "ASSIGNMENT_REVIEWED" && type !== "ASSIGNMENT_REVISION_REQUESTED") {
    return { ctaLabel: "Xem bài tập", icon: BookOpenText };
  }
  if (type === "WEEKLY_PROGRESS_DIGEST") {
    return { ctaLabel: "Xem tiến độ", icon: ChartLineUp };
  }
  if (
    type.startsWith("WRITING_")
    || type.startsWith("SPEAKING_")
    || type === "ASSIGNMENT_REVIEWED"
    || type === "ASSIGNMENT_REVISION_REQUESTED"
  ) {
    return { ctaLabel: "Xem kết quả", icon: CheckCircle };
  }
  return { ctaLabel: "Xem chi tiết", icon: Bell };
}

export function WritingEvaluationNotifier() {
  const { activeToast, markAsRead, dismissToast } = useStudentNotifications();

  if (!activeToast) return null;

  const targetLink =
    activeToast.link ||
    (activeToast.attemptId
      ? `/student/${activeToast.skill === "SPEAKING" ? "speaking" : "writing"}/attempts/${activeToast.attemptId}/result`
      : "/student");

  const { ctaLabel, icon: NoticeIcon } = resolveNoticeMeta(activeToast);

  return (
    <aside className={styles.evaluationToast} role="status" aria-live="polite">
      <NoticeIcon size={20} weight="fill" />
      <div>
        <strong>{activeToast.title}</strong>
        <span>{activeToast.body}</span>
      </div>
      <Link
        href={targetLink}
        onClick={() => void markAsRead(activeToast.id)}
      >
        {ctaLabel}
      </Link>
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={() => dismissToast(activeToast.id)}
      >
        <X size={15} />
      </button>
    </aside>
  );
}
