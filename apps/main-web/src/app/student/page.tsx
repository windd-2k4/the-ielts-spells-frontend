"use client";

import Link from "next/link";
import {
  ArrowClockwise,
  ArrowRight,
  BookOpenText,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  CheckCircle,
  Headphones,
  Microphone,
  PencilLine,
  Target,
  WarningCircle,
} from "@phosphor-icons/react";
import { useEffect, useState, type CSSProperties } from "react";
import { useStudentPortal } from "@/features/student-hub/StudentPortalProvider";
import { useStudentSession } from "@/features/student-auth/StudentSessionProvider";
import {
  getStudentPortalActivity,
  type StudentPortalDailyActivity,
} from "@/features/student-hub/studentPortalApi";
import { formatBand, formatDateTime } from "@/features/student-hub/studentPortalViewModel";
import { PlacementTestBanner } from "@/features/placement-test/PlacementTestBanner";
import { StudentSpellieHero } from "@/features/student-hub/StudentSpellieHero";
import { TopDictionarySearchBar } from "@/features/dictionary/TopDictionarySearchBar";
import styles from "@/features/student-hub/StudentLearningOverview.module.css";

const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const AI_EXAMINER_ENABLED = process.env.NEXT_PUBLIC_AI_SPEAKING_EXAMINER_ENABLED === "true";

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function addDays(date: Date, amount: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function startOfWeek(date: Date) {
  const day = (date.getDay() + 6) % 7;
  return addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), -day);
}

function formatDuration(seconds: number) {
  if (seconds <= 0) return "0m";
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h${minutes ? `${minutes}m` : ""}` : `${minutes}m`;
}

function ActivityCountCell({ value }: { value: number }) {
  const intensityClass = value >= 4
    ? styles.activityCellStrong
    : value >= 2
      ? styles.activityCellMedium
      : value === 1
        ? styles.activityCellLight
        : "";

  return (
    <td className={intensityClass || undefined}>
      {value || <span className={styles.activityEmptyDash}>—</span>}
    </td>
  );
}

export default function StudentDashboardPage() {
  const { session } = useStudentSession();
  const { data, loading, error, refresh } = useStudentPortal();

  const today = new Date();
  const [selectedMonthDate, setSelectedMonthDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  const [activity, setActivity] = useState<StudentPortalDailyActivity[]>([]);

  // Sync initial activity data from portal overview
  useEffect(() => {
    if (data?.activityCalendar) {
      setActivity(data.activityCalendar);
    }
  }, [data?.activityCalendar]);

  // Fetch the visible month plus its neighbours so boundary weeks stay complete.
  useEffect(() => {
    const controller = new AbortController();
    const monthDates = [-1, 0, 1].map((offset) => (
      new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth() + offset, 1)
    ));
    const requestedMonths = monthDates.map(monthKey);

    void Promise.all(requestedMonths.map((month) => getStudentPortalActivity(month, controller.signal)))
      .then((pages) => {
        setActivity((current) => [
          ...current.filter((item) => !requestedMonths.some((month) => item.activityDate.startsWith(month))),
          ...pages.flat(),
        ]);
      })
      .catch(() => {
        // keep existing activity on error
      });

    return () => controller.abort();
  }, [selectedMonthDate]);

  if (loading && !data) return <DashboardSkeleton />;
  if (error && !data) return <DashboardError message={error} onRetry={() => void refresh()} />;
  if (!data) return null;

  const studentName = data.profile.fullName || session?.user?.user_metadata?.full_name || "Học viên";
  const pendingAssignments = data.readingAssignments.filter((item) => item.attemptsUsed < item.maxAttempts);
  const pendingCourseAssignments = data.courseAssignments.filter((item) => !["COMPLETED", "WAITING_REVIEW"].includes(item.status));
  const pendingAssignmentCount = pendingAssignments.length + pendingCourseAssignments.length;
  const nextCourseAssignment = pendingCourseAssignments[0];
  const nextSession = data.upcomingSessions[0];
  const activeEnrollment = data.enrollments.find((item) => item.status === "ACTIVE") ?? data.enrollments[0];
  const scheduleSkillPair = nextSession
    ? data.enrollments.find((item) => item.courseId === nextSession.courseId)?.skillPair
    : activeEnrollment?.skillPair;

  // Real Band Scores - NO FAKE DATA
  const targetBand = data.profile.targetBand;
  const currentBand = data.profile.currentBand;
  const readingTarget = data.profile.readingTarget;
  const listeningTarget = data.profile.listeningTarget;
  const writingTarget = data.profile.writingTarget;
  const speakingTarget = data.profile.speakingTarget;
  const skillBands = [
    { label: "Reading", value: readingTarget, Icon: BookOpenText },
    { label: "Listening", value: listeningTarget, Icon: Headphones },
    { label: "Writing", value: writingTarget, Icon: PencilLine },
    { label: "Speaking", value: speakingTarget, Icon: Microphone },
  ];
  const displayedBand = currentBand ?? targetBand;
  const radarValues = skillBands.map(({ value }) => Math.max(0, Math.min(9, value ?? displayedBand ?? 0)) / 9);
  const radarPoints = [
    [50, 50 - 34 * radarValues[0]],
    [50 + 34 * radarValues[1], 50],
    [50, 50 + 34 * radarValues[2]],
    [50 - 34 * radarValues[3], 50],
  ].map((point) => point.join(",")).join(" ");
  // Calendar dates
  const activityByDate = new Map(activity.map((item) => [item.activityDate, item]));
  const monthStart = new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth(), 1);
  const calendarStart = startOfWeek(monthStart);
  const daysInMonth = new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth() + 1, 0).getDate();
  const monthStartOffset = (monthStart.getDay() + 6) % 7;
  const calendarDayCount = Math.ceil((monthStartOffset + daysInMonth) / 7) * 7;
  const calendarDays = Array.from({ length: calendarDayCount }, (_, index) => addDays(calendarStart, index));

  // YouPass-style weekly summary anchored to the selected calendar day.
  const selectedWeekStart = startOfWeek(selectedDate);
  const weekItems = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(selectedWeekStart, index);
    return { date, activity: activityByDate.get(dateKey(date)) };
  });
  const weeklyTotals = weekItems.reduce((total, item) => ({
    reading: total.reading + (item.activity?.reading ?? 0),
    listening: total.listening + (item.activity?.listening ?? 0),
    writing: total.writing + (item.activity?.writing ?? 0),
    speaking: total.speaking + (item.activity?.speaking ?? 0),
    durationSeconds: total.durationSeconds + (item.activity?.durationSeconds ?? 0),
  }), { reading: 0, listening: 0, writing: 0, speaking: 0, durationSeconds: 0 });

  const hasCompletedGoal = data.enrollments.some((item) => (
    item.status === "COMPLETED"
    || (item.totalSessions > 0 && item.completedSessions >= item.totalSessions)
  ));

  function moveMonth(offset: number) {
    const nextMonth = new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth() + offset, 1);
    const nextDay = Math.min(selectedDate.getDate(), new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate());
    setSelectedMonthDate(nextMonth);
    setSelectedDate(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), nextDay));
  }

  function selectCalendarDate(date: Date) {
    setSelectedDate(date);
    if (date.getMonth() !== selectedMonthDate.getMonth() || date.getFullYear() !== selectedMonthDate.getFullYear()) {
      setSelectedMonthDate(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  }

  return (
    <div className={styles.overview}>
      <TopDictionarySearchBar />
      <PlacementTestBanner />

      {error && (
        <div role="status" className={styles.notice}>
          <span>{error} Dữ liệu hiển thị có thể chưa được cập nhật.</span>
          <button type="button" disabled={loading} onClick={() => void refresh()} className={styles.textLink}>
            <ArrowClockwise size={15} />{loading ? "Đang cập nhật…" : "Tải lại"}
          </button>
        </div>
      )}

      {/* Main 2-Column Dashboard Grid */}
      <div className={styles.dashboardGrid}>
        {/* LEFT / MAIN COLUMN */}
        <div className={styles.mainColumn}>
          <div className={styles.overviewSummaryGrid}>
            <StudentSpellieHero
              studentName={studentName}
              assignmentHref={nextCourseAssignment
                ? `/student/courses/${nextCourseAssignment.courseId}?tab=assignments`
                : pendingAssignments.length > 0
                  ? "/student/reading"
                  : "/student/practice"}
              hasAssignment={pendingAssignmentCount > 0}
              showSpeakingAction={AI_EXAMINER_ENABLED}
              celebrating={hasCompletedGoal}
            />

            {/* Unified IELTS band summary - NO FAKE DATA */}
            <section className={styles.scoreCardsRow} aria-label="Tổng quan band IELTS">
              <div className={styles.scoreCardOverview}>
                <div className={styles.scoreOverviewTop}>
                  <span className={`${styles.scoreCardIcon} ${styles.scoreCardIconOverview}`} aria-hidden="true">
                    <Target size={16} weight="bold" />
                  </span>
                  <div className={styles.scoreOverviewNumber}>
                  <span className={styles.scoreCardValueOverview}>
                      {displayedBand != null ? formatBand(displayedBand) : "—"}
                  </span>
                    <span className={styles.scoreCardScale}>/ 9.0</span>
                  </div>
                </div>
                <div className={styles.scoreRadar} aria-hidden="true">
                  <BookOpenText className={styles.scoreRadarTop} size={13} weight="bold" />
                  <Headphones className={styles.scoreRadarRight} size={13} weight="bold" />
                  <PencilLine className={styles.scoreRadarBottom} size={13} weight="bold" />
                  <Microphone className={styles.scoreRadarLeft} size={13} weight="bold" />
                  <svg className={styles.scoreRadarChart} viewBox="0 0 100 100">
                    <polygon className={styles.scoreRadarGrid} points="50,10 90,50 50,90 10,50" />
                    <polygon className={styles.scoreRadarGrid} points="50,25 75,50 50,75 25,50" />
                    <polygon className={styles.scoreRadarGrid} points="50,39 61,50 50,61 39,50" />
                    <path className={styles.scoreRadarAxes} d="M50 10V90M10 50H90" />
                    <polygon className={styles.scoreRadarValue} points={radarPoints} />
                  </svg>
                </div>
                <span className={styles.scoreCardMicroLabel}>IELTS band</span>
              </div>

              <div className={styles.scoreSkillsList}>
                {skillBands.map(({ label, value, Icon }) => {
                  const progress = Math.max(0, Math.min(9, value ?? 0)) / 9 * 100;
                  return (
                    <div className={styles.scoreCardSkill} key={label}>
                      <span className={`${styles.scoreCardIcon} ${styles.scoreCardIconSkill}`} aria-hidden="true">
                        <Icon size={17} weight="bold" />
                      </span>
                      <div className={styles.scoreSkillMain}>
                        <span className={styles.scoreCardTitleSkill}>{label}</span>
                        <div
                          className={styles.scoreBandTrack}
                          role="meter"
                          aria-label={`${label} band`}
                          aria-valuemin={0}
                          aria-valuemax={9}
                          aria-valuenow={value ?? undefined}
                          aria-valuetext={value != null ? `Band ${formatBand(value)}` : "Chưa có dữ liệu"}
                          style={{ "--band-progress": `${progress}%` } as CSSProperties}
                        />
                      </div>
                      <span className={styles.scoreCardValueSkill}>
                        {value != null ? formatBand(value) : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* YouPass-style diligence calendar and selected-week activity */}
          <div className={styles.middleActivityGrid}>
            <div className={styles.calendarCard}>
              <div className={styles.calendarHeader}>
                <div className={styles.calendarHeaderTitle}>
                  <div className={styles.calendarIconBox}>
                    <CalendarBlank size={16} weight="bold" />
                  </div>
                  <div className={styles.calendarHeaderCopy}>
                    <span>Biểu đồ “chăm chỉ” của bạn</span>
                    <small>Bấm vào một ngày để xem thống kê của tuần tương ứng.</small>
                  </div>
                </div>
                <div className={styles.calendarControls}>
                  <span className={styles.submissionLegend}><i />Có nộp bài</span>
                  <div className={styles.monthNavigator}>
                    <button
                      type="button"
                      className={styles.monthNavBtn}
                      onClick={() => moveMonth(-1)}
                      aria-label="Tháng trước"
                    >
                      <CaretLeft size={12} weight="bold" />
                    </button>
                    <span className={styles.monthNavText}>
                      Tháng {selectedMonthDate.getMonth() + 1}, {selectedMonthDate.getFullYear()}
                    </span>
                    <button
                      type="button"
                      className={styles.monthNavBtn}
                      onClick={() => moveMonth(1)}
                      aria-label="Tháng sau"
                    >
                      <CaretRight size={12} weight="bold" />
                    </button>
                  </div>
                </div>
              </div>

              <div className={styles.calendarWeekdays}>
                {weekdays.map((day) => (
                  <span key={day}>{day}</span>
                ))}
              </div>

              <div className={styles.calendarDaysGrid}>
                {calendarDays.map((date) => {
                  const key = dateKey(date);
                  const dayNum = date.getDate();
                  const isCurrentMonth = date.getMonth() === selectedMonthDate.getMonth();
                  const isToday = key === dateKey(today);
                  const isSelected = key === dateKey(selectedDate);
                  const act = activityByDate.get(key);
                  const hasAttempts = (act?.totalAttempts ?? 0) > 0;
                  const hasSession = nextSession && dateKey(new Date(nextSession.startsAt)) === key;

                  let cellClass = styles.calDayCell;
                  if (!isCurrentMonth) cellClass += ` ${styles.calDayCellOutside}`;
                  if (isSelected) cellClass += ` ${styles.calDayCellSelected}`;

                  return (
                    <button
                      key={key}
                      type="button"
                      className={cellClass}
                      title={`${key}: ${act?.totalAttempts ?? 0} bài đã nộp`}
                      aria-label={`${date.toLocaleDateString("vi-VN")}, ${act?.totalAttempts ?? 0} bài đã nộp`}
                      aria-pressed={isSelected}
                      onClick={() => selectCalendarDate(date)}
                    >
                      <span className={`${styles.calDayNumber} ${hasAttempts ? styles.calDayNumberActive : ""}`}>
                        {dayNum}
                      </span>
                      <div className={styles.calDayDots}>
                        {isToday && <span className={styles.calDotToday} />}
                        {hasSession && <span className={styles.calDotSession} />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={styles.activityCard}>
              <div className={styles.activityCardHeader}>
                <span className={styles.activityCardTitle}>Thống kê số bài đã làm trong tuần</span>
                <Link href="/student/history" className={styles.activityCardLink}>
                  Xem tất cả →
                </Link>
              </div>
              <p className={styles.activityCardSubtitle}>Dữ liệu từ những bài đã nộp thành công.</p>

              <div className={styles.activityTableWrapper}>
                <table className={styles.activityTable}>
                  <thead>
                    <tr>
                      <th>NGÀY</th>
                      <th aria-label="Reading" title="Reading">
                        <BookOpenText className={styles.activitySkillIcon} size={17} weight="bold" aria-hidden="true" />
                      </th>
                      <th aria-label="Listening" title="Listening">
                        <Headphones className={styles.activitySkillIcon} size={17} weight="bold" aria-hidden="true" />
                      </th>
                      <th aria-label="Writing" title="Writing">
                        <PencilLine className={styles.activitySkillIcon} size={17} weight="bold" aria-hidden="true" />
                      </th>
                      <th aria-label="Speaking" title="Speaking">
                        <Microphone className={styles.activitySkillIcon} size={17} weight="bold" aria-hidden="true" />
                      </th>
                      <th>THỜI GIAN<br />HỌC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weekItems.map(({ date, activity: item }) => (
                      <tr key={dateKey(date)}>
                        <td>{date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}</td>
                        <ActivityCountCell value={item?.reading ?? 0} />
                        <ActivityCountCell value={item?.listening ?? 0} />
                        <ActivityCountCell value={item?.writing ?? 0} />
                        <ActivityCountCell value={item?.speaking ?? 0} />
                        <td className={styles.activityDuration}>{formatDuration(item?.durationSeconds ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className={styles.activityTotalRow}>
                      <td>Tổng</td>
                      <td>{weeklyTotals.reading}</td>
                      <td>{weeklyTotals.listening}</td>
                      <td>{weeklyTotals.writing}</td>
                      <td>{weeklyTotals.speaking}</td>
                      <td>{formatDuration(weeklyTotals.durationSeconds)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>

          {/* Today's Focus Priority Tasks */}
          <section aria-labelledby="today-title">
            <div className={styles.sectionHead}>
              <div className={styles.sectionHeadLeft}>
                <div className={styles.sectionHeadIcon}>
                  <Target size={16} weight="bold" />
                </div>
                <div className={styles.sectionHeadTitles}>
                  <h2 id="today-title">Today&apos;s focus</h2>
                  <p>Chỉ những việc thực sự cần sự chú ý của bạn.</p>
                </div>
              </div>
              <Link href="/student/assignments" className={styles.textLink}>
                Tất cả bài tập →
              </Link>
            </div>

            <div className={styles.todayGrid} style={{ marginTop: "12px" }}>
              <div className={styles.panel}>
                <div className={styles.panelHeader}>
                  <h3>
                    <BookOpenText size={16} weight="bold" /> Priority tasks
                  </h3>
                  <span>{pendingAssignmentCount} bài</span>
                </div>
                {pendingAssignmentCount ? (
                  <div className={styles.taskList}>
                    {pendingAssignments.slice(0, 3).map((item) => (
                      <div key={item.assignmentId} className={styles.taskRow}>
                        <span className={styles.taskIcon}>
                          <BookOpenText size={17} weight="bold" />
                        </span>
                        <span className={styles.taskCopy}>
                          <strong>{item.title}</strong>
                          <span>
                            {item.courseName} · {item.closesAt ? `Hạn ${new Date(item.closesAt).toLocaleDateString("vi-VN")}` : "Không giới hạn thời gian"}
                          </span>
                        </span>
                        <Link href="/student/reading" className={styles.rowAction}>
                          {item.activeAttemptExpiresAt ? "Tiếp tục" : "Mở bài"}
                          <ArrowRight size={12} />
                        </Link>
                      </div>
                    ))}
                    {pendingCourseAssignments.slice(0, 3).map((item) => (
                      <div key={item.assignmentId} className={styles.taskRow}>
                        <span className={styles.taskIcon}><BookOpenText size={17} weight="bold" /></span>
                        <span className={styles.taskCopy}>
                          <strong>{item.title}</strong>
                          <span>{item.courseName} · {item.sessionTitle || (item.sessionNo ? `Buổi ${item.sessionNo}` : "Assignment khóa học")}{item.dueAt ? ` · Hạn ${new Date(item.dueAt).toLocaleDateString("vi-VN")}` : ""}</span>
                        </span>
                        <Link href={`/student/courses/${item.courseId}?tab=assignments`} className={styles.rowAction}>
                          {item.status === "NEEDS_REVISION" ? "Nộp bản sửa" : "Mở bài"}
                          <ArrowRight size={12} />
                        </Link>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className={styles.empty}>
                    <span className={styles.emptyIcon}>
                      <CheckCircle size={20} weight="bold" />
                    </span>
                    <strong>Bạn đã xử lý hết bài được giao.</strong>
                    <p>Khi giáo viên giao bài mới, nhiệm vụ sẽ xuất hiện tại đây.</p>
                  </div>
                )}
              </div>

              <aside className={styles.focusColumn} aria-label="Lịch học và gợi ý">
                {nextSession ? (
                  <article className={styles.sessionCard}>
                    <div className={styles.focusTop}>
                      <p className={styles.sessionTop}>
                        <span><CalendarBlank size={14} weight="bold" /></span> Upcoming class
                      </p>
                      <CourseTrackBadge skillPair={scheduleSkillPair} />
                    </div>
                    <strong>{nextSession.title || nextSession.courseName}</strong>
                    <p>
                      {formatDateTime(nextSession.startsAt)}
                      {nextSession.teacherName ? ` · ${nextSession.teacherName}` : ""}
                    </p>
                    <Link href="/student/schedule">
                      Mở thời khóa biểu →
                    </Link>
                  </article>
                ) : (
                  <article className={styles.sessionCard}>
                    <div className={styles.focusTop}>
                      <p className={styles.sessionTop}>
                        <span><CalendarBlank size={14} weight="bold" /></span> Class schedule
                      </p>
                      <CourseTrackBadge skillPair={scheduleSkillPair} />
                    </div>
                    <strong>Chưa có buổi học sắp tới</strong>
                    <p>Lịch mới sẽ tự động xuất hiện sau khi bạn được xếp lớp.</p>
                    <Link href="/student/schedule">
                      Xem thời khóa biểu →
                    </Link>
                  </article>
                )}
              </aside>
            </div>
          </section>
        </div>

      </div>
    </div>
  );
}

function CourseTrackBadge({
  skillPair,
  inverted = false,
}: {
  skillPair?: "LISTENING_READING" | "SPEAKING_WRITING";
  inverted?: boolean;
}) {
  if (!skillPair) return null;
  const listeningReading = skillPair === "LISTENING_READING";
  return (
    <span
      className={styles.trackBadge}
      data-inverted={inverted || undefined}
      title={listeningReading ? "Khóa Listening & Reading" : "Khóa Speaking & Writing"}
    >
      <b>{listeningReading ? "LR" : "SW"}</b>
      <span>{listeningReading ? "Listening & Reading" : "Speaking & Writing"}</span>
    </span>
  );
}

function DashboardSkeleton() {
  return (
    <div className={styles.overview} aria-busy="true" aria-label="Đang tải dữ liệu học tập">
      <div className={styles.skeleton} />
      <div className={styles.skeleton} />
    </div>
  );
}

function DashboardError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={styles.errorState}>
      <div>
        <WarningCircle size={36} className="mx-auto text-[#BD4F70]" weight="duotone" />
        <h2>Không tải được góc học tập</h2>
        <p>{message}</p>
        <button type="button" onClick={onRetry} className={styles.retry}>
          <ArrowClockwise size={15} /> Thử lại
        </button>
      </div>
    </div>
  );
}
