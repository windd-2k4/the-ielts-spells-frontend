import { ArrowsClockwise, CalendarCheck, FunnelSimple, MagnifyingGlass, X } from "@phosphor-icons/react";
import type { PipelineCounts, StatusFilter } from "./types";

interface LeadTableToolbarProps {
  query: string;
  onQueryChange: (value: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (next: StatusFilter) => void;
  sourceFilter: string;
  onSourceFilterChange: (value: string) => void;
  availableSources: string[];
  scheduledOnly: boolean;
  onScheduledOnlyChange: (next: boolean) => void;
  counts: PipelineCounts | null;
  loading: boolean;
  onRefresh: () => void;
}

export function LeadTableToolbar({
  query,
  onQueryChange,
  statusFilter,
  onStatusFilterChange,
  sourceFilter,
  onSourceFilterChange,
  availableSources,
  scheduledOnly,
  onScheduledOnlyChange,
  counts,
  loading,
  onRefresh,
}: LeadTableToolbarProps) {
  const hasFilters = Boolean(query.trim()) || statusFilter !== "ALL" || sourceFilter !== "ALL" || scheduledOnly;

  return (
    <section
      aria-label="Thanh công cụ lọc bảng yêu cầu tư vấn"
      className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex flex-1 flex-wrap items-center gap-2.5">
        {/* Search Input */}
        <label className="relative min-w-[240px] flex-1 sm:max-w-sm">
          <span className="sr-only">Tìm theo tên, số điện thoại hoặc email</span>
          <MagnifyingGlass
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
          />
          <input
            value={query}
            onChange={event => onQueryChange(event.target.value)}
            placeholder="Tìm tên, SĐT hoặc email..."
            className="h-9 w-full rounded-md border border-outline-variant/65 bg-surface pl-9 pr-3 text-xs text-on-surface outline-none transition-colors placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </label>

        {/* Stage Select */}
        <label className="inline-flex h-9 items-center gap-1.5 rounded-md border border-outline-variant/65 bg-surface px-2.5 text-xs font-medium text-on-surface-variant">
          <FunnelSimple size={14} />
          <select
            aria-label="Lọc giai đoạn"
            value={statusFilter}
            onChange={event => onStatusFilterChange(event.target.value as StatusFilter)}
            className="border-0 bg-transparent p-0 pr-5 text-xs font-semibold text-on-surface outline-none focus:ring-0"
          >
            <option value="ALL">Tất cả giai đoạn ({counts ? counts.ALL : "—"})</option>
            <option value="NEW">Mới tiếp nhận ({counts ? counts.NEW : 0})</option>
            <option value="CONTACTED">Đã liên hệ ({counts ? counts.CONTACTED : 0})</option>
            <option value="QUALIFIED">Đủ điều kiện ({counts ? counts.QUALIFIED : 0})</option>
            <option value="CONVERTED">Đã nhập học ({counts ? counts.CONVERTED : 0})</option>
            <option value="LOST">Không theo đuổi ({counts ? counts.LOST : 0})</option>
          </select>
        </label>

        {/* Source Select */}
        <label className="inline-flex h-9 items-center gap-1.5 rounded-md border border-outline-variant/65 bg-surface px-2.5 text-xs font-medium text-on-surface-variant">
          <select
            aria-label="Lọc nguồn khách hàng"
            value={sourceFilter}
            onChange={event => onSourceFilterChange(event.target.value)}
            className="border-0 bg-transparent p-0 pr-5 text-xs font-semibold text-on-surface outline-none focus:ring-0"
          >
            <option value="ALL">Tất cả nguồn</option>
            {availableSources.map(source => (
              <option key={source} value={source}>
                {source}
              </option>
            ))}
          </select>
        </label>

        {/* Scheduled Only Filter */}
        <button
          type="button"
          onClick={() => onScheduledOnlyChange(!scheduledOnly)}
          aria-pressed={scheduledOnly}
          className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
            scheduledOnly
              ? "border-primary bg-primary/10 text-primary"
              : "border-outline-variant/65 bg-surface text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <CalendarCheck size={14} />
          <span>Có lịch hẹn</span>
        </button>

        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              onQueryChange("");
              onStatusFilterChange("ALL");
              onSourceFilterChange("ALL");
              onScheduledOnlyChange(false);
            }}
            className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-xs font-semibold text-on-surface-variant hover:bg-surface hover:text-on-surface"
          >
            <X size={13} /> Xóa lọc
          </button>
        )}
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Làm mới danh sách"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-outline-variant/65 bg-surface px-3 text-xs font-semibold text-on-surface transition-colors hover:border-primary/45 hover:text-primary"
        >
          <ArrowsClockwise size={14} className={loading ? "animate-spin" : ""} />
          <span>Làm mới</span>
        </button>
      </div>
    </section>
  );
}
