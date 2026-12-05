import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowClockwise, ArrowUpRight } from "@phosphor-icons/react";
import type { StudentPlanUpgradeRequest } from "@ielts/contracts";
import type { Page } from "../../academic-types";
import { apiFetch } from "../../lib/api";

export default function PlanUpgradeRequests() {
  const [data, setData] = useState<Page<StudentPlanUpgradeRequest> | null>(null);
  const [page, setPage] = useState(0), [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true), [error, setError] = useState(""), [busy, setBusy] = useState("");
  useEffect(() => {
    let current = true; setLoading(true); setError("");
    void apiFetch<Page<StudentPlanUpgradeRequest>>(`/admin/student-plan-upgrade-requests?page=${page}&size=10`)
      .then(value => { if (current) setData(value); })
      .catch(value => { if (current) { setData(null); setError(value instanceof Error ? value.message : "Không tải được yêu cầu nâng cấp."); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [page, retry]);
  async function reject(request: StudentPlanUpgradeRequest) {
    if (busy || !window.confirm(`Từ chối yêu cầu nâng cấp của ${request.fullName}? Gói hiện tại không thay đổi.`)) return;
    setBusy(request.id); setError("");
    try { await apiFetch(`/admin/student-plan-upgrade-requests/${request.id}/reject`, { method: "POST" }); setRetry(value => value + 1); }
    catch (value) { setError(value instanceof Error ? value.message : "Không xử lý được yêu cầu."); }
    finally { setBusy(""); }
  }
  return <section className="rounded-2xl border border-outline-variant/50 bg-surface p-5" aria-label="Yêu cầu nâng cấp Pro">
    <header className="flex items-start justify-between gap-3"><div><h2 className="font-display text-lg font-bold">Yêu cầu nâng cấp Pro{data && !loading ? ` (${data.totalElements})` : ""}</h2><p className="mt-1 text-sm text-on-surface-variant">Mở hồ sơ, liên hệ học viên và cấp Pro trong Gói &amp; quyền AI. Cấp Pro sẽ hoàn tất yêu cầu đang chờ.</p></div><button type="button" aria-label="Tải lại yêu cầu nâng cấp" disabled={loading || Boolean(busy)} onClick={() => setRetry(value => value + 1)} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-outline-variant/50"><ArrowClockwise size={18} /></button></header>
    {error && <p role="alert" className="mt-3 text-sm text-error">{error}</p>}
    {loading ? <p role="status" className="mt-4 text-sm">Đang tải yêu cầu…</p> : data && <><div className="mt-4 divide-y divide-outline-variant/30">{data.content.length ? data.content.map(request => <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><strong className="text-sm">{request.fullName}</strong><p className="break-all text-xs text-on-surface-variant">{request.studentCode} · {request.email || "Chưa có email"}</p><p className="mt-1 text-xs text-on-surface-variant">Gửi lúc {new Date(request.requestedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</p></div><div className="flex items-center gap-2"><Link className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant/50 px-3 text-sm font-semibold text-primary" to={`/students/${request.studentId}?tab=access`}>Xem và cấp gói<ArrowUpRight size={16} /></Link><button type="button" disabled={Boolean(busy)} onClick={() => void reject(request)} className="min-h-11 rounded-xl px-3 text-sm text-on-surface-variant disabled:opacity-50">{busy === request.id ? "Đang xử lý…" : "Từ chối"}</button></div></div>) : <p className="py-3 text-sm text-on-surface-variant">Chưa có yêu cầu nâng cấp đang chờ.</p>}</div>{data.totalPages > 1 && <div className="mt-3 flex items-center justify-between text-xs"><button className="min-h-11 px-3 disabled:opacity-40" disabled={page === 0 || Boolean(busy)} onClick={() => setPage(value => value - 1)}>Trước</button><span>Trang {page + 1}/{data.totalPages}</span><button className="min-h-11 px-3 disabled:opacity-40" disabled={data.last || Boolean(busy)} onClick={() => setPage(value => value + 1)}>Sau</button></div>}</>}
  </section>;
}
