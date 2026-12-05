import { useEffect, useState } from "react";
import { ArrowClockwise, FloppyDisk, Sparkle } from "@phosphor-icons/react";
import type { StudentAccessPlan, StudentAiFeature } from "@ielts/contracts";
import { apiFetch } from "../../lib/api";

const labels: Record<StudentAiFeature,string> = { SPEAKING_EXAMINER: "AI Speaking Examiner", SPEAKING_EVALUATION: "AI Speaking", WRITING_EVALUATION: "Writing Evaluation" };
export default function StudentAccessPanel({ studentId }: { studentId: string }) {
  const [data, setData] = useState<StudentAccessPlan | null>(null);
  const [plan, setPlan] = useState<"BASIC" | "PRO">("BASIC");
  const [limit, setLimit] = useState("7");
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false);
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true; setLoading(true); setError(""); setNotice("");
    void apiFetch<StudentAccessPlan>(`/admin/students/${studentId}/access-plan`).then(result => { if (current) { setData(result); setPlan(result.plan); setLimit(String(result.weeklyLimit)); } })
      .catch(e => { if (current) { setData(null); setError(e instanceof Error ? e.message : "Không tải được gói học viên."); } }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [studentId, retry]);
  const dirty = !!data && (plan !== data.plan || limit !== String(data.weeklyLimit));
  async function save() {
    if (!data || saving) return;
    if (!/^\d+$/.test(limit) || Number(limit) > 1000) { setError("Hạn mức phải là số nguyên từ 0 đến 1000."); return; }
    if (data.plan === "PRO" && plan === "BASIC" && !window.confirm("Chuyển về Cơ bản sẽ dừng quyền sử dụng ba tính năng AI Pro. Dữ liệu bài làm đã có được giữ lại. Tiếp tục?")) return;
    setSaving(true); setError(""); setNotice("");
    try { const result = await apiFetch<StudentAccessPlan>(`/admin/students/${studentId}/access-plan`, { method: "PUT", body: JSON.stringify({ plan, weeklyLimit: Number(limit), revision: data.revision }) }); setData(result); setPlan(result.plan); setLimit(String(result.weeklyLimit)); setNotice("Đã cập nhật gói và hạn mức. Số lượt đã dùng trong tuần được giữ nguyên."); }
    catch (e) { setError(e instanceof Error ? e.message : "Không lưu được gói học viên."); } finally { setSaving(false); }
  }
  return <section className="rounded-2xl border border-outline-variant/50 bg-surface p-5 sm:p-6" aria-label="Gói và quyền AI">
    <div className="flex items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 font-display text-xl font-bold"><Sparkle size={22} className="text-primary" />Gói Cơ bản / Pro</h2><p className="mt-1 text-sm text-on-surface-variant">Admin cấp gói và điều chỉnh số lượt AI hàng tuần cho học viên.</p></div><button type="button" aria-label="Tải lại gói học viên" disabled={loading || saving} onClick={() => { if (!dirty || window.confirm("Bỏ thay đổi chưa lưu và tải lại gói?")) setRetry(v => v + 1); }} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-outline-variant/50"><ArrowClockwise size={18} /></button></div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-error-container/20 p-3 text-sm text-error">{error}</p>}
    {notice && <p role="status" className="mt-4 rounded-xl bg-primary-container/15 p-3 text-sm text-primary">{notice}</p>}
    {loading ? <p className="mt-5 text-sm" role="status">Đang tải gói học viên…</p> : data && <>
      <form onSubmit={e => { e.preventDefault(); void save(); }} className="mt-5 grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]"><label className="text-sm font-semibold">Gói hiện tại<select aria-label="Gói hiện tại" value={plan} disabled={saving} onChange={e => setPlan(e.target.value as "BASIC" | "PRO")} className="mt-2 min-h-11 w-full rounded-xl border-outline-variant/60 bg-surface"><option value="BASIC">Cơ bản</option><option value="PRO">Pro</option></select></label><label className="text-sm font-semibold">Tổng lượt AI / tuần<input aria-label="Tổng lượt AI / tuần" type="number" min={0} max={1000} step={1} required value={limit} disabled={saving} onChange={e => setLimit(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border-outline-variant/60 bg-surface" /></label><button disabled={saving || !dirty} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-45"><FloppyDisk size={17} />{saving ? "Đang lưu…" : "Lưu gói"}</button></form>
      <p className="mt-3 text-xs leading-5 text-on-surface-variant">Cơ bản giữ các chức năng học tập thông thường. Pro bổ sung ba tính năng bên dưới. Mặc định 7 lượt/tuần dùng chung cho cả ba chức năng; tính từ thứ Hai 00:00 theo giờ Việt Nam. Mỗi phiên/bài làm tính một lượt, thử lại cùng bài không trừ thêm.</p>
      <p className="mt-4 rounded-xl bg-primary-container/15 p-4 text-sm font-semibold text-primary">{data.plan === "PRO" ? `Quỹ AI chung: còn ${data.remainingThisWeek}/${data.weeklyLimit} lượt · đã dùng ${data.usedThisWeek} lượt trong tuần` : "Gói Cơ bản chưa bao gồm ba tính năng AI Pro."}</p><div className="mt-4 grid gap-3 sm:grid-cols-3">{(Object.keys(labels) as StudentAiFeature[]).map(feature => <div key={feature} className="rounded-xl border border-outline-variant/35 bg-surface-container-low p-4"><strong className="text-sm">{labels[feature]}</strong><p className="mt-2 text-xl font-bold text-primary">{data.plan === "PRO" ? `${data.features[feature].used} lượt` : "Gói Pro"}</p><p className="mt-1 text-xs text-on-surface-variant">{data.plan === "PRO" ? "Đã dùng từ quỹ AI chung tuần này" : "Chưa được cấp quyền"}</p></div>)}</div>
      <p className="mt-3 text-xs text-on-surface-variant">Đặt lại lượt: {new Date(data.resetsAt).toLocaleString("vi-VN")}. Đổi gói hoặc hạn mức không xóa lịch sử sử dụng.</p>
    </>}
  </section>;
}
