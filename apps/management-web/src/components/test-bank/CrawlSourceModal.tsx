import {
  ArrowSquareOut,
  CaretDown,
  CaretUp,
  CheckCircle,
  Globe,
  SlidersHorizontal,
  SpinnerGap,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { apiFetch } from "../../lib/api";
import type { CrawlSource } from "./CrawlHubWorkspace";
import type { CrawlDiscoverResponse } from "./CrawlSourcePickerModal";

interface CrawlSourceModalProps {
  open: boolean;
  initialSource: Partial<CrawlSource> | null;
  onClose: () => void;
  onSaved: (saved: CrawlSource, isEdit: boolean) => void;
}

interface SourcePreset {
  id: string;
  label: string;
  name: string;
  sourceUrl: string;
  crawlerType: string;
  targetSkill: "READING" | "LISTENING";
  config: Record<string, unknown>;
}

const SOURCE_PRESETS: SourcePreset[] = [
  {
    id: "mini-ielts-reading",
    label: "Mini IELTS — Reading",
    name: "Mini IELTS Reading",
    sourceUrl: "https://mini-ielts.com/reading",
    crawlerType: "playwright",
    targetSkill: "READING",
    config: {
      pageParameter: "page",
      maxListingPages: 5,
      minQuestionCount: 10,
      minTextLength: 1500,
    },
  },
  {
    id: "mini-ielts-listening",
    label: "Mini IELTS — Listening",
    name: "Mini IELTS Listening",
    sourceUrl: "https://mini-ielts.com/listening",
    crawlerType: "playwright",
    targetSkill: "LISTENING",
    config: {
      pageParameter: "page",
      maxListingPages: 5,
      minQuestionCount: 10,
      minTextLength: 1000,
    },
  },
  {
    id: "custom",
    label: "Trang web tùy chỉnh",
    name: "",
    sourceUrl: "",
    crawlerType: "api",
    targetSkill: "READING",
    config: {
      detailLinkSelector: "a[href]",
      contentSelector: "article, main, .entry-content, .post-content, .test-container",
      titleSelector: "h1, article h2, main h2",
      pageParameter: "page",
      minQuestionCount: 10,
      minTextLength: 1500,
    },
  },
];

function asString(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function asNumberInput(value: unknown, fallback: number): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : String(fallback);
}

export function CrawlSourceModal({ open, initialSource, onClose, onSaved }: CrawlSourceModalProps) {
  const isEdit = Boolean(initialSource?.id);

  const [name, setName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [crawlerType, setCrawlerType] = useState("api");
  const [targetSkill, setTargetSkill] = useState<"READING" | "LISTENING">("READING");
  const [scheduleCron, setScheduleCron] = useState("0 0 * * *");
  const [isActive, setIsActive] = useState(true);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [baseConfig, setBaseConfig] = useState<Record<string, unknown>>({});
  const [detailLinkSelector, setDetailLinkSelector] = useState("");
  const [detailUrlRegex, setDetailUrlRegex] = useState("");
  const [contentSelector, setContentSelector] = useState("");
  const [questionSelector, setQuestionSelector] = useState("");
  const [titleSelector, setTitleSelector] = useState("");
  const [pageParameter, setPageParameter] = useState("");
  const [minQuestionCount, setMinQuestionCount] = useState("10");
  const [minTextLength, setMinTextLength] = useState("1500");
  const [maxItemsPerRun, setMaxItemsPerRun] = useState("10");

  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<CrawlDiscoverResponse | null>(null);

  useEffect(() => {
    if (!open) return;
    const cfg = (initialSource?.config ?? {}) as Record<string, unknown>;
    setName(initialSource?.name || "");
    setSourceUrl(initialSource?.sourceUrl || "");
    setCrawlerType(initialSource?.crawlerType || "api");
    setTargetSkill(
      initialSource?.targetSkill === "LISTENING" ? "LISTENING" : "READING"
    );
    setScheduleCron(initialSource?.scheduleCron || "0 0 * * *");
    setIsActive(initialSource?.isActive ?? true);

    setBaseConfig(cfg);
    setDetailLinkSelector(asString(cfg.detailLinkSelector));
    setDetailUrlRegex(asString(cfg.detailUrlRegex));
    setContentSelector(asString(cfg.contentSelector));
    setQuestionSelector(asString(cfg.questionSelector));
    setTitleSelector(asString(cfg.titleSelector));
    setPageParameter(asString(cfg.pageParameter));
    setMinQuestionCount(asNumberInput(cfg.minQuestionCount, 10));
    setMinTextLength(asNumberInput(cfg.minTextLength, 1500));
    setMaxItemsPerRun(asNumberInput(cfg.maxItemsPerRun, 10));

    setShowAdvanced(
      Boolean(
        cfg.detailLinkSelector ||
          cfg.detailUrlRegex ||
          cfg.contentSelector ||
          cfg.questionSelector ||
          cfg.titleSelector
      )
    );
    setErrorMessage(null);
    setPreviewResult(null);
  }, [open, initialSource]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSaving && !isTesting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isSaving, isTesting, onClose]);

  const applyPreset = (preset: SourcePreset) => {
    setName(preset.name);
    setSourceUrl(preset.sourceUrl);
    setCrawlerType(preset.crawlerType);
    setTargetSkill(preset.targetSkill);
    setBaseConfig(preset.config);
    setDetailLinkSelector(asString(preset.config.detailLinkSelector));
    setDetailUrlRegex(asString(preset.config.detailUrlRegex));
    setContentSelector(asString(preset.config.contentSelector));
    setQuestionSelector(asString(preset.config.questionSelector));
    setTitleSelector(asString(preset.config.titleSelector));
    setPageParameter(asString(preset.config.pageParameter));
    setMinQuestionCount(asNumberInput(preset.config.minQuestionCount, 10));
    setMinTextLength(asNumberInput(preset.config.minTextLength, 1500));
    setMaxItemsPerRun(asNumberInput(preset.config.maxItemsPerRun, 10));
    setShowAdvanced(preset.id === "custom");
    setErrorMessage(null);
    setPreviewResult(null);
  };

  const buildPayload = () => {
    const mergedConfig: Record<string, unknown> = { ...baseConfig };

    const assignOptionalString = (key: string, val: string) => {
      const trimmed = val.trim();
      if (trimmed) mergedConfig[key] = trimmed;
      else delete mergedConfig[key];
    };

    const assignPositiveInt = (key: string, val: string) => {
      const parsed = Number.parseInt(val, 10);
      if (Number.isFinite(parsed) && parsed > 0) mergedConfig[key] = parsed;
      else delete mergedConfig[key];
    };

    assignOptionalString("detailLinkSelector", detailLinkSelector);
    assignOptionalString("detailUrlRegex", detailUrlRegex);
    assignOptionalString("contentSelector", contentSelector);
    assignOptionalString("questionSelector", questionSelector);
    assignOptionalString("titleSelector", titleSelector);
    assignOptionalString("pageParameter", pageParameter);
    assignPositiveInt("minQuestionCount", minQuestionCount);
    assignPositiveInt("minTextLength", minTextLength);
    assignPositiveInt("maxItemsPerRun", maxItemsPerRun);

    return {
      name: name.trim(),
      sourceUrl: sourceUrl.trim(),
      crawlerType,
      targetSkill,
      config: mergedConfig,
      scheduleCron: scheduleCron.trim() || null,
      isActive,
    };
  };

  const validateBasicClient = (): string | null => {
    if (!name.trim()) return "Vui lòng nhập tên nguồn crawl.";
    const trimmedUrl = sourceUrl.trim();
    if (!trimmedUrl) return "Vui lòng nhập URL trang nguồn.";
    try {
      const parsed = new URL(trimmedUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return "URL nguồn crawl phải bắt đầu bằng http:// hoặc https://.";
      }
    } catch {
      return "URL nguồn crawl không đúng định dạng (VD: https://mini-ielts.com/reading).";
    }
    return null;
  };

  const handleTestDiscover = async () => {
    const clientError = validateBasicClient();
    if (clientError) {
      setErrorMessage(clientError);
      return;
    }
    setIsTesting(true);
    setErrorMessage(null);
    setPreviewResult(null);
    try {
      const res = await apiFetch<CrawlDiscoverResponse>(
        "/admin/crawl-hub/sources/preview-discover?page=1",
        {
          method: "POST",
          body: JSON.stringify(buildPayload()),
        }
      );
      setPreviewResult(res);
    } catch (err: any) {
      setErrorMessage(err?.message || "Không thể quét thử nguồn này.");
    } finally {
      setIsTesting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clientError = validateBasicClient();
    if (clientError) {
      setErrorMessage(clientError);
      return;
    }
    setIsSaving(true);
    setErrorMessage(null);
    try {
      const url = isEdit ? `/admin/crawl-hub/sources/${initialSource?.id}` : "/admin/crawl-hub/sources";
      const method = isEdit ? "PUT" : "POST";
      const saved = await apiFetch<CrawlSource>(url, {
        method,
        body: JSON.stringify(buildPayload()),
      });
      onSaved(saved, isEdit);
    } catch (err: any) {
      setErrorMessage(err?.message || "Không thể lưu cấu hình nguồn crawl.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crawl-source-modal-title"
    >
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h2 id="crawl-source-modal-title" className="font-bold text-slate-900 text-base">
              {isEdit ? "Chỉnh Sửa Nguồn Crawl" : "Thêm Nguồn Crawl Mới"}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Chuẩn hóa cấu hình nguồn và kiểm tra quét bài trước khi lưu vào hệ thống.
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving || isTesting}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 disabled:opacity-40"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {/* Quick Presets when creating */}
          {!isEdit && (
            <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-3">
              <div className="text-[11px] font-bold text-indigo-800 uppercase mb-2">
                Mẫu cấu hình nhanh
              </div>
              <div className="flex flex-wrap gap-2">
                {SOURCE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 font-semibold transition"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <WarningCircle size={16} className="shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Tên Nguồn *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Mini IELTS Reading Practice"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">URL Trang Nguồn *</label>
              <input
                type="url"
                required
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://mini-ielts.com/reading"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Kỹ Năng Mục Tiêu</label>
              <select
                value={targetSkill}
                onChange={(e) => setTargetSkill(e.target.value as "READING" | "LISTENING")}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
              >
                <option value="READING">Reading</option>
                <option value="LISTENING">Listening</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Loại Engine</label>
              <select
                value={crawlerType}
                onChange={(e) => setCrawlerType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
              >
                <option value="api">Jsoup / Direct HTTP (HTML tĩnh)</option>
                <option value="playwright">Playwright (Web render JS / Next.js)</option>
                <option value="scrapy">Python Crawler</option>
                <option value="rss">RSS Feed</option>
                <option value="github">GitHub Repo</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Lịch chạy định kỳ (Cron)</label>
              <input
                type="text"
                value={scheduleCron}
                onChange={(e) => setScheduleCron(e.target.value)}
                placeholder="0 0 * * *"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Kích hoạt nguồn này
              </label>
            </div>
          </div>

          {/* Collapsible Advanced Config */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full px-4 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between font-bold text-slate-700 transition"
            >
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal size={15} className="text-indigo-600" />
                Cấu hình nâng cao (CSS Selector, Regex & Ngưỡng lọc)
              </span>
              {showAdvanced ? <CaretUp size={15} /> : <CaretDown size={15} />}
            </button>

            {showAdvanced && (
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white border-t border-slate-200">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Selector link bài viết</label>
                  <input
                    type="text"
                    value={detailLinkSelector}
                    onChange={(e) => setDetailLinkSelector(e.target.value)}
                    placeholder="a[href]"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Regex lọc URL chi tiết</label>
                  <input
                    type="text"
                    value={detailUrlRegex}
                    onChange={(e) => setDetailUrlRegex(e.target.value)}
                    placeholder="^/\d+/reading/[^/?#]+$"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Selector vùng nội dung</label>
                  <input
                    type="text"
                    value={contentSelector}
                    onChange={(e) => setContentSelector(e.target.value)}
                    placeholder=".readingPassage, .exam-content"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Selector vùng câu hỏi</label>
                  <input
                    type="text"
                    value={questionSelector}
                    onChange={(e) => setQuestionSelector(e.target.value)}
                    placeholder=".exam-content"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Selector tiêu đề</label>
                  <input
                    type="text"
                    value={titleSelector}
                    onChange={(e) => setTitleSelector(e.target.value)}
                    placeholder="h1, article h2, .readingPassage h2"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tham số phân trang</label>
                  <input
                    type="text"
                    value={pageParameter}
                    onChange={(e) => setPageParameter(e.target.value)}
                    placeholder="page"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500 font-mono text-[11px]"
                  />
                </div>
                <div className="sm:col-span-2 grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Số câu tối thiểu</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={minQuestionCount}
                      onChange={(e) => setMinQuestionCount(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Ký tự tối thiểu</label>
                    <input
                      type="number"
                      min={100}
                      max={100000}
                      value={minTextLength}
                      onChange={(e) => setMinTextLength(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tối đa/lần nhanh</label>
                    <input
                      type="number"
                      min={1}
                      max={25}
                      value={maxItemsPerRun}
                      onChange={(e) => setMaxItemsPerRun(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Preview Result */}
          {previewResult && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-emerald-800 font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle size={16} className="text-emerald-600" />
                  Quét thử thành công: tìm thấy {previewResult.items.length} bài ở trang 1
                </span>
              </div>
              {previewResult.items.length === 0 ? (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                  Không phát hiện bài viết nào khớp selector/regex. Bạn có thể mở "Cấu hình nâng cao" để chỉnh lại selector hoặc regex URL.
                </div>
              ) : (
                <ul className="space-y-1 max-h-36 overflow-y-auto">
                  {previewResult.items.slice(0, 5).map((item) => (
                    <li key={item.sourceTestId} className="flex items-center justify-between gap-2 text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-emerald-100">
                      <span className="font-semibold text-slate-800 truncate">{item.title}</span>
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 inline-flex items-center gap-0.5 text-indigo-600 hover:underline"
                      >
                        Mở <ArrowSquareOut size={11} />
                      </a>
                    </li>
                  ))}
                  {previewResult.items.length > 5 && (
                    <li className="text-[11px] text-emerald-700 font-medium pl-1">
                      ...và {previewResult.items.length - 5} bài khác
                    </li>
                  )}
                </ul>
              )}
            </div>
          )}

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={isTesting || isSaving}
              onClick={handleTestDiscover}
              className="px-3.5 py-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              {isTesting ? <SpinnerGap size={14} className="spin" /> : <Globe size={14} />}
              {isTesting ? "Đang quét thử..." : "Kiểm tra nguồn"}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSaving || isTesting}
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-40"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSaving || isTesting}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                {isSaving && <SpinnerGap size={14} className="spin" />}
                {isSaving ? "Đang lưu..." : isEdit ? "Lưu Thay Đổi" : "Tạo Nguồn Crawl"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
