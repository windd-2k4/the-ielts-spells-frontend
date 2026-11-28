import { ArrowLeft, Info, LinkSimple, LockKey, Path, TextT, ToggleRight } from "@phosphor-icons/react";
import { useMemo } from "react";
import type { LandingItem, LandingSection } from "@ielts/contracts/landing-cms";
import { landingSectionRegistry } from "./landingEditorModel";
import { EditorGroup, EntitySelector, ImageSettingsEditor, MediaPicker, RepeaterEditor, ResponsiveLayoutEditor, SelectEditor, TextEditor, VisibilityEditor, type EntityOption } from "./EditorPrimitives";

const asRecord = (value: unknown): Record<string, unknown> | null => typeof value === "object" && value !== null ? value as Record<string, unknown> : null;
const courseOption = (value: unknown): EntityOption | null => { const row = asRecord(value); return row && typeof row.id === "string" ? { id: row.id, title: String(row.name ?? row.code ?? "Khóa học"), subtitle: String(row.code ?? row.status ?? "") } : null; };
const teacherOption = (value: unknown): EntityOption | null => { const row = asRecord(value); return row && typeof row.id === "string" ? { id: row.id, title: String(row.fullName ?? row.email ?? "Giảng viên"), subtitle: String(row.jobTitle ?? row.role ?? row.email ?? "") } : null; };

function findFlexibleItem(items: LandingItem[], id: string): LandingItem | null {
  for (const item of items) {
    if (item.id === id) return item;
    const nested = findFlexibleItem(item.items, id);
    if (nested) return nested;
  }
  return null;
}

function patchFlexibleItem(items: LandingItem[], id: string, patch: Partial<LandingItem>): LandingItem[] {
  return items.map(item => item.id === id ? { ...item, ...patch } : item.items.length ? { ...item, items: patchFlexibleItem(item.items, id, patch) } : item);
}

function LinkEditor({ label, value, onChange }: { label: string; value: LandingSection["primaryCta"]; onChange: (value: LandingSection["primaryCta"]) => void }) {
  return <div className="visual-link-editor"><strong><LinkSimple size={15} /> {label}</strong><div className="visual-field-grid two"><TextEditor label="Nhãn nút" value={value.label} onChange={label => onChange({ ...value, label })} /><TextEditor label="Liên kết / anchor" value={value.href} onChange={href => onChange({ ...value, href })} placeholder="#consultation" /></div></div>;
}

function itemMedia(item: LandingItem, patch: (value: Partial<LandingItem>) => void, detail = false) {
  const path = detail ? item.detailMediaPath : item.mediaPath;
  return <><MediaPicker label={detail ? "Ảnh hồ sơ / chi tiết" : "Hình ảnh"} value={path} alt={item.altText} onChange={value => patch(detail ? { detailMediaPath: value } : { mediaPath: value })} onAltChange={altText => patch({ altText })} /><ImageSettingsEditor path={path} value={item.layout} onChange={layout => patch({ layout })} /></>;
}

function NestedHighlights({ item, patch, onSelectPath, sectionId }: { item: LandingItem; patch: (value: Partial<LandingItem>) => void; onSelectPath: (path: string) => void; sectionId: string }) {
  return <EditorGroup title="Điểm nổi bật" count={item.items.length}><RepeaterEditor title="Danh sách nội dung" items={item.items} onChange={items => patch({ items })} onSelect={id => onSelectPath(`${sectionId}.items.${item.id}.items.${id}`)} renderFields={(child, patchChild) => <TextEditor label="Nội dung" value={child.title} onChange={title => patchChild({ title })} />} /></EditorGroup>;
}

function ItemFields({ section, item, patch, onSelectPath }: { section: LandingSection; item: LandingItem; patch: (value: Partial<LandingItem>) => void; onSelectPath: (path: string) => void }) {
  switch (section.component) {
    case "header":
      return <><TextEditor label="Nhãn menu" value={item.title} onChange={title => patch({ title })} /><TextEditor label="Anchor hoặc URL" value={item.href} onChange={href => patch({ href })} hint="Dùng #section cho điều hướng trong trang; URL tuyệt đối hoặc /path cho trang khác." /></>;
    case "hero":
      return <TextEditor label="Nội dung điểm nổi bật" value={item.title} onChange={title => patch({ title })} />;
    case "statistics":
      return <><div className="visual-field-grid two"><TextEditor label="Giá trị" value={item.value} onChange={value => patch({ value })} /><TextEditor label="Hậu tố" value={item.suffix} onChange={suffix => patch({ suffix })} placeholder="+ hoặc %" /></div><TextEditor label="Nhãn" value={item.title} onChange={title => patch({ title })} /><TextEditor label="Mô tả" value={item.description} multiline onChange={description => patch({ description })} /><SelectEditor label="Biểu tượng" value={item.icon} onChange={icon => patch({ icon })} options={[{ value: "users", label: "Học viên" }, { value: "graduation", label: "Tốt nghiệp" }, { value: "trophy", label: "Thành tích" }, { value: "teacher", label: "Giảng viên" }]} /></>;
    case "courses":
      return <><EntitySelector label="Khóa học nguồn" value={item.entityId} endpoint="/admin/courses?active=true&size=100" mapOption={courseOption} onChange={entityId => patch({ entityId })} hint="Số buổi, học phí, chương trình và trạng thái lấy từ module Khóa học. Các trường dưới đây chỉ là marketing override." /><button type="button" className="visual-reset-button" onClick={() => patch({ title: "", subtitle: "", description: "", mediaPath: "", badge: "", score: "", subScore: "" })}>Đặt lại nội dung theo dữ liệu gốc</button><TextEditor label="Tên hiển thị (override)" value={item.title} onChange={title => patch({ title })} /><TextEditor label="Mô tả quảng bá" value={item.description} multiline onChange={description => patch({ description })} /><div className="visual-field-grid two"><TextEditor label="Badge danh mục" value={item.badge} onChange={badge => patch({ badge })} /><TextEditor label="Nhãn thời lượng override" value={item.subtitle} onChange={subtitle => patch({ subtitle })} /></div>{itemMedia(item, patch)}<label className="visual-switch"><input type="checkbox" checked={item.featured} onChange={event => patch({ featured: event.target.checked })} /><span /> Khóa học nổi bật</label><NestedHighlights item={item} patch={patch} onSelectPath={onSelectPath} sectionId={section.id} /></>;
    case "teachers":
      return <><EntitySelector label="Hồ sơ nhân sự nguồn" value={item.entityId} endpoint="/admin/staff?size=200" mapOption={teacherOption} onChange={entityId => patch({ entityId })} hint="CMS chỉ tham chiếu và ghi đè nội dung được công khai; không sửa hồ sơ nhân sự gốc." /><TextEditor label="Tên hiển thị" value={item.title} onChange={title => patch({ title })} /><TextEditor label="Chức danh công khai" value={item.subtitle} onChange={subtitle => patch({ subtitle })} /><div className="visual-field-grid two"><TextEditor label="IELTS Overall" value={item.score} onChange={score => patch({ score })} /><TextEditor label="Điểm kỹ năng nổi bật" value={item.subScore} onChange={subScore => patch({ subScore })} /></div>{itemMedia(item, patch)}{itemMedia(item, patch, true)}<NestedHighlights item={item} patch={patch} onSelectPath={onSelectPath} sectionId={section.id} /></>;
    case "feedback":
      return <><TextEditor label="Tên hiển thị" value={item.title} onChange={title => patch({ title })} /><div className="visual-field-grid two"><TextEditor label="Overall / nhãn thành tích" value={item.score} onChange={score => patch({ score })} /><TextEditor label="Điểm kỹ năng" value={item.subScore} onChange={subScore => patch({ subScore })} /></div><TextEditor label="Trích dẫn / nội dung bổ sung" value={item.description} multiline onChange={description => patch({ description })} /><TextEditor label="Badge" value={item.badge} onChange={badge => patch({ badge })} />{itemMedia(item, patch)}</>;
    case "consultation":
      return <><SelectEditor label="Loại nội dung" value={item.badge} onChange={badge => patch({ badge })} options={[{ value: "guarantee", label: "Quyền lợi" }, { value: "contact", label: "Thông tin liên hệ" }, { value: "form-copy", label: "Tiêu đề form" }, { value: "field", label: "Nhãn trường form" }]} /><TextEditor label={item.badge === "field" ? "Nhãn trường" : "Tiêu đề"} value={item.title} onChange={title => patch({ title })} /><TextEditor label={item.badge === "field" ? "Placeholder" : "Giá trị / mô tả ngắn"} value={item.badge === "contact" ? item.value : item.subtitle} onChange={value => patch(item.badge === "contact" ? { value } : { subtitle: value })} /><TextEditor label="Helper text / mô tả" value={item.description} multiline onChange={description => patch({ description })} />{item.badge === "field" && <TextEditor label="Field key (được bảo vệ)" value={item.value} onChange={() => undefined} disabled hint="Khóa nghiệp vụ; không thể đổi trong CMS." />}</>;
    case "footer":
      return <><TextEditor label="Nhãn" value={item.title} onChange={title => patch({ title })} /><TextEditor label="Giá trị" value={item.value} onChange={value => patch({ value })} /><TextEditor label="Liên kết" value={item.href} onChange={href => patch({ href })} /></>;
    default:
      return <><TextEditor label="Tiêu đề" value={item.title} onChange={title => patch({ title })} /><TextEditor label="Nhãn phụ / band range" value={item.subtitle} onChange={subtitle => patch({ subtitle })} /><TextEditor label="Mô tả" value={item.description} multiline onChange={description => patch({ description })} /><div className="visual-field-grid two"><TextEditor label="Badge" value={item.badge} onChange={badge => patch({ badge })} /><TextEditor label="Biểu tượng" value={item.icon} onChange={icon => patch({ icon })} /></div>{section.component === "benefits" && itemMedia(item, patch)}</>;
  }
}

const listTitles: Partial<Record<LandingSection["component"], string>> = {
  header: "Điều hướng", hero: "Điểm nổi bật", statistics: "Chỉ số", about: "Phương pháp học tập",
  benefits: "Thẻ quyền lợi", courses: "Khóa học hiển thị", roadmap: "Giai đoạn đào tạo",
  teachers: "Giảng viên hiển thị", feedback: "Thành tích & phản hồi", consultation: "Quyền lợi tư vấn", footer: "Liên kết & liên hệ",
};

export function SectionSpecificEditor({ section, selectedPath, onPatch, onBack, onSelectPath }: { section: LandingSection; selectedPath: string; onPatch: (patch: Partial<LandingSection>) => void; onBack: () => void; onSelectPath: (path: string) => void }) {
  const meta = landingSectionRegistry[section.component];
  const selectedItemId = useMemo(() => {
    const parts = selectedPath.split(".");
    const index = parts.indexOf("items");
    return index >= 0 ? parts[index + 1] : undefined;
  }, [selectedPath]);
  const selectedFlexibleId = useMemo(() => {
    const parts = selectedPath.split(".");
    const marker = Math.max(parts.lastIndexOf("flexibleContent"), parts.lastIndexOf("items"));
    return selectedPath.includes(".flexibleContent.") && marker >= 0 ? parts[marker + 1] : undefined;
  }, [selectedPath]);
  const selectedFlexibleItem = selectedFlexibleId ? findFlexibleItem(section.flexibleContent, selectedFlexibleId) : null;
  const isHeaderless = section.component === "statistics";
  const supportsEyebrow = !["header", "statistics", "footer"].includes(section.component);
  const supportsImage = ["header", "hero", "about", "benefits", "footer"].includes(section.component);
  const supportsCta = ["header", "hero", "courses", "teachers", "consultation"].includes(section.component);

  if (selectedFlexibleItem) {
    const patchItem = (patch: Partial<LandingItem>) => onPatch({ flexibleContent: patchFlexibleItem(section.flexibleContent, selectedFlexibleItem.id, patch) });
    return <div className="visual-properties">
      <div className="visual-properties-head"><button type="button" onClick={() => onSelectPath(section.id)}><ArrowLeft size={16} /> {section.label}</button><span>Component linh hoạt</span></div>
      <div className="visual-properties-scroll">
        <div className="visual-object-summary"><div><span>{selectedFlexibleItem.kind.toUpperCase()} · SCHEMA V{section.schemaVersion}</span><strong>{selectedFlexibleItem.title || "Component chưa đặt tên"}</strong><small>Stable ID: {selectedFlexibleItem.id}</small></div><VisibilityEditor value={selectedFlexibleItem.enabled} onChange={enabled => patchItem({ enabled })} /></div>
        <nav className="visual-content-breadcrumb"><button type="button" onClick={() => onSelectPath(section.id)}>Trang</button><span>/</span><button type="button" onClick={() => onSelectPath(section.id)}>{section.label}</button><span>/</span><strong>{selectedFlexibleItem.title || selectedFlexibleItem.kind}</strong></nav>
        <EditorGroup title="Nội dung" open>
          {selectedFlexibleItem.kind !== "image" && <TextEditor label="Tiêu đề" value={selectedFlexibleItem.title} onChange={title => patchItem({ title })} />}
          {["text", "card"].includes(selectedFlexibleItem.kind) && <TextEditor label="Mô tả" value={selectedFlexibleItem.description} multiline onChange={description => patchItem({ description })} />}
          {selectedFlexibleItem.kind === "button" && <TextEditor label="Liên kết / anchor" value={selectedFlexibleItem.href} onChange={href => patchItem({ href })} />}
          {["image", "card"].includes(selectedFlexibleItem.kind) && <><MediaPicker label="Hình ảnh" value={selectedFlexibleItem.mediaPath} alt={selectedFlexibleItem.altText} onChange={mediaPath => patchItem({ mediaPath })} onAltChange={altText => patchItem({ altText })} /><ImageSettingsEditor path={selectedFlexibleItem.mediaPath} value={selectedFlexibleItem.layout} onChange={layout => patchItem({ layout })} /></>}
        </EditorGroup>
        {selectedFlexibleItem.kind === "container" && <EditorGroup title="Container" open><SelectEditor label="Kiểu container" value={selectedFlexibleItem.layout.containerLayout} onChange={containerLayout => patchItem({ layout: { ...selectedFlexibleItem.layout, containerLayout: containerLayout as LandingItem["layout"]["containerLayout"] } })} options={[{ value: "vertical", label: "Vertical Stack" }, { value: "horizontal", label: "Horizontal Row" }, { value: "grid", label: "Responsive Grid" }, { value: "two-column", label: "Two-column Layout" }, { value: "image-text", label: "Image and Text Group" }]} /><SelectEditor label="Khoảng cách" value={selectedFlexibleItem.layout.gap} onChange={gap => patchItem({ layout: { ...selectedFlexibleItem.layout, gap: gap as LandingItem["layout"]["gap"] } })} options={[{ value: "small", label: "Nhỏ" }, { value: "medium", label: "Vừa" }, { value: "large", label: "Lớn" }]} /></EditorGroup>}
        <EditorGroup title="Bố cục" open><ResponsiveLayoutEditor value={selectedFlexibleItem.layout} onChange={layout => patchItem({ layout })} allowAspect={selectedFlexibleItem.kind !== "text" && selectedFlexibleItem.kind !== "button"} /></EditorGroup>
      </div>
    </div>;
  }

  return <div className="visual-properties">
    <div className="visual-properties-head"><button type="button" onClick={onBack}><ArrowLeft size={16} /> Cấu trúc</button><span>{meta.label}</span></div>
    <div className="visual-properties-scroll">
      <div className="visual-object-summary"><div><span>{section.component.toUpperCase()} · SCHEMA V{section.schemaVersion}</span><strong>{section.label}</strong><small>{meta.description}</small></div><VisibilityEditor value={section.enabled} onChange={enabled => onPatch({ enabled })} /></div>
      <nav className="visual-content-breadcrumb"><button type="button" onClick={() => onSelectPath(section.id)}>Trang</button><span>/</span><strong>{selectedItemId ? section.items.find(item => item.id === selectedItemId)?.title || "Mục nội dung" : section.label}</strong></nav>

      <EditorGroup title="Nội dung" open>
        <TextEditor label="Tên quản trị" value={section.label} onChange={label => onPatch({ label })} />
        {!isHeaderless && <>{supportsEyebrow && <TextEditor label="Nhãn nhỏ" value={section.eyebrow} onChange={eyebrow => onPatch({ eyebrow })} />}<TextEditor label={section.component === "header" || section.component === "footer" ? "Tên thương hiệu" : "Tiêu đề"} value={section.title} onChange={title => onPatch({ title })} />{section.component === "hero" && <TextEditor label="Phần chữ nhấn mạnh" value={section.titleAccent} onChange={titleAccent => onPatch({ titleAccent })} hint="Được render bằng kiểu chữ nhấn mạnh, không gộp vào tiêu đề thường." />}<TextEditor label={section.component === "header" ? "Dòng mô tả thương hiệu" : "Mô tả"} value={section.description} multiline onChange={description => onPatch({ description })} /></>}
        {supportsCta && <><LinkEditor label="Nút chính" value={section.primaryCta} onChange={primaryCta => onPatch({ primaryCta })} />{section.component === "hero" && <LinkEditor label="Nút phụ" value={section.secondaryCta} onChange={secondaryCta => onPatch({ secondaryCta })} />}</>}
        {supportsImage && <><MediaPicker label="Hình ảnh section" value={section.mediaPath} alt={section.mediaAlt} onChange={mediaPath => onPatch({ mediaPath })} onAltChange={mediaAlt => onPatch({ mediaAlt })} /><ImageSettingsEditor path={section.mediaPath} value={section.layout} onChange={layout => onPatch({ layout })} /></>}
      </EditorGroup>

      <EditorGroup title={listTitles[section.component] ?? "Danh sách"} count={section.items.length} open={Boolean(selectedItemId)}>
        <RepeaterEditor title={listTitles[section.component] ?? "Danh sách"} items={section.items} selectedItemId={selectedItemId} onChange={items => onPatch({ items })} onSelect={id => onSelectPath(`${section.id}.items.${id}`)} renderFields={(item, patch) => <ItemFields section={section} item={item} patch={patch} onSelectPath={onSelectPath} />} />
      </EditorGroup>

      <EditorGroup title="Bố cục">
        <SelectEditor label="Khoảng cách section" value={section.settings.spacing} onChange={spacing => onPatch({ settings: { ...section.settings, spacing: spacing as LandingSection["settings"]["spacing"] } })} options={[{ value: "compact", label: "Gọn" }, { value: "normal", label: "Tiêu chuẩn" }, { value: "spacious", label: "Rộng" }]} />
        <ResponsiveLayoutEditor value={section.layout} onChange={layout => onPatch({ layout })} />
      </EditorGroup>

      <EditorGroup title="Cài đặt">
        <div className="visual-protected-note"><LockKey size={18} /><div><strong>Logic hệ thống được bảo vệ</strong><p>{section.component === "consultation" ? "Field keys, required fields, validation và workflow tiếp nhận Lead không thể thay đổi tại đây." : section.component === "header" ? "Authentication, account menu và phân quyền không thuộc dữ liệu CMS." : "Editor chỉ cung cấp thuộc tính mà renderer hỗ trợ; không cho phép CSS tùy ý."}</p></div></div>
        <div className="visual-definition-meta"><span><TextT /> {meta.supportedComponents.length} loại component</span><span><Path /> Stable content path</span><span><ToggleRight /> {section.enabled ? "Hiển thị" : "Ẩn"}</span><span><Info /> CMS-owned + references</span></div>
      </EditorGroup>
    </div>
  </div>;
}
