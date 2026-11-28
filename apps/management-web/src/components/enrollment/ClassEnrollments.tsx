import {
  ArrowRight,
  CalendarBlank,
  Check,
  CheckCircle,
  Clock,
  DotsSixVertical,
  Eye,
  Funnel,
  GraduationCap,
  Kanban,
  MagnifyingGlass,
  NotePencil,
  Plus,
  Table,
  Target,
  UserCheck,
  UserPlus,
  Users,
  Warning,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useState, type DragEvent } from "react";
import type { ClassSession, Course, Enrollment, SkillPair, StudentSummary } from "../../academic-types";
import { enrollmentStatusLabel } from "../../academic-types";
import { apiFetch } from "../../lib/api";
import { StatusBadge } from "../AdminUi";
import { ApiMediaImage } from "../ApiMediaImage";

type WorkspaceMode = "visual" | "table";
type RosterFilter = "unplaced" | "placed" | "all";
type ClassFilter = "recruiting" | "all";
type SkillFilter = "ALL" | SkillPair;

interface ScheduleConflictItem {
  studentId: string;
  studentName: string;
  studentCode: string;
  existingCourseName: string;
  existingCourseCode: string;
  existingSessionLabel: string;
  targetSessionLabel: string;
  overlapWindowLabel: string;
}

interface PendingConflictPrompt {
  targetCourse: Course;
  eligibleStudentIds: string[];
  alreadyInCourseCount: number;
  conflicts: ScheduleConflictItem[];
}

interface ClassEnrollmentsProps {
  items: Enrollment[];
  allEnrollments?: Enrollment[];
  classes: Course[];
  students: StudentSummary[];
  query: string;
  setQuery: (query: string) => void;
  classId: string;
  setClassId: (classId: string) => void;
  onEdit: (item: Enrollment) => void;
  onSelectStudent: (studentId: string) => void;
  onQuickAddToClass?: (courseId: string) => void;
  onRefresh?: () => void | Promise<void>;
}

const DRAG_MIME = "application/x-tis-student-ids";

const sessionDateFmt = new Intl.DateTimeFormat("vi-VN", {
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
});

const sessionTimeFmt = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
});

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "HV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function StudentAvatar({
  name,
  avatarPath,
  selected = false,
  sizeClass = "h-8 w-8",
}: {
  name: string;
  avatarPath?: string | null;
  selected?: boolean;
  sizeClass?: string;
}) {
  const fallback = (
    <div
      className={`grid ${sizeClass} shrink-0 place-items-center rounded-lg text-[11px] font-black ${
        selected ? "bg-white/20 text-white" : "bg-primary-container/25 text-primary"
      }`}
    >
      {getInitials(name)}
    </div>
  );

  if (!avatarPath) return fallback;

  return (
    <ApiMediaImage
      src={avatarPath}
      alt={name}
      className={`${sizeClass} shrink-0 rounded-lg object-cover ${
        selected ? "ring-2 ring-white/80" : "ring-1 ring-outline-variant/35"
      }`}
      fallback={fallback}
    />
  );
}

function CourseAvatar({
  course,
  sizeClass = "h-10 w-10",
}: {
  course?: Course | null;
  sizeClass?: string;
}) {
  const fallback = (
    <div
      className={`grid ${sizeClass} shrink-0 place-items-center rounded-xl border border-outline-variant/35 ${
        course?.skillPair === "SPEAKING_WRITING"
          ? "bg-violet-50 text-violet-700"
          : "bg-primary-container/20 text-primary"
      }`}
    >
      <GraduationCap size={18} weight="duotone" />
    </div>
  );

  if (!course?.coverImageUrl) return fallback;

  return (
    <ApiMediaImage
      src={course.coverImageUrl}
      alt={course.coverImageAltText || course.name}
      className={`${sizeClass} shrink-0 rounded-xl object-cover ring-1 ring-outline-variant/35`}
      fallback={fallback}
    />
  );
}

function classStatusMeta(status: Course["status"]) {
  switch (status) {
    case "OPEN":
      return { label: "Đang tuyển", dot: "bg-emerald-500", badge: "border-emerald-200 bg-emerald-50 text-emerald-700" };
    case "ACTIVE":
      return { label: "Đang học", dot: "bg-primary", badge: "border-primary/25 bg-primary-container/20 text-primary" };
    case "COMPLETED":
      return { label: "Hoàn thành", dot: "bg-violet-500", badge: "border-violet-200 bg-violet-50 text-violet-700" };
    case "CANCELLED":
    default:
      return { label: "Đã hủy", dot: "bg-outline", badge: "border-outline-variant/50 bg-surface-container text-on-surface-variant" };
  }
}

function skillPairShort(skillPair: SkillPair): string {
  return skillPair === "LISTENING_READING" ? "L & R" : "S & W";
}

function formatSessionWindow(session: ClassSession): string {
  const start = new Date(session.startsAt);
  const end = new Date(session.endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return `Buổi ${session.sessionNo}`;
  return `${sessionDateFmt.format(start)} (${sessionTimeFmt.format(start)}–${sessionTimeFmt.format(end)})`;
}

function formatScheduleSummary(sessions: ClassSession[] | undefined): string {
  if (!sessions) return "Đang tải lịch...";
  const active = sessions.filter(s => s.status !== "CANCELLED");
  if (!active.length) return "Chưa xếp lịch buổi";
  const slots = new Set<string>();
  active.slice(0, 6).forEach(s => {
    const start = new Date(s.startsAt);
    const end = new Date(s.endsAt);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      const weekday = sessionDateFmt.format(start).split(",")[0];
      slots.add(`${weekday} ${sessionTimeFmt.format(start)}–${sessionTimeFmt.format(end)}`);
    }
  });
  const sample = Array.from(slots).slice(0, 2).join(", ");
  return sample ? `${active.length} buổi · ${sample}` : `${active.length} buổi`;
}

function sessionsOverlap(a: ClassSession, b: ClassSession): boolean {
  if (a.status === "CANCELLED" || b.status === "CANCELLED") return false;
  const startA = new Date(a.startsAt).getTime();
  const endA = new Date(a.endsAt).getTime();
  const startB = new Date(b.startsAt).getTime();
  const endB = new Date(b.endsAt).getTime();
  if ([startA, endA, startB, endB].some(Number.isNaN)) return false;
  return startA < endB && startB < endA;
}

export default function ClassEnrollments({
  items,
  allEnrollments,
  classes,
  students,
  query,
  setQuery,
  classId,
  setClassId,
  onEdit,
  onSelectStudent,
  onQuickAddToClass,
  onRefresh,
}: ClassEnrollmentsProps) {
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("visual");
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>("unplaced");
  const [rosterQuery, setRosterQuery] = useState("");
  const [classFilter, setClassFilter] = useState<ClassFilter>("recruiting");
  const [skillFilter, setSkillFilter] = useState<SkillFilter>("ALL");
  const [classQuery, setClassQuery] = useState("");

  // Schedule sessions cache per course for real-time conflict checking
  const [sessionsByCourse, setSessionsByCourse] = useState<Record<string, ClassSession[]>>({});
  const [schedulesLoading, setSchedulesLoading] = useState(false);

  // Multi-select + batch / drag state
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [batchTargetCourseId, setBatchTargetCourseId] = useState<string>("");
  const [draggingStudentIds, setDraggingStudentIds] = useState<string[]>([]);
  const [dragOverCourseId, setDragOverCourseId] = useState<string | null>(null);
  const [pendingConflictPrompt, setPendingConflictPrompt] = useState<PendingConflictPrompt | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  const enrollments = allEnrollments ?? items;

  const studentMap = useMemo(() => new Map(students.map(s => [s.id, s])), [students]);
  const courseMap = useMemo(() => new Map(classes.map(c => [c.id, c])), [classes]);
  const getStudent = (studentId: string) => studentMap.get(studentId);
  const getClassName = (id: string) => {
    const value = courseMap.get(id);
    return value ? `${value.name} (${value.code})` : "Lớp không xác định";
  };

  // Load sessions for active/recruiting courses + any course that currently holds students
  useEffect(() => {
    const relevantCourseIds = Array.from(
      new Set([
        ...classes.filter(c => c.status === "OPEN" || c.status === "ACTIVE").map(c => c.id),
        ...enrollments
          .filter(e => e.status === "ACTIVE" || e.status === "PENDING" || e.status === "PAUSED")
          .map(e => e.courseId),
      ])
    ).filter(id => !(id in sessionsByCourse));

    if (!relevantCourseIds.length) return;

    let cancelled = false;
    setSchedulesLoading(true);
    void Promise.allSettled(
      relevantCourseIds.map(async courseId => {
        const list = await apiFetch<ClassSession[]>(`/admin/courses/${courseId}/sessions`);
        return [courseId, list] as const;
      })
    )
      .then(results => {
        if (cancelled) return;
        setSessionsByCourse(prev => {
          const next = { ...prev };
          results.forEach(res => {
            if (res.status === "fulfilled") {
              next[res.value[0]] = res.value[1];
            }
          });
          return next;
        });
      })
      .finally(() => {
        if (!cancelled) setSchedulesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [classes, enrollments, sessionsByCourse]);

  // Active classes map per student
  const activeEnrollmentsByStudent = useMemo(() => {
    const map = new Map<string, Enrollment[]>();
    enrollments.forEach(item => {
      if (item.status === "ACTIVE" || item.status === "PENDING" || item.status === "PAUSED") {
        const list = map.get(item.studentId) ?? [];
        list.push(item);
        map.set(item.studentId, list);
      }
    });
    return map;
  }, [enrollments]);

  const enrollmentsByCourse = useMemo(() => {
    const map = new Map<string, Enrollment[]>();
    enrollments.forEach(item => {
      if (item.status === "WITHDRAWN") return;
      const list = map.get(item.courseId) ?? [];
      list.push(item);
      map.set(item.courseId, list);
    });
    return map;
  }, [enrollments]);

  const unplacedCount = useMemo(
    () => students.filter(student => !activeEnrollmentsByStudent.has(student.id)).length,
    [students, activeEnrollmentsByStudent]
  );

  const placedCount = students.length - unplacedCount;

  const filteredRoster = useMemo(() => {
    const needle = rosterQuery.trim().toLowerCase();
    return students.filter(student => {
      const hasClass = activeEnrollmentsByStudent.has(student.id);
      if (rosterFilter === "unplaced" && hasClass) return false;
      if (rosterFilter === "placed" && !hasClass) return false;
      if (!needle) return true;
      return `${student.fullName} ${student.studentCode} ${student.email ?? ""} ${student.phone ?? ""}`
        .toLowerCase()
        .includes(needle);
    });
  }, [students, rosterFilter, activeEnrollmentsByStudent, rosterQuery]);

  const recruitingClasses = useMemo(() => {
    return classes.filter(course => course.status === "OPEN" || course.status === "ACTIVE");
  }, [classes]);

  const visibleClasses = useMemo(() => {
    const needle = classQuery.trim().toLowerCase();
    return classes.filter(course => {
      if (classFilter === "recruiting" && course.status !== "OPEN" && course.status !== "ACTIVE") {
        return false;
      }
      if (skillFilter !== "ALL" && course.skillPair !== skillFilter) return false;
      if (!needle) return true;
      return `${course.name} ${course.code} ${course.level ?? ""}`.toLowerCase().includes(needle);
    });
  }, [classes, classFilter, skillFilter, classQuery]);

  const effectiveBatchCourseId =
    batchTargetCourseId && recruitingClasses.some(c => c.id === batchTargetCourseId)
      ? batchTargetCourseId
      : recruitingClasses[0]?.id ?? classes[0]?.id ?? "";

  const selectedSet = useMemo(() => new Set(selectedStudentIds), [selectedStudentIds]);

  // Real-time schedule conflict detector against a target course
  function findScheduleConflicts(studentIds: string[], targetCourseId: string): ScheduleConflictItem[] {
    const targetSessions = sessionsByCourse[targetCourseId] ?? [];
    if (!targetSessions.length) return [];

    const conflicts: ScheduleConflictItem[] = [];

    for (const studentId of studentIds) {
      const student = studentMap.get(studentId);
      const currentEnrollments = (activeEnrollmentsByStudent.get(studentId) ?? []).filter(
        e => e.courseId !== targetCourseId
      );
      if (!currentEnrollments.length) continue;

      let matched: ScheduleConflictItem | null = null;
      for (const existing of currentEnrollments) {
        const existingCourse = courseMap.get(existing.courseId);
        const existingSessions = sessionsByCourse[existing.courseId] ?? [];
        for (const targetSes of targetSessions) {
          for (const existingSes of existingSessions) {
            if (sessionsOverlap(targetSes, existingSes)) {
              matched = {
                studentId,
                studentName: student?.fullName || "Học viên",
                studentCode: student?.studentCode || studentId.slice(0, 8),
                existingCourseName: existingCourse?.name || "Lớp khác",
                existingCourseCode: existingCourse?.code || "",
                existingSessionLabel: `Buổi ${existingSes.sessionNo}`,
                targetSessionLabel: `Buổi ${targetSes.sessionNo}`,
                overlapWindowLabel: formatSessionWindow(targetSes),
              };
              break;
            }
          }
          if (matched) break;
        }
        if (matched) break;
      }

      if (matched) conflicts.push(matched);
    }

    return conflicts;
  }

  // Live preview of conflicts for currently checked or dragged students
  const previewStudentIds = draggingStudentIds.length > 0 ? draggingStudentIds : selectedStudentIds;

  function toggleStudentSelection(studentId: string) {
    setSelectedStudentIds(prev =>
      prev.includes(studentId) ? prev.filter(id => id !== studentId) : [...prev, studentId]
    );
  }

  function toggleSelectAllVisible() {
    const visibleIds = filteredRoster.map(s => s.id);
    if (!visibleIds.length) return;
    const allSelected = visibleIds.every(id => selectedSet.has(id));
    if (allSelected) {
      setSelectedStudentIds(prev => prev.filter(id => !visibleIds.includes(id)));
    } else {
      setSelectedStudentIds(prev => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  async function executeEnrollments(studentIds: string[], courseId: string, skippedAlreadyInCourse = 0) {
    const targetCourse = courseMap.get(courseId);
    if (!targetCourse || !studentIds.length) return;

    setSubmitting(true);
    setFeedback(null);

    try {
      const results = await Promise.allSettled(
        studentIds.map(studentId =>
          apiFetch("/admin/enrollments", {
            method: "POST",
            body: JSON.stringify({
              courseId,
              studentId,
              notes: "Xếp lớp trực quan",
            }),
          })
        )
      );

      const succeeded = results.filter(r => r.status === "fulfilled").length;
      const failedResults = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");

      if (succeeded > 0) {
        const skipNote = skippedAlreadyInCourse > 0 ? ` (bỏ qua ${skippedAlreadyInCourse} HV đã có trong lớp)` : "";
        const failNote = failedResults.length > 0 ? ` · ${failedResults.length} lượt không xếp được` : "";
        setFeedback({
          kind: "success",
          message: `Đã xếp thành công ${succeeded} học viên vào lớp ${targetCourse.name} (${targetCourse.code})${skipNote}${failNote}.`,
        });
        setSelectedStudentIds(prev => prev.filter(id => !studentIds.includes(id)));
        await onRefresh?.();
      } else {
        const firstReason = failedResults[0]?.reason;
        setFeedback({
          kind: "error",
          message: firstReason instanceof Error ? firstReason.message : "Không thể xếp học viên vào lớp này.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function assignStudentsToCourse(studentIds: string[], courseId: string) {
    const targetCourse = courseMap.get(courseId);
    if (!targetCourse || !studentIds.length || submitting) return;

    const existingInCourse = new Set(
      enrollments
        .filter(e => e.courseId === courseId && e.status !== "WITHDRAWN")
        .map(e => e.studentId)
    );

    const eligibleIds = studentIds.filter(id => !existingInCourse.has(id));
    const skippedCount = studentIds.length - eligibleIds.length;

    if (!eligibleIds.length) {
      setFeedback({
        kind: "error",
        message: `Tất cả học viên được chọn đã có trong lớp ${targetCourse.name} (${targetCourse.code}).`,
      });
      return;
    }

    // Ensure target course sessions are loaded before finalizing
    let latestMap = sessionsByCourse;
    if (!(courseId in latestMap)) {
      try {
        const list = await apiFetch<ClassSession[]>(`/admin/courses/${courseId}/sessions`);
        latestMap = { ...latestMap, [courseId]: list };
        setSessionsByCourse(prev => ({ ...prev, [courseId]: list }));
      } catch {
        // Proceed cleanly if course schedule query fails
      }
    }

    const conflicts = findScheduleConflicts(eligibleIds, courseId);
    if (conflicts.length > 0) {
      setPendingConflictPrompt({
        targetCourse,
        eligibleStudentIds: eligibleIds,
        alreadyInCourseCount: skippedCount,
        conflicts,
      });
      return;
    }

    await executeEnrollments(eligibleIds, courseId, skippedCount);
  }

  function handleStudentDragStart(event: DragEvent<HTMLElement>, studentId: string) {
    const payloadIds = selectedSet.has(studentId) && selectedStudentIds.length > 0
      ? selectedStudentIds
      : [studentId];
    setDraggingStudentIds(payloadIds);
    event.dataTransfer.setData(DRAG_MIME, JSON.stringify(payloadIds));
    event.dataTransfer.effectAllowed = "copyMove";
  }

  function handleDragEnd() {
    setDraggingStudentIds([]);
    setDragOverCourseId(null);
  }

  function handleColumnDragOver(event: DragEvent<HTMLElement>, courseId: string) {
    if (!event.dataTransfer.types.includes(DRAG_MIME) && draggingStudentIds.length === 0) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    if (dragOverCourseId !== courseId) {
      setDragOverCourseId(courseId);
    }
  }

  function handleColumnDrop(event: DragEvent<HTMLElement>, courseId: string) {
    event.preventDefault();
    setDragOverCourseId(null);
    let ids = draggingStudentIds;
    try {
      const raw = event.dataTransfer.getData(DRAG_MIME);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) ids = parsed.filter(v => typeof v === "string");
      }
    } catch {
      // Fallback to state draggingStudentIds
    }
    setDraggingStudentIds([]);
    if (ids.length > 0) {
      void assignStudentsToCourse(ids, courseId);
    }
  }

  const conflictedBatchIds = new Set(pendingConflictPrompt?.conflicts.map(c => c.studentId) ?? []);
  const conflictFreeBatchIds =
    pendingConflictPrompt?.eligibleStudentIds.filter(id => !conflictedBatchIds.has(id)) ?? [];

  return (
    <div className="space-y-4">
      {/* Top Mode & Quick KPI Header */}
      <section className="flex flex-col gap-3 rounded-2xl border border-outline-variant/40 bg-surface p-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-outline-variant/50 bg-surface-container-low p-0.5" role="group" aria-label="Chế độ xếp lớp">
            <button
              type="button"
              onClick={() => setWorkspaceMode("visual")}
              aria-pressed={workspaceMode === "visual"}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-all ${
                workspaceMode === "visual"
                  ? "bg-surface text-primary shadow-2xs"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Kanban size={15} weight="duotone" />
              Xếp lớp trực quan
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode("table")}
              aria-pressed={workspaceMode === "table"}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-all ${
                workspaceMode === "table"
                  ? "bg-surface text-primary shadow-2xs"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Table size={15} />
              Danh sách ghi danh ({items.length})
            </button>
          </div>

          <span className="hidden text-xs text-on-surface-variant xl:inline">
            Kéo thả hoặc chọn nhiều học viên (kể cả HV đã có lớp) — hệ thống tự kiểm tra trùng lịch học.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {schedulesLoading && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-surface-container px-2.5 py-1 font-semibold text-on-surface-variant">
              <Clock size={12} className="animate-spin" /> Đang đối chiếu lịch...
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/80 px-2.5 py-1 font-bold text-amber-800">
            <Users size={13} weight="duotone" />
            Chưa xếp lớp: {unplacedCount}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-1 font-bold text-emerald-800">
            <GraduationCap size={13} weight="duotone" />
            Lớp đang tuyển: {recruitingClasses.length}
          </span>
        </div>
      </section>

      {/* Action Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-bold ${
            feedback.kind === "success"
              ? "border-emerald-200 bg-emerald-50/90 text-emerald-800"
              : "border-error/30 bg-error-container/15 text-error"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.kind === "success" ? <CheckCircle size={17} weight="fill" /> : <WarningCircle size={17} weight="fill" />}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Đóng thông báo"
            className="rounded-lg p-1 hover:bg-black/5"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* MODE 1: VISUAL SPLIT WORKSPACE */}
      {workspaceMode === "visual" && (
        <div className="grid overflow-hidden rounded-2xl border border-outline-variant/45 bg-surface shadow-sm lg:grid-cols-[350px_minmax(0,1fr)]">
          {/* LEFT FROSTED ROSTER SIDEBAR */}
          <aside className="flex max-h-[780px] flex-col border-b border-outline-variant/35 bg-surface-container-low/55 lg:border-b-0 lg:border-r">
            <div className="space-y-3 border-b border-outline-variant/30 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-primary">
                    Nguồn học viên
                  </span>
                  <h2 className="font-display text-base font-extrabold text-on-surface">
                    Danh sách ({filteredRoster.length})
                  </h2>
                </div>
                {filteredRoster.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAllVisible}
                    className="rounded-lg border border-outline-variant/50 bg-surface px-2.5 py-1 text-[11px] font-bold text-on-surface hover:border-primary/40 hover:text-primary"
                  >
                    {filteredRoster.every(s => selectedSet.has(s.id)) ? "Bỏ chọn hết" : "Chọn tất cả"}
                  </button>
                )}
              </div>

              {/* 3 Filter Pills: Unplaced | Placed | All */}
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-outline-variant/40 bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setRosterFilter("unplaced")}
                  className={`rounded-lg px-1.5 py-1.5 text-[11px] font-bold transition-colors ${
                    rosterFilter === "unplaced"
                      ? "bg-primary text-on-primary shadow-2xs"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Chưa lớp ({unplacedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setRosterFilter("placed")}
                  className={`rounded-lg px-1.5 py-1.5 text-[11px] font-bold transition-colors ${
                    rosterFilter === "placed"
                      ? "bg-primary text-on-primary shadow-2xs"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Đã có lớp ({placedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setRosterFilter("all")}
                  className={`rounded-lg px-1.5 py-1.5 text-[11px] font-bold transition-colors ${
                    rosterFilter === "all"
                      ? "bg-primary text-on-primary shadow-2xs"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Tất cả ({students.length})
                </button>
              </div>

              <label className="relative block">
                <MagnifyingGlass
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
                />
                <input
                  value={rosterQuery}
                  onChange={e => setRosterQuery(e.target.value)}
                  placeholder="Tìm tên, mã HV, SĐT..."
                  className="w-full rounded-xl border border-outline-variant/55 bg-surface py-2 pl-9 pr-3 text-xs text-on-surface outline-none transition-colors placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
            </div>

            {/* Draggable Student List */}
            <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
              {filteredRoster.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant/45 bg-surface/65 px-4 py-8 text-center">
                  <UserCheck size={24} className="mx-auto text-emerald-600" weight="duotone" />
                  <p className="mt-2 text-xs font-bold text-on-surface">
                    {rosterFilter === "unplaced"
                      ? "Tất cả học viên đều đã có lớp!"
                      : "Không tìm thấy học viên phù hợp."}
                  </p>
                  {rosterFilter === "unplaced" && students.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRosterFilter("all")}
                      className="mt-2 text-xs font-bold text-primary hover:underline"
                    >
                      Xem tất cả {students.length} học viên để xếp thêm lớp
                    </button>
                  )}
                </div>
              ) : (
                filteredRoster.map(student => {
                  const selected = selectedSet.has(student.id);
                  const activeEnrollments = activeEnrollmentsByStudent.get(student.id) ?? [];
                  const enrolledClassCodes = activeEnrollments
                    .map(e => courseMap.get(e.courseId)?.code)
                    .filter(Boolean);

                  return (
                    <div
                      key={student.id}
                      draggable
                      onDragStart={e => handleStudentDragStart(e, student.id)}
                      onDragEnd={handleDragEnd}
                      onClick={() => toggleStudentSelection(student.id)}
                      className={`group flex cursor-grab items-center gap-2.5 rounded-xl border p-2.5 transition-all active:cursor-grabbing ${
                        selected
                          ? "border-primary bg-primary text-on-primary shadow-sm"
                          : "border-outline-variant/40 bg-surface hover:border-primary/40 hover:shadow-2xs"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          toggleStudentSelection(student.id);
                        }}
                        aria-label={`Chọn ${student.fullName}`}
                        className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors ${
                          selected
                            ? "border-white/70 bg-white text-primary"
                            : "border-outline-variant bg-surface-container-low text-transparent group-hover:border-primary/60"
                        }`}
                      >
                        <Check size={12} weight="bold" />
                      </button>

                      <StudentAvatar
                        name={student.fullName}
                        avatarPath={student.avatarPath}
                        selected={selected}
                        sizeClass="h-8 w-8"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <strong
                            className={`truncate text-xs font-extrabold ${
                              selected ? "text-white" : "text-on-surface"
                            }`}
                          >
                            {student.fullName}
                          </strong>
                          {student.targetBand != null && (
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                selected
                                  ? "bg-white/20 text-white"
                                  : "bg-surface-container text-on-surface-variant"
                              }`}
                            >
                              {student.currentBand != null ? `${student.currentBand}→` : "Mục tiêu "}
                              {student.targetBand}
                            </span>
                          )}
                        </div>
                        <div
                          className={`mt-0.5 flex items-center gap-1.5 truncate text-[10px] ${
                            selected ? "text-white/85" : "text-on-surface-variant"
                          }`}
                        >
                          <span className="font-mono">{student.studentCode}</span>
                          <span>·</span>
                          <span className="truncate">
                            {enrolledClassCodes.length > 0
                              ? `Đang học: ${enrolledClassCodes.join(", ")}`
                              : "Chưa xếp lớp"}
                          </span>
                        </div>
                      </div>

                      <DotsSixVertical
                        size={16}
                        className={`shrink-0 ${selected ? "text-white/75" : "text-outline"}`}
                      />
                    </div>
                  );
                })
              )}
            </div>

            {/* Sticky Batch Action Bar when >= 1 Student Selected */}
            {selectedStudentIds.length > 0 && (
              <div className="space-y-2 border-t border-primary/25 bg-primary-container/15 p-3">
                <div className="flex items-center justify-between text-xs font-extrabold text-primary">
                  <span>Đã chọn {selectedStudentIds.length} học viên</span>
                  <button
                    type="button"
                    onClick={() => setSelectedStudentIds([])}
                    className="text-[11px] font-bold text-on-surface-variant hover:text-on-surface"
                  >
                    Bỏ chọn
                  </button>
                </div>
                <select
                  aria-label="Chọn lớp xếp hàng loạt"
                  value={effectiveBatchCourseId}
                  onChange={e => setBatchTargetCourseId(e.target.value)}
                  className="w-full rounded-xl border border-outline-variant/60 bg-surface px-3 py-2 text-xs font-bold text-on-surface outline-none focus:border-primary"
                >
                  {classes.map(course => {
                    const conflicts = findScheduleConflicts(selectedStudentIds, course.id);
                    return (
                      <option key={course.id} value={course.id}>
                        {course.name} ({course.code}){conflicts.length > 0 ? ` — ⚠ Trùng lịch (${conflicts.length})` : ""}
                      </option>
                    );
                  })}
                </select>

                {effectiveBatchCourseId && findScheduleConflicts(selectedStudentIds, effectiveBatchCourseId).length > 0 && (
                  <p className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800">
                    <Warning size={14} weight="fill" className="shrink-0" />
                    Phát hiện trùng lịch với lớp hiện tại — bấm nút để xem chi tiết.
                  </p>
                )}

                <button
                  type="button"
                  disabled={submitting || !effectiveBatchCourseId}
                  onClick={() => void assignStudentsToCourse(selectedStudentIds, effectiveBatchCourseId)}
                  className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-extrabold text-on-primary shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
                >
                  <UserPlus size={15} weight="bold" />
                  {submitting ? "Đang xếp lớp..." : `Xếp ${selectedStudentIds.length} học viên vào lớp`}
                </button>
              </div>
            )}
          </aside>

          {/* RIGHT KANBAN BOARD FOR RECRUITING CLASSES */}
          <div className="flex min-w-0 flex-col bg-surface">
            {/* Board Top Bar */}
            <div className="flex flex-col gap-2.5 border-b border-outline-variant/30 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-outline-variant/45 bg-surface-container-low p-0.5">
                  <button
                    type="button"
                    onClick={() => setClassFilter("recruiting")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      classFilter === "recruiting"
                        ? "bg-surface text-primary shadow-2xs"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    Lớp đang tuyển ({recruitingClasses.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setClassFilter("all")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      classFilter === "all"
                        ? "bg-surface text-primary shadow-2xs"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    Tất cả lớp ({classes.length})
                  </button>
                </div>

                <select
                  aria-label="Lọc kỹ năng lớp"
                  value={skillFilter}
                  onChange={e => setSkillFilter(e.target.value as SkillFilter)}
                  className="rounded-xl border border-outline-variant/50 bg-surface px-3 py-1.5 text-xs font-bold text-on-surface-variant outline-none focus:border-primary"
                >
                  <option value="ALL">Mọi cặp kỹ năng</option>
                  <option value="LISTENING_READING">Listening &amp; Reading</option>
                  <option value="SPEAKING_WRITING">Speaking &amp; Writing</option>
                </select>
              </div>

              <label className="relative w-full sm:w-56">
                <MagnifyingGlass
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
                />
                <input
                  value={classQuery}
                  onChange={e => setClassQuery(e.target.value)}
                  placeholder="Tìm tên hoặc mã lớp..."
                  className="w-full rounded-xl border border-outline-variant/50 bg-surface py-1.5 pl-8 pr-3 text-xs text-on-surface outline-none placeholder:text-on-surface-variant focus:border-primary"
                />
              </label>
            </div>

            {/* Horizontal Columns Container */}
            <div className="flex-1 overflow-x-auto p-4">
              {visibleClasses.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-low/40 px-6 py-16 text-center">
                  <GraduationCap size={28} className="mx-auto text-primary" weight="duotone" />
                  <p className="mt-2 text-sm font-bold text-on-surface">Chưa có lớp học phù hợp bộ lọc</p>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Chuyển sang “Tất cả lớp” hoặc đổi từ khóa tìm kiếm để hiển thị thêm lớp học.
                  </p>
                </div>
              ) : (
                <div className="flex min-w-max items-start gap-4">
                  {visibleClasses.map(course => {
                    const classRoster = enrollmentsByCourse.get(course.id) ?? [];
                    const statusInfo = classStatusMeta(course.status);
                    const isDropTarget = dragOverCourseId === course.id;
                    const capacityPct = course.capacity > 0 ? Math.min(100, Math.round((classRoster.length / course.capacity) * 100)) : 0;
                    const nearFull = course.capacity > 0 && classRoster.length >= course.capacity;

                    // Live conflict preview against previewStudentIds
                    const rosterStudentSet = new Set(classRoster.map(r => r.studentId));
                    const candidateIds = previewStudentIds.filter(id => !rosterStudentSet.has(id));
                    const liveConflicts = candidateIds.length > 0 ? findScheduleConflicts(candidateIds, course.id) : [];

                    return (
                      <section
                        key={course.id}
                        onDragOver={e => handleColumnDragOver(e, course.id)}
                        onDragLeave={() => {
                          if (dragOverCourseId === course.id) setDragOverCourseId(null);
                        }}
                        onDrop={e => handleColumnDrop(e, course.id)}
                        className={`flex max-h-[680px] w-[325px] shrink-0 flex-col rounded-2xl border transition-all ${
                          isDropTarget
                            ? liveConflicts.length > 0
                              ? "border-2 border-dashed border-amber-500 bg-amber-50/40 shadow-md ring-4 ring-amber-500/15"
                              : "border-2 border-dashed border-primary bg-primary-container/15 shadow-md ring-4 ring-primary/10"
                            : "border-outline-variant/45 bg-surface-container-low/45"
                        }`}
                      >
                        {/* Class Column Header */}
                        <div className="space-y-2.5 border-b border-outline-variant/25 p-3.5">
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex min-w-0 items-start gap-2.5">
                              <CourseAvatar course={course} sizeClass="h-11 w-11" />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${statusInfo.badge}`}>
                                    <span className={`h-1.5 w-1.5 rounded-full ${statusInfo.dot}`} />
                                    {statusInfo.label}
                                  </span>
                                  <span className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold text-on-surface-variant ring-1 ring-outline-variant/35">
                                    {course.code}
                                  </span>
                                </div>
                                <h3 className="mt-1 line-clamp-2 font-display text-sm font-extrabold leading-snug text-on-surface">
                                  {course.name}
                                </h3>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-lg bg-surface px-2 py-1 text-xs font-black text-on-surface shadow-2xs ring-1 ring-outline-variant/30">
                              {classRoster.length}/{course.capacity}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-on-surface-variant">
                            <span className="inline-flex items-center gap-1">
                              <Target size={12} className="text-primary" />
                              Target {course.targetBand ?? "—"}
                            </span>
                            <span>·</span>
                            <span>{skillPairShort(course.skillPair)}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <CalendarBlank size={12} />
                              {new Date(course.startsOn).toLocaleDateString("vi-VN")}
                            </span>
                          </div>

                          {/* Course Real Schedule Digest */}
                          <p className="flex items-center gap-1.5 truncate text-[11px] font-medium text-on-surface-variant">
                            <Clock size={12} className="shrink-0 text-primary" />
                            <span className="truncate">{formatScheduleSummary(sessionsByCourse[course.id])}</span>
                          </p>

                          {/* Capacity Fill Bar */}
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                nearFull ? "bg-amber-500" : "bg-primary"
                              }`}
                              style={{ width: `${capacityPct}%` }}
                            />
                          </div>

                          {/* Live Conflict / Compatibility Pill while Selecting or Dragging */}
                          {previewStudentIds.length > 0 && (
                            candidateIds.length === 0 ? (
                              <div className="rounded-lg border border-outline-variant/40 bg-surface px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant">
                                Học viên đang chọn đã có trong lớp này
                              </div>
                            ) : liveConflicts.length > 0 ? (
                              <div
                                title={liveConflicts.map(c => `${c.studentName}: trùng ${c.existingCourseCode} (${c.overlapWindowLabel})`).join("\n")}
                                className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800"
                              >
                                <Warning size={13} weight="fill" className="shrink-0" />
                                <span className="truncate">
                                  Trùng lịch {liveConflicts.length}/{candidateIds.length} HV ({liveConflicts[0].overlapWindowLabel})
                                </span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                                <CheckCircle size={13} weight="fill" className="shrink-0" />
                                <span>Lịch học hợp lệ · Không trùng giờ</span>
                              </div>
                            )
                          )}

                          {/* Quick "+" Bar */}
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => {
                              if (selectedStudentIds.length > 0) {
                                void assignStudentsToCourse(selectedStudentIds, course.id);
                              } else {
                                onQuickAddToClass?.(course.id);
                              }
                            }}
                            className={`flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-colors ${
                              selectedStudentIds.length > 0
                                ? liveConflicts.length > 0
                                  ? "border-amber-300 bg-amber-600 text-white shadow-2xs hover:bg-amber-700"
                                  : "border-primary/35 bg-primary text-on-primary shadow-2xs hover:opacity-95"
                                : "border-outline-variant/55 bg-surface text-on-surface-variant hover:border-primary/45 hover:text-primary"
                            }`}
                          >
                            <Plus size={14} weight="bold" />
                            {selectedStudentIds.length > 0
                              ? liveConflicts.length > 0
                                ? `Kiểm tra trùng lịch (${selectedStudentIds.length} HV)`
                                : `Xếp ${selectedStudentIds.length} HV đã chọn vào lớp`
                              : "Thêm học viên vào lớp"}
                          </button>
                        </div>

                        {/* Drop Feedback Strip */}
                        {isDropTarget && (
                          <div
                            className={`mx-3 mt-3 flex items-center justify-center gap-1.5 rounded-xl border bg-surface px-3 py-2 text-xs font-extrabold ${
                              liveConflicts.length > 0
                                ? "border-amber-300 text-amber-800"
                                : "border-primary/30 text-primary"
                            }`}
                          >
                            <ArrowRight size={14} weight="bold" />
                            {liveConflicts.length > 0
                              ? `Thả để kiểm tra & xử lý ${liveConflicts.length} HV trùng lịch`
                              : `Thả để xếp ${draggingStudentIds.length} học viên vào lớp`}
                          </div>
                        )}

                        {/* Enrolled Students Cards Inside Class (also draggable to add to another class!) */}
                        <div className="flex-1 space-y-2 overflow-y-auto p-3">
                          {classRoster.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-outline-variant/45 bg-surface/65 px-3 py-8 text-center text-xs text-on-surface-variant">
                              Chưa có học viên. Kéo thẻ học viên từ cột trái thả vào đây.
                            </div>
                          ) : (
                            classRoster.map(enrollment => {
                              const student = getStudent(enrollment.studentId);
                              return (
                                <article
                                  key={enrollment.id}
                                  draggable
                                  onDragStart={e => handleStudentDragStart(e, enrollment.studentId)}
                                  onDragEnd={handleDragEnd}
                                  title="Kéo thẻ sang lớp khác để xếp thêm lớp cho học viên này"
                                  className="group cursor-grab rounded-xl border border-outline-variant/40 bg-surface p-3 shadow-2xs transition-all hover:border-primary/35 hover:shadow-sm active:cursor-grabbing"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex min-w-0 items-center gap-2.5">
                                      <StudentAvatar
                                        name={student?.fullName || "Học viên"}
                                        avatarPath={student?.avatarPath}
                                        sizeClass="h-8 w-8"
                                      />
                                      <div className="min-w-0">
                                        <button
                                          type="button"
                                          onClick={() => onSelectStudent(enrollment.studentId)}
                                          className="block max-w-full truncate text-left text-xs font-extrabold text-on-surface hover:text-primary"
                                        >
                                          {student?.fullName || "Học viên"}
                                        </button>
                                        <span className="block truncate font-mono text-[10px] text-on-surface-variant">
                                          {student?.studentCode || enrollment.studentId.slice(0, 8)}
                                        </span>
                                      </div>
                                    </div>
                                    <StatusBadge value={enrollment.status}>
                                      {enrollmentStatusLabel[enrollment.status]}
                                    </StatusBadge>
                                  </div>

                                  {enrollment.notes && (
                                    <p className="mt-2 line-clamp-1 text-[11px] text-on-surface-variant">
                                      {enrollment.notes}
                                    </p>
                                  )}

                                  <div className="mt-2.5 flex items-center justify-between border-t border-outline-variant/20 pt-2 text-[11px]">
                                    <span className="text-on-surface-variant">
                                      {new Date(enrollment.enrolledAt).toLocaleDateString("vi-VN")}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => onSelectStudent(enrollment.studentId)}
                                        className="inline-flex items-center gap-1 rounded-md border border-primary/20 px-2 py-0.5 font-bold text-primary hover:bg-primary-container/15"
                                      >
                                        <Eye size={12} /> Học bạ
                                      </button>
                                      <button
                                        type="button"
                                        title="Cập nhật ghi danh"
                                        onClick={() => onEdit(enrollment)}
                                        className="rounded-md border border-outline-variant/50 p-1 text-on-surface-variant hover:border-primary/40 hover:text-primary"
                                      >
                                        <NotePencil size={12} />
                                      </button>
                                    </div>
                                  </div>
                                </article>
                              );
                            })
                          )}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: CLASSIC ENROLLMENT TABLE VIEW */}
      {workspaceMode === "table" && (
        <div className="space-y-4">
          <div className="flex flex-col items-stretch gap-4 rounded-2xl border border-outline-variant/30 bg-surface p-4 shadow-sm md:flex-row md:items-center">
            <div className="relative max-w-md flex-1">
              <MagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" size={18} />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Tìm theo mã học sinh hoặc ghi chú..."
                className="w-full rounded-xl border border-outline-variant/60 bg-surface py-2 pl-10 pr-4 text-sm text-on-surface-variant transition-all focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="flex w-full items-center gap-3 md:w-auto">
              <Funnel size={16} className="text-on-surface-variant" />
              <select
                value={classId}
                onChange={event => setClassId(event.target.value)}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface px-3 py-2 text-xs font-bold text-on-surface-variant transition-all focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary md:w-64"
              >
                <option value="all">Tất cả lớp học</option>
                {classes.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-outline-variant/40 bg-surface-container-low">
                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-on-surface-variant">Học viên</th>
                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-on-surface-variant">Lớp học</th>
                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-on-surface-variant">Ngày ghi danh</th>
                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-on-surface-variant">Trạng thái</th>
                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-on-surface-variant">Ghi chú</th>
                    <th className="w-32 px-6 py-4 text-center text-xs font-bold uppercase tracking-wider text-on-surface-variant">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/25">
                  {items.map(item => {
                    const student = getStudent(item.studentId);
                    const course = courseMap.get(item.courseId);
                    return (
                    <tr key={item.id} className="transition-colors hover:bg-surface-container-low/20">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <StudentAvatar
                            name={student?.fullName || "Học viên"}
                            avatarPath={student?.avatarPath}
                            sizeClass="h-9 w-9"
                          />
                          <div className="min-w-0">
                            <strong className="block text-sm font-bold text-on-surface">
                              {student?.fullName || "Hồ sơ học viên không còn tồn tại"}
                            </strong>
                            <span className="mt-0.5 block font-mono text-[10px] text-on-surface-variant">
                              {student?.studentCode || item.studentId}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-semibold text-on-surface">
                        <div className="flex items-center gap-2.5">
                          <CourseAvatar course={course} sizeClass="h-8 w-8" />
                          <span>{getClassName(item.courseId)}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-semibold tabular-nums text-on-surface-variant">
                        {new Date(item.enrolledAt).toLocaleDateString("vi-VN")}
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge value={item.status}>{enrollmentStatusLabel[item.status]}</StatusBadge>
                      </td>
                      <td className="max-w-[240px] truncate px-6 py-4 font-medium text-on-surface-variant">
                        {item.notes || "—"}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            title="Xem học bạ chi tiết"
                            onClick={() => onSelectStudent(item.studentId)}
                            className="flex items-center gap-1 rounded-lg border border-primary/20 px-2.5 py-1.5 text-xs font-bold text-primary transition-colors hover:bg-primary-container/10"
                          >
                            <Eye size={14} />
                            Học bạ
                          </button>
                          <button
                            title="Cập nhật ghi danh"
                            onClick={() => onEdit(item)}
                            className="rounded-lg border border-outline-variant p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container"
                          >
                            <NotePencil size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SCHEDULE CONFLICT RESOLUTION MODAL */}
      {pendingConflictPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-conflict-title"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface shadow-2xl">
            <header className="flex items-start justify-between gap-3 border-b border-outline-variant/30 bg-amber-50/70 px-5 py-4">
              <div className="flex items-start gap-3">
                <CourseAvatar course={pendingConflictPrompt.targetCourse} sizeClass="h-10 w-10" />
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-amber-800">
                    <Warning size={13} weight="fill" /> Cảnh báo trùng lịch học
                  </span>
                  <h2 id="schedule-conflict-title" className="font-display text-lg font-extrabold text-on-surface">
                    Xếp vào {pendingConflictPrompt.targetCourse.name}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingConflictPrompt(null)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-on-surface-variant hover:bg-black/5"
              >
                <X size={18} />
              </button>
            </header>

            <div className="max-h-[340px] space-y-2.5 overflow-y-auto px-5 py-4">
              <p className="text-xs leading-5 text-on-surface-variant">
                Có <strong className="text-on-surface">{pendingConflictPrompt.conflicts.length} học viên</strong> bị trùng
                khung giờ học với lớp khác đang theo học:
              </p>

              {pendingConflictPrompt.conflicts.map(conflict => {
                const student = getStudent(conflict.studentId);
                return (
                <div
                  key={conflict.studentId}
                  className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StudentAvatar
                        name={conflict.studentName}
                        avatarPath={student?.avatarPath}
                        sizeClass="h-7 w-7"
                      />
                      <strong className="font-extrabold text-on-surface">{conflict.studentName}</strong>
                    </div>
                    <span className="font-mono text-[11px] text-on-surface-variant">{conflict.studentCode}</span>
                  </div>
                  <p className="mt-1.5 text-amber-900">
                    Trùng giờ <strong>{conflict.overlapWindowLabel}</strong>
                  </p>
                  <p className="mt-0.5 text-[11px] text-on-surface-variant">
                    {conflict.targetSessionLabel} lớp mới ↔ {conflict.existingSessionLabel} của lớp{" "}
                    <strong className="text-on-surface">
                      {conflict.existingCourseName} ({conflict.existingCourseCode})
                    </strong>
                  </p>
                </div>
                );
              })}
            </div>

            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-outline-variant/30 bg-surface-container-low/40 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setPendingConflictPrompt(null)}
                className="min-h-9 rounded-xl border border-outline-variant/60 bg-surface px-4 text-xs font-bold text-on-surface hover:bg-surface-container"
              >
                Hủy
              </button>

              {conflictFreeBatchIds.length > 0 && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    const targetId = pendingConflictPrompt.targetCourse.id;
                    const skip = pendingConflictPrompt.alreadyInCourseCount + pendingConflictPrompt.conflicts.length;
                    setPendingConflictPrompt(null);
                    void executeEnrollments(conflictFreeBatchIds, targetId, skip);
                  }}
                  className="min-h-9 rounded-xl border border-primary/30 bg-primary-container/25 px-4 text-xs font-extrabold text-primary hover:bg-primary-container/40"
                >
                  Chỉ xếp {conflictFreeBatchIds.length} HV không trùng
                </button>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  const targetId = pendingConflictPrompt.targetCourse.id;
                  const ids = pendingConflictPrompt.eligibleStudentIds;
                  const skip = pendingConflictPrompt.alreadyInCourseCount;
                  setPendingConflictPrompt(null);
                  void executeEnrollments(ids, targetId, skip);
                }}
                className="min-h-9 rounded-xl bg-amber-600 px-4 text-xs font-extrabold text-white hover:bg-amber-700"
              >
                Vẫn xếp tất cả ({pendingConflictPrompt.eligibleStudentIds.length} HV)
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
