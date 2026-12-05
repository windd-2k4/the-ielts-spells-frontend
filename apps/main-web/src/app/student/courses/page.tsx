"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowClockwise, ArrowLeft, CalendarBlank, CaretDown, ChartBar, GraduationCap, MagnifyingGlass, SortAscending, SquaresFour, WarningCircle } from "@phosphor-icons/react";
import { useStudentPortal } from "@/features/student-hub/StudentPortalProvider";
import { fetchStudentCourses, type StudentCourseItem } from "@/features/student-hub/studentPortalApi";
import { studentPortalErrorMessage } from "@/features/student-hub/studentPortalViewModel";
import { getStudentCoursesHref } from "@/features/student-hub/studentCourseNav";
import { StudentCoursesCuratedTrack } from "@/features/student-hub/courses/StudentCoursesCuratedTrack";

export default function StudentCoursesPage() {
  const router = useRouter();
  const { data, loading: portalLoading } = useStudentPortal();
  const [courses, setCourses] = useState<StudentCourseItem[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [coursesError, setCoursesError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [skill, setSkill] = useState("");
  const [level, setLevel] = useState("");
  const [month, setMonth] = useState("");
  const [sort, setSort] = useState("latest");
  const hasEnrollments = (data?.enrollments.length ?? 0) > 0;

  useEffect(() => {
    if (!portalLoading && hasEnrollments) {
      router.replace(getStudentCoursesHref(data?.enrollments ?? []));
    }
  }, [portalLoading, hasEnrollments, data?.enrollments, router]);

  const loadCourses = useCallback(async () => {
    setLoadingCourses(true);
    setCoursesError(null);
    try {
      setCourses(await fetchStudentCourses());
    } catch (error) {
      setCoursesError(studentPortalErrorMessage(error, "Không thể tải danh sách khóa học. Vui lòng thử lại."));
    } finally {
      setLoadingCourses(false);
    }
  }, []);

  useEffect(() => {
    if (!portalLoading && !hasEnrollments) void loadCourses();
  }, [portalLoading, hasEnrollments, loadCourses]);

  const recommendedCodes = useMemo(
    () => new Set((data?.recommendedCourses ?? []).map((course) => course.code)),
    [data?.recommendedCourses],
  );

  const levels = [...new Set(courses.map((course) => course.level).filter((value): value is string => Boolean(value)))].sort();
  const months = [...new Set(courses.map((course) => course.startsOn?.slice(0, 7)).filter(Boolean))].sort();
  const filteredCourses = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("vi");
    return courses.filter((course) =>
      (!normalizedQuery || `${course.name} ${course.code}`.toLocaleLowerCase("vi").includes(normalizedQuery)) &&
      (!skill || course.skillPair === skill) &&
      (!level || course.level === level) &&
      (!month || course.startsOn?.startsWith(month)),
    ).sort((left, right) => sort === "name"
      ? left.name.localeCompare(right.name, "vi")
      : sort === "earliest"
        ? (left.startsOn || "9999").localeCompare(right.startsOn || "9999")
        : (right.startsOn || "").localeCompare(left.startsOn || ""));
  }, [courses, query, skill, level, month, sort]);
  const hasFilters = Boolean(query || skill || level || month);
  const controlClassName = "min-h-11 w-full appearance-none rounded-xl border border-[var(--student-border)] bg-[var(--student-surface)] pl-10 pr-9 text-sm font-medium text-[var(--student-text)] outline-none transition-colors focus:border-[var(--student-accent)] focus:ring-2 focus:ring-[var(--student-accent-soft)]";
  const filterFields = [
    { label: "Kỹ năng", value: skill, change: setSkill, icon: SquaresFour, options: [["LISTENING_READING", "Listening & Reading"], ["SPEAKING_WRITING", "Speaking & Writing"]] },
    { label: "Trình độ", value: level, change: setLevel, icon: ChartBar, options: levels.map(value => [value, value]) },
    { label: "Khai giảng", value: month, change: setMonth, icon: CalendarBlank, options: months.map(value => [value, `Tháng ${value.slice(5)}/${value.slice(0, 4)}`]) },
    { label: "Sắp xếp", value: sort, change: setSort, icon: SortAscending, options: [["latest", "Mới nhất"], ["earliest", "Khai giảng sớm nhất"], ["name", "Tên A đến Z"]] },
  ];

  if (portalLoading || hasEnrollments) {
    return (
      <div role="status" className="flex min-h-60 items-center justify-center gap-3 text-sm text-[var(--student-text-muted)]">
        <GraduationCap size={24} weight="duotone" />
        {hasEnrollments ? "Đang mở khóa học của bạn..." : "Đang tải khóa học..."}
      </div>
    );
  }

  return (
    <div id="courses-catalog" className="space-y-6 pb-10">
      <header className="pt-1">
        <Link href="/student" className="inline-flex min-h-8 items-center gap-2 text-sm font-medium text-[var(--student-text-muted)] hover:text-[var(--student-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--student-accent)]">
          <ArrowLeft size={18} />Khóa học
        </Link>
        <h1 className="mt-2 font-display text-[28px] font-bold leading-tight tracking-tight text-[var(--student-text)] sm:text-[32px]">
          Khóa học <span className="text-[var(--student-primary-action)]">IELTS</span>
        </h1>
        <p className="mt-2 text-sm leading-6 text-[var(--student-text-muted)]">
          Danh sách các khóa học đang mở. Chọn khóa học phù hợp để bắt đầu lộ trình của bạn.
        </p>
      </header>

      <form role="search" aria-label="Tìm và lọc khóa học" onSubmit={(event) => event.preventDefault()} className="grid grid-cols-2 gap-3 lg:grid-cols-[minmax(220px,2.3fr)_repeat(3,minmax(0,1fr))_minmax(150px,1fr)]">
        <label className="relative col-span-2 lg:col-span-1">
          <span className="sr-only">Tìm kiếm khóa học</span>
          <MagnifyingGlass size={19} className="pointer-events-none absolute left-3.5 top-3 text-[var(--student-text-muted)]" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm kiếm khóa học..." className={`${controlClassName} pr-3`} />
        </label>
        {filterFields.map(({ label, value, change, icon: Icon, options }) => (
          <label key={label} className="relative min-w-0">
            <span className="sr-only">{label}</span>
            <Icon size={18} className="pointer-events-none absolute left-3 top-3.5 text-[var(--student-text-muted)]" />
            <select value={value} onChange={(event) => change(event.target.value)} className={controlClassName}>
              {label !== "Sắp xếp" ? <option value="">{label}</option> : null}
              {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
            </select>
            <CaretDown size={14} className="pointer-events-none absolute right-3 top-4 text-[var(--student-text-muted)]" />
          </label>
        ))}
      </form>
      {hasFilters && !loadingCourses && !coursesError ? (
        <div role="status" className="flex items-center justify-between gap-3 text-sm text-[var(--student-text-muted)]">
          <span>{filteredCourses.length} khóa học phù hợp</span>
          <button type="button" onClick={() => { setQuery(""); setSkill(""); setLevel(""); setMonth(""); }} className="min-h-11 rounded-lg px-3 font-semibold text-[var(--student-accent)] hover:bg-[var(--student-accent-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--student-accent)]">Xóa bộ lọc</button>
        </div>
      ) : null}

      {coursesError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--student-border)] bg-[var(--student-surface)] p-5 text-sm text-[var(--student-text)]">
          <span className="flex items-center gap-2"><WarningCircle size={22} className="shrink-0 text-[var(--student-danger)]" />{coursesError}</span>
          <button type="button" disabled={loadingCourses} onClick={() => void loadCourses()} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-semibold text-[var(--student-accent)] hover:bg-[var(--student-accent-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--student-accent)]">
            <ArrowClockwise size={18} />Thử lại
          </button>
        </div>
      ) : (
        <section id="curated-courses" aria-label="Các khóa học đang mở">
          <StudentCoursesCuratedTrack
            courses={filteredCourses}
            recommendedCodes={recommendedCodes}
            filtered={hasFilters}
            bookmarkKey={data?.profile.id ? `student-course-bookmarks:${data.profile.id}` : undefined}
            onSelectCourse={(course) => router.push(`/student/courses/${course.id}`)}
            loading={loadingCourses}
          />
        </section>
      )}
    </div>
  );
}
