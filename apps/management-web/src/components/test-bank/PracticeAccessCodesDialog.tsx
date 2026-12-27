import { Buildings, CalendarBlank, CaretDown, Check, ClockCounterClockwise, Copy, Infinity, Key, SpinnerGap, UserList, UserMinus, UsersThree, X } from "@phosphor-icons/react";
import type {
  CreatePracticeAccessCode,
  CreatedPracticeAccessCode,
  PracticeAccessCodeDetail,
  PracticeAccessCodeSummary,
  PracticeCodeKind,
} from "@ielts/contracts";
import { useEffect, useRef, useState } from "react";
import {
  createPracticeAccessCode,
  getPracticeAccessCode,
  listPracticeAccessCodes,
  revokePracticeAccessUser,
} from "./testBankAccessApi";

type Props = { onClose: () => void };

const initialForm: CreatePracticeAccessCode = {
  className: "", kind: "CLASS", durationMonths: 3, maxUsers: 30,
};

function displayDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : "Chưa kích hoạt";
}

function codeStatus(item: PracticeAccessCodeSummary) {
  if (item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now()) return "Đã hết hạn";
  if (item.activeUsers >= item.maxUsers) return "Đã đủ người";
  return item.firstActivatedAt ? "Đang hoạt động" : "Chưa kích hoạt";
}

export default function PracticeAccessCodesDialog({ onClose }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [items, setItems] = useState<PracticeAccessCodeSummary[]>([]);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<PracticeAccessCodeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<CreatePracticeAccessCode>(initialForm);
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<CreatedPracticeAccessCode | null>(null);
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [usersExpanded, setUsersExpanded] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { onClose(); return; }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled])")];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("keydown", onKeyDown); document.body.style.overflow = previousOverflow; previousFocus?.focus(); };
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void listPracticeAccessCodes(page).then((response) => {
      if (!active) return;
      setItems(response.content);
      setPages(response.totalPages);
      setSelectedId((current) => response.content.some((item) => item.id === current) ? current : response.content[0]?.id ?? null);
    }).catch((reason: Error) => { if (active) setError(reason.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page]);

  useEffect(() => {
    if (!selectedId) { setDetail(null); return; }
    let active = true;
    setDetailLoading(true);
    setError("");
    void getPracticeAccessCode(selectedId).then((value) => { if (active) setDetail(value); })
      .catch((reason: Error) => { if (active) setError(reason.message); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selectedId]);

  async function create() {
    if (!form.className.trim() || form.maxUsers < 1 || form.maxUsers > 10000
      || (form.kind === "CLASS" && (!form.durationMonths || form.durationMonths < 1 || form.durationMonths > 24))) {
      setError("Nhập tên lớp, thời hạn và số người tối đa hợp lệ.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const result = await createPracticeAccessCode({ ...form, className: form.className.trim(),
        durationMonths: form.kind === "INTERNAL" ? null : form.durationMonths });
      setCreated(result);
      setCopied(false);
      setCreating(false);
      setForm(initialForm);
      setPage(0);
      const refreshed = await listPracticeAccessCodes(0);
      setItems(refreshed.content);
      setPages(refreshed.totalPages);
      setSelectedId(result.details.id);
      setDetail({ details: result.details, users: [] });
      setUsersExpanded(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không tạo được mã.");
    } finally {
      setSubmitting(false);
    }
  }

  async function revoke(userId: string) {
    if (!detail || !window.confirm("Thu hồi quyền làm đề của tài khoản này?")) return;
    setRevoking(userId);
    setError("");
    try {
      await revokePracticeAccessUser(detail.details.id, userId);
      const refreshed = await getPracticeAccessCode(detail.details.id);
      setDetail(refreshed);
      setItems((current) => current.map((item) => item.id === refreshed.details.id ? refreshed.details : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thu hồi được quyền.");
    } finally {
      setRevoking(null);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#211a1d]/55 p-3 backdrop-blur-sm md:p-6" role="dialog" aria-modal="true" aria-labelledby="practice-codes-title">
      <div ref={dialogRef} className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border border-[#eadde2] bg-[#fffefe] shadow-[0_28px_90px_rgba(54,34,42,.24)]">
        <header className="flex items-center justify-between gap-4 border-b border-[#eee4e8] bg-gradient-to-r from-white via-[#fffafd] to-[#f7fbff] px-5 py-4 md:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f7e7ec] text-[#8f4458]"><Key size={20} weight="duotone" /></span>
            <div><h2 id="practice-codes-title" className="text-lg font-extrabold text-[#211A1D]">Mã mở ngân hàng đề</h2>
              <p className="text-xs text-[#746A6E]">Reading và Listening · thời hạn tính từ người dùng đầu tiên</p></div>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Đóng" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-[#f7e7ec]"><X size={18} /></button>
        </header>
        {error && <p role="alert" className="mx-5 mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {created && <div className="mx-5 mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-xs font-bold text-emerald-800">Mã mới · chỉ hiển thị đầy đủ lúc tạo, hãy sao chép ngay</p>
          <div className="mt-2 flex flex-wrap items-center gap-3"><code className="text-lg font-extrabold tracking-[.12em] text-[#211A1D]">{created.code}</code>
            <button type="button" onClick={() => { void navigator.clipboard.writeText(created.code).then(() => setCopied(true)); }}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-800">
              {copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Đã sao chép" : "Sao chép"}</button>
            <button type="button" onClick={() => setCreated(null)} className="text-xs font-bold text-[#746A6E] underline">Ẩn mã</button>
          </div>
        </div>}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[290px_minmax(0,1fr)]">
          <aside className="border-b border-[#eee4e8] bg-[#fbf9fc] p-4 md:overflow-y-auto md:border-b-0 md:border-r">
            <button type="button" onClick={() => { setCreating(true); setCreated(null); setUsersExpanded(false); }}
              className="mb-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#91475d] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#79374c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#91475d]/40 focus-visible:ring-offset-2"><Key size={17} weight="bold" />Tạo mã</button>
            {loading ? <p className="text-sm text-[#746A6E]">Đang tải danh sách...</p> : items.length === 0 ?
              <p className="rounded-xl bg-[#f8f6fa] p-4 text-sm text-[#746A6E]">Chưa có mã nào.</p> :
              <div className="space-y-2">{items.map((item) => { const InternalIcon = item.kind === "INTERNAL" ? Key : Buildings; return <button key={item.id} type="button" onClick={() => { setSelectedId(item.id); setCreating(false); setCreated(null); setUsersExpanded(false); }}
                className={`w-full rounded-xl border p-3 text-left transition ${selectedId === item.id && !creating ? "border-[#bb7185] bg-[#fff0f4] shadow-[inset_3px_0_0_#91475d]" : "border-[#e9e1e7] bg-white hover:border-[#d8b6c1] hover:bg-[#fffafd]"}`}>
                <span className="flex items-center gap-2"><span className={`grid size-8 shrink-0 place-items-center rounded-lg ${item.kind === "INTERNAL" ? "bg-[#fff1dc] text-[#9a5b14]" : "bg-[#eaf4ff] text-[#3a6f9f]"}`}><InternalIcon size={16} weight="duotone" /></span><strong className="truncate text-sm text-[#282329]">{item.className}</strong></span>
                <span className="mt-2 block truncate text-xs font-medium text-[#756a72]">{item.codePrefix}… <span className="mx-1 text-[#c8b9c2]">·</span> {item.kind === "INTERNAL" ? "Mã nội bộ" : `Mã lớp · ${item.durationMonths} tháng`}</span>
                <span className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="font-semibold text-[#605660]">{item.activeUsers}/{item.maxUsers} tài khoản</span><span className={`rounded-full px-2 py-1 font-bold ${item.firstActivatedAt ? "bg-[#e8f7ef] text-[#24704d]" : "bg-[#f1eff3] text-[#6f6570]"}`}>{codeStatus(item)}</span></span>
              </button>; })}</div>}
            {pages > 1 && <div className="mt-3 flex items-center justify-between text-xs"><button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Trước</button>
              <span>{page + 1}/{pages}</span><button type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Sau</button></div>}
          </aside>
          <section className="bg-white p-5 md:overflow-y-auto md:p-6">
            {creating ? <div className="max-w-lg space-y-4">
              <h3 className="text-base font-extrabold text-[#211A1D]">Tạo mã mới</h3>
              <label className="block text-xs font-bold text-[#5f565b]">Tên lớp / nhóm
                <input value={form.className} onChange={(event) => setForm({ ...form, className: event.target.value })} maxLength={160}
                  placeholder="Ví dụ: Intensive LR K12" className="mt-1 block h-11 w-full rounded-xl border border-[#e3dce2] px-3 text-sm" /></label>
              <label className="block text-xs font-bold text-[#5f565b]">Loại mã
                <select value={form.kind} onChange={(event) => { const kind = event.target.value as PracticeCodeKind; setForm({ ...form, kind, durationMonths: kind === "CLASS" ? 3 : null }); }}
                  className="mt-1 block h-11 w-full rounded-xl border border-[#e3dce2] px-3 text-sm">
                  <option value="CLASS">Mã lớp có thời hạn</option><option value="INTERNAL">Mã nội bộ không hết hạn</option></select></label>
              {form.kind === "CLASS" && <label className="block text-xs font-bold text-[#5f565b]">Thời hạn sau khi kích hoạt (tháng)
                <input type="number" min={1} max={24} value={form.durationMonths ?? 3} onChange={(event) => setForm({ ...form, durationMonths: Number(event.target.value) })}
                  className="mt-1 block h-11 w-full rounded-xl border border-[#e3dce2] px-3 text-sm" /></label>}
              <label className="block text-xs font-bold text-[#5f565b]">Số tài khoản tối đa
                <input type="number" min={1} max={10000} value={form.maxUsers} onChange={(event) => setForm({ ...form, maxUsers: Number(event.target.value) })}
                  className="mt-1 block h-11 w-full rounded-xl border border-[#e3dce2] px-3 text-sm" /></label>
              <p className="rounded-xl bg-[#f8f6fa] p-3 text-xs leading-5 text-[#746A6E]">Mã lớp bắt đầu tính hạn khi tài khoản đầu tiên nhập mã. Mã nội bộ không hết hạn nhưng vẫn giới hạn số tài khoản.</p>
              <div className="flex gap-2"><button type="button" disabled={submitting} onClick={() => { void create(); }} className="rounded-xl bg-[#8f4458] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                {submitting ? <SpinnerGap size={16} className="animate-spin" /> : "Tạo mã"}</button>
                <button type="button" onClick={() => setCreating(false)} className="rounded-xl border border-[#e3dce2] px-5 py-2.5 text-sm font-bold">Hủy</button></div>
            </div> : detailLoading ? <div className="rounded-xl border border-[#eee4e8] bg-[#fbf9fc] p-5 text-sm text-[#746A72]">Đang tải thông tin mã...</div> : detail ? <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3"><span className={`grid size-11 shrink-0 place-items-center rounded-xl ${detail.details.kind === "INTERNAL" ? "bg-[#fff1dc] text-[#9a5b14]" : "bg-[#eaf4ff] text-[#3a6f9f]"}`}>{detail.details.kind === "INTERNAL" ? <Key size={21} weight="duotone" /> : <Buildings size={21} weight="duotone" />}</span><div className="min-w-0"><h3 className="truncate text-lg font-extrabold text-[#282329]">{detail.details.className}</h3><p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#756a72]"><span className="font-semibold tracking-wide">{detail.details.codePrefix}…</span><span aria-hidden="true">·</span><span>{detail.details.kind === "INTERNAL" ? "Mã nội bộ" : "Mã lớp"}</span></p></div></div>
                <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${detail.details.firstActivatedAt ? "bg-[#e8f7ef] text-[#24704d]" : "bg-[#f1eff3] text-[#6f6570]"}`}>{codeStatus(detail.details)}</span>
              </div>
              <div className="overflow-x-auto rounded-2xl border border-[#e8e1e7] bg-white shadow-[0_4px_16px_rgba(49,36,45,.04)]">
                <table className="w-full min-w-[700px] table-fixed text-left" aria-label="Thông tin mã truy cập">
                  <thead className="bg-[#f7f8fb] text-[11px] font-bold uppercase tracking-[.08em] text-[#766d75]"><tr>
                    <th className="px-4 pb-2 pt-3"><span className="flex items-center gap-1.5"><ClockCounterClockwise size={14} />Kích hoạt lần đầu</span></th>
                    <th className="px-4 pb-2 pt-3"><span className="flex items-center gap-1.5"><CalendarBlank size={14} />Hết hạn</span></th>
                    <th className="px-4 pb-2 pt-3"><span className="flex items-center gap-1.5"><UsersThree size={14} />Đang sử dụng</span></th>
                    <th className="px-4 pb-2 pt-3"><span className="flex items-center gap-1.5"><CalendarBlank size={14} />Ngày tạo</span></th>
                  </tr></thead>
                  <tbody><tr className="divide-x divide-[#eee8ed] text-sm font-extrabold text-[#2d2730]">
                    <td className="px-4 pb-4 pt-1">{displayDate(detail.details.firstActivatedAt)}</td>
                    <td className="px-4 pb-4 pt-1"><span className="inline-flex items-center gap-1.5">{detail.details.kind === "INTERNAL" ? <><Infinity size={17} className="text-[#287350]" />Không giới hạn</> : displayDate(detail.details.expiresAt)}</span></td>
                    <td className="px-4 pb-4 pt-1">{detail.details.activeUsers}/{detail.details.maxUsers} tài khoản</td>
                    <td className="px-4 pb-4 pt-1">{displayDate(detail.details.createdAt)}</td>
                  </tr></tbody>
                </table>
              </div>
              <div className="overflow-hidden rounded-2xl border border-[#e8e1e7] bg-white shadow-[0_4px_16px_rgba(49,36,45,.04)]">
                <button type="button" aria-expanded={usersExpanded} onClick={() => setUsersExpanded((open) => !open)} className="flex min-h-14 w-full items-center justify-between gap-3 bg-[#fbf9fc] px-4 text-left transition hover:bg-[#f7f3f7]">
                  <span className="flex min-w-0 items-center gap-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#eaf4ff] text-[#3a6f9f]"><UserList size={17} weight="duotone" /></span><span><strong className="block text-sm text-[#302a31]">Tài khoản đã dùng mã</strong><small className="mt-0.5 block text-xs text-[#766d75]">{detail.users.length} tài khoản · bấm để {usersExpanded ? "thu gọn" : "xem danh sách"}</small></span></span>
                  <CaretDown size={17} className={`shrink-0 text-[#766d75] transition-transform ${usersExpanded ? "rotate-180" : ""}`} />
                </button>
                {usersExpanded && <div className="border-t border-[#eee8ed] p-3 sm:p-4">
                {detail.users.length === 0 ? <p className="rounded-xl border border-dashed border-[#e3dce2] p-4 text-sm text-[#746A6E]">Chưa có người dùng.</p> :
                  <div className="overflow-x-auto rounded-xl border border-[#e7e0e6]"><table className="w-full min-w-[600px] text-left text-xs"><thead className="bg-[#f3f5f9] text-[11px] font-bold uppercase tracking-[.07em] text-[#6c6570]"><tr><th scope="col" className="px-4 py-3">Học viên / tài khoản</th><th scope="col" className="px-4 py-3">Đã nhập mã</th><th scope="col" className="px-4 py-3">Trạng thái</th><th scope="col" className="px-4 py-3 text-right">Thao tác</th></tr></thead>
                    <tbody>{detail.users.map((user, index) => <tr key={user.userId} className={`border-t border-[#eee8ed] ${index % 2 ? "bg-[#fcfbfd]" : "bg-white"}`}><td className="px-4 py-3.5"><strong className="block text-sm text-[#302a31]">{user.fullName}</strong><span className="mt-0.5 block text-[#766d75]">{user.email}</span></td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-[#544c56]">{displayDate(user.redeemedAt)}</td><td className="px-4 py-3.5"><span className={`inline-flex rounded-full px-2.5 py-1 font-bold ${user.revokedAt ? "bg-[#f2eff2] text-[#716975]" : "bg-[#e8f7ef] text-[#24704d]"}`}>{user.revokedAt ? "Đã thu hồi" : "Đang dùng"}</span></td>
                      <td className="px-4 py-3.5 text-right">{!user.revokedAt && <button type="button" disabled={revoking === user.userId} onClick={() => { void revoke(user.userId); }}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#f0cbd0] bg-white px-2.5 font-bold text-[#ad3f51] transition hover:bg-[#fff3f3] disabled:opacity-50"><UserMinus size={15} />{revoking === user.userId ? "Đang thu hồi" : "Thu hồi"}</button>}</td></tr>)}</tbody></table></div>}
                </div>}
              </div>
            </div> : <p className="text-sm text-[#746A6E]">Chọn một mã để xem chi tiết hoặc tạo mã mới.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
