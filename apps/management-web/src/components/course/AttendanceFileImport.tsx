import { useEffect, useRef, useState } from "react";
import { apiFetch, apiUpload } from "../../lib/api";
import type { AttendanceSheet, AttendanceStatus, AttendanceStudentRow } from "../../academic-types";
import ZoomAttendanceSync from "./ZoomAttendanceSync";

type Rules = { minimumAttendancePercent: number | null; lateMinutes: number | null; earlyLeaveMinutes: number | null; timeZone: string; confirmed: boolean; updatedAt: string | null };
type ImportRow = { key: string; displayName: string; email: string | null; interactionCount: number; durationSeconds: number | null; suggestedStudentId: string | null; suggestedStatus: AttendanceStatus; warning: string | null };
type Preview = { fingerprint: string; alreadyImported: boolean; rules: Rules; rows: ImportRow[]; warnings: string[] };
type Choice = { key: string; studentId: string | null; status: AttendanceStatus };
type Receipt = { id: string; importedAt: string; source: string; metadata: { rows?: number } };
const statuses: Record<AttendanceStatus, string> = { PENDING: "Chưa đánh dấu", PRESENT: "Có mặt", LATE: "Đi muộn", LEFT_EARLY: "Về sớm", ABSENT: "Vắng", EXCUSED: "Vắng có phép" };
const inputClass = "min-h-11 w-full rounded-xl border-outline-variant/60 bg-surface text-sm focus:border-primary focus:ring-primary";
const buttonClass = "min-h-11 rounded-xl border border-outline-variant/50 px-4 text-sm font-bold disabled:opacity-40";

export default function AttendanceFileImport({ courseId, sessionId, students, canConfigure, onImported, onBusyChange }: {
  courseId: string; sessionId: string; students: AttendanceStudentRow[]; canConfigure: boolean; onImported: (sheet: AttendanceSheet) => void; onBusyChange: (busy: boolean) => void;
}) {
  const [rules, setRules] = useState<Rules | null>(null);
  const [chat, setChat] = useState<File | null>(null);
  const [participants, setParticipants] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [history, setHistory] = useState<Receipt[]>([]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [remoteJob, setRemoteJob] = useState<string | null>(null);
  const base = `/admin/courses/${courseId}/attendance`;
  const sessionBase = `${base}/sessions/${sessionId}/imports`;
  useEffect(() => {
    let active = true;
    void Promise.all([apiFetch<Rules>(`${base}/rules`), apiFetch<Receipt[]>(sessionBase)]).then(([policy, receipts]) => {
      if (active) { setRules(policy); setHistory(receipts); }
    }).catch(e => { if (active) setError(e instanceof Error ? e.message : "Không tải được quy tắc và lịch sử nhập."); });
    return () => { active = false; };
  }, [base, sessionBase]);
  async function run(action: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); onBusyChange(true); setError(""); setNotice("");
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : "Không xử lý được yêu cầu."); }
    finally { busyRef.current = false; setBusy(false); onBusyChange(false); }
  }
  function files() {
    const data = new FormData();
    if (chat) data.append("chat", chat);
    if (participants) data.append("participants", participants);
    return data;
  }
  function clearPreview() { setPreview(null); setRemoteJob(null); setChoices([]); setReviewed(false); setError(""); }
  function showPreview(result: Preview) {
    setPreview(result); setRules(result.rules); setReviewed(false);
    setChoices(result.rows.map(row => ({ key: row.key, studentId: row.suggestedStudentId && students.find(s => s.studentId === row.suggestedStudentId)?.importEligible === true ? row.suggestedStudentId : null, status: row.suggestedStatus })));
  }
  async function createPreview() {
    clearPreview();
    const result = await apiUpload<Preview>(`${sessionBase}/preview`, files());
    showPreview(result);
  }
  async function autoDraftFiles() {
    clearPreview();
    const result = await apiUpload<AttendanceSheet>(`${sessionBase}/auto-draft`, files());
    onImported(result);
    setNotice("Đã tự động điền các học viên khớp chính xác vào bản nháp. Kiểm tra và lưu điểm danh để hoàn tất.");
    setHistory(await apiFetch<Receipt[]>(sessionBase));
  }
  async function confirm() {
    const data = files();
    data.append("request", new Blob([JSON.stringify({ fingerprint: preview?.fingerprint, choices })], { type: "application/json" }));
    const result = remoteJob
      ? await apiFetch<AttendanceSheet>(`${base}/sessions/${sessionId}/zoom/jobs/${remoteJob}/confirm`, { method: "POST", body: JSON.stringify({ fingerprint: preview?.fingerprint, choices }) })
      : await apiUpload<AttendanceSheet>(`${sessionBase}/confirm`, data);
    onImported(result); clearPreview(); setNotice("Đã nhập vào bản nháp. Kiểm tra trạng thái và xác nhận khóa khi hoàn tất.");
    setHistory(await apiFetch<Receipt[]>(sessionBase));
  }
  function patchChoice(key: string, patch: Partial<Choice>) { setReviewed(false); setChoices(current => current.map(c => c.key === key ? { ...c, ...patch } : c)); }
  return <section aria-label="Nhập điểm danh từ Zoom" className="space-y-4 rounded-2xl border border-outline-variant/40 bg-surface p-4">
    <div><h3 className="font-display text-lg font-bold">Điểm danh từ Zoom</h3><p className="mt-1 text-sm text-on-surface-variant">Chọn một trong hai cách bên dưới. Hệ thống tự điền bản nháp; giáo viên kiểm tra và lưu kết quả cuối.</p></div>
    <ZoomAttendanceSync onDrafted={async () => { const sheet = await apiFetch<AttendanceSheet>(`${base}/sessions/${sessionId}`); onImported(sheet); clearPreview(); setHistory(await apiFetch<Receipt[]>(sessionBase)); }} courseId={courseId} sessionId={sessionId} canConfigure={canConfigure} busy={busy} onBusyChange={value => { setBusy(value); onBusyChange(value); }} onPreview={id => void run(async () => {
      clearPreview(); const result = await apiFetch<Preview>(`${base}/sessions/${sessionId}/zoom/jobs/${id}/preview`, { method: "POST" });
      setChat(null); setParticipants(null); setRemoteJob(id); showPreview(result);
    })}/>
    {remoteJob && <p className="text-sm font-bold text-primary">Đang duyệt bằng chứng Zoom đã đồng bộ trên máy chủ; không sử dụng các file đang chọn bên dưới.</p>}
    {error && <p role="alert" className="rounded-xl bg-error-container/25 p-3 text-sm text-error">{error}</p>}
    {notice && <p role="status" className="rounded-xl bg-primary-container/25 p-3 text-sm">{notice}</p>}
    {rules && <details className="rounded-xl border border-outline-variant/40 p-3"><summary className="cursor-pointer text-sm font-bold">Quy tắc của khóa · {rules.confirmed ? "Đã xác nhận ngưỡng" : "Chưa có ngưỡng — giáo viên duyệt trạng thái"}</summary>
      <fieldset disabled={busy || !canConfigure} className="mt-3 grid gap-3 sm:grid-cols-3">
        {([ ["minimumAttendancePercent", "Thời lượng tối thiểu (%)", 1, 100], ["lateMinutes", "Cho phép muộn (phút)", 0, 240], ["earlyLeaveMinutes", "Cho phép về sớm (phút)", 0, 240] ] as const).map(([key, label, min, max]) => <label key={key} className="text-sm font-semibold">{label}<input type="number" min={min} max={max} placeholder="Chưa quy định" value={rules[key] ?? ""} className={inputClass} onChange={e => { clearPreview(); setRules({ ...rules, [key]: e.target.value === "" ? null : Number(e.target.value), confirmed: false }); }}/></label>)}
        <label className="text-sm font-semibold sm:col-span-3">Múi giờ của CSV<input value={rules.timeZone} className={inputClass} onChange={e => { clearPreview(); setRules({ ...rules, timeZone: e.target.value, confirmed: false }); }}/></label>
        <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" checked={rules.confirmed} onChange={e => { clearPreview(); setRules({ ...rules, confirmed: e.target.checked }); }}/> Quản lý xác nhận các ngưỡng đã được doanh nghiệp thống nhất</label>
        {canConfigure && <button type="button" className={buttonClass} onClick={() => void run(async () => { const result = await apiFetch<Rules>(`${base}/rules`, { method: "PUT", body: JSON.stringify(rules) }); setRules(result); clearPreview(); setNotice("Đã lưu quy tắc. Hãy tạo lại bản xem trước."); })}>Lưu quy tắc</button>}
      </fieldset><p className="mt-2 text-xs text-on-surface-variant">Khi chưa xác nhận hoặc chỉ có chat, trạng thái giữ Chưa đánh dấu. Vắng có phép không tính vào mẫu số chuyên cần. Nếu vừa muộn vừa về sớm, ưu tiên trạng thái Đi muộn; thời gian vẫn được lưu.</p>
    </details>}
    <div className="border-t border-outline-variant/40 pt-4"><h4 className="font-bold">2. Tự động từ hai file Zoom</h4><p className="mt-1 text-sm text-on-surface-variant">Chọn file chat TXT và báo cáo người tham gia CSV, sau đó bấm một lần để tự điền.</p></div>
    <fieldset key={remoteJob ?? "files"} disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
      <label className="min-w-0 text-sm font-semibold">1. Chat Zoom (.txt)<input type="file" accept=".txt,text/plain" className="mt-2 block w-full text-sm" onChange={e => { setChat(e.target.files?.[0] ?? null); clearPreview(); }}/></label>
      <label className="min-w-0 text-sm font-semibold">2. Báo cáo người tham gia (.csv)<input type="file" accept=".csv,text/csv" className="mt-2 block w-full text-sm" onChange={e => { setParticipants(e.target.files?.[0] ?? null); clearPreview(); }}/></label>
    </fieldset>
    <p className="text-xs leading-5 text-on-surface-variant">Nhận chat dạng “19:00:01 From Tên to Everyone: nội dung” hoặc “2026-12-03 19:00:01 From Tên to Everyone: nội dung”. CSV cần Name, Join Time, Leave Time; có thể thêm User Email. Chấp nhận thời gian ISO-8601 hoặc M/d/yyyy H:mm:ss. Không tải bản tóm tắt AI.</p>
    {!rules?.confirmed && <p className="text-sm font-semibold text-error">Cần xác nhận quy tắc chuyên cần một lần ở mục “Quy tắc của khóa” trước khi hệ thống tự đề xuất Có mặt/Đi muộn/Về sớm/Vắng.</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy || !chat || !participants || !rules} className={`${buttonClass} bg-primary text-on-primary`} onClick={() => void run(autoDraftFiles)}>{busy ? "Đang xử lý..." : "Tự động điền điểm danh"}</button>
      <button type="button" disabled={busy || (!chat && !participants) || !rules} className={buttonClass} onClick={() => void run(createPreview)}>Đối chiếu thủ công</button>
    </div>
    {preview && <div className="space-y-3">
      <h4 className="font-bold">Đối chiếu trước khi nhập</h4>
      <ul className="list-disc space-y-1 pl-5 text-sm text-on-surface-variant">{preview.warnings.map(w => <li key={w}>{w}</li>)}</ul>
      {preview.alreadyImported && <p role="alert" className="font-semibold text-error">Bộ file đã được nhập. Hệ thống sẽ không nhập lại.</p>}
      <p className="text-xs text-on-surface-variant">Chọn Bỏ qua cho giáo viên, tên chưa xác định hoặc học viên đã có điểm danh. Dữ liệu đã chỉnh sửa được giữ nguyên.</p>
      <fieldset disabled={busy || preview.alreadyImported} className="min-w-0 overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b border-outline-variant/40"><th className="p-2">Tên Zoom</th><th className="p-2">Tương tác</th><th className="p-2">Thời lượng trong buổi</th><th className="p-2">Học viên</th><th className="p-2">Trạng thái duyệt</th></tr></thead><tbody>{preview.rows.map(row => {
        const choice = choices.find(c => c.key === row.key);
        return <tr key={row.key} className="border-b border-outline-variant/30"><td className="p-2"><strong>{row.displayName}</strong><small className="block">{row.email}</small>{row.warning && <small className="block text-error">{row.warning}</small>}</td><td className="p-2">{row.interactionCount}</td><td className="p-2">{row.durationSeconds == null ? "Chưa có dữ liệu" : `${Math.round(row.durationSeconds / 60)} phút`}</td><td className="p-2"><select aria-label={`Học viên cho ${row.displayName}`} className={inputClass} value={choice?.studentId ?? ""} onChange={e => patchChoice(row.key, { studentId: e.target.value || null })}><option value="">Bỏ qua</option>{students.map(s => <option key={s.studentId} value={s.studentId} disabled={!s.importEligible}>{s.fullName} · {s.studentCode}{!s.importEligible ? " (đã có dữ liệu)" : ""}</option>)}</select></td><td className="p-2"><select aria-label={`Trạng thái của ${row.displayName}`} className={inputClass} value={choice?.status ?? "PENDING"} onChange={e => patchChoice(row.key, { status: e.target.value as AttendanceStatus })}>{Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></td></tr>;
      })}</tbody></table></fieldset>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={reviewed} disabled={busy} onChange={e => setReviewed(e.target.checked)}/><span>Tôi đã kiểm tra đúng buổi học, tên học viên và các dòng bỏ qua. Kết quả nhập chỉ lưu nháp.</span></label>
      <button type="button" className={`${buttonClass} bg-primary text-on-primary`} disabled={busy || !reviewed || preview.alreadyImported || !choices.some(c => c.studentId)} onClick={() => void run(confirm)}>Xác nhận nhập vào bản nháp</button>
    </div>}
    <details><summary className="cursor-pointer text-sm font-bold">Lịch sử nhập file ({history.length})</summary>{history.length ? <ul className="mt-2 space-y-2 text-sm">{history.map(h => <li key={h.id}>{new Date(h.importedAt).toLocaleString("vi-VN")} · {h.metadata.rows ?? "—"} học viên · mã {h.id.slice(0, 8)}</li>)}</ul> : <p className="mt-2 text-sm text-on-surface-variant">Chưa có lần nhập nào được xác nhận.</p>}</details>
  </section>;
}
