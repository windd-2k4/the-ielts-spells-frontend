import { type CmsPage, type PublishStatus } from "@ielts/contracts";
import {
  defaultLandingLayout, defaultLandingSections, normalizeLandingContent,
  type LandingComponentKind, type LandingItem, type LandingLayout, type LandingRichTextDocument,
  type LandingSection, type LandingSectionKey,
} from "@ielts/contracts/landing-cms";

export type { LandingItem, LandingSection, LandingSectionKey } from "@ielts/contracts/landing-cms";

export type PageDraft = {
  id: string | null; slug: string; title: string; excerpt: string; status: PublishStatus;
  updatedAt: string | null; hasUnpublishedChanges: boolean; sections: LandingSection[]; seoMetadata: Record<string, unknown>;
};

type SectionDefinition = {
  label: string; description: string; type: string; singleton: boolean; editable: boolean;
  supportedComponents: string[]; layoutVariants: string[];
};

export const landingSectionRegistry: Record<LandingSectionKey, SectionDefinition> = {
  header: { label: "Đầu trang", description: "Logo, điều hướng và CTA khách", type: "navigation", singleton: true, editable: true, supportedComponents: ["brand", "navigation", "guestCta"], layoutVariants: ["default"] },
  hero: { label: "Hero trang chủ", description: "Thông điệp, lợi ích, CTA và hình ảnh chính", type: "hero", singleton: true, editable: true, supportedComponents: ["eyebrow", "heading", "description", "highlights", "buttons", "image"], layoutVariants: ["default", "image-left"] },
  statistics: { label: "Thống kê nổi bật", description: "Các chỉ số tạo niềm tin", type: "statistics", singleton: false, editable: true, supportedComponents: ["metric"], layoutVariants: ["strip", "cards"] },
  about: { label: "Giới thiệu", description: "Hình ảnh và phương pháp học tập", type: "feature", singleton: false, editable: true, supportedComponents: ["header", "image", "feature"], layoutVariants: ["image-left", "image-right"] },
  benefits: { label: "Quyền lợi học viên", description: "Các quyền lợi và nội dung chi tiết", type: "feature", singleton: false, editable: true, supportedComponents: ["header", "benefitCard"], layoutVariants: ["default"] },
  courses: { label: "Khóa học", description: "Tham chiếu khóa học và nội dung quảng bá", type: "courses", singleton: false, editable: true, supportedComponents: ["header", "filters", "courseCard"], layoutVariants: ["cards"] },
  roadmap: { label: "Lộ trình đào tạo", description: "Các giai đoạn học tập", type: "roadmap", singleton: false, editable: true, supportedComponents: ["header", "stage"], layoutVariants: ["timeline", "cards"] },
  teachers: { label: "Đội ngũ giảng viên", description: "Tham chiếu nhân sự và hồ sơ công khai", type: "teachers", singleton: false, editable: true, supportedComponents: ["header", "teacherCard", "commitment", "cta"], layoutVariants: ["master-detail"] },
  feedback: { label: "Thành tích & phản hồi", description: "Kết quả học viên, ảnh phản hồi và triết lý", type: "social-proof", singleton: false, editable: true, supportedComponents: ["header", "achievement", "feedback", "philosophy"], layoutVariants: ["gallery"] },
  consultation: { label: "Tư vấn miễn phí", description: "Nội dung form; khóa nghiệp vụ được bảo vệ", type: "consultation", singleton: true, editable: true, supportedComponents: ["header", "guarantees", "contact", "formCopy"], layoutVariants: ["split"] },
  footer: { label: "Chân trang", description: "Thương hiệu, liên kết, liên hệ và pháp lý", type: "footer", singleton: true, editable: true, supportedComponents: ["brand", "navigation", "social", "contact", "legal"], layoutVariants: ["default"] },
};

export function createSection(component: LandingSectionKey, id: string = component): LandingSection {
  const fallback = defaultLandingSections.find(section => section.component === component);
  if (!fallback) throw new Error(`Không có section mặc định cho ${component}`);
  return { ...structuredClone(fallback), id };
}

export function sectionsFromContent(content: Record<string, unknown>): LandingSection[] {
  return normalizeLandingContent(content).sections;
}

export function draftFromPage(page: CmsPage): PageDraft {
  return { id: page.id, slug: page.slug, title: page.title, excerpt: page.excerpt ?? "", status: page.status, updatedAt: page.updatedAt, hasUnpublishedChanges: page.hasUnpublishedChanges, sections: sectionsFromContent(page.content), seoMetadata: page.seoMetadata ?? {} };
}

export function currentLandingDraft(): PageDraft {
  return { id: null, slug: "trang-chu", title: "Trang chủ IELTS", excerpt: "Chinh phục IELTS bằng một lộ trình rõ ràng, phương pháp học thuật tinh gọn và sự đồng hành sát sao.", status: "DRAFT", updatedAt: null, hasUnpublishedChanges: false, sections: normalizeLandingContent({}).sections, seoMetadata: {} };
}

export function editableFingerprint(draft: PageDraft | null): string {
  return draft ? JSON.stringify({ slug: draft.slug, title: draft.title, excerpt: draft.excerpt, sections: draft.sections, seoMetadata: draft.seoMetadata }) : "";
}

export function duplicateLandingItem(source: LandingItem): LandingItem {
  return { ...structuredClone(source), id: crypto.randomUUID(), items: source.items.map(duplicateLandingItem) };
}

export function createLandingItem(kind: LandingComponentKind, patch: Partial<LandingItem> = {}): LandingItem {
  return {
    id: crypto.randomUUID(), kind, title: "", subtitle: "", description: "", mediaPath: "", altText: "",
    icon: "check", badge: "", value: "", prefix: "", suffix: "", href: "", entityId: "", featured: false,
    enabled: true, score: "", subScore: "", detailMediaPath: "", items: [], layout: defaultLandingLayout(), richText: {},
    ...patch,
  };
}

type MutableLandingNode = LandingSection | LandingItem;
type ItemCollection = { owner: MutableLandingNode; key: "items" | "flexibleContent"; items: LandingItem[] };

function collectionAtPath(sections: LandingSection[], path: string): ItemCollection | null {
  const parts = path.split(".").filter(Boolean);
  const section = sections.find(candidate => candidate.id === parts[0]);
  if (!section) return null;
  if (parts.length === 1) return { owner: section, key: "flexibleContent", items: section.flexibleContent };
  let owner: MutableLandingNode = section;
  let index = 1;
  while (index < parts.length) {
    const key = parts[index];
    if (key !== "items" && key !== "flexibleContent") return null;
    if (index === parts.length - 1) {
      const items: LandingItem[] = key === "flexibleContent" && "flexibleContent" in owner ? owner.flexibleContent : owner.items;
      return { owner, key, items };
    }
    const items: LandingItem[] = key === "flexibleContent" && "flexibleContent" in owner ? owner.flexibleContent : owner.items;
    const child: LandingItem | undefined = items.find((item: LandingItem) => item.id === parts[index + 1]);
    if (!child) return null;
    owner = child;
    index += 2;
  }
  return { owner, key: "items", items: owner.items };
}

export function landingNodeAtPath(draft: PageDraft, path: string): MutableLandingNode | null {
  const parts = path.split(".").filter(Boolean);
  let node: MutableLandingNode | undefined = draft.sections.find(candidate => candidate.id === parts[0]);
  if (!node) return null;
  let index = 1;
  while (index < parts.length) {
    if (parts[index] !== "items" && parts[index] !== "flexibleContent") break;
    const collection: LandingItem[] = parts[index] === "flexibleContent" && "flexibleContent" in node ? node.flexibleContent : node.items;
    node = collection.find((item: LandingItem) => item.id === parts[index + 1]);
    if (!node) return null;
    index += 2;
  }
  return node;
}

export function updateLandingLayoutAtPath(draft: PageDraft, path: string, patch: Partial<LandingLayout>): PageDraft {
  const next = structuredClone(draft);
  const node = landingNodeAtPath(next, path.replace(/\.(mediaPath|detailMediaPath)$/, ""));
  if (!node) return draft;
  node.layout = { ...node.layout, ...patch };
  return next;
}

export function updateLandingNodeAtPath(draft: PageDraft, path: string, patch: Partial<LandingItem> | Partial<LandingSection>): PageDraft {
  const next = structuredClone(draft);
  const nodePath = path.replace(/\.(mediaPath|detailMediaPath)$/, "");
  const node = landingNodeAtPath(next, nodePath);
  if (!node) return draft;
  Object.assign(node, patch);
  return next;
}

export function updateLandingRichTextAtPath(draft: PageDraft, path: string, document: LandingRichTextDocument): PageDraft {
  const parts = path.split(".").filter(Boolean);
  const field = parts.at(-1) ?? "";
  if (!["title", "titleAccent", "description", "subtitle"].includes(field)) return draft;
  const next = structuredClone(draft);
  const node = landingNodeAtPath(next, parts.slice(0, -1).join("."));
  if (!node) return draft;
  node.richText = { ...node.richText, [field]: structuredClone(document) };
  const plain = document.blocks.map(block => block.runs.map(run => run.text).join("")).join("\n").trim();
  (node as unknown as Record<string, unknown>)[field] = plain;
  return next;
}

export type LandingDropResult = { draft: PageDraft; accepted: boolean; reason: string; selectedPath?: string };

const flexibleSections = new Set<LandingSectionKey>(["hero", "about", "benefits", "roadmap", "feedback"]);
export function sectionSupportsFlexibleContent(component: LandingSectionKey) {
  return flexibleSections.has(component);
}

export function canAcceptLandingChild(parent: LandingSection | LandingItem, child: LandingItem): { accepted: boolean; reason: string } {
  if (child.kind === "auto") return { accepted: false, reason: "Component nghiệp vụ không thể chuyển sang vùng nội dung linh hoạt." };
  if ("component" in parent) {
    return sectionSupportsFlexibleContent(parent.component)
      ? { accepted: true, reason: "" }
      : { accepted: false, reason: "Section này không hỗ trợ nội dung linh hoạt." };
  }
  if (parent.kind !== "container") return { accepted: false, reason: "Đích thả không phải container." };
  if (parent.items.length >= (parent.layout.containerLayout === "image-text" ? 2 : 12)) return { accepted: false, reason: "Container đã đạt số lượng component tối đa." };
  if (parent.layout.containerLayout === "image-text") {
    const hasImage = parent.items.some(item => item.kind === "image");
    const hasCopy = parent.items.some(item => ["text", "card"].includes(item.kind));
    if (child.kind === "image" && hasImage) return { accepted: false, reason: "Nhóm Ảnh + Văn bản chỉ cho phép một ảnh." };
    if (["text", "card"].includes(child.kind) && hasCopy) return { accepted: false, reason: "Nhóm Ảnh + Văn bản chỉ cho phép một khối nội dung." };
    if (!["image", "text", "card"].includes(child.kind)) return { accepted: false, reason: "Nhóm Ảnh + Văn bản chỉ nhận ảnh hoặc nội dung chữ." };
  }
  if (child.kind === "container" && parent.items.some(item => item.kind === "container")) return { accepted: false, reason: "Không hỗ trợ lồng container quá hai cấp." };
  return { accepted: true, reason: "" };
}

export function insertLandingComponent(draft: PageDraft, parentPath: string, item: LandingItem, index?: number): LandingDropResult {
  const next = structuredClone(draft);
  const parent = landingNodeAtPath(next, parentPath);
  if (!parent) return { draft, accepted: false, reason: "Không tìm thấy vùng chèn." };
  const compatibility = canAcceptLandingChild(parent, item);
  if (!compatibility.accepted) return { draft, accepted: false, reason: compatibility.reason };
  const collection = "component" in parent ? parent.flexibleContent : parent.items;
  collection.splice(Math.max(0, Math.min(collection.length, index ?? collection.length)), 0, item);
  const collectionKey = "component" in parent ? "flexibleContent" : "items";
  return { draft: next, accepted: true, reason: "", selectedPath: `${parentPath}.${collectionKey}.${item.id}` };
}

export function moveLandingComponent(draft: PageDraft, sourcePath: string, targetParentPath: string, index?: number): LandingDropResult {
  const sourceParts = sourcePath.split(".").filter(Boolean);
  const sourceId = sourceParts.at(-1);
  if (!sourceId || sourceParts.length < 3) return { draft, accepted: false, reason: "Component nguồn không hợp lệ." };
  const next = structuredClone(draft);
  const sourceCollectionPath = sourceParts.slice(0, -1).join(".");
  const sourceCollection = collectionAtPath(next.sections, sourceCollectionPath);
  const targetParent = landingNodeAtPath(next, targetParentPath);
  if (!sourceCollection || !targetParent) return { draft, accepted: false, reason: "Không tìm thấy nguồn hoặc đích thả." };
  const sourceIndex = sourceCollection.items.findIndex(item => item.id === sourceId);
  if (sourceIndex < 0) return { draft, accepted: false, reason: "Không tìm thấy component nguồn." };
  const item = sourceCollection.items[sourceIndex];
  const compatibility = canAcceptLandingChild(targetParent, item);
  if (!compatibility.accepted) return { draft, accepted: false, reason: compatibility.reason };
  sourceCollection.items.splice(sourceIndex, 1);
  const targetCollection = "component" in targetParent ? targetParent.flexibleContent : targetParent.items;
  const adjustedIndex = targetCollection === sourceCollection.items && typeof index === "number" && sourceIndex < index ? index - 1 : index;
  targetCollection.splice(Math.max(0, Math.min(targetCollection.length, adjustedIndex ?? targetCollection.length)), 0, item);
  const targetKey = "component" in targetParent ? "flexibleContent" : "items";
  return { draft: next, accepted: true, reason: "", selectedPath: `${targetParentPath}.${targetKey}.${item.id}` };
}

export function changeLandingComponent(draft: PageDraft, path: string, action: "duplicate" | "toggle" | "delete"): LandingDropResult {
  const parts = path.split(".").filter(Boolean);
  const id = parts.at(-1);
  if (!id || parts.length < 3) return { draft, accepted: false, reason: "Component không hợp lệ." };
  const next = structuredClone(draft);
  const collection = collectionAtPath(next.sections, parts.slice(0, -1).join("."));
  if (!collection) return { draft, accepted: false, reason: "Không tìm thấy container của component." };
  const index = collection.items.findIndex(item => item.id === id);
  if (index < 0) return { draft, accepted: false, reason: "Không tìm thấy component." };
  if (action === "delete") collection.items.splice(index, 1);
  if (action === "toggle") collection.items[index] = { ...collection.items[index], enabled: !collection.items[index].enabled };
  if (action === "duplicate") collection.items.splice(index + 1, 0, duplicateLandingItem(collection.items[index]));
  return { draft: next, accepted: true, reason: "" };
}

const inlineProperties = new Set(["eyebrow", "title", "titleAccent", "description", "subtitle", "badge", "value", "prefix", "suffix", "score", "subScore"]);

export function updateLandingTextAtPath(draft: PageDraft, path: string, value: string): PageDraft {
  const parts = path.split(".").filter(Boolean);
  const section = draft.sections.find(candidate => candidate.id === parts[0]);
  if (!section || parts.length < 2) return draft;
  const next = structuredClone(draft);
  const target = next.sections.find(candidate => candidate.id === parts[0]);
  if (!target) return draft;

  let node: LandingSection | LandingItem = target;
  let index = 1;
  while (parts[index] === "items" && parts[index + 1]) {
    const child: LandingItem | undefined = node.items.find((item: LandingItem) => item.id === parts[index + 1]);
    if (!child) return draft;
    node = child;
    index += 2;
  }
  const property = parts[index];
  if (property === "primaryCta" || property === "secondaryCta") {
    if ("primaryCta" in node) node[property] = { ...node[property], label: value };
    else return draft;
  } else if (inlineProperties.has(property) && property in node) {
    (node as unknown as Record<string, unknown>)[property] = value;
  } else if (!property && "title" in node) {
    node.title = value;
  } else return draft;
  return next;
}

export function moveLandingSection(draft: PageDraft, sourceId: string, targetId: string): PageDraft {
  if (sourceId === targetId || ["header", "footer"].includes(sourceId)) return draft;
  const sections = [...draft.sections];
  const source = sections.findIndex(section => section.id === sourceId);
  const target = sections.findIndex(section => section.id === targetId);
  if (source < 0 || target < 0 || sections[target].id === "header") return draft;
  const [entry] = sections.splice(source, 1);
  sections.splice(source < target ? target - 1 : target, 0, entry);
  return { ...draft, sections };
}

export function moveLandingItem(draft: PageDraft, sectionId: string, sourceId: string, targetId: string): PageDraft {
  if (sourceId === targetId) return draft;
  const section = draft.sections.find(candidate => candidate.id === sectionId);
  if (!section) return draft;
  const items = [...section.items];
  const source = items.findIndex(item => item.id === sourceId);
  const target = items.findIndex(item => item.id === targetId);
  if (source < 0 || target < 0) return draft;
  const [entry] = items.splice(source, 1);
  items.splice(source < target ? target - 1 : target, 0, entry);
  return { ...draft, sections: draft.sections.map(candidate => candidate.id === sectionId ? { ...candidate, items } : candidate) };
}
