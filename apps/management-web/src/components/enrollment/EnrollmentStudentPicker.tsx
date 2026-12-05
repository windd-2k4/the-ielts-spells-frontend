import { useEffect, useRef, useState } from "react";
import { CheckCircle, MagnifyingGlass, SpinnerGap, Student } from "@phosphor-icons/react";
import type { Page, StudentSummary } from "../../academic-types";
import { apiFetch } from "../../lib/api";

export default function EnrollmentStudentPicker({ value, onChange, enrolledIds = [], disabled = false }: {
  value: StudentSummary | null; onChange: (student: StudentSummary | null) => void; enrolledIds?: string[]; disabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page<StudentSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let current = true;
    setLoading(true); setError("");
    const timer = window.setTimeout(() => {
      void apiFetch<Page<StudentSummary>>(`/admin/students?${new URLSearchParams({ q: query.trim(), active: "true", page: String(page), size: "10" })}`)
        .then(result => { if (current) setData(result); })
        .catch(e => { if (current) { setData(null); setError(e instanceof Error ? e.message : "Không tải được danh sách học viên."); } })
        .finally(() => { if (current) setLoading(false); });
    }, query.trim() ? 250 : 0);
    return () => { current = false; window.clearTimeout(timer); };
  }, [query, page, retry]);
  return <div className="space-y-3">
    <label className="block text-sm font-semibold text-on-surface">Tìm học viên<span className="relative mt-2 block"><MagnifyingGlass size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" /><input ref={searchRef} autoFocus value={query} disabled={disabled} onChange={e => { setQuery(e.target.value); setPage(0); }} autoComplete="off" placeholder="Tên, mã học viên, email hoặc số điện thoại" className="min-h-11 w-full rounded-xl border-outline-variant/60 bg-surface pl-10 text-sm focus:border-primary focus:ring-primary" /></span></label>
    {value && <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-container/15 px-4 py-3" role="status"><div className="flex min-w-0 items-center gap-2"><CheckCircle size={20} className="shrink-0 text-primary" weight="fill" /><span className="min-w-0"><strong className="block text-sm">Đã chọn: {value.fullName}</strong><small className="break-words text-on-surface-variant">{value.studentCode} · {value.email || value.phone || "Chưa có liên hệ"}</small></span></div><button type="button" disabled={disabled} onClick={() => { onChange(null); searchRef.current?.focus(); }} className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-semibold text-primary">Bỏ chọn</button></div>}
    <div className="overflow-hidden rounded-xl border border-outline-variant/50 bg-surface" aria-busy={loading}>
      <div className="border-b border-outline-variant/30 bg-surface-container-low px-4 py-2 text-xs font-semibold text-on-surface-variant">Danh sách học viên đang hoạt động{data && !loading && !error ? ` · ${data.totalElements} học viên` : ""}</div>
      {loading ? <p className="flex items-center justify-center gap-2 p-6 text-sm text-on-surface-variant" role="status"><SpinnerGap size={18} className="animate-spin" />Đang tải học viên…</p> : error ? <div className="p-4"><p className="text-sm text-error" role="alert">{error}</p><button type="button" disabled={disabled} onClick={() => setRetry(v => v + 1)} className="mt-2 min-h-11 rounded-lg border border-outline-variant/50 px-3 text-sm font-semibold">Thử lại</button></div> : !data?.content.length ? <div className="p-6 text-center text-sm text-on-surface-variant"><Student size={26} className="mx-auto mb-2" />{query.trim() ? "Không tìm thấy học viên phù hợp." : "Chưa có hồ sơ học viên đang hoạt động."}</div> : <div className="max-h-[290px] overflow-y-auto">{data.content.map(student => {
        const enrolled = enrolledIds.includes(student.id), selected = value?.id === student.id;
        return <button key={student.id} type="button" disabled={disabled || enrolled} aria-pressed={selected} onClick={() => onChange(student)} className={`flex min-h-16 w-full items-center justify-between gap-3 border-b border-outline-variant/25 px-4 py-3 text-left last:border-b-0 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary disabled:cursor-not-allowed disabled:opacity-55 ${selected ? "bg-primary-container/20" : "hover:bg-surface-container-low"}`}><span className="min-w-0"><strong className="block text-sm">{student.fullName}</strong><small className="mt-1 block break-words text-on-surface-variant">{student.studentCode} · {student.email || student.phone || "Chưa có liên hệ"}</small></span><span className="shrink-0 text-xs font-semibold text-primary">{enrolled ? "Đã trong khóa" : selected ? "Đã chọn" : "Chọn"}</span></button>;
      })}</div>}
      {data && !loading && !error && data.totalPages > 1 && <div className="flex items-center justify-between gap-2 border-t border-outline-variant/30 px-3 py-2 text-xs"><button type="button" disabled={disabled || page === 0} onClick={() => setPage(v => v - 1)} className="min-h-11 rounded-lg px-3 font-semibold disabled:opacity-40">Trước</button><span>Trang {page + 1}/{data.totalPages}</span><button type="button" disabled={disabled || page + 1 >= data.totalPages} onClick={() => setPage(v => v + 1)} className="min-h-11 rounded-lg px-3 font-semibold disabled:opacity-40">Sau</button></div>}
    </div>
  </div>;
}
