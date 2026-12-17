import { useEffect, useRef, useState } from "react";
import { VideoCamera, ArrowSquareOut } from "@phosphor-icons/react";
import type { ZoomAttendanceSyncStatus, ZoomSessionRoom as Room } from "@ielts/contracts";
import { apiFetch } from "../../lib/api";

export default function ZoomSessionRoom({ courseId, sessionId, disabled = false, onCreated }: { courseId: string; sessionId: string; disabled?: boolean; onCreated?: (room:Room) => void }) {
  const [state,setState] = useState<ZoomAttendanceSyncStatus | null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const pending = useRef(false);
  const base = `/admin/courses/${courseId}/attendance/sessions/${sessionId}/zoom`;
  useEffect(() => { let active = true; setState(null); setError(""); void apiFetch<ZoomAttendanceSyncStatus>(base).then(value => { if(active) setState(value); }).catch(e => { if(active) setError(e instanceof Error ? e.message : "Không tải được phòng Zoom."); }); return () => { active=false; }; }, [base]);
  async function run(start: boolean) {
    if(pending.current || disabled) return;
    // Open synchronously so browser popup blocking cannot hide the host link after the API returns.
    const tab = start ? window.open("about:blank", "_blank") : null;
    if (tab) tab.opener = null;
    pending.current=true; setBusy(true); setError("");
    try {
      if (start) {
        const value = await apiFetch<{startUrl:string}>(base+"/start",{method:"POST"});
        if (tab) tab.location.replace(value.startUrl);
        else throw new Error("Trình duyệt đã chặn cửa sổ Zoom. Cho phép cửa sổ bật lên rồi bấm Bắt đầu lớp lần nữa.");
      } else { const room = await apiFetch<Room>(base+"/room",{method:"POST"}); onCreated?.(room); setState(await apiFetch<ZoomAttendanceSyncStatus>(base)); }
    } catch(e) { tab?.close(); setError(e instanceof Error ? e.message : "Không mở được phòng Zoom."); }
    finally { pending.current=false;setBusy(false); }
  }
  const button="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-outline-variant/50 px-3 text-sm font-semibold disabled:opacity-40";
  return <section aria-label="Phòng học Zoom" className="rounded-xl border border-outline-variant/40 bg-surface p-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><VideoCamera size={22} className="text-primary"/><div><h3 className="text-sm font-bold">Phòng học Zoom</h3><p className="text-xs text-on-surface-variant">{state?.meetingId ? `Đã gắn phòng · ${state.meetingId}` : state ? "Tạo phòng riêng cho buổi học từ kết nối của trung tâm." : "Đang kiểm tra phòng học..."}</p></div></div><div className="flex flex-wrap gap-2">{state?.meetingId ? <><button disabled={busy || disabled || !state.canCreateRoom} className={`${button} bg-primary text-on-primary`} onClick={() => void run(true)}>{busy ? "Đang mở..." : "Bắt đầu lớp"}</button>{state.joinUrl && <a className={button} href={state.joinUrl} target="_blank" rel="noreferrer">Vào học<ArrowSquareOut /></a>}</> : <button disabled={busy || disabled || !state?.canCreateRoom} className={`${button} bg-primary text-on-primary`} onClick={() => void run(false)}>{busy ? "Đang tạo phòng..." : "Tạo phòng cho buổi học"}</button>}</div></div>
    {state && !state.canCreateRoom && <p className="mt-2 text-xs text-on-surface-variant">Cần Admin hoàn tất tài khoản chủ trì trong Cấu hình → Zoom để tạo và mở phòng.</p>}
    {error && <p role="alert" className="mt-2 text-sm text-error">{error}</p>}
  </section>;
}
