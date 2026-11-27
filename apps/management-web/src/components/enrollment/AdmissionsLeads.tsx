import {
  CaretLeft, CaretRight, CheckCircle, Clock, Envelope, MagnifyingGlass, Phone, UserPlus, X,
} from "@phosphor-icons/react";
import { useDeferredValue, useEffect, useRef, useState, type ReactNode } from "react";
import type { Page } from "../../academic-types";
import { apiFetch } from "../../lib/api";

export type ConsultingLead = {
  id: string; fullName: string; phone: string | null; email: string | null; targetBand: number | null;
  preferredContactAt: string | null; status: "NEW" | "CONTACTED" | "QUALIFIED" | "CONVERTED" | "LOST";
  source: string | null; notes?: string; createdAt: string; convertedStudentId: string | null;
};

type LeadStatus = ConsultingLead["status"];
type StatusFilter = LeadStatus | "ALL";
type LeadActionsProps = {
  lead: ConsultingLead;
  onOpen: (lead: ConsultingLead) => void;
  onStatus: (id: string, status: LeadStatus) => void | Promise<void>;
  onConvert: (lead: ConsultingLead) => void;
};

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "ALL", label: "Tất cả" }, { value: "NEW", label: "Mới" },
  { value: "CONTACTED", label: "Đã liên hệ" }, { value: "QUALIFIED", label: "Đủ điều kiện" },
  { value: "CONVERTED", label: "Đã nhập học" }, { value: "LOST", label: "Không theo đuổi" },
];
const STATUS_META: Record<LeadStatus, { label: string; className: string }> = {
  NEW: { label: "Mới", className: "bg-sky-50 text-sky-700" },
  CONTACTED: { label: "Đã liên hệ", className: "bg-amber-50 text-amber-700" },
  QUALIFIED: { label: "Đủ điều kiện", className: "bg-violet-50 text-violet-700" },
  CONVERTED: { label: "Đã nhập học", className: "bg-emerald-50 text-emerald-700" },
  LOST: { label: "Không theo đuổi", className: "bg-surface-container text-on-surface-variant" },
};
const dateFormatter = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function AdmissionsLeads({ onConvert }: { onConvert: (lead: ConsultingLead) => void }) {
  const [leads, setLeads] = useState<ConsultingLead[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [page, setPage] = useState<Page<ConsultingLead> | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedLead, setSelectedLead] = useState<ConsultingLead | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const deferredQuery = useDeferredValue(query);

  async function load() {
    setLoading(true); setError("");
    const params = new URLSearchParams({ q: deferredQuery.trim(), page: String(pageIndex), size: "30", sort: "createdAt,desc" });
    if (status !== "ALL") params.set("status", status);
    try {
      const result = await apiFetch<Page<ConsultingLead>>(`/admin/leads?${params.toString()}`);
      setLeads(result.content); setPage(result);
    } catch (value) { setError(value instanceof Error ? value.message : "Không tải được khách tư vấn"); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, [deferredQuery, pageIndex, status]);

  async function updateStatus(id: string, next: LeadStatus) {
    try {
      await apiFetch(`/admin/leads/${id}/status`, { method: "PATCH", body: JSON.stringify({ status: next }) });
      setSelectedLead(current => current?.id === id ? { ...current, status: next } : current);
      await load();
    } catch (value) { setError(value instanceof Error ? value.message : "Không thể cập nhật trạng thái khách tư vấn"); }
  }

  function changeStatus(next: StatusFilter) { setStatus(next); setPageIndex(0); }
  function convertLead(lead: ConsultingLead) { setSelectedLead(null); onConvert(lead); }
  const hasFilters = Boolean(query.trim()) || status !== "ALL";

  return <div className="space-y-4">
    <section aria-label="Bộ lọc yêu cầu tư vấn" className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface shadow-sm">
      <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Tìm theo tên, email hoặc số điện thoại</span>
          <MagnifyingGlass size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <input value={query} onChange={event => { setQuery(event.target.value); setPageIndex(0); }} placeholder="Tìm tên, email hoặc số điện thoại" className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface py-2.5 pl-10 pr-3 text-sm text-on-surface outline-none transition-colors placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/15" />
        </label>
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <span className="whitespace-nowrap text-sm font-semibold text-on-surface-variant">{page ? `${page.totalElements} yêu cầu` : "Đang tải"}</span>
          <label className="md:hidden"><span className="sr-only">Lọc theo trạng thái</span><select value={status} onChange={event => changeStatus(event.target.value as StatusFilter)} className="min-h-11 rounded-xl border border-outline-variant/60 bg-surface px-3 text-sm font-semibold text-on-surface outline-none focus:border-primary">{STATUS_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        </div>
      </div>
      <div className="hidden gap-1 overflow-x-auto border-t border-outline-variant/25 px-3 py-2 md:flex" role="group" aria-label="Lọc nhanh theo trạng thái">
        {STATUS_OPTIONS.map(option => <button key={option.value} type="button" onClick={() => changeStatus(option.value)} aria-pressed={status === option.value} className={`min-h-11 whitespace-nowrap rounded-lg px-3.5 text-sm font-bold transition-colors ${status === option.value ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"}`}>{option.label}</button>)}
      </div>
    </section>

    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error-container/10 px-4 py-3 text-sm text-error"><span>{error}</span><button type="button" onClick={() => void load()} className="min-h-11 rounded-lg px-3 font-bold hover:bg-error/10">Thử lại</button></div>}
    {loading && <LeadListSkeleton />}
    {!loading && !leads.length && <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface px-5 py-14 text-center"><strong className="block text-on-surface">Chưa có yêu cầu tư vấn phù hợp</strong><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-on-surface-variant">{hasFilters ? "Thử thay đổi từ khóa hoặc trạng thái để xem thêm kết quả." : "Yêu cầu gửi từ form tư vấn sẽ xuất hiện tại đây."}</p>{hasFilters && <button type="button" onClick={() => { setQuery(""); changeStatus("ALL"); }} className="mt-4 min-h-11 rounded-xl border border-outline-variant/60 px-4 text-sm font-bold text-on-surface hover:border-primary/50 hover:text-primary">Xóa bộ lọc</button>}</div>}

    {!loading && leads.length > 0 && <>
      <div className="hidden overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface lg:block"><div className="overflow-x-auto"><div className="min-w-[1160px]">
        <div style={{ gridTemplateColumns: "minmax(150px, 1.15fr) minmax(220px, 1.4fr) minmax(165px, 1fr) 110px 130px 170px 44px" }} className="grid items-center gap-4 border-b border-outline-variant/30 bg-surface-container-low/55 px-4 py-3 text-[11px] font-black uppercase tracking-wider text-on-surface-variant"><span>Khách tư vấn</span><span>Liên hệ</span><span>Nhu cầu</span><span>Tiếp nhận</span><span>Trạng thái</span><span>Bước tiếp theo</span><span className="sr-only">Chi tiết</span></div>
        <div className="divide-y divide-outline-variant/25">{leads.map(lead => <LeadRow key={lead.id} lead={lead} onOpen={setSelectedLead} onStatus={updateStatus} onConvert={convertLead} />)}</div>
      </div></div></div>
      <div className="grid gap-3 lg:hidden">{leads.map(lead => <LeadCard key={lead.id} lead={lead} onOpen={setSelectedLead} onStatus={updateStatus} onConvert={convertLead} />)}</div>
    </>}

    {page && page.totalPages > 1 && <nav aria-label="Phân trang yêu cầu tư vấn" className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant/35 bg-surface px-4 py-3"><span className="text-xs text-on-surface-variant">Trang {page.page + 1} / {page.totalPages} · {page.totalElements} yêu cầu</span><div className="flex gap-2"><button type="button" aria-label="Trang trước" disabled={page.first} onClick={() => setPageIndex(value => Math.max(0, value - 1))} className="grid h-11 w-11 place-items-center rounded-xl border border-outline-variant/50 transition-colors hover:border-primary/50 hover:text-primary disabled:pointer-events-none disabled:opacity-35"><CaretLeft size={17} /></button><button type="button" aria-label="Trang sau" disabled={page.last} onClick={() => setPageIndex(value => value + 1)} className="grid h-11 w-11 place-items-center rounded-xl border border-outline-variant/50 transition-colors hover:border-primary/50 hover:text-primary disabled:pointer-events-none disabled:opacity-35"><CaretRight size={17} /></button></div></nav>}
    {selectedLead && <LeadDetailDrawer lead={selectedLead} onClose={() => setSelectedLead(null)} onStatus={updateStatus} onConvert={convertLead} />}
  </div>;
}

function StatusBadge({ status }: { status: LeadStatus }) {
  const meta = STATUS_META[status];
  return <span className={`inline-flex w-fit rounded-lg px-2.5 py-1 text-xs font-black ${meta.className}`}>{meta.label}</span>;
}

function LeadRow({ lead, onOpen, onStatus, onConvert }: LeadActionsProps) {
  return <article style={{ gridTemplateColumns: "minmax(150px, 1.15fr) minmax(220px, 1.4fr) minmax(165px, 1fr) 110px 130px 170px 44px" }} className="grid items-center gap-4 px-4 py-3.5 transition-colors hover:bg-surface-container-low/40">
    <div className="min-w-0"><button type="button" onClick={() => onOpen(lead)} className="block max-w-full truncate text-left font-display text-sm font-black text-on-surface hover:text-primary">{lead.fullName}</button><p className="mt-1 truncate text-xs font-semibold text-primary">{lead.source || "Chưa xác định nguồn"}</p></div>
    <div className="min-w-0 space-y-1.5 text-xs text-on-surface-variant"><ContactLine icon={<Phone size={15} />} value={lead.phone} fallback="Chưa có số điện thoại" href={lead.phone ? `tel:${lead.phone}` : undefined} /><ContactLine icon={<Envelope size={15} />} value={lead.email} fallback="Chưa có email" href={lead.email ? `mailto:${lead.email}` : undefined} /></div>
    <div className="min-w-0 space-y-1.5 text-xs text-on-surface-variant"><p>Band mục tiêu: <strong className="text-on-surface">{lead.targetBand ?? "Chưa rõ"}</strong></p><p className="flex items-center gap-1.5 truncate"><Clock size={15} />{lead.preferredContactAt ? dateTimeFormatter.format(new Date(lead.preferredContactAt)) : "Chưa chọn giờ"}</p></div>
    <span className="text-xs text-on-surface-variant">{dateFormatter.format(new Date(lead.createdAt))}</span><StatusBadge status={lead.status} />
    <div><NextAction lead={lead} onStatus={onStatus} onConvert={onConvert} /></div>
    <button type="button" onClick={() => onOpen(lead)} aria-label={`Xem chi tiết ${lead.fullName}`} className="grid h-11 w-11 place-items-center rounded-xl text-on-surface-variant transition-colors hover:bg-primary-container/25 hover:text-primary"><CaretRight size={18} /></button>
  </article>;
}

function LeadCard({ lead, onOpen, onStatus, onConvert }: LeadActionsProps) {
  return <article className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate font-display text-base font-black text-on-surface">{lead.fullName}</h3><p className="mt-1 truncate text-xs font-semibold text-primary">{lead.source || "Chưa xác định nguồn"}</p></div><StatusBadge status={lead.status} /></div>
    <div className="mt-4 space-y-2 text-sm text-on-surface-variant"><ContactLine icon={<Phone size={16} />} value={lead.phone} fallback="Chưa có số điện thoại" href={lead.phone ? `tel:${lead.phone}` : undefined} /><ContactLine icon={<Envelope size={16} />} value={lead.email} fallback="Chưa có email" href={lead.email ? `mailto:${lead.email}` : undefined} /><p className="flex items-center gap-2"><Clock size={16} />{lead.preferredContactAt ? dateTimeFormatter.format(new Date(lead.preferredContactAt)) : "Chưa chọn giờ liên hệ"}</p></div>
    <div className="mt-4 flex items-center justify-between border-t border-outline-variant/25 pt-3 text-xs text-on-surface-variant"><span>Band mục tiêu: <strong className="text-on-surface">{lead.targetBand ?? "Chưa rõ"}</strong></span><span>{dateFormatter.format(new Date(lead.createdAt))}</span></div>
    <div className="mt-4 flex items-center justify-between gap-2"><NextAction lead={lead} onStatus={onStatus} onConvert={onConvert} /><button type="button" onClick={() => onOpen(lead)} className="min-h-11 rounded-xl px-3 text-sm font-bold text-primary hover:bg-primary-container/25">Xem chi tiết</button></div>
  </article>;
}

function NextAction({ lead, onStatus, onConvert }: Omit<LeadActionsProps, "onOpen">) {
  const base = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors";
  if (lead.status === "NEW") return <button type="button" onClick={() => void onStatus(lead.id, "CONTACTED")} className={`${base} border border-outline-variant/60 text-on-surface hover:border-primary/50 hover:text-primary`}>Đánh dấu đã liên hệ</button>;
  if (lead.status === "CONTACTED") return <button type="button" onClick={() => void onStatus(lead.id, "QUALIFIED")} className={`${base} border border-outline-variant/60 text-on-surface hover:border-primary/50 hover:text-primary`}>Xác nhận phù hợp</button>;
  if (lead.status === "QUALIFIED") return <button type="button" onClick={() => onConvert(lead)} className={`${base} bg-primary text-on-primary hover:bg-primary/90`}><UserPlus size={15} /> Ghi danh</button>;
  if (lead.status === "CONVERTED") return <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700"><CheckCircle size={16} weight="fill" /> Đã tạo hồ sơ</span>;
  return <span className="text-xs font-semibold text-on-surface-variant">Đã kết thúc theo dõi</span>;
}

function ContactLine({ icon, value, fallback, href }: { icon: ReactNode; value: string | null; fallback: string; href?: string }) {
  const content = <>{icon}<span className="truncate">{value || fallback}</span></>;
  return href ? <a href={href} className="flex min-h-5 items-center gap-2 hover:text-primary hover:underline">{content}</a> : <p className="flex min-h-5 items-center gap-2">{content}</p>;
}

function LeadDetailDrawer({ lead, onClose, onStatus, onConvert }: Omit<LeadActionsProps, "onOpen"> & { onClose: () => void }) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) { if (event.key === "Escape") onCloseRef.current(); }
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); previousFocus?.focus(); };
  }, []);

  return <div className="fixed inset-0 z-50 flex justify-end bg-black/50" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <aside role="dialog" aria-modal="true" aria-labelledby="lead-detail-title" className="flex h-full w-full max-w-md flex-col bg-surface shadow-2xl">
      <header className="flex items-start justify-between gap-4 border-b border-outline-variant/35 px-5 py-5"><div className="min-w-0"><p className="text-xs font-black uppercase tracking-wider text-primary">Chi tiết yêu cầu</p><h2 id="lead-detail-title" className="mt-1 truncate font-display text-xl font-black text-on-surface">{lead.fullName}</h2><p className="mt-1 text-sm text-on-surface-variant">{lead.source || "Chưa xác định nguồn"}</p></div><button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Đóng chi tiết yêu cầu" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-on-surface-variant hover:bg-surface-container hover:text-on-surface"><X size={20} /></button></header>
      <div className="flex-1 overflow-y-auto px-5 py-5"><StatusBadge status={lead.status} />
        <section className="mt-6" aria-labelledby="lead-contact-title"><h3 id="lead-contact-title" className="text-xs font-black uppercase tracking-wider text-on-surface-variant">Thông tin liên hệ</h3><div className="mt-3 space-y-2.5 rounded-xl bg-surface-container-low/60 p-4 text-sm text-on-surface-variant"><ContactLine icon={<Phone size={17} />} value={lead.phone} fallback="Chưa có số điện thoại" href={lead.phone ? `tel:${lead.phone}` : undefined} /><ContactLine icon={<Envelope size={17} />} value={lead.email} fallback="Chưa có email" href={lead.email ? `mailto:${lead.email}` : undefined} /></div></section>
        <section className="mt-6" aria-labelledby="lead-need-title"><h3 id="lead-need-title" className="text-xs font-black uppercase tracking-wider text-on-surface-variant">Nhu cầu học tập</h3><dl className="mt-3 divide-y divide-outline-variant/25 rounded-xl border border-outline-variant/40"><DetailItem label="Band mục tiêu" value={String(lead.targetBand ?? "Chưa xác định")} /><DetailItem label="Thời gian liên hệ" value={lead.preferredContactAt ? dateTimeFormatter.format(new Date(lead.preferredContactAt)) : "Chưa chọn"} /><DetailItem label="Ngày tiếp nhận" value={dateTimeFormatter.format(new Date(lead.createdAt))} /></dl></section>
        {lead.notes && <section className="mt-6" aria-labelledby="lead-note-title"><h3 id="lead-note-title" className="text-xs font-black uppercase tracking-wider text-on-surface-variant">Ghi chú</h3><p className="mt-3 rounded-xl bg-surface-container-low/60 p-4 text-sm leading-6 text-on-surface-variant">{lead.notes}</p></section>}
      </div>
      <footer className="border-t border-outline-variant/35 bg-surface px-5 py-4"><div className="flex flex-wrap items-center justify-between gap-2"><NextAction lead={lead} onStatus={onStatus} onConvert={onConvert} />{!["CONVERTED", "LOST"].includes(lead.status) && <button type="button" onClick={() => void onStatus(lead.id, "LOST")} className="min-h-11 rounded-xl px-3 text-xs font-bold text-on-surface-variant hover:bg-surface-container hover:text-on-surface">Ngừng theo đuổi</button>}</div></footer>
    </aside>
  </div>;
}

function DetailItem({ label, value }: { label: string; value: string }) { return <div className="flex items-start justify-between gap-4 px-4 py-3 text-sm"><dt className="text-on-surface-variant">{label}</dt><dd className="text-right font-semibold text-on-surface">{value}</dd></div>; }

function LeadListSkeleton() {
  return <div aria-label="Đang tải yêu cầu tư vấn" className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface"><div className="h-11 animate-pulse bg-surface-container-low/70" />{Array.from({ length: 4 }, (_, index) => <div key={index} className="flex items-center gap-5 border-t border-outline-variant/20 px-4 py-5"><div className="h-9 w-40 animate-pulse rounded-lg bg-surface-container" /><div className="h-9 flex-1 animate-pulse rounded-lg bg-surface-container" /><div className="h-9 w-28 animate-pulse rounded-lg bg-surface-container" /></div>)}</div>;
}
