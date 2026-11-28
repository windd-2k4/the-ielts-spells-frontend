import {
  ArrowLeft, ArrowUUpLeft, ArrowUUpRight, ArrowsOut, CaretDown, CheckCircle, Copy, Desktop,
  DeviceMobile, DeviceTablet, DotsSixVertical, DotsThree, Eye, EyeSlash, FloppyDisk, Layout,
  ListBullets, Plus, SlidersHorizontal, SpinnerGap, Trash, WarningCircle, CursorClick,
  Image, Rows, Gear, Play, MagnifyingGlass, X, ClockCounterClockwise, ArrowCounterClockwise,
} from "@phosphor-icons/react";
import type { CmsPageRevision } from "@ielts/contracts";
import { defaultLandingLayout, LANDING_SCHEMA_VERSION, type LandingRichTextDocument } from "@ielts/contracts/landing-cms";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  createSection, landingSectionRegistry, sectionsFromContent, type LandingItem, type LandingSection,
  type LandingSectionKey, type PageDraft, changeLandingComponent, createLandingItem, duplicateLandingItem, insertLandingComponent, landingNodeAtPath,
  moveLandingComponent, moveLandingItem, moveLandingSection, updateLandingLayoutAtPath, updateLandingNodeAtPath,
  sectionSupportsFlexibleContent, updateLandingRichTextAtPath, updateLandingTextAtPath,
} from "./landingEditorModel";
import { SectionSpecificEditor } from "./SectionSpecificEditor";
import type { MediaAsset } from "../../library-types";
import { apiFetch, apiMediaUrl, apiUploadWithProgress, type ApiUploadTask } from "../../lib/api";

type Device = "desktop" | "tablet" | "mobile";
type PanelMode = "structure" | "properties";
type EditorMode = "split" | "visual" | "preview";
type BuilderTool = "layers" | "sections" | "components" | "media" | "layout" | "page" | "properties" | null;
type ComponentKind = "nav-link" | "highlight" | "metric" | "feature" | "benefit" | "course-reference" | "stage" | "teacher-reference" | "achievement" | "guarantee" | "footer-link";
type FlexibleComponentKind = "container-vertical" | "container-horizontal" | "container-grid" | "container-two-column" | "container-image-text" | "text-block" | "image-block" | "button-block" | "card-block";
type AnyComponentKind = ComponentKind | FlexibleComponentKind;
type UploadState = { file: File; contentPath: string; targetKind: string; progress: number; error: string };
type RevisionPage = { content: CmsPageRevision[] };

const revisionSourceLabel: Record<CmsPageRevision["source"], string> = {
  CREATED: "Khởi tạo",
  SAVED: "Đã lưu",
  PUBLISHED: "Đã xuất bản",
  RESTORED: "Đã khôi phục",
  MIGRATED: "Bản gốc",
};

function revisionDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Không rõ thời gian";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(date);
}

function RevisionHistoryDialog({
  revisions, loading, error, dirty, restoring, candidate, onClose, onReload, onPreview, onChooseRestore, onCancelRestore, onConfirmRestore,
}: {
  revisions: CmsPageRevision[];
  loading: boolean;
  error: string;
  dirty: boolean;
  restoring: boolean;
  candidate: CmsPageRevision | null;
  onClose: () => void;
  onReload: () => void;
  onPreview: (revision: CmsPageRevision) => void;
  onChooseRestore: (revision: CmsPageRevision) => void;
  onCancelRestore: () => void;
  onConfirmRestore: () => void;
}) {
  return <div className="visual-revision-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="visual-revision-dialog" role="dialog" aria-modal="true" aria-labelledby="revision-history-title">
      {candidate ? <div className="visual-revision-confirm">
        <span className="visual-revision-confirm-icon"><ArrowCounterClockwise size={25} weight="duotone" /></span>
        <div>
          <p>KHÔI PHỤC AN TOÀN</p>
          <h2 id="revision-history-title">Quay lại phiên bản #{candidate.revisionNo}?</h2>
          <p>Phiên bản này sẽ trở thành bản nháp mới. Nội dung đang xuất bản vẫn được giữ nguyên cho đến khi bạn chủ động xuất bản lại.</p>
          {dirty && <div className="visual-revision-warning"><WarningCircle size={18} /> Các thay đổi chưa lưu trên màn hình sẽ bị thay thế.</div>}
        </div>
        <div className="visual-revision-confirm-actions">
          <button type="button" className="visual-button visual-button-secondary" onClick={onCancelRestore} disabled={restoring}>Hủy</button>
          <button type="button" className="visual-button visual-button-primary" onClick={onConfirmRestore} disabled={restoring}>{restoring ? <SpinnerGap className="spin" size={17} /> : <ArrowCounterClockwise size={17} />} Khôi phục bản này</button>
        </div>
      </div> : <>
        <header className="visual-revision-head">
          <div><span>LỊCH SỬ PHIÊN BẢN</span><h2 id="revision-history-title">Quay lại bản đã lưu</h2><p>Mỗi mốc là một bản sao bất biến của landing page.</p></div>
          <button type="button" onClick={onClose} aria-label="Đóng lịch sử phiên bản"><X size={19} /></button>
        </header>
        {dirty && <div className="visual-revision-warning"><WarningCircle size={18} /> Bạn đang có thay đổi chưa lưu. Hãy lưu nếu muốn giữ lại trước khi khôi phục.</div>}
        <div className="visual-revision-list">
          {loading && <div className="visual-revision-empty"><SpinnerGap className="spin" size={22} /> Đang tải lịch sử...</div>}
          {!loading && error && <div className="visual-revision-empty is-error"><WarningCircle size={22} /><span>{error}</span><button type="button" onClick={onReload}>Thử lại</button></div>}
          {!loading && !error && revisions.length === 0 && <div className="visual-revision-empty"><ClockCounterClockwise size={23} /> Chưa có phiên bản đã lưu.</div>}
          {!loading && !error && revisions.map((revision, index) => <article key={revision.id} className="visual-revision-item">
            <div className="visual-revision-marker"><span /><i /></div>
            <div className="visual-revision-copy">
              <div><strong>Phiên bản #{revision.revisionNo}</strong><span className={`visual-revision-source is-${revision.source.toLowerCase()}`}>{revisionSourceLabel[revision.source]}</span>{index === 0 && <span className="visual-revision-current">Mới nhất</span>}</div>
              <p>{revision.title} · {sectionsFromContent(revision.content).length} section</p>
              <time dateTime={revision.createdAt}>{revisionDate(revision.createdAt)}</time>
            </div>
            <div className="visual-revision-actions"><button type="button" onClick={() => onPreview(revision)}><Eye size={16} /> Xem trước</button><button type="button" onClick={() => onChooseRestore(revision)}><ArrowCounterClockwise size={16} /> Khôi phục</button></div>
          </article>)}
        </div>
      </>}
    </section>
  </div>;
}

const componentLibrary: Record<LandingSectionKey, { kind: ComponentKind; label: string; description: string; icon: "text" | "card" | "image" }[]> = {
  header: [{ kind: "nav-link", label: "Liên kết điều hướng", description: "Nhãn và anchor trong menu chính", icon: "text" }],
  hero: [{ kind: "highlight", label: "Điểm nổi bật", description: "Một lợi ích ngắn bên dưới Hero", icon: "text" }],
  statistics: [{ kind: "metric", label: "Chỉ số thống kê", description: "Giá trị, hậu tố, nhãn và mô tả", icon: "card" }],
  about: [{ kind: "feature", label: "Phương pháp học", description: "Tiêu đề và mô tả phương pháp", icon: "card" }],
  benefits: [{ kind: "benefit", label: "Thẻ quyền lợi", description: "Quyền lợi có nội dung và hình ảnh", icon: "image" }],
  courses: [{ kind: "course-reference", label: "Khóa học tham chiếu", description: "Chọn dữ liệu thật từ module Khóa học", icon: "card" }],
  roadmap: [{ kind: "stage", label: "Giai đoạn lộ trình", description: "Band range và nội dung một giai đoạn", icon: "card" }],
  teachers: [{ kind: "teacher-reference", label: "Giảng viên tham chiếu", description: "Chọn hồ sơ thật từ module Nhân sự", icon: "image" }],
  feedback: [{ kind: "achievement", label: "Thành tích học viên", description: "Ảnh kết quả, band và điểm kỹ năng", icon: "image" }],
  consultation: [{ kind: "guarantee", label: "Quyền lợi tư vấn", description: "Nội dung cam kết, không sửa logic form", icon: "text" }],
  footer: [{ kind: "footer-link", label: "Liên kết chân trang", description: "Nhãn, giá trị và đường dẫn", icon: "text" }],
};

const flexibleComponentLibrary: { kind: FlexibleComponentKind; label: string; description: string; icon: "text" | "card" | "image" }[] = [
  { kind: "container-vertical", label: "Vertical Stack", description: "Xếp component theo chiều dọc", icon: "card" },
  { kind: "container-horizontal", label: "Horizontal Row", description: "Hàng ngang tự xuống dòng trên màn hình nhỏ", icon: "card" },
  { kind: "container-grid", label: "Responsive Grid", description: "Lưới 12 cột responsive", icon: "card" },
  { kind: "container-two-column", label: "Two-column Layout", description: "Hai cột cân bằng, tự xếp dọc trên mobile", icon: "card" },
  { kind: "container-image-text", label: "Image and Text Group", description: "Một ảnh và một khối nội dung", icon: "image" },
  { kind: "text-block", label: "Khối văn bản", description: "Tiêu đề và đoạn mô tả có rich text", icon: "text" },
  { kind: "image-block", label: "Hình ảnh", description: "Ảnh từ Media Library với focal point", icon: "image" },
  { kind: "button-block", label: "Nút hành động", description: "Nhãn và liên kết", icon: "text" },
  { kind: "card-block", label: "Thẻ nội dung", description: "Ảnh, tiêu đề và mô tả", icon: "card" },
];

const publicSiteUrl = (import.meta.env.VITE_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const publicSiteOrigin = new URL(publicSiteUrl).origin;
const previewMediaCache = new Map<string, string>();

async function previewMedia(path: string): Promise<string> {
  if (path === "/logo.png") return "/logo.jpg";
  if (!/\/admin\/library\/files\/[0-9a-f-]+\/content(?:[?#].*)?$/i.test(path)) return path;
  const cached = previewMediaCache.get(path);
  if (cached) return cached;
  try {
    const url = await apiMediaUrl(path);
    if (url) previewMediaCache.set(path, url);
    return url || path;
  } catch { return path; }
}

async function sectionsForPreview(sections: LandingSection[]): Promise<LandingSection[]> {
  const copy = structuredClone(sections);
  const visit = async (items: LandingItem[]) => {
    for (const item of items) {
      item.mediaPath = await previewMedia(item.mediaPath);
      item.detailMediaPath = await previewMedia(item.detailMediaPath);
      await visit(item.items);
    }
  };
  for (const section of copy) {
    section.mediaPath = await previewMedia(section.mediaPath);
    await visit(section.items);
  }
  return copy;
}

const deviceWidths: Record<Device, string> = { desktop: "100%", tablet: "820px", mobile: "390px" };

export function LandingPageVisualEditor({
  draft, dirty, saving, error, notice, onChange, onSave, onPublish, onRestoreRevision, onDismissError, onDismissNotice, onBack,
}: {
  draft: PageDraft;
  dirty: boolean;
  saving: "save" | "publish" | "restore" | null;
  error: string;
  notice: string;
  onChange: (draft: PageDraft) => void;
  onSave: () => void;
  onPublish: () => void;
  onRestoreRevision: (revisionId: string) => Promise<boolean>;
  onDismissError: () => void;
  onDismissNotice: () => void;
  onBack: () => void;
}) {
  const [selectedId, setSelectedId] = useState(draft.sections[0]?.id ?? null);
  const [selectedPath, setSelectedPath] = useState(draft.sections[0]?.id ?? "");
  const [editorMode, setEditorMode] = useState<EditorMode>("split");
  const [builderTool, setBuilderTool] = useState<BuilderTool>("layers");
  const [zoom, setZoom] = useState(1);
  const [layersQuery, setLayersQuery] = useState("");
  const [insertIndex, setInsertIndex] = useState<number | null>(null);
  const [panelMode, setPanelMode] = useState<PanelMode>("structure");
  const [device, setDevice] = useState<Device>("desktop");
  const [leftWidth, setLeftWidth] = useState(34);
  const [showLibrary, setShowLibrary] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [revisionLoading, setRevisionLoading] = useState(false);
  const [revisionError, setRevisionError] = useState("");
  const [revisions, setRevisions] = useState<CmsPageRevision[]>([]);
  const [previewRevision, setPreviewRevision] = useState<CmsPageRevision | null>(null);
  const [restoreCandidate, setRestoreCandidate] = useState<CmsPageRevision | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [uploadState, setUploadState] = useState<UploadState | null>(null);
  const undoStack = useRef<PageDraft[]>([]);
  const redoStack = useRef<PageDraft[]>([]);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const uploadTaskRef = useRef<ApiUploadTask<MediaAsset> | null>(null);

  const selected = draft.sections.find((section) => section.id === selectedId) ?? null;
  const canUndo = undoStack.current.length > 0;
  const canRedo = redoStack.current.length > 0;

  const loadRevisionHistory = useCallback(async () => {
    if (!draft.id) return;
    setRevisionLoading(true);
    setRevisionError("");
    try {
      const page = await apiFetch<RevisionPage>(`/social-media/cms/pages/${draft.id}/revisions?size=50`);
      setRevisions(page.content);
    } catch (value) {
      setRevisionError(value instanceof Error ? value.message : "Không tải được lịch sử phiên bản.");
    } finally {
      setRevisionLoading(false);
    }
  }, [draft.id]);

  const sendPreview = useCallback(() => {
    const previewSections = previewRevision ? sectionsFromContent(previewRevision.content) : draft.sections;
    void sectionsForPreview(previewSections).then(sections => iframeRef.current?.contentWindow?.postMessage({ type: "cms-preview-content", content: { schemaVersion: LANDING_SCHEMA_VERSION, sections } }, publicSiteOrigin));
    if (!previewRevision && selectedId) iframeRef.current?.contentWindow?.postMessage({ type: "cms-select-component", sectionId: selectedId, contentPath: selectedPath || selectedId }, publicSiteOrigin);
    iframeRef.current?.contentWindow?.postMessage({ type: "cms-preview-mode", mode: previewRevision || editorMode === "preview" ? "clean" : editorMode === "visual" ? "visual" : "edit" }, publicSiteOrigin);
  }, [draft.sections, selectedId, selectedPath, editorMode, previewRevision]);

  useEffect(() => {
    sendPreview();
  }, [sendPreview]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== publicSiteOrigin || event.source !== iframeRef.current?.contentWindow || !event.data || typeof event.data !== "object") return;
      if (event.data.type === "cms-preview-ready") sendPreview();
      if (previewRevision) return;
      if (event.data.type === "cms-section-selected" && typeof event.data.sectionId === "string") {
        setSelectedId(event.data.sectionId);
        setSelectedPath(typeof event.data.contentPath === "string" ? event.data.contentPath : event.data.sectionId);
        setPanelMode("properties");
        if (editorMode === "visual") setBuilderTool("properties");
      }
      if (event.data.type === "cms-inline-commit" && typeof event.data.contentPath === "string" && typeof event.data.value === "string") {
        const next = updateLandingTextAtPath(draft, event.data.contentPath, event.data.value);
        if (next !== draft) commit(next);
      }
      if (event.data.type === "cms-rich-text-commit" && typeof event.data.contentPath === "string" && event.data.document?.type === "doc" && Array.isArray(event.data.document.blocks)) {
        const next = updateLandingRichTextAtPath(draft, event.data.contentPath, event.data.document as LandingRichTextDocument);
        if (next !== draft) commit(next);
      }
      if (event.data.type === "cms-resize-commit" && typeof event.data.contentPath === "string" && event.data.patch && typeof event.data.patch === "object") {
        const next = updateLandingLayoutAtPath(draft, event.data.contentPath, event.data.patch);
        if (next !== draft) commit(next);
      }
      if (event.data.type === "cms-resize-reset" && typeof event.data.contentPath === "string") {
        const next = updateLandingLayoutAtPath(draft, event.data.contentPath, defaultLandingLayout());
        if (next !== draft) commit(next);
      }
      if (event.data.type === "cms-file-drop" && typeof event.data.contentPath === "string" && typeof event.data.targetKind === "string" && event.data.file instanceof File) {
        startDirectUpload(event.data.file, event.data.contentPath, event.data.targetKind);
      }
      if (event.data.type === "cms-move-component" && typeof event.data.sourcePath === "string" && typeof event.data.targetParentPath === "string") {
        const result = moveLandingComponent(draft, event.data.sourcePath, event.data.targetParentPath);
        if (result.accepted) { commit(result.draft); if (result.selectedPath) setSelectedPath(result.selectedPath); }
        else setUploadState({ file: new File([], ""), contentPath: event.data.targetParentPath, targetKind: "component", progress: 0, error: result.reason });
      }
      if (event.data.type === "cms-move-section" && typeof event.data.sourceId === "string" && typeof event.data.targetId === "string") {
        const next = moveLandingSection(draft, event.data.sourceId, event.data.targetId);
        if (next !== draft) commit(next);
      }
      if (event.data.type === "cms-add-section" && Number.isInteger(event.data.index)) {
        setShowLibrary(true);
        setBuilderTool("sections");
        setInsertIndex(Math.max(0, Math.min(draft.sections.length, event.data.index)));
      }
      if (event.data.type === "cms-node-action" && typeof event.data.action === "string" && typeof event.data.contentPath === "string") {
        applyNodeAction(event.data.action, event.data.contentPath);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [sendPreview, draft, editorMode, previewRevision]);

  useEffect(() => {
    undoStack.current = [];
    redoStack.current = [];
    setHistoryVersion((value) => value + 1);
  }, [draft.id, draft.updatedAt]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select, [contenteditable=true]")) return;
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === "s") { event.preventDefault(); if (dirty && saving === null) onSave(); }
      if (event.key.toLowerCase() === "z" && !event.shiftKey) { event.preventDefault(); undo(); }
      if (event.key.toLowerCase() === "y" || (event.key.toLowerCase() === "z" && event.shiftKey)) { event.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dirty, saving, draft]);

  function commit(next: PageDraft) {
    undoStack.current.push(draft);
    if (undoStack.current.length > 60) undoStack.current.shift();
    redoStack.current = [];
    onChange(next);
    setHistoryVersion((value) => value + 1);
  }

  function startDirectUpload(file: File, contentPath: string, targetKind: string) {
    if (!file.type.startsWith("image/")) { setUploadState({ file, contentPath, targetKind, progress: 0, error: "Chỉ chấp nhận tệp ảnh PNG, JPG, WebP hoặc GIF." }); return; }
    if (file.size > 5 * 1024 * 1024) { setUploadState({ file, contentPath, targetKind, progress: 0, error: "Ảnh vượt quá giới hạn 5 MB." }); return; }
    uploadTaskRef.current?.cancel();
    const body = new FormData(); body.append("file", file);
    setUploadState({ file, contentPath, targetKind, progress: 0, error: "" });
    const task = apiUploadWithProgress<MediaAsset>("/admin/library/media", body, progress => setUploadState(current => current ? { ...current, progress } : current));
    uploadTaskRef.current = task;
    void task.promise.then(asset => {
      let next = draft;
      let nextPath = contentPath;
      if (targetKind === "image") {
        const field = contentPath.endsWith(".detailMediaPath") ? "detailMediaPath" : "mediaPath";
        next = updateLandingNodeAtPath(draft, contentPath, { [field]: asset.fileUrl, altText: asset.filename });
      } else {
        const image = createLandingItem("image", { title: asset.filename, altText: asset.filename, mediaPath: asset.fileUrl });
        const inserted = insertLandingComponent(draft, contentPath, image);
        if (!inserted.accepted) throw new Error(inserted.reason);
        next = inserted.draft; nextPath = inserted.selectedPath || contentPath;
      }
      commit(next);
      setSelectedId(nextPath.split(".")[0]); setSelectedPath(nextPath); setBuilderTool("properties"); setUploadState(null); uploadTaskRef.current = null;
    }).catch(reason => {
      const message = reason instanceof DOMException && reason.name === "AbortError" ? "Đã hủy tải ảnh." : reason instanceof Error ? reason.message : "Không thể tải ảnh.";
      setUploadState(current => current ? { ...current, error: message } : current); uploadTaskRef.current = null;
    });
  }

  useEffect(() => () => uploadTaskRef.current?.cancel(), []);

  function undo() {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current.push(draft);
    onChange(previous);
    setHistoryVersion((value) => value + 1);
  }

  function redo() {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(draft);
    onChange(next);
    setHistoryVersion((value) => value + 1);
  }

  function openRevisionHistory() {
    if (!draft.id) return;
    setRestoreCandidate(null);
    setRevisionOpen(true);
    void loadRevisionHistory();
  }

  function previewSavedRevision(revision: CmsPageRevision) {
    setPreviewRevision(revision);
    setRevisionOpen(false);
    setRestoreCandidate(null);
  }

  async function confirmRestoreRevision() {
    if (!restoreCandidate) return;
    setRestoring(true);
    const restored = await onRestoreRevision(restoreCandidate.id);
    setRestoring(false);
    if (!restored) return;
    setRestoreCandidate(null);
    setRevisionOpen(false);
    setPreviewRevision(null);
    void loadRevisionHistory();
  }

  function patchSection(id: string, patch: Partial<LandingSection>) {
    commit({ ...draft, sections: draft.sections.map((section) => section.id === id ? { ...section, ...patch } : section) });
  }

  function select(id: string) {
    setSelectedId(id);
    setSelectedPath(id);
    setPanelMode("properties");
    iframeRef.current?.contentWindow?.postMessage({ type: "cms-select-component", sectionId: id, contentPath: id }, publicSiteOrigin);
  }

  function selectPath(path: string) {
    setSelectedPath(path);
    iframeRef.current?.contentWindow?.postMessage({ type: "cms-select-component", sectionId: selectedId, contentPath: path }, publicSiteOrigin);
  }

  function addSection(component: LandingSectionKey, atIndex: number | null = insertIndex) {
    if (landingSectionRegistry[component].singleton && draft.sections.some(section => section.component === component)) return;
    const id = `${component}-${crypto.randomUUID().slice(0, 8)}`;
    const next = createSection(component, id);
    const sections = [...draft.sections];
    sections.splice(atIndex == null ? sections.length : atIndex, 0, next);
    commit({ ...draft, sections });
    setSelectedId(id);
    setSelectedPath(id);
    setPanelMode("properties");
    setShowLibrary(false);
    setInsertIndex(null);
  }

  function addItemToSelected(kind: AnyComponentKind) {
    if (!selected) return;
    if (kind.startsWith("container-") || kind.endsWith("-block")) {
      const containerLayout = kind === "container-vertical" ? "vertical" : kind === "container-horizontal" ? "horizontal" : kind === "container-grid" ? "grid" : kind === "container-two-column" ? "two-column" : kind === "container-image-text" ? "image-text" : "none";
      const componentKind = kind.startsWith("container-") ? "container" : kind === "text-block" ? "text" : kind === "image-block" ? "image" : kind === "button-block" ? "button" : "card";
      const item = createLandingItem(componentKind, {
        title: componentKind === "container" ? "Container mới" : componentKind === "image" ? "Hình ảnh mới" : componentKind === "button" ? "Nút hành động" : componentKind === "card" ? "Thẻ nội dung mới" : "Tiêu đề nội dung",
        description: componentKind === "text" || componentKind === "card" ? "Nhập nội dung tại đây." : "",
        href: componentKind === "button" ? "#" : "",
        layout: { ...defaultLandingLayout(), containerLayout, columnSpan: componentKind === "container" ? 12 : componentKind === "image" ? 6 : 12 },
      });
      const selectedNode = landingNodeAtPath(draft, selectedPath);
      const parentPath = selectedNode && "kind" in selectedNode && selectedNode.kind === "container" ? selectedPath : selected.id;
      const result = insertLandingComponent(draft, parentPath, item);
      if (!result.accepted) { setUploadState({ file: new File([], ""), contentPath: parentPath, targetKind: "component", progress: 0, error: result.reason }); return; }
      commit(result.draft);
      setSelectedPath(result.selectedPath || parentPath);
      setBuilderTool("properties");
      return;
    }
    const item: LandingItem = createLandingItem("auto", { title: "Mục mới" });
    if (kind === "nav-link") Object.assign(item, { title: "Liên kết mới", href: "#" });
    if (kind === "highlight") Object.assign(item, { title: "Điểm nổi bật mới" });
    if (kind === "metric") Object.assign(item, { title: "Chỉ số mới", value: "0", icon: "users" });
    if (kind === "feature") Object.assign(item, { title: "Phương pháp mới", description: "Mô tả phương pháp học tập." });
    if (kind === "benefit") Object.assign(item, { title: "Quyền lợi mới", description: "Mô tả quyền lợi học viên.", badge: "Quyền lợi", enabled: false });
    if (kind === "course-reference") Object.assign(item, { title: "", badge: "stepping-stone", enabled: false });
    if (kind === "stage") Object.assign(item, { title: "Giai đoạn mới", subtitle: "Band mục tiêu", description: "Mô tả nội dung giai đoạn." });
    if (kind === "teacher-reference") Object.assign(item, { title: "", enabled: false });
    if (kind === "achievement") Object.assign(item, { title: "Thành tích mới", score: "Band", enabled: false });
    if (kind === "guarantee") Object.assign(item, { title: "Quyền lợi tư vấn mới", badge: "guarantee" });
    if (kind === "footer-link") Object.assign(item, { title: "Liên kết mới", href: "#" });
    patchSection(selected.id, { items: [...selected.items, item] });
    setSelectedPath(`${selected.id}.items.${item.id}`);
    setBuilderTool("properties");
  }

  function reorderSection(sourceId: string, targetId: string) {
    const next = moveLandingSection(draft, sourceId, targetId);
    if (next !== draft) commit(next);
  }

  function reorderItem(sectionId: string, sourceId: string, targetId: string) {
    const next = moveLandingItem(draft, sectionId, sourceId, targetId);
    if (next !== draft) commit(next);
  }

  function moveFlexibleComponent(sourcePath: string, targetParentPath: string, index?: number) {
    const result = moveLandingComponent(draft, sourcePath, targetParentPath, index);
    if (!result.accepted) { setUploadState({ file: new File([], ""), contentPath: targetParentPath, targetKind: "component", progress: 0, error: result.reason }); return; }
    commit(result.draft);
    if (result.selectedPath) { setSelectedPath(result.selectedPath); setSelectedId(result.selectedPath.split(".")[0]); }
  }

  function renderFlexibleLayers(section: LandingSection, items: LandingItem[], parentPath: string, depth = 0): ReactNode[] {
    return items.flatMap((item, index) => {
      const path = `${parentPath}.${parentPath === section.id ? "flexibleContent" : "items"}.${item.id}`;
      const row = <button key={path} type="button" draggable onDragStart={event => { event.stopPropagation(); setDraggedId(path); }} onDragOver={event => event.preventDefault()} onDrop={event => {
        event.stopPropagation();
        if (!draggedId?.includes(".flexibleContent.")) return;
        if (item.kind === "container") moveFlexibleComponent(draggedId, path);
        else moveFlexibleComponent(draggedId, parentPath, index);
      }} className={selectedPath === path || selectedPath.startsWith(`${path}.`) ? "is-selected" : ""} style={{ paddingLeft: `${10 + depth * 14}px` }} onClick={() => { setSelectedId(section.id); selectPath(path); }} title="Kéo sang container tương thích"><DotsSixVertical size={13} /><span>{item.title || item.kind}</span></button>;
      return item.kind === "container" ? [row, ...renderFlexibleLayers(section, item.items, path, depth + 1)] : [row];
    });
  }

  function moveSectionByOffset(sectionId: string, offset: -1 | 1) {
    const index = draft.sections.findIndex(section => section.id === sectionId);
    const target = index + offset;
    if (index < 0 || target < 1 || target >= draft.sections.length - 1 || ["header", "footer"].includes(sectionId)) return;
    const sections = [...draft.sections];
    [sections[index], sections[target]] = [sections[target], sections[index]];
    commit({ ...draft, sections });
  }

  function moveItemByOffset(sectionId: string, itemId: string, offset: -1 | 1) {
    const section = draft.sections.find(candidate => candidate.id === sectionId);
    if (!section) return;
    const index = section.items.findIndex(item => item.id === itemId);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= section.items.length) return;
    const items = [...section.items];
    [items[index], items[target]] = [items[target], items[index]];
    patchSection(section.id, { items });
  }

  function applyNodeAction(action: string, path: string) {
    const [sectionId, collection, itemId] = path.split(".");
    const section = draft.sections.find(candidate => candidate.id === sectionId);
    if (!section) return;
    setSelectedId(sectionId);
    setSelectedPath(path);
    if (action === "settings" || action === "media") {
      setBuilderTool(action === "media" ? "media" : "properties");
      return;
    }
    if (path.includes(".flexibleContent.")) {
      if (!["duplicate", "toggle", "delete"].includes(action)) return;
      const result = changeLandingComponent(draft, path.replace(/\.(mediaPath|detailMediaPath|title|description)$/, ""), action as "duplicate" | "toggle" | "delete");
      if (result.accepted) { commit(result.draft); if (action === "delete") setSelectedPath(sectionId); }
      return;
    }
    if (collection !== "items" || !itemId) {
      if (["header", "footer"].includes(section.id)) return;
      if (action === "duplicate") duplicate(section);
      if (action === "toggle") patchSection(section.id, { enabled: !section.enabled });
      if (action === "delete") {
        const sections = draft.sections.filter(candidate => candidate.id !== section.id);
        commit({ ...draft, sections });
        setSelectedId(sections[0]?.id ?? null);
        setSelectedPath(sections[0]?.id ?? "");
      }
      return;
    }
    const itemIndex = section.items.findIndex(item => item.id === itemId);
    if (itemIndex < 0) return;
    const items = [...section.items];
    if (action === "duplicate") items.splice(itemIndex + 1, 0, duplicateLandingItem(items[itemIndex]));
    if (action === "toggle") items[itemIndex] = { ...items[itemIndex], enabled: !items[itemIndex].enabled };
    if (action === "delete") items.splice(itemIndex, 1);
    if (["duplicate", "toggle", "delete"].includes(action)) patchSection(section.id, { items });
  }

  function duplicate(section: LandingSection) {
    if (landingSectionRegistry[section.component].singleton) return;
    const copy = { ...structuredClone(section), id: `${section.component}-${crypto.randomUUID().slice(0, 8)}`, label: `${section.label} (bản sao)`, items: section.items.map((item) => ({ ...structuredClone(item), id: `${item.id}-${crypto.randomUUID().slice(0, 5)}` })) };
    const index = draft.sections.findIndex((item) => item.id === section.id);
    const sections = [...draft.sections];
    sections.splice(index + 1, 0, copy);
    commit({ ...draft, sections });
    setSelectedId(copy.id);
  }

  function remove(id: string) {
    if (pendingDelete !== id) { setPendingDelete(id); return; }
    const sections = draft.sections.filter((section) => section.id !== id);
    commit({ ...draft, sections });
    setSelectedId(sections[0]?.id ?? null);
    setPendingDelete(null);
    setPanelMode("structure");
  }

  function moveBefore(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    const sections = [...draft.sections];
    const sourceIndex = sections.findIndex((section) => section.id === sourceId);
    const targetIndex = sections.findIndex((section) => section.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;
    const [source] = sections.splice(sourceIndex, 1);
    sections.splice(targetIndex, 0, source);
    commit({ ...draft, sections });
  }

  function startResize(event: React.PointerEvent<HTMLButtonElement>) {
    const root = workspaceRef.current;
    if (!root) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = root.getBoundingClientRect();
    const move = (pointer: PointerEvent) => setLeftWidth(Math.min(44, Math.max(26, ((pointer.clientX - rect.left) / rect.width) * 100)));
    const stop = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", stop); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  }

  const previewWidth = deviceWidths[device];
  const libraryEntries = useMemo(() => Object.entries(landingSectionRegistry) as [LandingSectionKey, (typeof landingSectionRegistry)[LandingSectionKey]][], []);
  const filteredLayers = useMemo(() => draft.sections.filter(section => {
    const query = layersQuery.trim().toLocaleLowerCase("vi");
    return !query || `${section.label} ${section.title}`.toLocaleLowerCase("vi").includes(query);
  }), [draft.sections, layersQuery]);
  const compatibleComponents = selected
    ? [
      ...componentLibrary[selected.component].filter(component => component.kind !== "benefit" || selected.items.length < 2),
      ...(sectionSupportsFlexibleContent(selected.component) ? flexibleComponentLibrary : []),
    ]
    : [];
  void historyVersion;

  const revisionPreviewBanner = previewRevision ? <div className="visual-revision-preview-banner" role="status">
    <div><Eye size={18} weight="duotone" /><span><strong>Đang xem phiên bản #{previewRevision.revisionNo}</strong><small>{revisionDate(previewRevision.createdAt)} · Không thể chỉnh sửa trong chế độ này</small></span></div>
    <div><button type="button" onClick={() => { setRestoreCandidate(previewRevision); setRevisionOpen(true); }}><ArrowCounterClockwise size={16} /> Khôi phục bản này</button><button type="button" onClick={() => setPreviewRevision(null)}><X size={16} /> Trở lại bản hiện tại</button></div>
  </div> : null;

  const revisionDialog = revisionOpen ? <RevisionHistoryDialog
    revisions={revisions}
    loading={revisionLoading}
    error={revisionError}
    dirty={dirty}
    restoring={restoring}
    candidate={restoreCandidate}
    onClose={() => { if (!restoring) { setRevisionOpen(false); setRestoreCandidate(null); } }}
    onReload={() => void loadRevisionHistory()}
    onPreview={previewSavedRevision}
    onChooseRestore={setRestoreCandidate}
    onCancelRestore={() => setRestoreCandidate(null)}
    onConfirmRestore={() => void confirmRestoreRevision()}
  /> : null;

  const uploadOverlay = uploadState ? <div className={`visual-direct-upload ${uploadState.error ? "is-error" : ""}`} role={uploadState.error ? "alert" : "status"}>
    <div><Image size={20} /><span><strong>{uploadState.error ? "Không thể hoàn tất thao tác" : `Đang tải ${uploadState.file.name}`}</strong><small>{uploadState.error || `${uploadState.progress}% · Ảnh được lưu vào Media Library`}</small></span></div>
    {!uploadState.error && <div className="visual-direct-upload-progress"><span style={{ width: `${uploadState.progress}%` }} /></div>}
    <div>{uploadState.error && uploadState.file.size > 0 && <button type="button" onClick={() => startDirectUpload(uploadState.file, uploadState.contentPath, uploadState.targetKind)}>Thử lại</button>}<button type="button" onClick={() => { uploadTaskRef.current?.cancel(); setUploadState(null); }}>{uploadState.error ? "Đóng" : "Hủy"}</button></div>
  </div> : null;

  if (editorMode !== "split") return <div className={`visual-cms visual-builder ${editorMode === "preview" ? "is-clean-preview" : ""}`} ref={workspaceRef}>
    <header className="visual-builder-toolbar">
      <div className="visual-builder-toolbar-zone">
        <button type="button" className="visual-tool-icon" onClick={() => setEditorMode("split")} title="Quay lại trình chỉnh sửa chia đôi"><ArrowLeft size={18} /></button>
        <div className="visual-cms-title"><strong>{draft.title}</strong><span>Visual page builder</span></div>
        <span className={`visual-cms-state ${dirty || draft.hasUnpublishedChanges ? "is-dirty" : ""}`}><span />{dirty ? "Chưa lưu" : draft.hasUnpublishedChanges ? "Nháp chưa xuất bản" : "Đã lưu"}</span>
      </div>
      <div className="visual-builder-toolbar-zone is-center">
        <div className="visual-tool-group"><button type="button" className="visual-tool-icon" onClick={undo} disabled={!canUndo} title="Hoàn tác"><ArrowUUpLeft size={17} /></button><button type="button" className="visual-tool-icon" onClick={redo} disabled={!canRedo} title="Làm lại"><ArrowUUpRight size={17} /></button></div>
        <div className="visual-tool-group">{(["desktop", "tablet", "mobile"] as Device[]).map(value => { const Icon = value === "desktop" ? Desktop : value === "tablet" ? DeviceTablet : DeviceMobile; return <button key={value} type="button" className={`visual-tool-icon ${device === value ? "is-active" : ""}`} onClick={() => setDevice(value)} title={value}><Icon size={17} /></button>; })}</div>
        <div className="visual-builder-zoom"><button type="button" onClick={() => setZoom(value => Math.max(0.5, value - 0.1))}>−</button><span>{Math.round(zoom * 100)}%</span><button type="button" onClick={() => setZoom(value => Math.min(1.25, value + 0.1))}>+</button><button type="button" onClick={() => setZoom(device === "desktop" ? 0.8 : 1)}>Vừa</button></div>
      </div>
      <div className="visual-builder-toolbar-zone is-end">
        <button type="button" className="visual-button visual-button-secondary" onClick={openRevisionHistory} disabled={!draft.id || saving !== null}><ClockCounterClockwise size={16} /> Lịch sử</button>
        <button type="button" className={`visual-button visual-button-secondary ${editorMode === "preview" ? "is-active" : ""}`} onClick={() => setEditorMode(value => value === "preview" ? "visual" : "preview")}><Play size={16} weight="fill" /> {editorMode === "preview" ? "Chỉnh sửa" : "Xem sạch"}</button>
        <button type="button" className="visual-button visual-button-secondary" onClick={onSave} disabled={saving !== null || !dirty}>{saving === "save" ? <SpinnerGap className="spin" size={16} /> : <FloppyDisk size={16} />} Lưu</button>
        <button type="button" className="visual-button visual-button-primary" onClick={onPublish} disabled={saving !== null || !draft.id}>{saving === "publish" ? <SpinnerGap className="spin" size={16} /> : <CheckCircle size={16} weight="fill" />} Xuất bản</button>
      </div>
    </header>

    {(error || notice) && <div className={`visual-cms-toast ${error ? "is-error" : "is-success"}`} role={error ? "alert" : "status"}>{error ? <WarningCircle size={18} /> : <CheckCircle size={18} weight="fill" />}<span>{error || notice}</span><button type="button" onClick={error ? onDismissError : onDismissNotice}>Đóng</button></div>}
    {uploadOverlay}
    {revisionPreviewBanner}

    <div className="visual-builder-workspace">
      {editorMode === "visual" && <nav className="visual-builder-rail" aria-label="Công cụ dựng trang">
        {([
          ["layers", ListBullets, "Layers"], ["sections", Rows, "Section"], ["components", Plus, "Component"],
          ["media", Image, "Media"], ["layout", Layout, "Bố cục"], ["page", Gear, "Trang"],
        ] as const).map(([tool, Icon, label]) => <button key={tool} type="button" className={builderTool === tool ? "is-active" : ""} onClick={() => setBuilderTool(value => value === tool ? null : tool)}><Icon size={19} /><span>{label}</span></button>)}
      </nav>}

      {editorMode === "visual" && builderTool && <aside className="visual-builder-drawer">
        <div className="visual-builder-drawer-head"><div><small>DIRECT EDITOR</small><strong>{builderTool === "layers" ? "Cấu trúc trang" : builderTool === "sections" ? "Thư viện section" : builderTool === "components" ? "Thành phần" : builderTool === "media" ? "Hình ảnh" : builderTool === "layout" ? "Bố cục" : builderTool === "page" ? "Thiết lập trang" : "Thuộc tính"}</strong></div><button type="button" onClick={() => setBuilderTool(null)} aria-label="Đóng bảng công cụ"><X size={17} /></button></div>

        {builderTool === "layers" && <div className="visual-builder-layers">
          <label className="visual-builder-search"><MagnifyingGlass size={16} /><input value={layersQuery} onChange={event => setLayersQuery(event.target.value)} placeholder="Tìm section…" /></label>
          <div className="visual-builder-layer-list">{filteredLayers.map((section, index) => <div key={section.id} className={`visual-builder-layer ${selectedId === section.id ? "is-selected" : ""}`} draggable={!(["header", "footer"].includes(section.id))} onDragStart={() => setDraggedId(section.id)} onDragOver={event => event.preventDefault()} onDrop={() => draggedId && reorderSection(draggedId, section.id)}>
            <button type="button" className="visual-drag" aria-label={`Sắp xếp ${section.label}; dùng Alt và phím mũi tên lên hoặc xuống`} title="Kéo để sắp xếp · Alt + ↑/↓" onKeyDown={event => { if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return; event.preventDefault(); moveSectionByOffset(section.id, event.key === "ArrowUp" ? -1 : 1); }}><DotsSixVertical size={16} /></button>
            <button type="button" className="visual-builder-layer-main" onClick={() => select(section.id)}><span>{String(index + 1).padStart(2, "0")}</span><span><strong>{section.label}</strong><small>{section.items.length ? `${section.items.length} thành phần` : landingSectionRegistry[section.component].type}</small></span></button>
            <button type="button" className="visual-row-action" onClick={() => patchSection(section.id, { enabled: !section.enabled })}>{section.enabled ? <Eye size={16} /> : <EyeSlash size={16} />}</button>
            {section.items.length > 0 && <div className="visual-builder-layer-children">{section.items.map(item => <button key={item.id} type="button" draggable onDragStart={event => { event.stopPropagation(); setDraggedId(item.id); }} onDragOver={event => event.preventDefault()} onDrop={event => { event.stopPropagation(); if (draggedId) reorderItem(section.id, draggedId, item.id); }} className={selectedPath.includes(`items.${item.id}`) ? "is-selected" : ""} onKeyDown={event => { if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return; event.preventDefault(); moveItemByOffset(section.id, item.id, event.key === "ArrowUp" ? -1 : 1); }} onClick={() => { setSelectedId(section.id); selectPath(`${section.id}.items.${item.id}`); }} aria-label={`${item.title || item.badge || "Thành phần"}; dùng Alt và phím mũi tên lên hoặc xuống để sắp xếp`} title="Chọn · Alt + ↑/↓ để sắp xếp"><DotsSixVertical size={13} /><span>{item.title || item.badge || "Thành phần"}</span></button>)}</div>}
            {section.flexibleContent.length > 0 && <div className="visual-builder-layer-children is-flexible">{renderFlexibleLayers(section, section.flexibleContent, section.id)}</div>}
          </div>)}</div>
        </div>}

        {builderTool === "sections" && <div className="visual-builder-library">{insertIndex !== null && <p className="visual-builder-hint">Section mới sẽ được chèn tại vị trí {insertIndex + 1}.</p>}{libraryEntries.map(([key, meta]) => { const exists = meta.singleton && draft.sections.some(section => section.component === key); return <button type="button" key={key} disabled={exists} onClick={() => addSection(key)}><span className="visual-builder-library-icon"><Rows size={18} /></span><span><strong>{meta.label}</strong><small>{exists ? "Đã có trên trang" : meta.description}</small></span><Plus size={15} /></button>; })}</div>}

        {builderTool === "components" && <div className="visual-builder-library"><p className="visual-builder-hint">{selected ? `Chỉ hiển thị component hợp lệ cho “${selected.label}”. Component cần ảnh hoặc entity được giữ ẩn cho tới khi cấu hình xong.` : "Chọn section trên canvas trước, sau đó thêm thành phần tương thích."}</p>{compatibleComponents.map(component => <button type="button" key={component.kind} onClick={() => addItemToSelected(component.kind)}><span className="visual-builder-library-icon">{component.icon === "image" ? <Image size={18} /> : component.icon === "card" ? <Layout size={18} /> : <CursorClick size={18} />}</span><span><strong>{component.label}</strong><small>{component.description}</small></span><Plus size={15} /></button>)}{selected && compatibleComponents.length === 0 && <div className="visual-builder-empty"><CheckCircle size={22} weight="duotone" /><strong>Section đã đủ thành phần</strong><span>Chọn một component trên canvas để chỉnh sửa, nhân bản hoặc thay nội dung.</span></div>}</div>}

        {(builderTool === "properties" || builderTool === "media") && selected && <SectionSpecificEditor section={selected} selectedPath={selectedPath} onPatch={(patch) => patchSection(selected.id, patch)} onBack={() => setBuilderTool("layers")} onSelectPath={selectPath} />}

        {builderTool === "layout" && selected && <div className="visual-builder-form"><label>Kiểu bố cục<select value={selected.settings.layoutVariant} onChange={event => patchSection(selected.id, { settings: { ...selected.settings, layoutVariant: event.target.value } })}>{landingSectionRegistry[selected.component].layoutVariants.map(value => <option key={value}>{value}</option>)}</select></label><label>Khoảng cách<select value={selected.settings.spacing} onChange={event => patchSection(selected.id, { settings: { ...selected.settings, spacing: event.target.value as LandingSection["settings"]["spacing"] } })}><option value="compact">Gọn</option><option value="normal">Mặc định</option><option value="spacious">Rộng</option></select></label><label>Số cột<input type="number" min="1" max="6" value={selected.settings.columns} onChange={event => patchSection(selected.id, { settings: { ...selected.settings, columns: Number(event.target.value) } })} /></label></div>}

        {builderTool === "page" && <div className="visual-builder-form"><label>Tên trang<input value={draft.title} onChange={event => commit({ ...draft, title: event.target.value })} /></label><label>Slug<input value={draft.slug} onChange={event => commit({ ...draft, slug: event.target.value })} /></label><label>Mô tả<textarea rows={4} value={draft.excerpt} onChange={event => commit({ ...draft, excerpt: event.target.value })} /></label></div>}
      </aside>}

      <section className="visual-builder-canvas">
        <div className="visual-builder-stage" style={{ width: previewWidth, transform: `scale(${zoom})` }}>
          <iframe ref={iframeRef} title="Trình dựng landing page trực tiếp" src={`${publicSiteUrl}/?cmsPreview=1`} onLoad={sendPreview} />
        </div>
      </section>
    </div>
    {revisionDialog}
  </div>;

  return <div className="visual-cms" ref={workspaceRef}>
    <header className="visual-cms-toolbar">
      <div className="visual-cms-toolbar-start">
        <button type="button" className="visual-tool-icon" onClick={onBack} aria-label="Quay lại thư viện nội dung"><ArrowLeft size={18} /></button>
        <div className="visual-cms-title"><strong>{draft.title}</strong><span>/{draft.slug}</span></div>
        <span className={`visual-cms-state ${dirty || draft.hasUnpublishedChanges ? "is-dirty" : ""}`}><span />{dirty ? "Có thay đổi chưa lưu" : draft.hasUnpublishedChanges ? "Có bản nháp chưa xuất bản" : draft.status === "PUBLISHED" ? "Đã xuất bản" : "Bản nháp đã lưu"}</span>
      </div>
      <div className="visual-cms-toolbar-actions">
        <div className="visual-tool-group" aria-label="Lịch sử chỉnh sửa"><button type="button" className="visual-tool-icon" onClick={undo} disabled={!canUndo} title="Hoàn tác"><ArrowUUpLeft size={18} /></button><button type="button" className="visual-tool-icon" onClick={redo} disabled={!canRedo} title="Làm lại"><ArrowUUpRight size={18} /></button></div>
        <button type="button" className="visual-button visual-button-secondary" onClick={openRevisionHistory} disabled={!draft.id || saving !== null}><ClockCounterClockwise size={17} /> Lịch sử</button>
        <div className="visual-tool-group" aria-label="Kích thước xem trước">{(["desktop", "tablet", "mobile"] as Device[]).map((value) => { const Icon = value === "desktop" ? Desktop : value === "tablet" ? DeviceTablet : DeviceMobile; return <button key={value} type="button" className={`visual-tool-icon ${device === value ? "is-active" : ""}`} onClick={() => setDevice(value)} aria-label={`Xem trên ${value}`}><Icon size={18} /></button>; })}</div>
        <button type="button" className="visual-tool-icon" onClick={() => setEditorMode("visual")} title="Mở Visual Builder toàn màn hình"><ArrowsOut size={18} /></button>
        <button type="button" className="visual-button visual-button-secondary" onClick={onSave} disabled={saving !== null || !dirty}>{saving === "save" ? <SpinnerGap className="spin" size={17} /> : <FloppyDisk size={17} />} Lưu nháp</button>
        <button type="button" className="visual-button visual-button-primary" onClick={onPublish} disabled={saving !== null || !draft.id}>{saving === "publish" ? <SpinnerGap className="spin" size={17} /> : <CheckCircle size={17} weight="fill" />} Xuất bản</button>
      </div>
    </header>

    {(error || notice) && <div className={`visual-cms-toast ${error ? "is-error" : "is-success"}`} role={error ? "alert" : "status"}>{error ? <WarningCircle size={18} /> : <CheckCircle size={18} weight="fill" />}<span>{error || notice}</span><button type="button" onClick={error ? onDismissError : onDismissNotice}>Đóng</button></div>}
    {uploadOverlay}
    {revisionPreviewBanner}

    <div className="visual-cms-workspace" style={{ gridTemplateColumns: `minmax(20rem, ${leftWidth}%) 7px minmax(0, 1fr)` }}>
      <aside className="visual-cms-panel">
        <nav className="visual-panel-tabs" aria-label="Chế độ bảng chỉnh sửa"><button type="button" className={panelMode === "structure" ? "is-active" : ""} onClick={() => setPanelMode("structure")}><ListBullets size={17} /> Cấu trúc</button><button type="button" className={panelMode === "properties" ? "is-active" : ""} onClick={() => setPanelMode("properties")} disabled={!selected}><SlidersHorizontal size={17} /> Thuộc tính</button></nav>
        {panelMode === "structure" ? <div className="visual-structure">
          <div className="visual-panel-heading"><div><span>PAGE STRUCTURE</span><strong>{draft.sections.length} section</strong></div><button type="button" className="visual-add-button" onClick={() => setShowLibrary((value) => !value)}><Plus size={16} /> Thêm section</button></div>
          {showLibrary && <div className="visual-section-library"><div><strong>Thư viện section</strong><button type="button" onClick={() => setShowLibrary(false)}>Đóng</button></div>{libraryEntries.map(([key, meta]) => { const exists = meta.singleton && draft.sections.some(section => section.component === key); return <button type="button" key={key} disabled={exists} onClick={() => addSection(key)}><Layout size={18} /><span><strong>{meta.label}</strong><small>{exists ? "Đã có trên trang" : meta.description}</small></span><Plus size={15} /></button>; })}</div>}
          <div className="visual-section-list">{draft.sections.map((section, index) => <div key={section.id} className={`visual-section-row ${selectedId === section.id ? "is-selected" : ""}`} draggable onDragStart={() => setDraggedId(section.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => draggedId && moveBefore(draggedId, section.id)}>
            <button type="button" className="visual-drag" aria-label="Kéo để sắp xếp"><DotsSixVertical size={18} weight="bold" /></button>
            <button type="button" className="visual-section-main" onClick={() => select(section.id)}><span>{String(index + 1).padStart(2, "0")}</span><span><strong>{section.label}</strong><small>{section.title || landingSectionRegistry[section.component].description}</small></span></button>
            <button type="button" className="visual-row-action" onClick={() => patchSection(section.id, { enabled: !section.enabled })} title={section.enabled ? "Ẩn section" : "Hiện section"}>{section.enabled ? <Eye size={17} /> : <EyeSlash size={17} />}</button>
            {!landingSectionRegistry[section.component].singleton && <button type="button" className="visual-row-action" onClick={() => duplicate(section)} title="Nhân bản"><Copy size={16} /></button>}
            <button type="button" className={`visual-row-action ${pendingDelete === section.id ? "is-danger" : ""}`} onClick={() => remove(section.id)} title={pendingDelete === section.id ? "Bấm lần nữa để xác nhận" : "Xóa section"}>{pendingDelete === section.id ? <Trash size={16} weight="fill" /> : <DotsThree size={18} weight="bold" />}</button>
          </div>)}</div>
        </div> : selected ? <SectionSpecificEditor section={selected} selectedPath={selectedPath} onPatch={(patch) => patchSection(selected.id, patch)} onBack={() => setPanelMode("structure")} onSelectPath={selectPath} /> : null}
      </aside>

      <button type="button" className="visual-resizer" onPointerDown={startResize} aria-label="Thay đổi độ rộng bảng chỉnh sửa" />

      <section className="visual-preview">
        <div className="visual-preview-bar"><div><span className="visual-preview-dot" /> Live preview thật</div><span>{device === "desktop" ? "Desktop" : device === "tablet" ? "Tablet" : "Mobile"} · {previewWidth}</span></div>
        <div className="visual-preview-canvas">
          <iframe ref={iframeRef} title="Bản xem trước landing page" src={`${publicSiteUrl}/?cmsPreview=1`} onLoad={sendPreview} style={{ width: previewWidth }} />
        </div>
      </section>
    </div>
    {revisionDialog}
  </div>;
}
