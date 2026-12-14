import { useEffect, useState } from "react";
import { Archive, ArrowClockwise, BookOpenText, ChartBar, Headphones, SpinnerGap } from "@phosphor-icons/react";
import type { SystemTestAssignment } from "@ielts/contracts";
import { apiFetch } from "../../lib/api";
import AuthenticatedMediaImage from "../test-builder/AuthenticatedMediaImage";
import { SystemTestReportModal } from "./SystemTestReportModal";

const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition disabled:cursor-wait disabled:opacity-50";

export function SystemTestAssignmentPanel() {
  const [items, setItems] = useState<SystemTestAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<SystemTestAssignment | null>(null);

  async function load() {
    setLoading(true); setError("");
    try { setItems(await apiFetch<SystemTestAssignment[]>("/admin/system-test-assignments")); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Chưa tải được các đợt kiểm tra."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function archive(item: SystemTestAssignment) {
    if (!window.confirm(`Lưu trữ “${item.title}”? Đề sẽ ngừng ghim và không nhận lượt làm mới; kết quả cũ được giữ lại.`)) return;
    setBusy(true); setError("");
    try { await apiFetch(`/admin/system-test-assignments/${item.id}`, { method: "DELETE" }); await load(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Chưa lưu trữ được đợt kiểm tra."); }
    finally { setBusy(false); }
  }

  return <section className="space-y-4 rounded-2xl border border-outline-variant/40 bg-surface p-4 shadow-xs sm:p-5" aria-label="Đề kiểm tra đã giao">
    <div className="flex items-center justify-between gap-3"><h3 className="font-extrabold text-on-surface">Các đợt kiểm tra toàn hệ thống</h3><button type="button" className={`${button} border-outline-variant/50 text-on-surface-variant hover:bg-surface-container-low`} disabled={busy || loading} onClick={() => void load()}><ArrowClockwise size={16} className={loading ? "animate-spin" : ""} />Tải lại</button></div>
    {error && <p role="alert" className="rounded-lg bg-error/10 p-3 text-sm text-error">{error}</p>}
    {loading ? <p role="status" className="flex items-center gap-2 py-4 text-sm"><SpinnerGap className="animate-spin" />Đang tải…</p> : !items.length ? <p className="py-4 text-sm text-on-surface-variant">Chưa có đợt kiểm tra.</p> : <div className="space-y-3">{items.map(item => <article className="flex flex-wrap items-center gap-3 rounded-xl border border-outline-variant/40 p-3" key={item.id}>
      <div className="h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-outline-variant/30 bg-surface-container-low">{item.coverImage?.fileUrl ? <AuthenticatedMediaImage fileUrl={item.coverImage.fileUrl} alt={item.coverImage.altText || item.title} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-primary/60" aria-label="Đề chưa có ảnh">{item.skill === "LISTENING" ? <Headphones size={26} weight="duotone" /> : <BookOpenText size={26} weight="duotone" />}</span>}</div>
      <div className="min-w-0 flex-1 basis-48"><strong className="block text-sm text-on-surface">{item.title}</strong><p className="mt-1 text-xs text-on-surface-variant">{item.skill.charAt(0) + item.skill.slice(1).toLowerCase()} · {item.archivedAt ? "Đã lưu trữ" : new Date(item.closesAt).getTime() <= Date.now() ? "Đã đóng" : item.opensAt && new Date(item.opensAt).getTime() > Date.now() ? "Sắp mở" : "Đang mở"} · Hạn {new Date(item.closesAt).toLocaleString("vi-VN")}</p></div>
      <div className="flex flex-wrap gap-2"><button type="button" className={`${button} border-primary/25 bg-primary/8 text-primary hover:bg-primary/15`} onClick={() => setReport(item)}><ChartBar size={17} weight="duotone" />Xem báo cáo</button>{!item.archivedAt && <button type="button" className={`${button} border-outline-variant/50 text-on-surface-variant hover:border-error/30 hover:bg-error/5 hover:text-error`} disabled={busy} onClick={() => void archive(item)}><Archive size={17} />Lưu trữ</button>}</div>
    </article>)}</div>}
    {report && <SystemTestReportModal assignment={report} onClose={() => setReport(null)} />}
  </section>;
}
