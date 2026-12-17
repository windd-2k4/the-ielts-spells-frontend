import { useEffect, useRef, useState } from "react";
import { apiBlob, apiFetch } from "../../lib/api";
import type { ZoomAttendanceJob as Job, ZoomAttendanceSyncStatus as SyncStatus, ZoomSyncJobState as JobState, ZoomLocalChatTicket } from "@ielts/contracts";

const labels: Record<JobState,string> = { QUEUED: "Đang chờ", PROCESSING: "Đang lấy dữ liệu", RETRY: "Chờ thử lại", READY: "Sẵn sàng để duyệt", NEEDS_MAPPING: "Cần gắn buổi học", FAILED: "Đồng bộ chưa thành công", LIVE: "Đang ghi nhận vào/ra", WAITING_CHAT: "Đã kết thúc · chờ chat từ máy giáo viên" };
const button = "min-h-11 rounded-xl border border-outline-variant/50 px-3 text-sm font-bold disabled:opacity-40";
const input = "min-h-11 w-full rounded-xl border-outline-variant/60 bg-surface text-sm focus:border-primary focus:ring-primary";

export default function ZoomAttendanceSync({ courseId, sessionId, canConfigure, busy, onBusyChange, onPreview, onDrafted }: {
  courseId: string; sessionId: string; canConfigure: boolean; busy: boolean; onBusyChange: (value: boolean) => void; onPreview: (jobId: string) => void; onDrafted: () => Promise<void>;
}) {
  const [state,setState] = useState<SyncStatus | null>(null);
  const [meetingId,setMeetingId] = useState("");
  const [meetingUuid,setMeetingUuid] = useState("");
  const [unmatched,setUnmatched] = useState<Job[]>([]);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const editing = useRef(false);
  const submitting = useRef(false);
  const draftVersion = useRef("");
  const onDraftedRef = useRef(onDrafted);
  onDraftedRef.current = onDrafted;
  const base = `/admin/courses/${courseId}/attendance/sessions/${sessionId}/zoom`;
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [value,pending] = await Promise.all([apiFetch<SyncStatus>(base),canConfigure ? apiFetch<Job[]>("/admin/zoom/unmatched") : Promise.resolve([])]);
        if (!active) return;
        setState(value); setUnmatched(pending); setError("");
        const version = value.jobs.filter(job => job.autoDraftedAt).map(job => `${job.id}:${job.autoDraftedAt}`).join("|");
        if (version && version !== draftVersion.current) { await onDraftedRef.current(); draftVersion.current = version; }
        if (!editing.current) { setMeetingId(value.meetingId ?? ""); setMeetingUuid(value.meetingUuid ?? ""); }
      } catch(e) { if(active) setError(e instanceof Error ? e.message : "Không tải được trạng thái Zoom."); }
    }
    void load();
    const timer = window.setInterval(() => { if(!document.hidden && !submitting.current) void load(); },15000);
    return () => { active=false; window.clearInterval(timer); };
  },[base,canConfigure]);
  async function run(action: () => Promise<void>) {
    if(submitting.current || busy) return;
    submitting.current=true; onBusyChange(true); setError(""); setNotice("");
    try { await action(); } catch(e) { setError(e instanceof Error ? e.message : "Không thực hiện được yêu cầu Zoom."); }
    finally { submitting.current=false; onBusyChange(false); }
  }
  function download(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function connect(job: Job) {
    const ticket = await apiFetch<ZoomLocalChatTicket>(`${base}/jobs/${job.id}/local-chat-ticket`, { method: "POST" });
    download(new Blob([JSON.stringify({ ...ticket, apiUrl: import.meta.env.VITE_API_URL || "http://localhost:8081/api/v1" }, null, 2)], { type: "application/json" }), "zoom-connection.json");
    setNotice(`Đã tải mã kết nối cho lần họp này, hết hạn ${new Date(ticket.expiresAt).toLocaleString("vi-VN")}. Mã cũ đã thu hồi; giữ riêng file và xóa sau buổi học.`);
  }
  return <section aria-label="Đồng bộ Zoom tự động" className="space-y-3 border-b border-outline-variant/40 pb-4">
    <h4 className="font-bold">Dữ liệu sau buổi học</h4>
    <p className="text-sm text-on-surface-variant">{!state ? "Đang kiểm tra kết nối..." : !state.enabled ? "Kết nối Zoom chưa được bật trên máy chủ. Bạn vẫn có thể nhập file bên dưới." : state.mode === "BASIC" ? "Hệ thống tự ghi nhận vào/ra và điền điểm danh nháp sau khi kết thúc. Chat bổ sung riêng, không cần chờ chat để điểm danh." : !state.configured ? "Máy chủ chưa có đủ cấu hình tài khoản Zoom." : "Sau khi kết thúc, hệ thống lấy thời lượng tham gia và tự điền nháp. Chat Cloud được bổ sung khi có; giáo viên kiểm tra và chốt."}</p>
    {state?.mode === "BASIC" && <details><summary className="cursor-pointer text-sm font-semibold">Thiết lập tự gửi chat trên máy giáo viên</summary><div className="mt-2 space-y-2 text-sm text-on-surface-variant"><ol className="list-decimal space-y-1 pl-5"><li>Bật Meeting chat – Auto-save trên Zoom; tổ chức lớp bằng máy tính và ở lại trong buổi học.</li><li>Sau khi lần họp xuất hiện bên dưới, tải mã kết nối cho đúng lần họp.</li><li>Tải chương trình, cài Python 3 nếu máy chưa có. Đặt chương trình cạnh file mã kết nối.</li><li>Mở Terminal tại thư mục đó và chạy lệnh bên dưới; chọn thư mục Zoom của đúng lần họp, chỉ chứa một file TXT.</li></ol><code className="block overflow-x-auto rounded-lg bg-surface-container p-2 text-xs">python zoom_basic_sync.py --config zoom-connection.json</code><p className="text-xs">Chương trình chờ Zoom kết thúc và file ổn định, chỉ gửi tên và số tin công khai; không gửi nội dung chat hay tin riêng. Giữ chương trình chạy đến khi báo đã đồng bộ. Mỗi lần họp cần kết nối riêng; tên trùng hoặc bảng đã sửa phải kiểm tra thủ công.</p><button type="button" disabled={busy} className={button} onClick={() => void run(async () => download(await apiBlob("/public/zoom-basic/sync.py"), "zoom_basic_sync.py"))}>Tải chương trình đồng bộ</button></div></details>}
    {error && <p role="alert" className="text-sm text-error">{error}</p>}
    {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
    <details className="rounded-xl border border-outline-variant/40 p-3"><summary className="cursor-pointer text-sm font-semibold">Gắn phòng có sẵn hoặc xử lý lần họp chưa khớp</summary><div className="mt-3 grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-semibold">Mã cuộc họp Zoom<input value={meetingId} disabled={busy} inputMode="numeric" maxLength={12} className={input} placeholder="Ví dụ: 12345678901" onChange={e => { editing.current=true; setMeetingId(e.target.value.replace(/\s/g,"")); }}/></label>
      <label className="text-sm font-semibold">UUID lần họp (nếu cần đối chiếu chính xác)<input value={meetingUuid} disabled={busy} maxLength={200} className={input} onChange={e => { editing.current=true; setMeetingUuid(e.target.value); }}/></label>
      <p className="text-xs leading-5 text-on-surface-variant sm:col-span-2">Không cần nhập mật khẩu phòng họp: mật khẩu không cấp quyền đọc dữ liệu. Zoom API được cấu hình một lần trên máy chủ. UUID chỉ cần khi một mã được dùng cho nhiều lần họp.</p>
      <button type="button" disabled={busy || !/^[0-9]{9,12}$/.test(meetingId)} className={button} onClick={() => void run(async() => { setState(await apiFetch<SyncStatus>(`${base}/link`,{method:"PUT",body:JSON.stringify({meetingId,meetingUuid:meetingUuid.trim() || null})})); editing.current=false; setNotice("Đã lưu liên kết. Dữ liệu đang chờ đối chiếu sẽ được xử lý lại."); })}>Lưu liên kết Zoom</button>
    </div></details>
    {canConfigure && unmatched.length>0 && <details><summary className="cursor-pointer text-sm font-semibold">Các lần họp đang chờ quản lý đối chiếu ({unmatched.length})</summary><ul className="mt-2 space-y-2">{unmatched.map(job => <li key={job.id} className="flex flex-wrap items-center gap-2 text-xs"><span>{job.meetingId} · {new Date(job.startedAt).toLocaleString("vi-VN")}</span><button type="button" className={button} disabled={busy} onClick={() => { editing.current=true; setMeetingId(job.meetingId); setMeetingUuid(job.meetingUuid); setNotice("Đã điền định danh. Kiểm tra ngày/giờ rồi mở phần Gắn cuộc họp và lưu liên kết."); }}>Chọn lần họp</button></li>)}</ul></details>}
    {state && (state.jobs.length ? <ul className="space-y-2">{state.jobs.map(job => <li key={job.id} className="rounded-xl border border-outline-variant/40 p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span><strong>{labels[job.status]}</strong> · {new Date(job.startedAt).toLocaleString("vi-VN")}</span><div className="flex flex-wrap gap-2">{job.status==="READY" && !job.autoDraftedAt && <button type="button" className={`${button} bg-primary text-on-primary`} disabled={busy} onClick={() => void run(async() => { const result=await apiFetch<{draftedStudents:number}>(`${base}/jobs/${job.id}/auto-draft`,{method:"POST"}); await onDrafted(); setState(await apiFetch<SyncStatus>(base)); setNotice(`Đã tự động điền ${result.draftedStudents} học viên vào bản nháp.`); })}>Tự động điền điểm danh</button>}{job.status==="READY" && <button type="button" className={button} disabled={busy} onClick={() => onPreview(job.id)}>{job.autoDraftedAt ? "Xem bằng chứng Zoom" : "Đối chiếu thủ công"}</button>}{["FAILED","RETRY"].includes(job.status) && <button type="button" className={button} disabled={busy || !state.configured} onClick={() => void run(async() => { await apiFetch(`${base}/jobs/${job.id}/retry`,{method:"POST"}); setState(await apiFetch<SyncStatus>(base)); })}>Thử đồng bộ lại</button>}</div></div>{job.message && <p className="mt-1 text-xs text-on-surface-variant">{job.message}</p>}{job.autoDraftedAt && <p role="status" className="mt-1 text-xs text-primary">Đã tự điền nháp các học viên khớp duy nhất. Kiểm tra bảng điểm danh để duyệt trạng thái; xử lý tên chưa khớp trên bảng hoặc đối chiếu bằng chứng.</p>}{job.source === "BASIC" && <div className="mt-2 flex flex-wrap gap-2"><button type="button" className={button} disabled={busy} onClick={() => void run(() => connect(job))}>Tải mã kết nối máy giáo viên</button><button type="button" className={button} disabled={busy} onClick={() => void run(async () => { await apiFetch(`${base}/jobs/${job.id}/local-chat-ticket`, { method: "DELETE" }); setNotice("Đã thu hồi mã kết nối của lần họp này."); })}>Thu hồi mã kết nối</button></div>}<small className="mt-1 block break-all text-on-surface-variant">Lần họp: {job.meetingUuid}</small></li>)}</ul> : <p className="text-xs text-on-surface-variant">Chưa có dữ liệu tham gia. Kết quả sẽ xuất hiện sau khi lớp diễn ra. {state.mode === "BASIC" ? "Cần bật thông báo vào/ra trên Zoom. Kết nối máy giáo viên chỉ dùng để bổ sung chat." : "Cần bật thông báo kết thúc cuộc họp. Lưu chat Cloud là tùy chọn."}</p>)}
  </section>;
}
