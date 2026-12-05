import {
  BookOpen,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  Check,
  Clock,
  Copy,
  Envelope,
  Phone,
} from "@phosphor-icons/react";
import type { Course, Page } from "../../../academic-types";
import type { ConsultingLead } from "../AdmissionsLeads";
import { LeadNextAction } from "./LeadNextAction";
import {
  bandGapLabel,
  dateFormatter,
  dateTimeFormatter,
  getInitials,
  STAGE_INDICATOR,
  STAGE_LABELS,
  type LeadStatus,
} from "./types";

interface LeadsTableProps {
  leads: ConsultingLead[];
  page: Page<ConsultingLead> | null;
  courseMap: Map<string, Course>;
  selectedIds: string[];
  busyId: string | null;
  copiedId: string | null;
  loading: boolean;
  error: string;
  hasFilters: boolean;
  onToggleRow: (id: string) => void;
  onToggleAll: () => void;
  onCopyPhone: (id: string, phone: string) => void;
  onOpenDetail: (lead: ConsultingLead) => void;
  onStatus: (id: string, next: LeadStatus) => void | Promise<void>;
  onConvert: (lead: ConsultingLead) => void;
  onPageChange: (nextPage: number) => void;
  onClearFilters: () => void;
  onRetry: () => void;
}

function getLastActivityDisplay(lead: ConsultingLead): { primary: string; secondary: string | null } {
  if (lead.preferredContactAt) {
    return {
      primary: "Đã đặt lịch hẹn tư vấn",
      secondary: `Hẹn lúc ${dateTimeFormatter.format(new Date(lead.preferredContactAt))}`,
    };
  }
  switch (lead.status) {
    case "NEW":
      return {
        primary: "Đã tiếp nhận hồ sơ mới",
        secondary: dateTimeFormatter.format(new Date(lead.createdAt)),
      };
    case "CONTACTED":
      return {
        primary: "Đã cập nhật trạng thái liên hệ",
        secondary: lead.updatedAt ? dateTimeFormatter.format(new Date(lead.updatedAt)) : null,
      };
    case "QUALIFIED":
      return {
        primary: "Đã xác nhận đủ điều kiện tư vấn",
        secondary: lead.updatedAt ? dateTimeFormatter.format(new Date(lead.updatedAt)) : null,
      };
    case "CONVERTED":
      return {
        primary: "Đã chuyển đổi thành học viên",
        secondary: lead.updatedAt ? dateTimeFormatter.format(new Date(lead.updatedAt)) : null,
      };
    case "LOST":
      return {
        primary: "Đã kết thúc theo dõi hồ sơ",
        secondary: lead.updatedAt ? dateTimeFormatter.format(new Date(lead.updatedAt)) : null,
      };
  }
}

export function LeadsTable({
  leads,
  page,
  courseMap,
  selectedIds,
  busyId,
  copiedId,
  loading,
  error,
  hasFilters,
  onToggleRow,
  onToggleAll,
  onCopyPhone,
  onOpenDetail,
  onStatus,
  onConvert,
  onPageChange,
  onClearFilters,
  onRetry,
}: LeadsTableProps) {
  const selectedSet = new Set(selectedIds);
  const allVisibleSelected = leads.length > 0 && leads.every(lead => selectedSet.has(lead.id));

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-error/30 bg-error-container/15 px-4 py-3 text-xs font-semibold text-error"
      >
        <span>{error}</span>
        <button
          type="button"
          onClick={onRetry}
          className="rounded border border-error/30 bg-surface px-3 py-1.5 text-xs font-bold hover:bg-error/10"
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (loading) {
    return <LeadsTableSkeleton />;
  }

  if (leads.length === 0) {
    return (
      <div className="rounded-md border border-outline-variant/60 bg-surface px-6 py-14 text-center">
        <strong className="block text-sm font-bold text-on-surface">
          Chưa có yêu cầu tư vấn phù hợp
        </strong>
        <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-on-surface-variant">
          {hasFilters
            ? "Không tìm thấy hồ sơ khớp với điều kiện lọc hiện tại. Thử thay đổi từ khóa hoặc xóa bộ lọc."
            : "Yêu cầu tư vấn gửi về trung tâm sẽ hiển thị tại đây."}
        </p>
        {hasFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-4 rounded-md border border-outline-variant/70 bg-surface px-3.5 py-2 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary"
          >
            Xóa bộ lọc
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Desktop CRM Table */}
      <div className="hidden overflow-hidden rounded-md border border-outline-variant/60 bg-surface lg:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] border-collapse text-left">
            <thead>
              <tr className="border-b border-outline-variant/50 bg-surface-container-low/70 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                <th className="w-11 px-4 py-3 text-center">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả yêu cầu tư vấn trên trang"
                    checked={allVisibleSelected}
                    onChange={onToggleAll}
                    className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/25"
                  />
                </th>
                <th className="px-3 py-3">Khách tư vấn</th>
                <th className="px-3 py-3">Nguồn &amp; mục tiêu</th>
                <th className="px-3 py-3">Khóa học quan tâm</th>
                <th className="px-3 py-3">Giai đoạn</th>
                <th className="px-3 py-3">Hoạt động gần nhất</th>
                <th className="px-3 py-3">Bước tiếp theo</th>
                <th className="w-10 px-3 py-3">
                  <span className="sr-only">Chi tiết</span>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/40 text-xs">
              {leads.map(lead => {
                const checked = selectedSet.has(lead.id);
                const stageMeta = STAGE_INDICATOR[lead.status];
                const interestedCourse = lead.interestedCourseId
                  ? courseMap.get(lead.interestedCourseId)
                  : undefined;
                const gap = bandGapLabel(lead.currentBand, lead.targetBand);
                const activity = getLastActivityDisplay(lead);

                return (
                  <tr
                    key={lead.id}
                    className={`min-h-[64px] transition-colors ${
                      checked ? "bg-primary/5" : "hover:bg-surface-container-low/45"
                    }`}
                  >
                    <td className="px-4 py-3.5 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${lead.fullName}`}
                        checked={checked}
                        onChange={() => onToggleRow(lead.id)}
                        className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/25"
                      />
                    </td>

                    {/* 2. Khách tư vấn */}
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-3">
                        <span
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border text-[11px] font-bold ${stageMeta.avatarClass}`}
                        >
                          {getInitials(lead.fullName)}
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(lead)}
                            className="block max-w-[200px] truncate text-left text-[13px] font-semibold text-primary hover:underline"
                          >
                            {lead.fullName}
                          </button>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-on-surface-variant">
                            <span className="truncate">
                              {lead.phone || lead.email || "Chưa có liên hệ"}
                            </span>
                            {lead.phone && (
                              <button
                                type="button"
                                onClick={() => onCopyPhone(lead.id, lead.phone!)}
                                title="Sao chép số điện thoại"
                                aria-label={`Sao chép SĐT của ${lead.fullName}`}
                                className="rounded p-0.5 text-on-surface-variant hover:bg-surface-container hover:text-primary"
                              >
                                {copiedId === lead.id ? (
                                  <Check size={12} className="text-emerald-600" />
                                ) : (
                                  <Copy size={12} />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* 3. Nguồn & mục tiêu */}
                    <td className="px-3 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex rounded border border-outline-variant/60 bg-surface-container-low px-2 py-0.5 text-[11px] font-medium text-on-surface">
                          {lead.source || "Chưa rõ nguồn"}
                        </span>
                        {lead.targetBand != null && (
                          <span className="inline-flex rounded border border-primary/25 bg-primary/5 px-2 py-0.5 text-[11px] font-semibold text-primary">
                            Target {lead.targetBand}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 4. Khóa học quan tâm */}
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-outline-variant/60 bg-surface-container-low text-on-surface-variant">
                          <BookOpen size={12} />
                        </span>
                        <div className="min-w-0">
                          <span className="block max-w-[190px] truncate font-medium text-on-surface">
                            {interestedCourse ? interestedCourse.name : lead.interestedProgram || "—"}
                          </span>
                          <span className="block text-[11px] text-on-surface-variant">
                            {lead.currentBand != null
                              ? `Hiện tại ${lead.currentBand} → ${lead.targetBand ?? "?"}${gap ? ` (${gap})` : ""}`
                              : lead.currentLevel ? `Trình độ ${lead.currentLevel}` : "Chưa chọn khóa cụ thể"}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* 5. Giai đoạn */}
                    <td className="px-3 py-3.5">
                      <div className={`inline-flex items-center gap-2 font-semibold ${stageMeta.textClass}`}>
                        <span className={`h-2 w-2 rounded-full ${stageMeta.dotClass}`} />
                        <span>{STAGE_LABELS[lead.status]}</span>
                      </div>
                      <span className="mt-0.5 block text-[11px] text-on-surface-variant">
                        Tiếp nhận: {dateFormatter.format(new Date(lead.createdAt))}
                      </span>
                    </td>

                    {/* 6. Hoạt động gần nhất */}
                    <td className="px-3 py-3.5">
                      <span className="block font-medium text-on-surface">{activity.primary}</span>
                      {activity.secondary && (
                        <span className="mt-0.5 block text-[11px] text-on-surface-variant">
                          {activity.secondary}
                        </span>
                      )}
                    </td>

                    {/* 7. Bước tiếp theo */}
                    <td className="px-3 py-3.5">
                      <LeadNextAction
                        lead={lead}
                        busy={busyId === lead.id}
                        onStatus={onStatus}
                        onConvert={onConvert}
                        onOpenDetail={onOpenDetail}
                      />
                    </td>

                    <td className="px-3 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(lead)}
                        aria-label={`Xem chi tiết ${lead.fullName}`}
                        className="grid h-8 w-8 place-items-center rounded text-on-surface-variant hover:bg-surface-container hover:text-primary"
                      >
                        <CaretRight size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tablet & Mobile Card Fallback */}
      <div className="grid gap-3 md:grid-cols-2 lg:hidden">
        {leads.map(lead => {
          const stageMeta = STAGE_INDICATOR[lead.status];
          const interestedCourse = lead.interestedCourseId ? courseMap.get(lead.interestedCourseId) : undefined;
          const activity = getLastActivityDisplay(lead);

          return (
            <article
              key={lead.id}
              className="rounded-md border border-outline-variant/60 bg-surface p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border text-[11px] font-bold ${stageMeta.avatarClass}`}
                  >
                    {getInitials(lead.fullName)}
                  </span>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(lead)}
                      className="block truncate text-left text-sm font-bold text-primary hover:underline"
                    >
                      {lead.fullName}
                    </button>
                    <span className="text-[11px] text-on-surface-variant">
                      {lead.source || "Chưa rõ nguồn"} · Target {lead.targetBand ?? "—"}
                    </span>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${stageMeta.textClass}`}>
                  <span className={`h-2 w-2 rounded-full ${stageMeta.dotClass}`} />
                  {STAGE_LABELS[lead.status]}
                </span>
              </div>

              <div className="mt-3 space-y-1.5 border-y border-outline-variant/35 py-2.5 text-xs text-on-surface-variant">
                {lead.phone && (
                  <p className="flex items-center gap-1.5">
                    <Phone size={13} /> {lead.phone}
                  </p>
                )}
                {lead.email && (
                  <p className="flex items-center gap-1.5 truncate">
                    <Envelope size={13} /> {lead.email}
                  </p>
                )}
                <p className="flex items-center gap-1.5">
                  <BookOpen size={13} /> {interestedCourse ? interestedCourse.name : lead.interestedProgram || "Chưa chọn khóa"}
                </p>
                <p className="flex items-center gap-1.5">
                  <Clock size={13} /> {activity.primary}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <LeadNextAction
                  lead={lead}
                  busy={busyId === lead.id}
                  onStatus={onStatus}
                  onConvert={onConvert}
                  onOpenDetail={onOpenDetail}
                />
                <button
                  type="button"
                  onClick={() => onOpenDetail(lead)}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Chi tiết
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Pagination Bar */}
      {page && page.totalPages > 1 && (
        <nav
          aria-label="Phân trang yêu cầu tư vấn"
          className="flex items-center justify-between rounded-md border border-outline-variant/60 bg-surface px-4 py-2.5 text-xs text-on-surface-variant"
        >
          <span className="inline-flex items-center gap-1.5">
            <CalendarBlank size={14} />
            Trang {page.page + 1} / {page.totalPages} · {page.totalElements} yêu cầu
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page.first}
              onClick={() => onPageChange(Math.max(0, page.page - 1))}
              aria-label="Trang trước"
              className="grid h-8 w-8 place-items-center rounded border border-outline-variant/65 bg-surface hover:border-primary hover:text-primary disabled:opacity-40"
            >
              <CaretLeft size={14} />
            </button>
            <button
              type="button"
              disabled={page.last}
              onClick={() => onPageChange(page.page + 1)}
              aria-label="Trang sau"
              className="grid h-8 w-8 place-items-center rounded border border-outline-variant/65 bg-surface hover:border-primary hover:text-primary disabled:opacity-40"
            >
              <CaretRight size={14} />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

function LeadsTableSkeleton() {
  return (
    <div
      aria-label="Đang tải yêu cầu tư vấn"
      className="overflow-hidden rounded-md border border-outline-variant/60 bg-surface"
    >
      <div className="h-10 animate-pulse bg-surface-container-low" />
      {Array.from({ length: 5 }, (_, idx) => (
        <div key={idx} className="flex items-center gap-4 border-t border-outline-variant/35 px-4 py-4">
          <div className="h-8 w-8 animate-pulse rounded-full bg-surface-container" />
          <div className="h-4 w-44 animate-pulse rounded bg-surface-container" />
          <div className="h-4 flex-1 animate-pulse rounded bg-surface-container" />
          <div className="h-4 w-28 animate-pulse rounded bg-surface-container" />
        </div>
      ))}
    </div>
  );
}
