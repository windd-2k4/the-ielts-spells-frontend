import { CalendarBlank, SpinnerGap, UserPlus, UsersThree, WarningCircle, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { Course, Enrollment, StudentSummary } from "../../academic-types";
import { date, skillPairLabel } from "../../academic-types";
import { apiFetch } from "../../lib/api";
import { useAuth } from "../../auth/AuthContext";
import EnrollmentStudentPicker from "./EnrollmentStudentPicker";

type Props = { course: Course; enrollments: Enrollment[]; open: boolean; onClose: () => void; onSaved: () => Promise<void> };

export default function CourseEnrollmentModal({ course, enrollments, open, onClose, onSaved }: Props) {
  const { roles } = useAuth();
  const canActivate = roles.includes("admin");
  const dialogRef = useRef<HTMLDivElement>(null);
  const [student, setStudent] = useState<StudentSummary | null>(null);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "PENDING">(canActivate ? "ACTIVE" : "PENDING");
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(false);
  const [error, setError] = useState("");
  const occupied = enrollments.filter(e => e.status === "ACTIVE" || e.status === "PENDING").length;
  const seats = Math.max(0, course.capacity - occupied);
  const accepts = course.isActive && course.status !== "CANCELLED" && course.status !== "COMPLETED";
  const duplicate = !!student && enrollments.some(e => e.studentId === student.id);
  const dirty = !created && (!!student || !!notes.trim());
  const close = () => { if (!saving && (!dirty || window.confirm("Hủy ghi danh? Thông tin đang nhập sẽ không được lưu."))) onClose(); };
  const closeRef = useRef(close); closeRef.current = close;

  useEffect(() => {
    if (!open) return;
    setStudent(null); setNotes(""); setStatus(canActivate ? "ACTIVE" : "PENDING"); setError(""); setCreated(false);
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow; document.body.style.overflow = "hidden";
    const keydown = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", keydown);
    return () => { document.body.style.overflow = overflow; window.removeEventListener("keydown", keydown); previous?.focus(); };
  }, [open, canActivate]);

  function trapFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const controls = dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled])');
    if (!controls?.length) return;
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || (!created && (!student || duplicate || !accepts || seats < 1))) return;
    setSaving(true); setError("");
    let saved = created;
    try {
      if (!saved) {
        if (!student) return;
        await apiFetch<Enrollment>("/admin/enrollments", { method: "POST", body: JSON.stringify({ courseId: course.id, studentId: student.id, status, notes: notes.trim() || null }) });
        saved = true; setCreated(true);
      }
      await onSaved(); onClose();
    } catch (e) {
      setError(saved ? "Đã ghi danh thành công nhưng chưa tải lại được danh sách. Nhấn Tải lại danh sách để cập nhật." : e instanceof Error ? e.message : "Không thể ghi danh. Vui lòng thử lại.");
    } finally { setSaving(false); }
  }

  if (!open) return null;
  return <div className="fixed inset-0 z-[70] flex items-end justify-center bg-on-background/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="course-enrollment-title" onKeyDown={trapFocus} className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-outline-variant/40 bg-surface shadow-2xl sm:rounded-2xl">
      <header className="flex items-start justify-between gap-4 border-b border-outline-variant/35 px-5 py-4 sm:px-6"><div><p className="text-xs font-semibold text-primary">{course.code} · {skillPairLabel[course.skillPair]}</p><h2 id="course-enrollment-title" className="mt-1 font-display text-2xl font-bold text-on-surface">Ghi danh học viên</h2><p className="mt-1 text-sm text-on-surface-variant">Chọn học viên từ danh sách để thêm vào khóa học.</p></div><button type="button" disabled={saving} onClick={close} aria-label="Đóng modal ghi danh" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-outline-variant/50"><X size={20} /></button></header>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 sm:p-6 lg:grid-cols-[1.3fr_0.8fr]">
          <EnrollmentStudentPicker value={student} onChange={value => { setStudent(value); setError(""); }} enrolledIds={enrollments.map(e => e.studentId)} disabled={saving || created} />
          <aside className="space-y-4">
            <section className="rounded-xl border border-outline-variant/40 bg-surface-container-low p-4"><h3 className="font-semibold">{course.name}</h3><p className="mt-3 flex items-center gap-2 text-sm text-on-surface-variant"><CalendarBlank size={17} />{date(course.startsOn)} – {course.endsOn ? date(course.endsOn) : "Theo lịch học"}</p><p className="mt-2 flex items-center gap-2 text-sm text-on-surface-variant"><UsersThree size={17} />{occupied}/{course.capacity} học viên · còn {seats} chỗ</p></section>
            <label className="block text-sm font-semibold">Trạng thái ghi danh<select value={status} disabled={saving || created || !canActivate} onChange={e => setStatus(e.target.value as "ACTIVE" | "PENDING")} className="mt-2 min-h-11 w-full rounded-xl border-outline-variant/60 bg-surface text-sm">{canActivate && <option value="ACTIVE">Đang học</option>}<option value="PENDING">Chờ xác nhận học vụ</option></select></label>
            {!canActivate && <p className="text-xs text-on-surface-variant">Nhân viên quản lý học vụ xác nhận kích hoạt lượt ghi danh.</p>}
            <label className="block text-sm font-semibold">Ghi chú <span className="font-normal text-on-surface-variant">(không bắt buộc)</span><textarea rows={3} maxLength={2000} value={notes} disabled={saving || created} onChange={e => setNotes(e.target.value)} placeholder="Nhu cầu học tập, thông tin bàn giao…" className="mt-2 w-full resize-none rounded-xl border-outline-variant/60 bg-surface text-sm" /></label>
            {(!accepts || !seats || duplicate) && <p className="flex items-start gap-2 rounded-xl bg-error-container/20 p-3 text-sm text-error" role="alert"><WarningCircle size={18} className="shrink-0" />{duplicate ? "Học viên đã có trong khóa học này." : !accepts ? "Khóa học không còn nhận ghi danh." : "Khóa học đã đủ sĩ số."}</p>}
          </aside>
        </div>
        {error && <p className="mx-5 mb-4 rounded-xl border border-error/25 bg-error-container/20 p-3 text-sm text-error" role="alert">{error}</p>}
        <footer className="flex items-center justify-between gap-3 border-t border-outline-variant/35 px-5 py-4 sm:px-6"><button type="button" disabled={saving} onClick={close} className="min-h-11 rounded-xl px-4 text-sm font-semibold">Hủy</button><button type="submit" disabled={saving || (!created && (!student || duplicate || !accepts || seats < 1))} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-45">{saving ? <><SpinnerGap size={18} className="animate-spin" />Đang lưu…</> : created ? "Tải lại danh sách" : <><UserPlus size={18} />Ghi danh học viên</>}</button></footer>
      </form>
    </div>
  </div>;
}
