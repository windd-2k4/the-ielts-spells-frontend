import { useState } from "react";
import { CheckCircle, MagnifyingGlass, UserCircle, WarningCircle } from "@phosphor-icons/react";
import type { AttendanceStatus, AttendanceStudentRow } from "../../academic-types";

export type ZoomReviewRow = { key: string; displayName: string; email: string | null; interactionCount: number; durationSeconds: number | null; suggestedStudentId: string | null; suggestedStatus: AttendanceStatus; warning: string | null };
export type ZoomReviewChoice = { key: string; studentId: string | null; status: AttendanceStatus };
const labels: Record<AttendanceStatus,string> = { PENDING: "Chưa đánh dấu", PRESENT: "Có mặt", LATE: "Đi muộn", LEFT_EARLY: "Về sớm", ABSENT: "Vắng", EXCUSED: "Vắng có phép" };
const normalize = (s:string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase().trim();
const input = "min-h-11 w-full rounded-xl border-outline-variant/60 bg-surface text-sm focus:border-primary focus:ring-primary";

export default function ZoomNameReview({ rows, students, choices, disabled, onChange }: {
  rows: ZoomReviewRow[]; students: AttendanceStudentRow[]; choices: ZoomReviewChoice[];
  disabled: boolean; onChange: (key:string, patch:Partial<ZoomReviewChoice>) => void;
}) {
  const [filter,setFilter] = useState<"REVIEW" | "ALL" | "MATCHED">("REVIEW");
  const [query,setQuery] = useState("");
  const [studentQuery,setStudentQuery] = useState("");
  const saved = (row:ZoomReviewRow) => !!row.suggestedStudentId && students.some(s=>s.studentId===row.suggestedStudentId && s.importEligible===false);
  const pending = rows.filter(r => !choices.find(c => c.key===r.key)?.studentId && !saved(r));
  const visible = rows.filter(row => {
    const matched = !!choices.find(c => c.key===row.key)?.studentId || saved(row);
    return (filter === "ALL" || (filter === "MATCHED" ? matched : !matched)) && normalize(row.displayName+" "+(row.email ?? "")).includes(normalize(query));
  });
  return <section aria-label="Đối chiếu tên người tham gia" className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h4 className="font-bold">Đối chiếu người tham gia</h4><p className="text-sm text-on-surface-variant">{rows.length-pending.length} đã chọn · {pending.length} chưa chọn hoặc bỏ qua</p></div><div className="flex flex-wrap gap-1" role="group" aria-label="Lọc đối chiếu">{([ ["REVIEW","Cần đối chiếu"], ["MATCHED","Đã chọn"], ["ALL","Tất cả"] ] as const).map(([value,label]) => <button key={value} type="button" aria-pressed={filter===value} className={`min-h-11 rounded-xl px-3 text-sm font-semibold ${filter===value ? "bg-primary-container/40 text-primary" : "hover:bg-surface-container"}`} onClick={() => setFilter(value)}>{label}</button>)}</div></div>
    <div className="grid gap-2 sm:grid-cols-2"><label className="relative"><MagnifyingGlass className="pointer-events-none absolute left-3 top-3.5 text-outline"/><span className="sr-only">Tìm tên Zoom</span><input className={`${input} pl-9`} type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Tìm tên hoặc email Zoom"/></label><label><span className="sr-only">Lọc danh sách học viên</span><input className={input} type="search" value={studentQuery} onChange={e=>setStudentQuery(e.target.value)} placeholder="Tìm học viên theo tên hoặc mã"/></label></div>
    <fieldset disabled={disabled} className="space-y-3">
      {!visible.length && <p className="rounded-xl bg-surface-container-low p-5 text-sm text-on-surface-variant">{filter === "REVIEW" && !query ? "Các tên đã được chọn. Mở Đã chọn để kiểm tra trước khi xác nhận." : "Không có người tham gia phù hợp bộ lọc."}</p>}
      {visible.map(row => {
        const choice = choices.find(c=>c.key===row.key);
        const chosen = students.find(s=>s.studentId===choice?.studentId);
        const tokens = normalize(row.displayName).split(/\W+/).filter(t=>t.length>1);
        const suggestions = !choice?.studentId ? students.filter(s=>s.importEligible).map(s=>({ student:s, score:normalize(s.fullName).split(/\s+/).filter(t=>tokens.includes(t)).length })).filter(s=>s.score>=2).sort((a,b)=>b.score-a.score).slice(0,3) : [];
        const options = students.filter(s=>s.studentId===choice?.studentId || normalize(`${s.fullName} ${s.studentCode}`).includes(normalize(studentQuery)));
        return <article key={row.key} className="rounded-xl border border-outline-variant/40 p-3 sm:p-4"><div className="grid gap-4 md:grid-cols-[1fr_1.25fr]">
          <div><div className="flex items-start gap-2">{choice?.studentId ? <CheckCircle size={21} className="mt-0.5 shrink-0 text-primary"/> : <WarningCircle size={21} className="mt-0.5 shrink-0 text-on-surface-variant"/>}<div className="min-w-0"><h5 className="break-words font-semibold">{row.displayName}</h5>{row.email && <p className="break-all text-xs text-on-surface-variant">{row.email}</p>}</div></div><p className="mt-2 text-sm tabular-nums">{row.durationSeconds == null ? "Chưa có thời lượng" : `${Math.round(row.durationSeconds/60)} phút trong buổi`} <span className="text-on-surface-variant">· {row.interactionCount} tin công khai đã ghi nhận</span></p>{row.warning && <p className="mt-1 text-xs text-on-surface-variant">{row.warning}</p>}</div>
          <div className="space-y-2"><label className="block text-xs font-semibold">{saved(row) ? "Đã có điểm danh · dữ liệu hiện tại được giữ nguyên" : "Gắn với học viên"}<select aria-label={`Học viên cho ${row.displayName}`} className={`${input} mt-1`} value={choice?.studentId ?? ""} onChange={e=>onChange(row.key,{studentId:e.target.value || null})}><option value="">Chưa chọn / Bỏ qua người này</option>{options.map(s=><option key={s.studentId} value={s.studentId} disabled={!s.importEligible}>{s.fullName} · {s.studentCode}{!s.importEligible ? " · đã có điểm danh" : ""}</option>)}</select></label>
            {!!suggestions.length && <div className="flex flex-wrap items-center gap-1"><span className="text-xs text-on-surface-variant">Tên gần giống:</span>{suggestions.map(({student:s})=><button type="button" key={s.studentId} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-primary hover:bg-primary-container/25" onClick={()=>onChange(row.key,{studentId:s.studentId})}><UserCircle size={16}/>{s.fullName} · {s.studentCode}</button>)}</div>}
            {chosen && <label className="block text-xs font-semibold">Trạng thái duyệt<select aria-label={`Trạng thái của ${row.displayName}`} className={`${input} mt-1`} value={choice?.status ?? "PENDING"} onChange={e=>onChange(row.key,{status:e.target.value as AttendanceStatus})}>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>}
          </div>
        </div></article>;
      })}
    </fieldset>
    <p className="text-xs text-on-surface-variant">Gợi ý tên gần giống cần bạn xác nhận. Bỏ qua giáo viên, người ngoài lớp hoặc tên chưa xác định. Không có chat không đồng nghĩa học viên vắng.</p>
  </section>;
}
