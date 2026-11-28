"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  CalendarBlank,
  ChalkboardTeacher,
  CheckCircle,
  Clock,
  GraduationCap,
} from "@phosphor-icons/react";
import type { StudentPortalEnrollment } from "@/features/student-hub/studentPortalApi";
import {
  SETTINGS_SECONDARY_BTN_CLS,
  SettingsBanner,
  SettingsSection,
} from "./SettingsPrimitives";

interface CourseProgressProps {
  completed: number;
  total: number;
  completedCourse?: boolean;
}

export function CourseProgress({
  completed,
  total,
  completedCourse = false,
}: CourseProgressProps) {
  const safeTotal = Math.max(total, 0);
  const safeCompleted = Math.max(0, Math.min(completed, safeTotal || completed));
  const percent = safeTotal > 0 ? Math.min(100, Math.round((safeCompleted / safeTotal) * 100)) : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs tabular-nums">
        <span className="text-slate-500 dark:text-[#A99CA5]">
          Tiến độ buổi học:{" "}
          <strong className="text-slate-900 dark:text-[#F5F0F3]">
            {safeCompleted}/{safeTotal || "—"} buổi
          </strong>
        </span>
        <span className="font-semibold text-slate-700 dark:text-[#E5DCE1]">
          {safeTotal > 0 ? `${percent}%` : "Chưa có lịch"}
        </span>
      </div>
      <div
        className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#2F2833] overflow-hidden"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            completedCourse ? "bg-emerald-600" : "bg-[#BE4F74]"
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

const STATUS_BADGE: Record<
  StudentPortalEnrollment["status"],
  { label: string; cls: string }
> = {
  ACTIVE: {
    label: "Đang học",
    cls: "border-rose-200 bg-[#FDF2F6] text-[#9E355A] dark:border-[#523440] dark:bg-[#BE4F74]/20 dark:text-[#F4A6BE]",
  },
  PENDING: {
    label: "Chờ khai giảng",
    cls: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200",
  },
  PAUSED: {
    label: "Tạm bảo lưu",
    cls: "border-slate-200 bg-slate-100 text-slate-700 dark:border-[#3D333F] dark:bg-[#2C2630] dark:text-[#BEB2BC]",
  },
  COMPLETED: {
    label: "Đã hoàn thành",
    cls: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300",
  },
};

function CourseCard({ enrollment }: { enrollment: StudentPortalEnrollment }) {
  const status = STATUS_BADGE[enrollment.status] ?? STATUS_BADGE.ACTIVE;
  const isCompleted = enrollment.status === "COMPLETED";

  return (
    <article className="rounded-xl border border-slate-200/90 dark:border-[#3D333F] bg-white dark:bg-[#221E24] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${status.cls}`}>
              {isCompleted ? <CheckCircle size={12} weight="fill" /> : null}
              {status.label}
            </span>
            <span className="rounded-md border border-slate-200 dark:border-[#3D333F] bg-slate-50 dark:bg-[#1A161C] px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-[#BEB2BC] tabular-nums">
              {enrollment.courseCode}
            </span>
          </div>
          <h3 className="text-[15px] font-bold text-slate-900 dark:text-[#F5F0F3]">
            {enrollment.courseName}
          </h3>
          {enrollment.description ? (
            <p className="text-xs text-slate-500 dark:text-[#A99CA5] line-clamp-2">
              {enrollment.description}
            </p>
          ) : null}
        </div>

        {enrollment.courseTargetBand ? (
          <span className="shrink-0 rounded-md border border-slate-200 dark:border-[#3D333F] bg-slate-50 dark:bg-[#1A161C] px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-[#E5DCE1] tabular-nums">
            Target Band {enrollment.courseTargetBand.toFixed(1)}
          </span>
        ) : null}
      </div>

      <CourseProgress
        completed={enrollment.completedSessions}
        total={enrollment.totalSessions}
        completedCourse={isCompleted}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-slate-100 dark:border-[#322934]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-[#A99CA5]">
          <span className="inline-flex items-center gap-1.5">
            <ChalkboardTeacher size={14} />
            <span>
              Giảng viên:{" "}
              <strong className="font-semibold text-slate-700 dark:text-[#E5DCE1]">
                {enrollment.primaryTeacherName || "Đang phân công"}
              </strong>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <CalendarBlank size={14} />
            <span>
              {new Date(enrollment.startsOn).toLocaleDateString("vi-VN")}
              {enrollment.endsOn ? ` – ${new Date(enrollment.endsOn).toLocaleDateString("vi-VN")}` : ""}
            </span>
          </span>
          {enrollment.nextSessionAt ? (
            <span className="inline-flex items-center gap-1.5 tabular-nums text-[#9E355A] dark:text-[#F4A6BE]">
              <Clock size={14} />
              <span>Buổi tới: {new Date(enrollment.nextSessionAt).toLocaleDateString("vi-VN")}</span>
            </span>
          ) : null}
        </div>

        <Link
          href={`/student/courses/${enrollment.courseId}`}
          className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-[#BE4F74] hover:bg-[#A83E5E] px-4 text-xs font-semibold text-white transition-colors shrink-0"
        >
          <span>Vào lớp học</span>
          <ArrowRight size={13} weight="bold" />
        </Link>
      </div>
    </article>
  );
}

interface CoursesTabProps {
  enrollments: StudentPortalEnrollment[];
  error: string | null;
  onRetry: () => Promise<void>;
}

export function CoursesTab({ enrollments, error, onRetry }: CoursesTabProps) {
  const activeEnrollments = enrollments.filter((item) => item.status !== "COMPLETED");
  const completedEnrollments = enrollments.filter((item) => item.status === "COMPLETED");

  return (
    <div className="space-y-6">
      {error ? (
        <SettingsBanner
          tone="error"
          message={error}
          actionLabel="Thử lại"
          onAction={() => void onRetry()}
        />
      ) : null}

      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F0F3]">
              Lớp học đang theo học
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A99CA5] mt-0.5">
              Tiến độ điểm danh buổi học và truy cập nhanh không gian lớp học của bạn.
            </p>
          </div>
          <Link href="/student/courses" className={SETTINGS_SECONDARY_BTN_CLS}>
            Khám phá khóa học
          </Link>
        </div>

        {activeEnrollments.length > 0 ? (
          <div className="space-y-3.5">
            {activeEnrollments.map((enrollment) => (
              <CourseCard key={enrollment.enrollmentId} enrollment={enrollment} />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200/90 dark:border-[#3D333F] bg-white dark:bg-[#221E24] p-8 text-center space-y-2.5">
            <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 dark:bg-[#2C2630] text-slate-500">
              <GraduationCap size={20} />
            </span>
            <p className="text-sm font-semibold text-slate-900 dark:text-[#F5F0F3]">
              Chưa có lớp học đang hoạt động
            </p>
            <p className="text-xs text-slate-500 dark:text-[#A99CA5] max-w-md mx-auto">
              Bạn chưa ghi danh vào lớp học nào hoặc lớp học đã chuyển sang mục hoàn thành.
            </p>
            <div className="pt-1">
              <Link href="/student/courses" className={SETTINGS_SECONDARY_BTN_CLS}>
                Xem danh sách khóa học
              </Link>
            </div>
          </div>
        )}
      </section>

      {completedEnrollments.length > 0 ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F0F3]">
              Khóa học đã hoàn thành
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A99CA5] mt-0.5">
              Các lớp học bạn đã hoàn tất lộ trình trên hệ thống.
            </p>
          </div>
          <div className="space-y-3.5">
            {completedEnrollments.map((enrollment) => (
              <CourseCard key={enrollment.enrollmentId} enrollment={enrollment} />
            ))}
          </div>
        </section>
      ) : null}

      <SettingsSection
        title="Gói luyện thi & Thư viện đề"
        description="Quyền truy cập thư viện luyện đề 4 kỹ năng hiện được cấp theo tài khoản học viên."
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FDF2F6] dark:bg-[#34242E] text-[#BE4F74] dark:text-[#F4A6BE]">
              <BookOpenText size={18} weight="bold" />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">
                Phòng luyện đề 4 kỹ năng
              </p>
              <p className="text-xs text-slate-500 dark:text-[#A99CA5] mt-0.5">
                Hệ thống hiện chưa tách gói luyện thi trả phí riêng biệt ngoài danh sách lớp học đã ghi danh.
              </p>
            </div>
          </div>
          <Link href="/student/practice" className={`${SETTINGS_SECONDARY_BTN_CLS} shrink-0`}>
            Mở luyện đề
          </Link>
        </div>
      </SettingsSection>
    </div>
  );
}
