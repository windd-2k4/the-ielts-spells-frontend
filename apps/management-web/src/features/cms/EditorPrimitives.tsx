import { CaretDown, Copy, DotsSixVertical, Eye, EyeSlash, Image, MagnifyingGlass, Plus, SpinnerGap, Trash, UploadSimple, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { defaultLandingLayout, type LandingItem, type LandingLayout } from "@ielts/contracts/landing-cms";
import type { MediaAsset } from "../../library-types";
import type { Page } from "../../academic-types";
import { apiFetch, apiMediaUrl, apiUpload, revokeMediaUrl } from "../../lib/api";

const publicSiteUrl = (import.meta.env.VITE_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

function isApiMedia(path: string) {
  return /\/(?:api\/v1\/)?(?:admin\/library\/files|public\/(?:student|staff)-avatars)\//i.test(path);
}

export function TextEditor({ label, value, onChange, multiline, placeholder, hint, disabled }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean; placeholder?: string; hint?: string; disabled?: boolean }) {
  return <label className="visual-field"><span>{label}</span>{multiline
    ? <textarea rows={4} value={value} placeholder={placeholder} disabled={disabled} onChange={event => onChange(event.target.value)} />
    : <input value={value} placeholder={placeholder} disabled={disabled} onChange={event => onChange(event.target.value)} />}
    {hint && <small>{hint}</small>}</label>;
}

export function SelectEditor({ label, value, options, onChange, hint }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; hint?: string }) {
  return <label className="visual-field"><span>{label}</span><select value={value} onChange={event => onChange(event.target.value)}>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{hint && <small>{hint}</small>}</label>;
}

export function VisibilityEditor({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  return <label className="visual-switch"><input type="checkbox" checked={value} onChange={event => onChange(event.target.checked)} /><span /> {value ? "Đang hiển thị" : "Đang ẩn"}</label>;
}

export function EditorGroup({ title, count, children, open = false }: { title: string; count?: number; children: ReactNode; open?: boolean }) {
  return <details className="visual-editor-group" open={open}><summary><strong>{title}</strong>{typeof count === "number" && <span>{count} mục</span>}<CaretDown size={16} /></summary><div className="visual-editor-group-body">{children}</div></details>;
}

function PreviewImage({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let active = true; let generated = "";
    setUrl("");
    if (!path) { setUrl(""); return; }
    if (!isApiMedia(path)) {
      const staticPath = path === "/logo.png" ? "/logo.jpg" : path;
      setUrl(staticPath.startsWith("/") ? `${publicSiteUrl}${staticPath}` : staticPath);
      return;
    }
    void apiMediaUrl(path).then(value => { generated = value; if (active) setUrl(value); }).catch(() => setUrl(""));
    return () => { active = false; if (generated) revokeMediaUrl(generated); };
  }, [path]);
  return url ? <img src={url} alt={alt} onError={() => setUrl("")} /> : <Image size={30} />;
}

export function MediaPicker({ label, value, alt, onChange, onAltChange }: { label: string; value: string; alt: string; onChange: (value: string) => void; onAltChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      setLoading(true); setError("");
      const params = new URLSearchParams({ page: "0", size: "40", type: "IMAGE", sort: "createdAt,desc" });
      if (query.trim()) params.set("query", query.trim());
      void apiFetch<Page<MediaAsset>>(`/admin/library/media?${params}`).then(page => setAssets(page.content)).catch(reason => setError(reason instanceof Error ? reason.message : "Không thể tải kho media")).finally(() => setLoading(false));
    }, query ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [open, query]);

  async function upload(file: File) {
    const body = new FormData(); body.append("file", file);
    setUploading(true); setError("");
    try { const asset = await apiUpload<MediaAsset>("/admin/library/media", body); setAssets(current => [asset, ...current]); onChange(asset.fileUrl); setOpen(false); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Không thể tải ảnh"); }
    finally { setUploading(false); }
  }

  return <div className="visual-media-field">
    <span>{label}</span>
    <div className="visual-media-card"><div className="visual-media-thumb"><PreviewImage path={value} alt={alt || label} /></div><div><strong>{value ? value.split("/").pop() : "Chưa chọn ảnh"}</strong><small>Chọn từ kho media hoặc tải ảnh mới</small><div><button type="button" onClick={() => setOpen(true)}>{value ? "Thay ảnh" : "Chọn ảnh"}</button>{value && <button type="button" onClick={() => onChange("")}>Gỡ ảnh</button>}</div></div></div>
    <TextEditor label="Văn bản thay thế (Alt text)" value={alt} onChange={onAltChange} hint="Mô tả ngắn nội dung ảnh cho khả năng truy cập và SEO." />
    {open && <div className="visual-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}><section className="visual-media-modal">
      <header><div><strong>Chọn hình ảnh</strong><span>Kho media dùng chung của hệ thống</span></div><button type="button" onClick={() => setOpen(false)}><X size={18} /></button></header>
      <div className="visual-media-tools"><label><MagnifyingGlass size={16} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Tìm tên ảnh..." /></label><input ref={input} type="file" accept="image/*" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ""; }} /><button type="button" onClick={() => input.current?.click()} disabled={uploading}>{uploading ? <SpinnerGap className="spin" /> : <UploadSimple />} Tải ảnh mới</button></div>
      {error && <p className="visual-media-error">{error}</p>}
      <div className="visual-media-grid">{loading ? <div className="visual-media-loading"><SpinnerGap className="spin" /> Đang tải ảnh...</div> : assets.map(asset => <button type="button" key={asset.id} onClick={() => { onChange(asset.fileUrl); setOpen(false); }}><PreviewImage path={asset.fileUrl} alt={asset.filename} /><span>{asset.filename}</span><small>{asset.dimensions ? `${asset.dimensions.width} × ${asset.dimensions.height}` : asset.mimeType}</small></button>)}</div>
    </section></div>}
  </div>;
}

export function ResponsiveLayoutEditor({ value, onChange, allowAspect = true }: { value: LandingLayout; onChange: (value: LandingLayout) => void; allowAspect?: boolean }) {
  const patch = (next: Partial<LandingLayout>) => onChange({ ...value, ...next });
  return <div className="visual-layout-editor">
    <div className="visual-field-grid two"><label className="visual-field"><span>Chiều rộng (%)</span><input type="number" min="10" max="100" value={value.widthPercent} onChange={event => patch({ widthPercent: Number(event.target.value) })} /></label><label className="visual-field"><span>Max width (px, 0 = tự động)</span><input type="number" min="0" max="1920" step="10" value={value.maxWidth} onChange={event => patch({ maxWidth: Number(event.target.value) })} /></label></div>
    <div className="visual-field-grid two"><SelectEditor label="Căn chỉnh" value={value.alignment} onChange={alignment => patch({ alignment: alignment as LandingLayout["alignment"] })} options={[{ value: "left", label: "Trái" }, { value: "center", label: "Giữa" }, { value: "right", label: "Phải" }]} /><label className="visual-field"><span>Column span (1-12)</span><input type="number" min="1" max="12" value={value.columnSpan} onChange={event => patch({ columnSpan: Number(event.target.value) })} /></label></div>
    {allowAspect && <SelectEditor label="Tỷ lệ khung" value={value.aspectRatio} onChange={aspectRatio => patch({ aspectRatio: aspectRatio as LandingLayout["aspectRatio"] })} options={[{ value: "auto", label: "Theo nội dung" }, { value: "1/1", label: "1:1" }, { value: "4/3", label: "4:3" }, { value: "3/2", label: "3:2" }, { value: "16/9", label: "16:9" }, { value: "21/9", label: "21:9" }]} />}
    <button type="button" className="visual-reset-button" onClick={() => onChange(defaultLandingLayout())}>Đặt lại kích thước mặc định</button>
  </div>;
}

export function ImageSettingsEditor({ path, value, onChange }: { path: string; value: LandingLayout; onChange: (value: LandingLayout) => void }) {
  const patch = (next: Partial<LandingLayout>) => onChange({ ...value, ...next });
  const [x, y] = value.objectPosition.split(/\s+/).map(part => Number.parseInt(part, 10));
  const setPoint = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    patch({ objectPosition: `${Math.round(((event.clientX - rect.left) / rect.width) * 100)}% ${Math.round(((event.clientY - rect.top) / rect.height) * 100)}%` });
  };
  return <div className="visual-image-settings">
    <div className="visual-focal-preview" onPointerDown={setPoint} role="application" aria-label="Chọn điểm tập trung của ảnh"><PreviewImage path={path} alt="Xem trước điểm tập trung" /><span style={{ left: `${Number.isFinite(x) ? x : 50}%`, top: `${Number.isFinite(y) ? y : 50}%` }} /></div>
    <small>Nhấp vào ảnh để đặt điểm tập trung. Cấu hình không làm thay đổi file gốc.</small>
    <div className="visual-field-grid two"><SelectEditor label="Cách lấp đầy" value={value.objectFit} onChange={objectFit => patch({ objectFit: objectFit as LandingLayout["objectFit"] })} options={[{ value: "cover", label: "Cover - cắt vừa khung" }, { value: "contain", label: "Contain - thấy toàn ảnh" }]} /><SelectEditor label="Bo góc" value={value.borderRadius} onChange={borderRadius => patch({ borderRadius: borderRadius as LandingLayout["borderRadius"] })} options={[{ value: "inherit", label: "Theo component" }, { value: "none", label: "Không bo" }, { value: "small", label: "Nhỏ" }, { value: "medium", label: "Vừa" }, { value: "large", label: "Lớn" }, { value: "pill", label: "Tròn / pill" }]} /></div>
  </div>;
}

export type EntityOption = { id: string; title: string; subtitle: string };
export function EntitySelector({ label, value, endpoint, mapOption, onChange, hint }: { label: string; value: string; endpoint: string; mapOption: (value: unknown) => EntityOption | null; onChange: (value: string) => void; hint: string }) {
  const [options, setOptions] = useState<EntityOption[]>([]);
  const [loading, setLoading] = useState(false);
  const mapper = useRef(mapOption);
  mapper.current = mapOption;
  useEffect(() => {
    setLoading(true);
    void apiFetch<unknown>(endpoint).then(payload => {
      const list = Array.isArray(payload) ? payload : payload && typeof payload === "object" && Array.isArray((payload as { content?: unknown[] }).content) ? (payload as { content: unknown[] }).content : [];
      setOptions(list.flatMap(value => { const option = mapper.current(value); return option ? [option] : []; }));
    }).finally(() => setLoading(false));
  }, [endpoint]);
  return <label className="visual-field"><span>{label}</span><select value={value} onChange={event => onChange(event.target.value)}><option value="">{loading ? "Đang tải..." : "Không tham chiếu"}</option>{options.map(option => <option key={option.id} value={option.id}>{option.title} — {option.subtitle}</option>)}</select><small>{hint}</small></label>;
}

export function RepeaterEditor({ title, items, selectedItemId, renderFields, onChange, onSelect }: { title: string; items: LandingItem[]; selectedItemId?: string; renderFields: (item: LandingItem, patch: (value: Partial<LandingItem>) => void) => ReactNode; onChange: (items: LandingItem[]) => void; onSelect: (id: string) => void }) {
  const [dragged, setDragged] = useState<string | null>(null);
  const patch = (id: string, value: Partial<LandingItem>) => onChange(items.map(item => item.id === id ? { ...item, ...value } : item));
  const add = () => { const created: LandingItem = { id: crypto.randomUUID(), kind: "auto", title: "Mục mới", subtitle: "", description: "", mediaPath: "", altText: "", icon: "check", badge: "", value: "", prefix: "", suffix: "", href: "", entityId: "", featured: false, enabled: true, score: "", subScore: "", detailMediaPath: "", items: [], layout: defaultLandingLayout(), richText: {} }; onChange([...items, created]); onSelect(created.id); };
  const move = (sourceId: string, targetId: string) => { if (sourceId === targetId) return; const next = [...items]; const source = next.findIndex(item => item.id === sourceId); const target = next.findIndex(item => item.id === targetId); if (source < 0 || target < 0) return; const [entry] = next.splice(source, 1); next.splice(target, 0, entry); onChange(next); };
  return <div className="visual-repeater"><div className="visual-repeater-head"><div><strong>{title}</strong><span>{items.length} mục</span></div><button type="button" onClick={add}><Plus size={15} /> Thêm mục</button></div>
    {items.map((entry, index) => <details key={entry.id} open={selectedItemId === entry.id || (!selectedItemId && index === 0)} draggable onDragStart={() => setDragged(entry.id)} onDragOver={event => event.preventDefault()} onDrop={() => dragged && move(dragged, entry.id)}>
      <summary onClick={() => onSelect(entry.id)}><DotsSixVertical size={15} /><span>{String(index + 1).padStart(2, "0")}</span><strong>{entry.title || "Mục chưa đặt tên"}</strong><button type="button" title={entry.enabled ? "Ẩn" : "Hiện"} onClick={event => { event.preventDefault(); patch(entry.id, { enabled: !entry.enabled }); }}>{entry.enabled ? <Eye size={15} /> : <EyeSlash size={15} />}</button><button type="button" title="Nhân bản" onClick={event => { event.preventDefault(); const copy = structuredClone(entry); copy.id = crypto.randomUUID(); onChange([...items.slice(0, index + 1), copy, ...items.slice(index + 1)]); }}><Copy size={15} /></button><button type="button" title="Xóa" onClick={event => { event.preventDefault(); onChange(items.filter(item => item.id !== entry.id)); }}><Trash size={15} /></button></summary>
      <div>{renderFields(entry, value => patch(entry.id, value))}</div>
    </details>)}
  </div>;
}
