import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, VideoCamera } from "@phosphor-icons/react";
import type { ZoomConnectionSettings, ZoomConnectionUpdate } from "@ielts/contracts";
import { apiFetch } from "../lib/api";

const input = "mt-1 min-h-11 w-full rounded-xl border-outline-variant/60 bg-surface text-sm focus:border-primary focus:ring-primary";
const button = "min-h-11 rounded-xl border border-outline-variant/50 px-4 text-sm font-semibold disabled:opacity-40";
const path = "/admin/settings/zoom";
export default function ZoomSettingsPage() {
  const [settings, setSettings] = useState<ZoomConnectionSettings | null>(null);
  const [draft, setDraft] = useState<ZoomConnectionUpdate | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  function apply(value: ZoomConnectionSettings) {
    setSettings(value); setDraft({ enabled: value.enabled, mode: value.mode, accountId: value.accountId, clientId: value.clientId, hostId: value.hostId, clientSecret: "", webhookSecret: "" }); setDirty(false);
  }
  async function load() {
    setError("");
    try { apply(await apiFetch<ZoomConnectionSettings>(path)); }
    catch (e) { setError(e instanceof Error ? e.message : "Không tải được kết nối Zoom."); }
  }
  useEffect(() => { void load(); }, []);
  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(""); setNotice("");
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : "Không thực hiện được yêu cầu Zoom."); }
    finally { pending.current = false; setBusy(false); }
  }
  function patch(value: Partial<ZoomConnectionUpdate>) { setDraft(d => d && ({ ...d, ...value })); setDirty(true); setNotice(""); }
  return <section aria-label="Cấu hình kết nối Zoom" className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><Link to="/settings" className="mb-2 inline-flex min-h-11 items-center gap-2 text-sm text-on-surface-variant"><ArrowLeft />Cấu hình</Link><h1 className="flex items-center gap-2 text-2xl font-bold"><VideoCamera />Kết nối Zoom</h1><p className="mt-1 text-sm text-on-surface-variant">Thiết lập một lần cho tài khoản Zoom của trung tâm, dùng chung cho các buổi học.</p></div>{settings && <span className="text-sm font-semibold text-primary">{settings.configured ? "Đã có cấu hình" : "Chưa hoàn tất"}</span>}</header>
    {error && <div role="alert" className="rounded-xl bg-error-container/25 p-3 text-sm text-error">{error}{!draft && <button className={`${button} ml-3`} onClick={() => void load()}>Tải lại</button>}</div>}
    {notice && <p role="status" className="rounded-xl bg-primary-container/25 p-3 text-sm">{notice}</p>}
    {!draft || !settings ? !error && <p role="status">Đang tải kết nối...</p> : <form onSubmit={e => { e.preventDefault(); void run(async () => { apply(await apiFetch<ZoomConnectionSettings>(path, { method: "PUT", body: JSON.stringify(draft) })); setNotice("Đã lưu kết nối. Bạn có thể kiểm tra tài khoản chủ trì và tạo phòng từ buổi học."); }); }} className="space-y-4 rounded-2xl border border-outline-variant/40 bg-surface p-4 sm:p-5">
      {!settings.encryptionReady && <p className="rounded-xl bg-surface-container p-3 text-sm">Máy chủ cần có ZOOM_SETTINGS_KEY tối thiểu 32 ký tự để lưu cấu hình an toàn. Cấu hình bằng biến môi trường hiện có vẫn được sử dụng.</p>}
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" checked={draft.enabled} onChange={e => patch({ enabled: e.target.checked })} />Bật tích hợp Zoom</label>
        {([ ["accountId", "Account ID"], ["clientId", "Client ID"], ["hostId", "Email hoặc ID tài khoản chủ trì"] ] as const).map(([key,label]) => <label key={key} className="text-sm font-semibold">{label}<input required maxLength={key === "hostId" ? 254 : 200} className={input} autoComplete="off" value={draft[key]} onChange={e => patch({ [key]: e.target.value })} /></label>)}
        <label className="text-sm font-semibold">Cách thu thập dữ liệu<select className={input} value={draft.mode} onChange={e => patch({ mode: e.target.value as "BASIC" | "CLOUD" })}><option value="BASIC">Sự kiện vào/ra · không cần ghi hình</option><option value="CLOUD">Báo cáo sau buổi học · chat Cloud tùy chọn</option></select></label>
        {([ ["clientSecret", "Client Secret", settings.hasClientSecret], ["webhookSecret", "Webhook Secret Token", settings.hasWebhookSecret] ] as const).map(([key,label,exists]) => <label key={key} className="text-sm font-semibold">{label}<input type="password" autoComplete="new-password" maxLength={2000} required={!exists} value={draft[key]} className={input} placeholder={exists ? "Đã lưu · để trống để giữ nguyên" : "Nhập từ ứng dụng Zoom"} onChange={e => patch({ [key]: e.target.value })}/></label>)}
      </fieldset>
      <div className="flex flex-wrap gap-2"><button disabled={busy || !settings.encryptionReady || !dirty} className={`${button} bg-primary text-on-primary`}>{busy ? "Đang xử lý..." : "Lưu kết nối"}</button><button type="button" disabled={busy || dirty || !settings.apiConfigured || !settings.hostId} className={button} onClick={() => void run(async () => { await apiFetch(path + "/check", { method: "POST" }); setNotice("Đã xác thực Zoom và đọc được tài khoản chủ trì. Quyền tạo phòng và nhận webhook cần được kiểm tra trong buổi học thử."); })}>Kiểm tra kết nối đã lưu</button></div>
      <p className="text-xs text-on-surface-variant">Bí mật được mã hóa trên máy chủ và không được trả về trình duyệt sau khi lưu. Việc lưu cấu hình chưa xác nhận webhook đã hoạt động.</p>
    </form>}
    <details className="rounded-xl border border-outline-variant/40 p-4"><summary className="cursor-pointer font-semibold">Hướng dẫn thiết lập trên Zoom Marketplace</summary><ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-on-surface-variant"><li>Tạo và kích hoạt Server-to-Server OAuth app cho tài khoản trung tâm. Điền Account ID, Client ID và hai secret vào biểu mẫu.</li><li>Cấp quyền đọc tài khoản chủ trì, tạo/đọc cuộc họp và đọc người tham gia buổi đã kết thúc. Chọn tài khoản chủ trì thuộc tài khoản Zoom đã kết nối.</li><li>Event Subscriptions trỏ tới địa chỉ HTTPS của backend, đường dẫn <code>/api/v1/webhooks/zoom</code>. Bật meeting.started, meeting.ended, meeting.participant_joined và meeting.participant_left.</li><li>Nếu chọn báo cáo Cloud và muốn đếm chat, thêm recording.completed, quyền đọc bản ghi và bật lưu chat khi ghi Cloud. Không có chat vẫn xử lý điểm danh.</li><li>Tạo một buổi thử, vào/ra phòng rồi kết thúc. Kiểm tra điểm danh nháp trước khi dùng cho lớp thật.</li></ol><a href="https://developers.zoom.us/docs/internal-apps/create/" target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary">Tài liệu thiết lập Zoom</a></details>
  </section>;
}
