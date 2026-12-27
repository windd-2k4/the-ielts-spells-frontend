import { useEffect, useRef, useState } from "react";
import { ChartBar, PaperPlaneTilt, SpinnerGap, X } from "@phosphor-icons/react";
import type { CreateSystemTestAssignment, SystemTestAssignment } from "@ielts/contracts";
import type { TestBankItem } from "../../library-types";
import { apiFetch } from "../../lib/api";
import { SystemTestAssignmentPanel } from "../test-assignment/SystemTestAssignmentPanel";

function localDateTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function useModalDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      opener?.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}

const fieldClass = "mt-1 min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface px-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export function SystemTestAssignDialog({ test, onClose, onAssigned }: {
  test: TestBankItem;
  onClose: () => void;
  onAssigned: (assignment: SystemTestAssignment) => void;
}) {
  const dialog = useModalDialog();
  const [opensAt, setOpensAt] = useState("");
  const [closesAt, setClosesAt] = useState(() => localDateTime(new Date(Date.now() + 7 * 86_400_000)));
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [showResult, setShowResult] = useState(true);
  const [instructions, setInstructions] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const closeDate = new Date(closesAt);
    if (!closesAt || !Number.isFinite(closeDate.getTime()) || closeDate.getTime() <= Date.now()) {
      setError("Hạn làm phải ở tương lai.");
      return;
    }
    if (opensAt && new Date(opensAt).getTime() >= closeDate.getTime()) {
      setError("Thời điểm mở đề phải trước hạn làm.");
      return;
    }
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 32767) {
      setError("Số lượt làm phải từ 1 đến 32767.");
      return;
    }
    if (!test.publishedVersion?.id) {
      setError("Đề chưa có phiên bản đã xuất bản.");
      return;
    }
    const body: CreateSystemTestAssignment = {
      testVersionId: test.publishedVersion.id,
      opensAt: opensAt ? new Date(opensAt).toISOString() : null,
      closesAt: closeDate.toISOString(),
      maxAttempts,
      mode: "EXAM",
      durationSeconds: null,
      showResultAfterSubmit: showResult,
      instructions: instructions.trim() || null,
    };
    setSubmitting(true);
    setError("");
    try {
      onAssigned(await apiFetch<SystemTestAssignment>("/admin/system-test-assignments", {
        method: "POST", body: JSON.stringify(body),
      }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Chưa giao được đề toàn hệ thống.");
    } finally {
      setSubmitting(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="system-assign-title" onCancel={event => { event.preventDefault(); onClose(); }}
    className="m-auto max-h-[94dvh] w-[min(96vw,560px)] overflow-y-auto rounded-2xl border border-outline-variant/50 bg-surface p-0 text-on-surface shadow-2xl backdrop:bg-on-background/45">
    <form onSubmit={event => void submit(event)}>
      <header className="flex items-start gap-3 border-b border-outline-variant/40 px-5 py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><PaperPlaneTilt size={21} /></span>
        <div className="min-w-0 flex-1"><h2 id="system-assign-title" className="text-lg font-extrabold">Giao đề toàn hệ thống</h2><p className="mt-1 text-sm text-on-surface-variant">{test.title}</p></div>
        <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-10 place-items-center rounded-lg hover:bg-surface-container-low"><X size={18} /></button>
      </header>
      <div className="space-y-4 px-5 py-4">
        <p className="rounded-xl bg-primary/8 p-3 text-xs leading-5 text-primary">Đề sẽ xuất hiện cho tất cả học viên đang hoạt động trong mục kiểm tra. Một đề chỉ có một đợt giao toàn hệ thống chưa lưu trữ.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-bold">Mở đề từ (tùy chọn)<input type="datetime-local" value={opensAt} onChange={event => setOpensAt(event.target.value)} className={fieldClass} /></label>
          <label className="text-xs font-bold">Hạn làm<input required type="datetime-local" value={closesAt} onChange={event => setClosesAt(event.target.value)} className={fieldClass} /></label>
        </div>
        <label className="block text-xs font-bold">Số lượt làm tối đa<input required type="number" min={1} max={32767} value={maxAttempts} onChange={event => setMaxAttempts(Number(event.target.value))} className={fieldClass} /></label>
        <label className="block text-xs font-bold">Hướng dẫn (tùy chọn)<textarea maxLength={2000} rows={3} value={instructions} onChange={event => setInstructions(event.target.value)} className={`${fieldClass} py-2`} /></label>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={showResult} onChange={event => setShowResult(event.target.checked)} className="size-4 rounded text-primary" />Hiện kết quả sau khi nộp</label>
        {error && <p role="alert" className="rounded-xl bg-error/10 p-3 text-sm text-error">{error}</p>}
      </div>
      <footer className="flex justify-end gap-2 border-t border-outline-variant/40 px-5 py-4"><button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-outline-variant/60 px-4 text-sm font-bold">Hủy</button><button type="submit" disabled={submitting} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-on-primary disabled:opacity-60">{submitting ? <SpinnerGap size={17} className="animate-spin" /> : <PaperPlaneTilt size={17} />}Giao toàn hệ thống</button></footer>
    </form>
  </dialog>;
}

export function SystemTestReportsDialog({ onClose }: { onClose: () => void }) {
  const dialog = useModalDialog();
  return <dialog ref={dialog} aria-labelledby="system-reports-title" onCancel={event => { event.preventDefault(); onClose(); }}
    className="m-auto max-h-[94dvh] w-[min(96vw,1100px)] overflow-y-auto rounded-2xl border border-outline-variant/50 bg-surface p-0 text-on-surface shadow-2xl backdrop:bg-on-background/45">
    <header className="flex items-center justify-between gap-3 border-b border-outline-variant/40 px-5 py-4"><h2 id="system-reports-title" className="flex items-center gap-2 text-lg font-extrabold"><ChartBar size={21} className="text-primary" />Báo cáo đề toàn hệ thống</h2><button type="button" autoFocus onClick={onClose} aria-label="Đóng báo cáo" className="grid size-10 place-items-center rounded-lg hover:bg-surface-container-low"><X size={18} /></button></header>
    <div className="p-3 sm:p-5"><SystemTestAssignmentPanel /></div>
  </dialog>;
}
