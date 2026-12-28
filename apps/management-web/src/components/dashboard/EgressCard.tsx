import { useEffect, useRef, useState } from "react";
import { Gauge } from "@phosphor-icons/react";
import { getSupabaseEgress, saveSupabaseEgress, type SupabaseEgress } from "../../lib/dashboard-api";
import MetricCard from "./MetricCard";

const format = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
const number = (value: string) => Number(value.trim().replace(",", "."));
const date = (value: string) => new Date(value + " UTC").toISOString().slice(0, 10);

type Reading = Parameters<typeof saveSupabaseEgress>[0];

function readUsage(): Promise<Reading> {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timeout = window.setTimeout(() => finish(), 23000);
    function finish(reading?: Reading, error?: string) {
      clearTimeout(timeout);
      window.removeEventListener("message", receive);
      if (reading && Number.isFinite(reading.usedGb) && Number.isFinite(reading.quotaGb)
          && reading.usedGb >= 0 && reading.quotaGb > 0 && typeof reading.cycleStart === "string" && typeof reading.cycleEnd === "string") {
        resolve({ usedGb: reading.usedGb, quotaGb: reading.quotaGb, cycleStart: reading.cycleStart, cycleEnd: reading.cycleEnd });
      } else {
        reject(new Error(error === "filters" ? "Chọn Current billing cycle và All projects trong Supabase Usage."
          : "Mở tab Supabase Usage của tổ chức, đăng nhập và tải lại tab đó trước khi thử lại."));
      }
    }
    function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== window || event.data?.id !== id ||
          event.data?.type !== "spells.egress.result") return;
      finish(event.data.result?.reading, event.data.result?.error);
    }
    window.addEventListener("message", receive);
    window.postMessage({ type: "spells.egress.read", id }, location.origin);
  });
}

export default function EgressCard({ refresh }: { refresh: number }) {
  const lastRefresh = useRef(refresh);
  const pending = useRef(false);
  const [synced, setSynced] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<SupabaseEgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [used, setUsed] = useState("");
  const [quota, setQuota] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  async function sync() {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    setError("");
    try {
      const reading = await readUsage();
      setData(await saveSupabaseEgress(reading));
      setSynced(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chưa đồng bộ được Usage");
      setSynced(false);
      dialog.current?.showModal();
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  async function load() {
    setSynced(false);
    setLoading(true);
    setError("");
    try {
      const result = await getSupabaseEgress();
      if (!Number.isFinite(result.remainingGb) || !Number.isFinite(result.quotaGb)) throw new Error();
      setData(result);
    } catch (reason) {
      setData(null);
      setError(reason instanceof Error && reason.message.includes("Supabase")
        ? reason.message : "Không tải được Egress từ Supabase");
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    if (refresh === lastRefresh.current) return;
    lastRefresh.current = refresh;
    if (document.documentElement.dataset.spellsEgress && data?.source !== "API") void sync();
    else void load();
  }, [refresh, data?.source]);

  function open() {
    if (document.documentElement.dataset.spellsEgress && data?.source !== "API") { void sync(); return; }
    if (data && data.source !== "USAGE") { void load(); return; }
    setUsed("");
    setQuota(data ? String(data.quotaGb) : "");
    setStart(data?.cycleStart ?? "");
    setEnd(data?.cycleEnd ?? "");
    setFormError("");
    dialog.current?.showModal();
  }

  function paste(text: string) {
    const line = text.match(/(?:^|\n)\s*Egress\s+([\d.,]+)\s*\/\s*([\d.,]+)\s*GB\b/i);
    if (!line) { setFormError("Không tìm thấy dòng Egress. Hãy sao chép cả tên và số liệu trong Usage Summary."); return; }
    setUsed(line[1]);
    setQuota(line[2]);
    const cycle = text.match(/(\d{1,2} [A-Za-z]{3} \d{4})\s*[-–]\s*(\d{1,2} [A-Za-z]{3} \d{4})/);
    if (cycle && cycle.slice(1).every(v => Number.isFinite(Date.parse(v + " UTC")))) {
      setStart(date(cycle[1])); setEnd(date(cycle[2]));
    }
    setFormError("");
  }

  const saved = data?.source === "USAGE";
  const timestamp = data && new Date(data.fetchedAt).toLocaleString("vi-VN", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
  const field = "mt-1 w-full rounded-lg border border-outline-variant bg-transparent p-2";
  return <>
    <MetricCard icon={Gauge} label="Egress còn lại"
      value={data ? format.format(data.remainingGb) + " GB" : "—"}
      note={loading ? "Đang tải từ Supabase…" : data
        ? (saved ? synced ? "Supabase " : "Bản lưu " : "API ") + timestamp + " · " + format.format(data.quotaGb) + " GB"
        : "Bấm để cập nhật từ Usage"}
      loading={loading} onClick={open} />
    <dialog ref={dialog} aria-labelledby="egress-title" className="m-auto w-[min(92vw,460px)] rounded-2xl bg-surface-container-lowest p-6 text-on-surface shadow-xl backdrop:bg-black/40">
      <form className="grid gap-4 text-sm" onSubmit={async e => {
        e.preventDefault();
        const usedGb = number(used), quotaGb = number(quota);
        if (!used.trim() || !Number.isFinite(usedGb) || !Number.isFinite(quotaGb) || usedGb < 0 || quotaGb <= 0) {
          setFormError("Kiểm tra lại số GB đã dùng và hạn mức."); return;
        }
        setLoading(true);
        try {
          setData(await saveSupabaseEgress({ usedGb, quotaGb, cycleStart: start, cycleEnd: end }));
          setError(""); setSynced(false); dialog.current?.close();
        } catch (err) { setFormError(err instanceof Error ? err.message : "Không lưu được Egress"); }
        finally { setLoading(false); }
      }}>
        <h2 id="egress-title" className="text-lg font-bold">Cập nhật Egress</h2>
        {(error || data?.notice) && <p role="status">{error || data?.notice}</p>}
        {!document.documentElement.dataset.spellsEgress && <p>Để làm mới tự động, bật tiện ích The IELTS Spells · Egress trên Chrome rồi tải lại cả hai trang.</p>}
        <p>Mở <a className="font-semibold text-primary underline" href="https://supabase.com/dashboard/org/_/usage" target="_blank" rel="noopener noreferrer">Supabase Usage ↗</a>, chọn kỳ hiện tại và tất cả dự án. Giữ tab này mở để tiện ích cập nhật khi bạn bấm làm mới.</p>
        {document.documentElement.dataset.spellsEgress && <button type="button" className="rounded-lg bg-primary px-4 py-2 text-white" disabled={loading}
          data-refresh-egress onClick={() => { dialog.current?.close(); void sync(); }}>Đồng bộ từ tab Usage</button>}
        <details><summary className="cursor-pointer">Nhập thủ công nếu cần</summary>
        <input className={field} aria-label="Dán Usage Summary" placeholder="Dán Usage Summary để tự điền" value="" onChange={() => {}}
          onPaste={e => { e.preventDefault(); paste(e.clipboardData.getData("text")); }} />
        <div className="grid grid-cols-2 gap-3">
          <label>Đã dùng (GB)<input className={field} required inputMode="decimal" value={used} onChange={e => setUsed(e.target.value)} /></label>
          <label>Hạn mức (GB)<input className={field} required inputMode="decimal" value={quota} onChange={e => setQuota(e.target.value)} /></label>
          <label>Đầu kỳ<input className={field} type="date" required value={start} onChange={e => setStart(e.target.value)} /></label>
          <label>Cuối kỳ<input className={field} type="date" required value={end} onChange={e => setEnd(e.target.value)} /></label>
        </div>
        <button className="mt-3 rounded-lg bg-primary px-4 py-2 text-white" disabled={loading}>Lưu số liệu</button>
        </details>
        <p className="text-xs">Không cộng Cached Egress. Bản lưu dùng chung cho quản trị viên và hết hiệu lực khi sang kỳ mới.</p>
        {formError && <p role="alert" className="text-error">{formError}</p>}
        <div className="flex justify-between gap-3">
          <button type="button" disabled={loading} onClick={() => {dialog.current?.close(); void load();}}>Thử lại API</button>
          <button type="button" onClick={() => dialog.current?.close()}>Đóng</button>
        </div>
      </form>
    </dialog>
  </>;
}
