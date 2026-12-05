import { CaretDown, Info, Plus, UserCheck, WarningCircle, X, XCircle } from "@phosphor-icons/react";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import type { Course, Page } from "../../academic-types";
import { apiFetch } from "../../lib/api";
import { AdmissionsWorkspaceTabs } from "./leads/AdmissionsWorkspaceTabs";
import { ConsultationSchedule } from "./leads/ConsultationSchedule";
import { LeadDetailDrawer } from "./leads/LeadDetailDrawer";
import { LeadStageCards } from "./leads/LeadStageCards";
import { LeadsTable } from "./leads/LeadsTable";
import { LeadTableToolbar } from "./leads/LeadTableToolbar";
import type { LeadStatus, PipelineCounts, StatusFilter, WorkspaceSubTab } from "./leads/types";

export type ConsultingLead = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  currentBand: number | null;
  currentLevel?: string | null;
  interestedProgram?: string | null;
  targetBand: number | null;
  interestedCourseId: string | null;
  preferredContactAt: string | null;
  status: "NEW" | "CONTACTED" | "QUALIFIED" | "CONVERTED" | "LOST";
  source: string | null;
  notes?: string | null;
  convertedStudentId: string | null;
  createdAt: string;
  updatedAt?: string;
};

export default function AdmissionsLeads({
  courses = [],
  onConvert,
  onOpenStudent,
}: {
  courses?: Course[];
  onConvert: (lead: ConsultingLead) => void;
  onOpenStudent?: (studentId: string) => void;
}) {
  const [subTab, setSubTab] = useState<WorkspaceSubTab>("leads");
  const [leads, setLeads] = useState<ConsultingLead[]>([]);
  const [page, setPage] = useState<Page<ConsultingLead> | null>(null);
  const [counts, setCounts] = useState<PipelineCounts | null>(null);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [scheduledOnly, setScheduledOnly] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<ConsultingLead | null>(null);
  const [createInfoOpen, setCreateInfoOpen] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const deferredQuery = useDeferredValue(query);
  const courseMap = useMemo(() => new Map(courses.map(c => [c.id, c])), [courses]);

  const loadCounts = useCallback(async () => {
    try {
      const [allRes, newRes, contactedRes, qualifiedRes, convertedRes, lostRes] = await Promise.all([
        apiFetch<Page<ConsultingLead>>("/admin/leads?size=1"),
        apiFetch<Page<ConsultingLead>>("/admin/leads?size=1&status=NEW"),
        apiFetch<Page<ConsultingLead>>("/admin/leads?size=1&status=CONTACTED"),
        apiFetch<Page<ConsultingLead>>("/admin/leads?size=1&status=QUALIFIED"),
        apiFetch<Page<ConsultingLead>>("/admin/leads?size=1&status=CONVERTED"),
        apiFetch<Page<ConsultingLead>>("/admin/leads?size=1&status=LOST"),
      ]);
      setCounts({
        ALL: allRes.totalElements,
        NEW: newRes.totalElements,
        CONTACTED: contactedRes.totalElements,
        QUALIFIED: qualifiedRes.totalElements,
        CONVERTED: convertedRes.totalElements,
        LOST: lostRes.totalElements,
      });
    } catch {
      // Non-blocking stage totals refresh.
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      q: deferredQuery.trim(),
      page: subTab === "schedule" ? "0" : String(pageIndex),
      size: subTab === "schedule" ? "100" : "25",
      sort: "createdAt,desc",
    });
    if (subTab === "leads" && statusFilter !== "ALL") {
      params.set("status", statusFilter);
    }
    try {
      const result = await apiFetch<Page<ConsultingLead>>(`/admin/leads?${params.toString()}`);
      setLeads(result.content);
      setPage(result);
    } catch (value) {
      setError(value instanceof Error ? value.message : "Không tải được danh sách yêu cầu tư vấn");
    } finally {
      setLoading(false);
    }
  }, [deferredQuery, pageIndex, statusFilter, subTab]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    const refresh = () => { void load(); void loadCounts(); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [load, loadCounts]);

  async function updateStatus(id: string, next: LeadStatus) {
    setBusyId(id);
    setError("");
    try {
      const updated = await apiFetch<ConsultingLead>(`/admin/leads/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      setSelectedLead(current => (current?.id === id ? { ...current, ...updated } : current));
      await Promise.all([load(), loadCounts()]);
    } catch (value) {
      setError(value instanceof Error ? value.message : "Không thể cập nhật trạng thái khách tư vấn");
    } finally {
      setBusyId(null);
    }
  }

  async function bulkUpdateStatus(next: LeadStatus) {
    setActionsMenuOpen(false);
    const targets = visibleLeads.filter(item => selectedIds.includes(item.id));
    for (const lead of targets) {
      if (lead.status === "CONVERTED" || lead.status === "LOST") continue;
      if (lead.status === "NEW" || (lead.status === "CONTACTED" && (next === "QUALIFIED" || next === "LOST"))) {
        await updateStatus(lead.id, next);
      }
    }
    setSelectedIds([]);
  }

  function handleCopyPhone(id: string, phone: string) {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(phone).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(cur => (cur === id ? null : cur)), 1800);
    });
  }

  function handleSelectStatus(next: StatusFilter) {
    setStatusFilter(next);
    setPageIndex(0);
    setSelectedIds([]);
  }

  const availableSources = useMemo(() => {
    const set = new Set<string>();
    leads.forEach(item => {
      if (item.source?.trim()) set.add(item.source.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [leads]);

  const visibleLeads = useMemo(() => {
    return leads.filter(lead => {
      if (sourceFilter !== "ALL" && (lead.source?.trim() || "Khác") !== sourceFilter) return false;
      if (scheduledOnly && !lead.preferredContactAt) return false;
      return true;
    });
  }, [leads, sourceFilter, scheduledOnly]);

  const scheduledCount = useMemo(
    () => leads.filter(lead => Boolean(lead.preferredContactAt)).length,
    [leads]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const totalCount = counts?.ALL ?? page?.totalElements ?? visibleLeads.length;
  const hasFilters = Boolean(query.trim()) || statusFilter !== "ALL" || sourceFilter !== "ALL" || scheduledOnly;

  function toggleRow(id: string) {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  }

  function toggleAllVisible() {
    const ids = visibleLeads.map(item => item.id);
    if (!ids.length) return;
    const allChecked = ids.every(id => selectedSet.has(id));
    setSelectedIds(allChecked ? [] : ids);
  }

  return (
    <div style={{ marginInline: "calc(var(--admin-content-padding-x, 2rem) * -1)" }}>
      {/* A. Workspace Header */}
      <AdmissionsWorkspaceTabs
        activeTab={subTab}
        leadsCount={counts ? counts.ALL : null}
        scheduledCount={scheduledCount}
        onChangeTab={tab => {
          setSubTab(tab);
          setActionsMenuOpen(false);
        }}
      />

      {/* B. Workspace Content (Distinct flat background, aligned cleanly to --admin-content-padding-x) */}
      <div
        className="bg-surface-container-low/65 py-6"
        style={{ paddingInline: "var(--admin-content-padding-x, 2rem)" }}
      >
        {subTab === "leads" ? (
          <div className="space-y-5">
            {/* C. Section Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <h3 className="font-display text-base font-bold text-on-surface md:text-lg">
                  Yêu cầu tư vấn
                </h3>
                <span className="text-sm font-semibold tabular-nums text-on-surface-variant">
                  ({totalCount})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Outline Thao tác Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setActionsMenuOpen(open => !open)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-outline-variant/75 bg-surface px-3.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary/60 hover:text-primary"
                  >
                    <span>Thao tác{selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}</span>
                    <CaretDown size={13} weight="bold" />
                  </button>

                  {actionsMenuOpen && (
                    <div className="absolute right-0 z-30 mt-1.5 w-60 rounded-md border border-outline-variant/60 bg-surface p-1 shadow-lg">
                      {selectedIds.length === 0 ? (
                        <p className="px-3 py-2 text-xs text-on-surface-variant">
                          Chọn ít nhất một dòng trong bảng để thao tác hàng loạt.
                        </p>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void bulkUpdateStatus("CONTACTED")}
                            className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs font-semibold text-on-surface hover:bg-surface-container-low"
                          >
                            <UserCheck size={14} className="text-amber-600" />
                            Đánh dấu đã liên hệ
                          </button>
                          <button
                            type="button"
                            onClick={() => void bulkUpdateStatus("QUALIFIED")}
                            className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs font-semibold text-on-surface hover:bg-surface-container-low"
                          >
                            <UserCheck size={14} className="text-emerald-600" />
                            Xác nhận đủ điều kiện
                          </button>
                          <button
                            type="button"
                            onClick={() => void bulkUpdateStatus("LOST")}
                            className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs font-semibold text-error hover:bg-error-container/20"
                          >
                            <XCircle size={14} />
                            Ngừng theo đuổi
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Primary Burgundy + Tạo yêu cầu tư vấn */}
                <button
                  type="button"
                  onClick={() => setCreateInfoOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90"
                >
                  <Plus size={14} weight="bold" />
                  <span>Tạo yêu cầu tư vấn</span>
                </button>
              </div>
            </div>

            {/* D. Four Equal-Width Lead Stage Cards */}
            <LeadStageCards
              counts={counts}
              activeStatus={statusFilter}
              onSelectStatus={handleSelectStatus}
            />

            {/* E. Table Toolbar Directly Above Table */}
            <LeadTableToolbar
              query={query}
              onQueryChange={value => {
                setQuery(value);
                setPageIndex(0);
              }}
              statusFilter={statusFilter}
              onStatusFilterChange={handleSelectStatus}
              sourceFilter={sourceFilter}
              onSourceFilterChange={setSourceFilter}
              availableSources={availableSources}
              scheduledOnly={scheduledOnly}
              onScheduledOnlyChange={setScheduledOnly}
              counts={counts}
              loading={loading}
              onRefresh={() => {
                void load();
                void loadCounts();
              }}
            />

            {/* F. Leads Table */}
            <LeadsTable
              leads={visibleLeads}
              page={page}
              courseMap={courseMap}
              selectedIds={selectedIds}
              busyId={busyId}
              copiedId={copiedId}
              loading={loading}
              error={error}
              hasFilters={hasFilters}
              onToggleRow={toggleRow}
              onToggleAll={toggleAllVisible}
              onCopyPhone={handleCopyPhone}
              onOpenDetail={setSelectedLead}
              onStatus={updateStatus}
              onConvert={onConvert}
              onPageChange={setPageIndex}
              onClearFilters={() => {
                setQuery("");
                setSourceFilter("ALL");
                setScheduledOnly(false);
                handleSelectStatus("ALL");
              }}
              onRetry={() => void load()}
            />
          </div>
        ) : (
          <ConsultationSchedule
            leads={leads}
            courseMap={courseMap}
            loading={loading}
            error={error}
            busyId={busyId}
            onStatus={updateStatus}
            onConvert={onConvert}
            onOpenDetail={setSelectedLead}
            onRetry={() => void load()}
          />
        )}
      </div>

      {/* Lead Detail Drawer */}
      {selectedLead && (
        <LeadDetailDrawer
          lead={selectedLead}
          courses={courses}
          courseMap={courseMap}
          copiedId={copiedId}
          busy={busyId === selectedLead.id}
          onCopyPhone={handleCopyPhone}
          onClose={() => setSelectedLead(null)}
          onStatus={updateStatus}
          onConvert={lead => {
            setSelectedLead(null);
            onConvert(lead);
          }}
          onOpenStudent={onOpenStudent}
        />
      )}

      {/* Honest Backend Gap Notice Modal for Manual Lead Creation */}
      {createInfoOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setCreateInfoOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-lead-gap-title"
            className="w-full max-w-md rounded-md border border-outline-variant/60 bg-surface p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-primary">
                <Info size={18} weight="fill" />
                <h4 id="create-lead-gap-title" className="font-display text-base font-bold text-on-surface">
                  Chưa hỗ trợ tạo yêu cầu thủ công ở backend
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setCreateInfoOpen(false)}
                aria-label="Đóng"
                className="rounded p-1 text-on-surface-variant hover:bg-surface-container"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-3 text-xs leading-5 text-on-surface-variant">
              API quản trị hiện tại (<code className="font-mono text-on-surface">LeadAdminController</code>) chỉ cung
              cấp các endpoint: <code className="font-mono text-on-surface">GET /api/v1/admin/leads</code>,{" "}
              <code className="font-mono text-on-surface">PATCH /api/v1/admin/leads/&#123;id&#125;/status</code> và{" "}
              <code className="font-mono text-on-surface">PATCH /api/v1/admin/leads/&#123;id&#125;/convert</code>.
            </p>
            <p className="mt-2 flex items-start gap-1.5 rounded border border-outline-variant/50 bg-surface-container-low p-2.5 text-xs leading-5 text-on-surface-variant">
              <WarningCircle size={15} className="mt-0.5 shrink-0 text-amber-600" />
              <span>
                Chức năng nhập mới yêu cầu khách gọi điện hoặc đến trực tiếp quầy cần backend bổ sung endpoint{" "}
                <code className="font-mono text-on-surface">POST /api/v1/admin/leads</code> trước khi kích hoạt lưu thật.
              </span>
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setCreateInfoOpen(false)}
                className="h-9 rounded-md bg-primary px-4 text-xs font-semibold text-on-primary hover:opacity-90"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
