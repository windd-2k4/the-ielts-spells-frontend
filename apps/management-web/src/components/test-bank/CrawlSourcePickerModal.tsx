import {
  ArrowLeft,
  ArrowRight,
  ArrowSquareOut,
  Check,
  CheckCircle,
  Globe,
  ListChecks,
  MagnifyingGlass,
  SpinnerGap,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../lib/api";
import type { CrawlSource } from "./CrawlHubWorkspace";

export interface DiscoveredCrawlItem {
  sourceTestId: string;
  title: string;
  sourceUrl: string;
  alreadyCrawled: boolean;
}

export interface CrawlDiscoverResponse {
  sourceId: string;
  sourceName: string;
  page: number;
  hasMorePages: boolean;
  items: DiscoveredCrawlItem[];
}

export interface CrawlSelectedResponse {
  source: CrawlSource;
  requestedCount: number;
  crawledCount: number;
  skippedKnownCount: number;
  skippedIncompleteCount: number;
  warnings: string[];
}

interface CrawlSourcePickerModalProps {
  open: boolean;
  sources: CrawlSource[];
  initialSourceId: string | null;
  onClose: () => void;
  onCrawled: (result: CrawlSelectedResponse) => void;
}

export function CrawlSourcePickerModal({
  open,
  sources,
  initialSourceId,
  onClose,
  onCrawled,
}: CrawlSourcePickerModalProps) {
  const activeSources = useMemo(() => sources.filter((s) => s.isActive), [sources]);

  const [selectedSourceId, setSelectedSourceId] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [hasMorePages, setHasMorePages] = useState<boolean>(false);
  const [items, setItems] = useState<DiscoveredCrawlItem[]>([]);
  const [isDiscovering, setIsDiscovering] = useState<boolean>(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState<string>("");
  const [onlyUncrawled, setOnlyUncrawled] = useState<boolean>(false);
  const [selectedUrls, setSelectedUrls] = useState<Set<string>>(new Set());

  const [isCrawling, setIsCrawling] = useState<boolean>(false);
  const [crawlError, setCrawlError] = useState<string | null>(null);
  const [crawlWarnings, setCrawlWarnings] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    const preferred =
      (initialSourceId && activeSources.some((s) => s.id === initialSourceId) ? initialSourceId : null) ||
      activeSources[0]?.id ||
      "";
    setSelectedSourceId(preferred);
    setPage(1);
    setSearchTerm("");
    setSelectedUrls(new Set());
    setDiscoverError(null);
    setCrawlError(null);
    setCrawlWarnings([]);
  }, [open, initialSourceId, activeSources]);

  const discoverPage = async (sourceId: string, targetPage: number) => {
    if (!sourceId) return;
    setIsDiscovering(true);
    setDiscoverError(null);
    setCrawlError(null);
    setCrawlWarnings([]);
    try {
      const res = await apiFetch<CrawlDiscoverResponse>(
        `/admin/crawl-hub/sources/${sourceId}/discover?page=${targetPage}`
      );
      setItems(res.items || []);
      setPage(res.page || targetPage);
      setHasMorePages(Boolean(res.hasMorePages));
      setSelectedUrls(new Set());
    } catch (err: any) {
      setItems([]);
      setDiscoverError(err?.message || "Không thể quét danh sách bài từ nguồn này.");
    } finally {
      setIsDiscovering(false);
    }
  };

  useEffect(() => {
    if (open && selectedSourceId) {
      discoverPage(selectedSourceId, page);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedSourceId, page]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isCrawling) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isCrawling, onClose]);

  const filteredItems = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      if (onlyUncrawled && item.alreadyCrawled) return false;
      if (!keyword) return true;
      return (
        item.title.toLowerCase().includes(keyword) ||
        item.sourceUrl.toLowerCase().includes(keyword)
      );
    });
  }, [items, searchTerm, onlyUncrawled]);

  const selectableFilteredItems = useMemo(
    () => filteredItems.filter((item) => !item.alreadyCrawled),
    [filteredItems]
  );

  const uncrawledCount = useMemo(
    () => items.filter((item) => !item.alreadyCrawled).length,
    [items]
  );

  const handleToggleUrl = (url: string) => {
    setSelectedUrls((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  };

  const handleSelectAllUncrawled = () => {
    if (selectableFilteredItems.length === 0) return;
    const allSelected = selectableFilteredItems.every((item) => selectedUrls.has(item.sourceUrl));
    if (allSelected) {
      setSelectedUrls((prev) => {
        const next = new Set(prev);
        selectableFilteredItems.forEach((item) => next.delete(item.sourceUrl));
        return next;
      });
    } else {
      setSelectedUrls((prev) => {
        const next = new Set(prev);
        selectableFilteredItems.forEach((item) => next.add(item.sourceUrl));
        return next;
      });
    }
  };

  const handleCrawlSelected = async () => {
    if (!selectedSourceId || selectedUrls.size === 0) return;
    setIsCrawling(true);
    setCrawlError(null);
    setCrawlWarnings([]);
    try {
      const res = await apiFetch<CrawlSelectedResponse>(
        `/admin/crawl-hub/sources/${selectedSourceId}/crawl-selected`,
        {
          method: "POST",
          body: JSON.stringify({ urls: Array.from(selectedUrls) }),
        }
      );
      if (res.warnings && res.warnings.length > 0 && res.crawledCount === 0) {
        setCrawlWarnings(res.warnings);
      } else {
        onCrawled(res);
      }
    } catch (err: any) {
      setCrawlError(err?.message || "Crawl các bài đã chọn thất bại.");
    } finally {
      setIsCrawling(false);
    }
  };

  if (!open) return null;

  const selectedSource = activeSources.find((s) => s.id === selectedSourceId);
  const allFilteredSelected =
    selectableFilteredItems.length > 0 &&
    selectableFilteredItems.every((item) => selectedUrls.has(item.sourceUrl));

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crawl-picker-title"
    >
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
              Chọn nguồn → Lựa bài → Crawl
            </div>
            <h2 id="crawl-picker-title" className="text-base sm:text-lg font-bold text-slate-900">
              Lựa Bài Từ Nguồn Để Crawl
            </h2>
          </div>
          <button
            type="button"
            disabled={isCrawling}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 disabled:opacity-40"
            aria-label="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        {/* Step 1: Source & Page Controls */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-white flex flex-col md:flex-row md:items-end gap-3">
          <div className="flex-1">
            <label htmlFor="picker-source-select" className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              1. Chọn Nguồn Crawl
            </label>
            <select
              id="picker-source-select"
              value={selectedSourceId}
              disabled={isDiscovering || isCrawling || activeSources.length === 0}
              onChange={(e) => {
                setSelectedSourceId(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
            >
              {activeSources.length === 0 ? (
                <option value="">Chưa có nguồn nào đang bật</option>
              ) : (
                activeSources.map((src) => (
                  <option key={src.id} value={src.id}>
                    {src.name} ({src.targetSkill})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div>
              <span className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Trang nguồn</span>
              <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
                <button
                  type="button"
                  disabled={page <= 1 || isDiscovering || isCrawling}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  title="Trang trước"
                >
                  <ArrowLeft size={14} />
                </button>
                <span className="px-3 py-1.5 text-xs font-bold text-slate-800 border-x border-slate-200">
                  Trang {page}
                </span>
                <button
                  type="button"
                  disabled={!hasMorePages || isDiscovering || isCrawling}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-2.5 py-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  title="Trang sau"
                >
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={!selectedSourceId || isDiscovering || isCrawling}
              onClick={() => discoverPage(selectedSourceId, page)}
              className="mt-5 px-3.5 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              {isDiscovering ? <SpinnerGap size={14} className="spin" /> : <Globe size={14} />}
              Quét lại
            </button>
          </div>
        </div>

        {/* Step 2: Filter & Selection Bar */}
        <div className="px-5 py-2.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 max-w-xs">
              <MagnifyingGlass size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Lọc theo tên bài hoặc URL..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
            <label className="inline-flex items-center gap-1.5 text-slate-700 font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyUncrawled}
                onChange={(e) => setOnlyUncrawled(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Chỉ hiện bài chưa crawl
            </label>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500">
              Tìm thấy <strong>{items.length}</strong> bài ({uncrawledCount} chưa crawl)
            </span>
            <button
              type="button"
              disabled={selectableFilteredItems.length === 0 || isCrawling}
              onClick={handleSelectAllUncrawled}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1 disabled:opacity-40"
            >
              <ListChecks size={14} />
              {allFilteredSelected ? "Bỏ chọn" : `Chọn chưa crawl (${selectableFilteredItems.length})`}
            </button>
          </div>
        </div>

        {/* Error / Warning Banners */}
        {(discoverError || crawlError || crawlWarnings.length > 0) && (
          <div className="px-5 pt-3 space-y-2">
            {discoverError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <WarningCircle size={16} className="shrink-0 text-rose-600" />
                <span>{discoverError}</span>
              </div>
            )}
            {crawlError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <WarningCircle size={16} className="shrink-0 text-rose-600" />
                <span>{crawlError}</span>
              </div>
            )}
            {crawlWarnings.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                <div className="font-bold">Cảnh báo khi crawl:</div>
                {crawlWarnings.map((w, idx) => (
                  <div key={idx}>• {w}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Discovered Items List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2 bg-slate-50/40">
          {isDiscovering ? (
            <div className="py-14 text-center text-slate-500">
              <SpinnerGap size={32} className="spin text-indigo-600 mx-auto mb-2" />
              <div className="text-xs font-semibold">
                Đang quét danh sách bài từ {selectedSource?.name || "nguồn"}...
              </div>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center bg-white rounded-xl border border-slate-200 text-slate-500 text-xs">
              {items.length === 0
                ? "Không phát hiện bài viết nào ở trang này. Hãy thử chuyển trang hoặc kiểm tra cấu hình URL nguồn."
                : "Không có bài viết nào khớp với bộ lọc hiện tại."}
            </div>
          ) : (
            filteredItems.map((item) => {
              const checked = selectedUrls.has(item.sourceUrl);
              return (
                <label
                  key={item.sourceTestId}
                  className={`flex items-start gap-3 p-3 rounded-xl border transition ${
                    item.alreadyCrawled
                      ? "bg-slate-50 border-slate-200 opacity-70 cursor-not-allowed"
                      : checked
                      ? "bg-indigo-50/40 border-indigo-400 ring-1 ring-indigo-200 cursor-pointer"
                      : "bg-white border-slate-200 hover:border-indigo-300 cursor-pointer"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={item.alreadyCrawled || isCrawling}
                    checked={checked}
                    onChange={() => handleToggleUrl(item.sourceUrl)}
                    className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-40"
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 text-xs sm:text-sm leading-snug truncate">
                        {item.title}
                      </span>
                      {item.alreadyCrawled ? (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          <Check size={11} weight="bold" /> Đã crawl
                        </span>
                      ) : (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                          Chưa crawl
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="truncate">{item.sourceUrl}</span>
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="shrink-0 inline-flex items-center gap-0.5 text-indigo-600 hover:underline font-medium"
                      >
                        Mở link <ArrowSquareOut size={11} />
                      </a>
                    </div>
                  </div>
                </label>
              );
            })
          )}
        </div>

        {/* Step 3: Footer CTA */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            Đã chọn <strong className="text-indigo-700">{selectedUrls.size}</strong> bài để crawl vào kho Staging
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isCrawling}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-semibold text-xs hover:bg-slate-50 disabled:opacity-40"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={selectedUrls.size === 0 || isCrawling || isDiscovering}
              onClick={handleCrawlSelected}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs disabled:opacity-40"
            >
              {isCrawling ? <SpinnerGap size={14} className="spin" /> : <CheckCircle size={14} />}
              {isCrawling ? "Đang crawl..." : `Crawl ${selectedUrls.size} bài đã chọn`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
