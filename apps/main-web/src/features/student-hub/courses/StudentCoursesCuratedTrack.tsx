"use client";

import { useEffect, useState } from "react";
import { ArrowRight, BookmarkSimple, CalendarBlank, Clock, Compass, Headphones, PlayCircle, Microphone, Sparkle, Target } from "@phosphor-icons/react";
import type { StudentCourseItem } from "../studentPortalApi";
import { CourseCoverMediaImage } from "./CourseCoverMediaImage";

interface StudentCoursesCuratedTrackProps {
  courses: StudentCourseItem[];
  recommendedCodes?: Set<string>;
  onSelectCourse: (course: StudentCourseItem) => void;
  loading?: boolean;
  filtered?: boolean;
  bookmarkKey?: string;
}

export function StudentCoursesCuratedTrack({
  courses,
  recommendedCodes = new Set(),
  onSelectCourse,
  loading = false,
  filtered = false,
  bookmarkKey,
}: StudentCoursesCuratedTrackProps) {
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(bookmarkKey ? localStorage.getItem(bookmarkKey) || "[]" : "[]");
      setBookmarks(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : []);
    } catch {
      setBookmarks([]);
    }
  }, [bookmarkKey]);
  function toggleBookmark(id: string) {
    const next = bookmarks.includes(id) ? bookmarks.filter(value => value !== id) : [...bookmarks, id];
    setBookmarks(next);
    try {
      if (bookmarkKey) localStorage.setItem(bookmarkKey, JSON.stringify(next));
    } catch {
      // Keep the selection for this visit when browser storage is unavailable.
    }
  }
  const gridClassName = "grid gap-5 sm:grid-cols-2 xl:grid-cols-4";

  if (loading) {
    return (
      <div className={gridClassName} aria-busy="true" aria-label="Đang tải khóa học">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-[360px] rounded-[22px] border border-[var(--student-border)] bg-[var(--student-surface)] motion-safe:animate-pulse" />
        ))}
      </div>
    );
  }

  if (courses.length === 0) {
    return (
      <div className="rounded-[22px] border border-dashed border-[var(--student-border)] bg-[var(--student-surface)] px-6 py-9 text-center">
        <Compass size={28} weight="duotone" className="mx-auto text-[var(--student-accent)]" />
        <h2 className="mt-3 text-base font-bold text-[var(--student-text)]">{filtered ? "Không tìm thấy khóa học phù hợp" : "Chưa có khóa học đang mở"}</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--student-text-muted)]">
          {filtered ? "Thử từ khóa khác hoặc xóa bộ lọc để xem tất cả khóa học." : "Các khóa học mới sẽ xuất hiện tại đây khi trung tâm mở đăng ký."}
        </p>
      </div>
    );
  }

  return (
    <div className={gridClassName}>
      {courses.map((course) => {
        const isSpeakingWriting = course.skillPair === "SPEAKING_WRITING";
        return (
          <article key={course.id} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--student-border)] bg-[var(--student-surface)] p-2 shadow-[0_3px_12px_rgba(35,25,35,0.04)] transition-colors hover:border-[var(--student-accent)]">
            <div className="relative h-36 shrink-0 overflow-hidden rounded-lg bg-[var(--student-accent-soft)]">
              <CourseCoverMediaImage
                coverImageUrl={course.coverImageUrl}
                coverImageAltText={course.coverImageAltText}
                courseName={course.name}
                skillPair={course.skillPair}
                className="h-full w-full"
                imageClassName="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.03]"
              />
              <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2">
                <span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${course.status === "OPEN" ? "bg-[var(--student-success-soft)] text-[var(--student-success)]" : "bg-[var(--student-accent-soft)] text-[var(--student-accent)]"}`}>
                  {course.status === "OPEN" ? <PlayCircle size={13} weight="fill" /> : <CalendarBlank size={13} weight="bold" />}
                  {course.status === "OPEN" ? "Đang mở" : "Sắp khai giảng"}
                </span>
                <button type="button" onClick={() => toggleBookmark(course.id)} aria-pressed={bookmarks.includes(course.id)} aria-label={`${bookmarks.includes(course.id) ? "Bỏ lưu" : "Lưu"} khóa học ${course.name}`} className="-mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[var(--student-surface)] text-[var(--student-accent)] hover:bg-[var(--student-accent-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--student-accent)]">
                  <BookmarkSimple size={20} weight={bookmarks.includes(course.id) ? "fill" : "regular"} />
                </button>
              </div>
            </div>

            <div className="flex flex-1 flex-col px-2.5 pb-3 pt-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                <span className="rounded bg-[var(--student-accent-soft)] px-1.5 py-0.5 text-[var(--student-text)]">{course.code}</span>
                {recommendedCodes.has(course.code) ? (
                  <span className="inline-flex items-center gap-1 text-[var(--student-accent)]"><Sparkle size={13} weight="fill" />Gợi ý cho bạn</span>
                ) : null}
              </div>
              <h2 className="mt-2 line-clamp-2 min-h-12 font-display text-base font-bold leading-6 tracking-tight text-[var(--student-text)]">{course.name}</h2>
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[var(--student-text-muted)]">
                {isSpeakingWriting ? <Microphone size={15} className="shrink-0 text-[var(--student-accent)]" /> : <Headphones size={15} className="shrink-0 text-[var(--student-accent)]" />}
                {isSpeakingWriting ? "Speaking & Writing" : "Listening & Reading"}
              </p>
              <div className="mt-3 flex min-h-6 flex-wrap items-center gap-2 text-[11px] font-semibold">
                {course.level ? <span className="rounded-md bg-[var(--student-info-soft)] px-2.5 py-1.5 text-[var(--student-info)]">{course.level}</span> : null}
                {course.targetBand != null ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--student-accent-soft)] px-2 py-1 text-[var(--student-accent)]"><Target size={13} />Band {course.targetBand.toFixed(1)}</span>
                ) : null}
              </div>
              <dl className="mt-4 grid grid-cols-2 items-center gap-3 border-t border-[var(--student-border-subtle)] pt-3 text-xs text-[var(--student-text-muted)]">
                <div>
                  <dt className="sr-only">Thời lượng</dt>
                  <dd className="flex items-center gap-1.5 font-semibold text-[var(--student-text)]"><Clock size={16} />{course.totalSessions != null ? `${course.totalSessions} buổi` : "Đang cập nhật"}</dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5"><CalendarBlank size={14} />Khai giảng</dt>
                  <dd className="mt-1 font-semibold text-[var(--student-text)]">{course.startsOn ? new Date(course.startsOn).toLocaleDateString("vi-VN") : "Đang cập nhật"}</dd>
                </div>
              </dl>
              <button type="button" onClick={() => onSelectCourse(course)} aria-label={`Xem khóa học ${course.name}`} className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--student-primary-action)] px-4 text-sm font-semibold text-[var(--student-on-primary)] transition-colors hover:bg-[var(--student-primary-action-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--student-accent)]">
                Xem chi tiết <ArrowRight size={16} weight="bold" />
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
