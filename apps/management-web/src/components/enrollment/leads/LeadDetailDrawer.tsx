import {
  Check,
  Copy,
  Envelope,
  GraduationCap,
  IdentificationBadge,
  Phone,
  UserPlus,
  X,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Course, Page, StudentSummary } from "../../../academic-types";
import { apiFetch } from "../../../lib/api";
import type { ConsultingLead } from "../AdmissionsLeads";
import {
  bandGapLabel,
  dateFormatter,
  dateTimeFormatter,
  getInitials,
  STAGE_INDICATOR,
  STAGE_LABELS,
  type LeadStatus,
} from "./types";

interface LeadDetailDrawerProps {
  lead: ConsultingLead;
  courses: Course[];
  courseMap: Map<string, Course>;
  copiedId: string | null;
  busy: boolean;
  onCopyPhone: (id: string, phone: string) => void;
  onClose: () => void;
  onStatus: (id: string, next: LeadStatus) => void | Promise<void>;
  onConvert: (lead: ConsultingLead) => void;
  onOpenStudent?: (studentId: string) => void;
}

export function LeadDetailDrawer({
  lead,
  courses,
  courseMap,
  copiedId,
  busy,
  onCopyPhone,
  onClose,
  onStatus,
  onConvert,
  onOpenStudent,
}: LeadDetailDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [matchedStudents, setMatchedStudents] = useState<StudentSummary[]>([]);
  const [checkingStudent, setCheckingStudent] = useState(false);

  useEffect(() => {
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prevFocus?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    const q = (lead.phone || lead.email || lead.fullName || "").trim();
    if (!q) return;
    let cancelled = false;
    setCheckingStudent(true);
    void apiFetch<Page<StudentSummary>>(`/admin/students?q=${encodeURIComponent(q)}&size=3`)
      .then(result => {
        if (!cancelled) setMatchedStudents(result.content);
      })
      .catch(() => {
        if (!cancelled) setMatchedStudents([]);
      })
      .finally(() => {
        if (!cancelled) setCheckingStudent(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lead.email, lead.fullName, lead.phone]);

  const interestedCourse = lead.interestedCourseId ? courseMap.get(lead.interestedCourseId) : undefined;
  const recommendedCourses = useMemo(() => {
    const open = courses.filter(c => c.status === "OPEN" || c.status === "ACTIVE");
    if (lead.targetBand == null) return open.slice(0, 2);
    return [...open]
      .sort((a, b) => {
        const diffA = a.targetBand != null ? Math.abs(a.targetBand - lead.targetBand!) : 99;
        const diffB = b.targetBand != null ? Math.abs(b.targetBand - lead.targetBand!) : 99;
        return diffA - diffB;
      })
      .slice(0, 2);
  }, [courses, lead.targetBand]);

  const meta = STAGE_INDICATOR[lead.status];
  const gap = bandGapLabel(lead.currentBand, lead.targetBand);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-drawer-title"
        className="flex h-full w-full max-w-lg flex-col border-l border-outline-variant/50 bg-surface shadow-2xl"
      >
        <header className="border-b border-outline-variant/50 px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border text-sm font-bold ${meta.avatarClass}`}
              >
                {getInitials(lead.fullName)}
              </span>
              <div className="min-w-0">
                <h2 id="lead-drawer-title" className="truncate font-display text-lg font-bold text-on-surface">
                  {lead.fullName}
                </h2>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  {lead.source || "Chưa rõ nguồn"} · Tiếp nhận {dateFormatter.format(new Date(lead.createdAt))}
                </p>
              </div>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Đóng chi tiết"
              className="grid h-9 w-9 place-items-center rounded-md border border-outline-variant/50 text-on-surface-variant hover:bg-surface-container"
            >
              <X size={16} />
            </button>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
            <span className={`inline-flex items-center gap-1.5 rounded border border-outline-variant/60 bg-surface-container-low px-2.5 py-1 font-semibold ${meta.textClass}`}>
              <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
              {STAGE_LABELS[lead.status]}
            </span>
            {lead.phone && (
              <a
                href={`tel:${lead.phone}`}
                className="inline-flex h-7 items-center gap-1.5 rounded border border-outline-variant/60 bg-surface px-2.5 font-semibold text-on-surface hover:border-primary hover:text-primary"
              >
                <Phone size={13} className="text-primary" /> {lead.phone}
              </a>
            )}
            {lead.phone && (
              <button
                type="button"
                onClick={() => onCopyPhone(lead.id, lead.phone!)}
                className="inline-flex h-7 items-center gap-1 rounded border border-outline-variant/60 bg-surface px-2 text-on-surface-variant hover:text-on-surface"
              >
                {copiedId === lead.id ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                <span>{copiedId === lead.id ? "Đã chép" : "Chép SĐT"}</span>
              </button>
            )}
            {lead.email && (
              <a
                href={`mailto:${lead.email}`}
                className="inline-flex h-7 items-center gap-1.5 rounded border border-outline-variant/60 bg-surface px-2.5 font-medium text-on-surface-variant hover:text-primary"
              >
                <Envelope size={13} /> {lead.email}
              </a>
            )}
          </div>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-xs">
          {/* Academic Goal Summary */}
          <dl className="divide-y divide-outline-variant/40 rounded-md border border-outline-variant/60">
            <DetailRow label="Band hiện tại" value={lead.currentBand != null ? String(lead.currentBand) : lead.currentLevel || "Chưa có"} />
            <DetailRow label="Band mục tiêu" value={lead.targetBand != null ? String(lead.targetBand) : "Chưa xác định"} />
            {gap && <DetailRow label="Mức cần tăng" value={gap} />}
            <DetailRow
              label="Khóa học quan tâm"
              value={interestedCourse ? `${interestedCourse.name} (${interestedCourse.code})` : lead.interestedProgram || "Chưa chọn cụ thể"}
            />
            <DetailRow
              label="Giờ hẹn liên hệ"
              value={
                lead.preferredContactAt
                  ? dateTimeFormatter.format(new Date(lead.preferredContactAt))
                  : "Chưa chọn giờ"
              }
            />
            <DetailRow
              label="Cập nhật gần nhất"
              value={dateTimeFormatter.format(new Date(lead.updatedAt || lead.createdAt))}
            />
          </dl>

          {!interestedCourse && recommendedCourses.length > 0 && (
            <div className="space-y-2 rounded-md border border-outline-variant/60 bg-surface-container-low/50 p-3.5">
              <strong className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Khóa học đang mở tham khảo
              </strong>
              <div className="space-y-1.5">
                {recommendedCourses.map(course => (
                  <div key={course.id} className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-on-surface">
                      {course.name} ({course.code})
                    </span>
                    {course.targetBand != null && (
                      <span className="text-[11px] font-semibold text-primary">Target {course.targetBand}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Matched Student Profile Check */}
          <div className="rounded-md border border-outline-variant/60 bg-surface-container-low/50 p-3.5">
            {lead.convertedStudentId ? (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                  <GraduationCap size={16} /> Đã liên kết tài khoản học viên
                </span>
                {onOpenStudent && (
                  <button
                    type="button"
                    onClick={() => onOpenStudent(lead.convertedStudentId!)}
                    className="font-bold text-primary hover:underline"
                  >
                    Mở hồ sơ
                  </button>
                )}
              </div>
            ) : checkingStudent ? (
              <span className="text-on-surface-variant">Đang kiểm tra tài khoản học viên trùng khớp...</span>
            ) : matchedStudents.length > 0 ? (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 font-bold text-on-surface">
                  <IdentificationBadge size={15} className="text-primary" /> Đã có tài khoản học viên trùng liên hệ:
                </p>
                {matchedStudents.map(student => (
                  <div key={student.id} className="flex items-center justify-between rounded border border-outline-variant/40 bg-surface px-3 py-2">
                    <div>
                      <strong className="block font-semibold text-on-surface">{student.fullName}</strong>
                      <span className="font-mono text-[11px] text-on-surface-variant">{student.studentCode}</span>
                    </div>
                    {onOpenStudent && (
                      <button
                        type="button"
                        onClick={() => onOpenStudent(student.id)}
                        className="font-bold text-primary hover:underline"
                      >
                        Xem
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <span className="text-on-surface-variant">Chưa có tài khoản học viên trùng SĐT hoặc email.</span>
            )}
          </div>

          {lead.notes && (
            <div className="rounded-md border border-outline-variant/60 bg-surface-container-low/40 p-3.5">
              <strong className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Ghi chú
              </strong>
              <p className="whitespace-pre-wrap leading-5 text-on-surface">{lead.notes}</p>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/50 px-6 py-4">
          <div className="flex flex-wrap gap-2">
            {lead.status === "NEW" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onStatus(lead.id, "CONTACTED")}
                className="h-9 rounded-md border border-outline-variant/70 bg-surface px-3 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary disabled:opacity-50"
              >
                Đánh dấu đã liên hệ
              </button>
            )}
            {(lead.status === "NEW" || lead.status === "CONTACTED") && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onStatus(lead.id, "QUALIFIED")}
                className="h-9 rounded-md border border-outline-variant/70 bg-surface px-3 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary disabled:opacity-50"
              >
                Xác nhận đủ điều kiện
              </button>
            )}
            {lead.status === "QUALIFIED" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onConvert(lead)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-semibold text-on-primary hover:opacity-90 disabled:opacity-50"
              >
                <UserPlus size={14} weight="bold" /> Tạo ghi danh
              </button>
            )}
          </div>

          {!["CONVERTED", "LOST"].includes(lead.status) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onStatus(lead.id, "LOST")}
              className="h-9 rounded-md px-3 text-xs font-semibold text-error hover:bg-error-container/20 disabled:opacity-50"
            >
              Ngừng theo đuổi
            </button>
          )}
        </footer>
      </aside>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-2.5">
      <dt className="text-on-surface-variant">{label}</dt>
      <dd className="text-right font-semibold text-on-surface">{value}</dd>
    </div>
  );
}
