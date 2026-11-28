export const LANDING_SCHEMA_VERSION = 3 as const;

export type LandingSectionKey =
  | "header" | "hero" | "statistics" | "about" | "benefits" | "courses"
  | "roadmap" | "teachers" | "feedback" | "consultation" | "footer";

export type LandingLink = { label: string; href: string; newTab?: boolean };

export type LandingComponentKind = "auto" | "text" | "image" | "button" | "card" | "container";
export type LandingContainerLayout = "none" | "vertical" | "horizontal" | "grid" | "two-column" | "image-text";
export type LandingTextAlignment = "left" | "center" | "right";
export type LandingObjectFit = "cover" | "contain";
export type LandingBorderRadius = "inherit" | "none" | "small" | "medium" | "large" | "pill";
export type LandingAspectRatio = "auto" | "1/1" | "4/3" | "3/2" | "16/9" | "21/9";

export type LandingLayout = {
  widthPercent: number;
  maxWidth: number;
  aspectRatio: LandingAspectRatio;
  columnSpan: number;
  alignment: LandingTextAlignment;
  objectFit: LandingObjectFit;
  objectPosition: string;
  borderRadius: LandingBorderRadius;
  containerLayout: LandingContainerLayout;
  gap: "small" | "medium" | "large";
};

export type LandingRichTextMark = { type: "bold" | "italic" | "underline" | "color" | "link"; value?: string };
export type LandingRichTextRun = { text: string; marks: LandingRichTextMark[] };
export type LandingRichTextBlock = { type: "paragraph" | "heading-1" | "heading-2" | "heading-3"; align: LandingTextAlignment; runs: LandingRichTextRun[] };
export type LandingRichTextDocument = { type: "doc"; blocks: LandingRichTextBlock[] };
export type LandingRichTextMap = Record<string, LandingRichTextDocument>;

export const defaultLandingLayout = (): LandingLayout => ({
  widthPercent: 100,
  maxWidth: 0,
  aspectRatio: "auto",
  columnSpan: 1,
  alignment: "left",
  objectFit: "cover",
  objectPosition: "50% 50%",
  borderRadius: "inherit",
  containerLayout: "none",
  gap: "medium",
});

/** A stable, JSON-safe component item. Fields are intentionally shared by editor primitives;
 * section definitions decide which subset is editable and rendered. */
export type LandingItem = {
  id: string;
  kind: LandingComponentKind;
  title: string;
  subtitle: string;
  description: string;
  mediaPath: string;
  altText: string;
  icon: string;
  badge: string;
  value: string;
  prefix: string;
  suffix: string;
  href: string;
  entityId: string;
  featured: boolean;
  enabled: boolean;
  score: string;
  subScore: string;
  detailMediaPath: string;
  items: LandingItem[];
  layout: LandingLayout;
  richText: LandingRichTextMap;
};

export type LandingSection = {
  id: string;
  component: LandingSectionKey;
  schemaVersion: number;
  type: string;
  label: string;
  eyebrow: string;
  title: string;
  titleAccent: string;
  description: string;
  primaryCta: LandingLink;
  secondaryCta: LandingLink;
  mediaPath: string;
  mediaAlt: string;
  enabled: boolean;
  items: LandingItem[];
  flexibleContent: LandingItem[];
  layout: LandingLayout;
  richText: LandingRichTextMap;
  settings: {
    layoutVariant: string;
    theme: string;
    alignment: "left" | "center" | "right";
    columns: number;
    spacing: "compact" | "normal" | "spacious";
    defaultFilter: string;
    imagePosition: string;
  };
};

export type LandingPageContent = { schemaVersion: number; sections: LandingSection[] };

const item = (id: string, patch: Partial<LandingItem>): LandingItem => ({
  id, kind: "auto", title: "", subtitle: "", description: "", mediaPath: "", altText: "", icon: "check",
  badge: "", value: "", prefix: "", suffix: "", href: "", entityId: "", featured: false,
  enabled: true, score: "", subScore: "", detailMediaPath: "", items: [], layout: defaultLandingLayout(), richText: {}, ...patch,
});

const section = (component: LandingSectionKey, label: string, type: string, patch: Partial<LandingSection> = {}): LandingSection => ({
  id: component, component, schemaVersion: LANDING_SCHEMA_VERSION, type, label, eyebrow: "", title: "",
  titleAccent: "", description: "", primaryCta: { label: "", href: "" }, secondaryCta: { label: "", href: "" },
  mediaPath: "", mediaAlt: "", enabled: true, items: [], flexibleContent: [], layout: defaultLandingLayout(), richText: {},
  settings: { layoutVariant: "default", theme: "brand", alignment: "center", columns: 4, spacing: "normal", defaultFilter: "all", imagePosition: "50% 50%" },
  ...patch,
});

export const defaultLandingSections: LandingSection[] = [
  section("header", "Đầu trang", "navigation", {
    title: "The IELTS Spells", description: "Học thuật kỳ diệu",
    primaryCta: { label: "Đăng ký tư vấn", href: "#consultation" },
    mediaPath: "/logo.jpg", mediaAlt: "The IELTS Spells",
    items: [
      item("nav-home", { title: "Trang chủ", href: "#hero" }), item("nav-about", { title: "Giới thiệu", href: "#about" }),
      item("nav-benefits", { title: "Quyền lợi", href: "#benefits" }), item("nav-courses", { title: "Khóa học", href: "#courses" }),
      item("nav-teachers", { title: "Giáo viên", href: "#teachers" }), item("nav-feedback", { title: "Feedback", href: "#feedback" }),
      item("nav-practice", { title: "Luyện đề", href: "/student/practice" }),
    ],
  }),
  section("hero", "Hero trang chủ", "hero", {
    eyebrow: "The IELTS Spells • Học Thuật Kỳ Diệu", title: "Cast the Spells", titleAccent: "Claim the Band",
    description: "Chinh phục IELTS bằng một lộ trình rõ ràng, kết hợp giữa phương pháp học thuật tinh gọn và sự hỗ trợ từ các giáo viên IELTS hàng đầu.",
    primaryCta: { label: "Tư Vấn & Test Đầu Vào", href: "#consultation" }, secondaryCta: { label: "Khám Phá Khóa Học", href: "#courses" },
    mediaPath: "/banner.png", mediaAlt: "Giảng viên IELTS Spells hướng dẫn học viên",
    items: [item("support", { title: "Hỗ Trợ Tận Tâm" }), item("teachers", { title: "Đội ngũ giảng viên chuyên nghiệp" }), item("small-class", { title: "Sỉ số nhóm nhỏ" })],
  }),
  section("statistics", "Thống kê nổi bật", "statistics", { items: [
    item("students", { icon: "users", value: "100", suffix: "+", title: "Học viên mới / tháng", description: "Hệ thống học viên tăng trưởng đều đặn" }),
    item("completion", { icon: "graduation", value: "88", suffix: "%", title: "Hoàn thành mục tiêu", description: "Đạt band cam kết sau lộ trình" }),
    item("highest", { icon: "trophy", value: "9.0", title: "Band điểm cao nhất", description: "Nhiều học viên đạt 8.0 - 9.0 Listening/Reading" }),
    item("lecturers", { icon: "teacher", value: "5", suffix: "+", title: "Giảng viên IELTS 8.0+", description: "100% có chứng chỉ sư phạm quốc tế" }),
  ] }),
  section("about", "Giới thiệu", "feature", {
    eyebrow: "Về The IELTS Spells", title: "Không chỉ học IELTS — bạn học cách tiến bộ",
    description: "Mỗi học viên đều sở hữu tiềm năng bứt phá. The IELTS Spells mang tới giải pháp tinh gọn bằng tư duy học thuật thực chất.",
    mediaPath: "/gioithieu.png", mediaAlt: "Phương pháp học tại The IELTS Spells",
    items: [item("placement", { title: "Đúng trình độ đầu vào", description: "Bài test xếp lớp 4 kỹ năng giúp xác định chính xác hổng kiến thức." }), item("method", { title: "Đúng phương pháp học thuật", description: "Tập trung vào bản chất ngôn ngữ và chiến thuật giải đề thông minh." }), item("progress", { title: "Theo dõi tiến độ liên tục", description: "Báo cáo điểm số và phản hồi chi tiết giúp thấy rõ sự tăng trưởng." })],
  }),
  section("benefits", "Quyền lợi học viên", "feature", {
    eyebrow: "Quyền Lợi Học Viên", title: "Đồng hành sát sao & theo dõi tiến độ học tập thực tế",
    description: "Trải nghiệm học tập minh bạch, nơi sự tiến bộ được đo lường chính xác và hỗ trợ liên tục.", mediaPath: "/kiemtratiendo.jpg",
    items: [item("progress-report", { title: "Theo dõi tiến độ", description: "Báo cáo chi tiết theo từng kỹ năng.", badge: "Minh bạch" }), item("feedback", { title: "Chấm chữa chuyên sâu", description: "Phản hồi sát bài làm và mục tiêu.", badge: "Cá nhân hóa" }), item("resources", { title: "Kho học liệu", description: "Tài liệu học thuật được cập nhật liên tục.", badge: "Độc quyền" })],
  }),
  section("courses", "Khóa học", "courses", {
    eyebrow: "Các Khóa Học IELTS", title: "Lộ trình thiết kế chuẩn cho từng mục tiêu", description: "Chọn khóa học phù hợp với xuất phát điểm và nhu cầu bứt phá của bạn.",
    primaryCta: { label: "Xem Chi Tiết Khóa Học", href: "#courses" }, settings: { layoutVariant: "cards", theme: "brand", alignment: "center", columns: 3, spacing: "normal", defaultFilter: "all", imagePosition: "50% 50%" },
    items: [],
  }),
  section("roadmap", "Lộ trình đào tạo", "roadmap", {
    eyebrow: "Lộ Trình Đào Tạo", title: "Hành trình bứt phá từ mất gốc đến Band điểm ước mơ", description: "Mỗi giai đoạn được thiết kế đồng bộ giúp bạn tự tin tiến bước.",
    items: [item("foundation", { title: "Xây nền (Foundation)", subtitle: "Level 4.0 - 5.0+", description: "Củng cố ngữ pháp ứng dụng, nạp từ vựng chủ đề và chuẩn hóa tư duy phát triển câu phức." }), item("skillset", { title: "Kỹ năng (Skillset)", subtitle: "Level 4.5 - 5.5", description: "Rèn tư duy Skimming/Scanning, nắm vững bố cục bài luận và phản xạ Speaking." }), item("strategies", { title: "Chiến thuật (Strategies)", subtitle: "Level 5.0 - 6.5+", description: "Làm chủ phương pháp né bẫy, nâng cấp cấu trúc câu phức và tự tin thảo luận." }), item("mastery", { title: "Bứt phá (Mastery)", subtitle: "Target 7.0 - 8.5", description: "Luyện bộ đề sát thực tế, chấm chữa chuyên sâu và thi thử dưới áp lực phòng thi." })],
  }),
  section("teachers", "Đội ngũ giảng viên", "teachers", {
    eyebrow: "Đội Ngũ Giảng Viên", title: "Gặp gỡ các pháp sư IELTS đồng hành", description: "100% giảng viên sở hữu IELTS 8.0 - 8.5+ Overall và trực tiếp theo sát lộ trình.",
    primaryCta: { label: "Tư Vấn Chọn Giảng Viên Phù Hợp", href: "#consultation" }, items: [],
  }),
  section("feedback", "Thành tích & phản hồi", "social-proof", {
    eyebrow: "Bảng Vàng Vinh Danh", title: "Tiến bộ được thể hiện bằng kết quả", description: "Câu chuyện thật từ các học viên đã luyện phép thành công.", items: [],
  }),
  section("consultation", "Tư vấn miễn phí", "consultation", {
    eyebrow: "Tư Vấn Miễn Phí", title: "Nhận tư vấn lộ trình & Test đầu vào 0đ", description: "Đội ngũ cố vấn đánh giá hổng kiến thức và đề xuất lộ trình tinh gọn nhất.",
    primaryCta: { label: "Đăng Ký Tư Vấn & Test Đầu Vào", href: "" },
    items: [
      item("guarantee-test", { badge: "guarantee", title: "Bài kiểm tra xếp lớp 4 kỹ năng chuẩn IDP/BC" }),
      item("guarantee-analysis", { badge: "guarantee", title: "Phân tích chi tiết điểm mạnh & hổng kiến thức" }),
      item("guarantee-material", { badge: "guarantee", title: "Tặng kèm bộ tài liệu từ vựng IELTS Spells độc quyền" }),
      item("contact-hotline", { badge: "contact", title: "Hotline Hỗ Trợ Direct:", value: "0374.253.258 (Ms. Jane) - 0382.715.051 (Ms. Linh Thuỷ)" }),
      item("form-heading", { badge: "form-copy", title: "Điền Thông Tin Tiếp Nhận Tư Vấn", description: "Cam kết bảo mật thông tin cá nhân 100%" }),
      item("field-fullName", { badge: "field", value: "fullName", title: "Họ và tên *", subtitle: "Ví dụ: Nguyễn Văn An" }),
      item("field-phone", { badge: "field", value: "phone", title: "Số điện thoại (Zalo) *", subtitle: "Ví dụ: 0988123456" }),
      item("field-email", { badge: "field", value: "email", title: "Email", subtitle: "email@example.com" }),
      item("field-currentBand", { badge: "field", value: "currentBand", title: "Band hiện tại", subtitle: "" }),
      item("field-targetBand", { badge: "field", value: "targetBand", title: "Band mục tiêu", subtitle: "" }),
      item("field-course", { badge: "field", value: "course", title: "Khóa học quan tâm", subtitle: "" }),
      item("field-notes", { badge: "field", value: "notes", title: "Nội dung cần tư vấn", subtitle: "Chia sẻ mục tiêu và khó khăn hiện tại của bạn..." }),
    ],
  }),
  section("footer", "Chân trang", "footer", {
    title: "The IELTS Spells", description: "Chinh phục IELTS bằng tư duy học thuật thực chất.", mediaPath: "/logo.jpg", mediaAlt: "The IELTS Spells",
    items: [item("facebook", { title: "Facebook", href: "https://facebook.com" }), item("youtube", { title: "YouTube", href: "https://youtube.com" }), item("email", { title: "Email", value: "theieltssspells101@gmail.com" }), item("hours", { title: "Giờ hỗ trợ", value: "08:00 - 22:00 (Thứ 2 - Chủ Nhật)" })],
  }),
];

export const defaultLandingContent = (): LandingPageContent => ({
  schemaVersion: LANDING_SCHEMA_VERSION,
  sections: defaultLandingSections.map(value => structuredClone(value)),
});

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, fallback = "") => typeof value === "string" ? value : fallback;
const finite = (value: unknown, fallback: number, min: number, max: number) => typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const oneOf = <T extends string>(value: unknown, values: readonly T[], fallback: T): T => typeof value === "string" && values.includes(value as T) ? value as T : fallback;

function normalizeLayout(value: unknown, fallback = defaultLandingLayout()): LandingLayout {
  const raw = isRecord(value) ? value : {};
  return {
    widthPercent: finite(raw.widthPercent, fallback.widthPercent, 10, 100),
    maxWidth: finite(raw.maxWidth, fallback.maxWidth, 0, 1920),
    aspectRatio: oneOf(raw.aspectRatio, ["auto", "1/1", "4/3", "3/2", "16/9", "21/9"] as const, fallback.aspectRatio),
    columnSpan: Math.round(finite(raw.columnSpan, fallback.columnSpan, 1, 12)),
    alignment: oneOf(raw.alignment, ["left", "center", "right"] as const, fallback.alignment),
    objectFit: oneOf(raw.objectFit, ["cover", "contain"] as const, fallback.objectFit),
    objectPosition: /^\d{1,3}%\s+\d{1,3}%$/.test(text(raw.objectPosition)) ? text(raw.objectPosition) : fallback.objectPosition,
    borderRadius: oneOf(raw.borderRadius, ["inherit", "none", "small", "medium", "large", "pill"] as const, fallback.borderRadius),
    containerLayout: oneOf(raw.containerLayout, ["none", "vertical", "horizontal", "grid", "two-column", "image-text"] as const, fallback.containerLayout),
    gap: oneOf(raw.gap, ["small", "medium", "large"] as const, fallback.gap),
  };
}

function normalizeRichText(value: unknown): LandingRichTextMap {
  if (!isRecord(value)) return {};
  const result: LandingRichTextMap = {};
  for (const [field, candidate] of Object.entries(value)) {
    if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(field) || !isRecord(candidate) || !Array.isArray(candidate.blocks)) continue;
    const blocks: LandingRichTextBlock[] = candidate.blocks.slice(0, 100).flatMap(block => {
      if (!isRecord(block) || !Array.isArray(block.runs)) return [];
      const runs: LandingRichTextRun[] = block.runs.slice(0, 500).flatMap(run => {
        if (!isRecord(run) || typeof run.text !== "string") return [];
        const marks = Array.isArray(run.marks) ? run.marks.slice(0, 10).flatMap(mark => {
          if (!isRecord(mark)) return [];
          const allowedTypes = ["bold", "italic", "underline", "color", "link"] as const;
          if (typeof mark.type !== "string" || !allowedTypes.includes(mark.type as (typeof allowedTypes)[number])) return [];
          const type = mark.type as (typeof allowedTypes)[number];
          const rawValue = text(mark.value);
          const safeValue = type === "color" ? (/^#[0-9a-f]{6}$/i.test(rawValue) ? rawValue : "") : type === "link" ? (/^(https?:\/\/|\/|#|mailto:)/i.test(rawValue) ? rawValue : "") : "";
          if ((type === "color" || type === "link") && !safeValue) return [];
          return [{ type, ...(safeValue ? { value: safeValue } : {}) } as LandingRichTextMark];
        }) : [];
        return [{ text: run.text.slice(0, 20000), marks }];
      });
      if (!runs.length) return [];
      return [{
        type: oneOf(block.type, ["paragraph", "heading-1", "heading-2", "heading-3"] as const, "paragraph"),
        align: oneOf(block.align, ["left", "center", "right"] as const, "left"),
        runs,
      }];
    });
    if (blocks.length) result[field] = { type: "doc", blocks };
  }
  return result;
}

function normalizeItem(value: unknown, fallback: LandingItem, index: number): LandingItem {
  const raw = isRecord(value) ? value : {};
  return {
    ...structuredClone(fallback), ...raw,
    id: text(raw.id, fallback.id || `item-${index + 1}`), kind: oneOf(raw.kind, ["auto", "text", "image", "button", "card", "container"] as const, fallback.kind), title: text(raw.title, fallback.title), subtitle: text(raw.subtitle, fallback.subtitle),
    description: text(raw.description, fallback.description), mediaPath: text(raw.mediaPath, fallback.mediaPath), altText: text(raw.altText, fallback.altText),
    icon: text(raw.icon, fallback.icon), badge: text(raw.badge, fallback.badge), value: text(raw.value, fallback.value), prefix: text(raw.prefix, fallback.prefix),
    suffix: text(raw.suffix, fallback.suffix), href: text(raw.href, fallback.href), entityId: text(raw.entityId, fallback.entityId),
    score: text(raw.score, fallback.score), subScore: text(raw.subScore, fallback.subScore), detailMediaPath: text(raw.detailMediaPath, fallback.detailMediaPath),
    featured: raw.featured === true, enabled: raw.enabled !== false,
    items: Array.isArray(raw.items) ? raw.items.map((child, childIndex) => normalizeItem(child, item(`item-${childIndex + 1}`, {}), childIndex)) : structuredClone(fallback.items),
    layout: normalizeLayout(raw.layout, fallback.layout),
    richText: normalizeRichText(raw.richText),
  };
}

function normalizeSection(source: Record<string, unknown>, fallback: LandingSection): LandingSection {
    const legacyPrimary = typeof source.primaryCta === "string" ? source.primaryCta : undefined;
    const legacySecondary = typeof source.secondaryCta === "string" ? source.secondaryCta : undefined;
    const sourceItems = Array.isArray(source.items) ? source.items : [];
    return {
      ...structuredClone(fallback), ...source,
      id: text(source.id, fallback.id), component: fallback.component, schemaVersion: LANDING_SCHEMA_VERSION,
      label: text(source.label, fallback.label), eyebrow: text(source.eyebrow, fallback.eyebrow), title: text(source.title, fallback.title),
      titleAccent: text(source.titleAccent, fallback.titleAccent), description: text(source.description, fallback.description),
      mediaPath: text(source.mediaPath, fallback.mediaPath), mediaAlt: text(source.mediaAlt, fallback.mediaAlt), enabled: source.enabled !== false,
      primaryCta: isRecord(source.primaryCta) ? { label: text(source.primaryCta.label), href: text(source.primaryCta.href), newTab: source.primaryCta.newTab === true } : { ...fallback.primaryCta, label: legacyPrimary ?? fallback.primaryCta.label },
      secondaryCta: isRecord(source.secondaryCta) ? { label: text(source.secondaryCta.label), href: text(source.secondaryCta.href), newTab: source.secondaryCta.newTab === true } : { ...fallback.secondaryCta, label: legacySecondary ?? fallback.secondaryCta.label },
      settings: { ...fallback.settings, ...(isRecord(source.settings) ? source.settings : {}) },
      items: sourceItems.length ? sourceItems.map((candidate, index) => normalizeItem(candidate, fallback.items[index] ?? item(`item-${index + 1}`, {}), index)) : structuredClone(fallback.items),
      flexibleContent: Array.isArray(source.flexibleContent) ? source.flexibleContent.map((candidate, index) => normalizeItem(candidate, item(`flex-${index + 1}`, {}), index)) : [],
      layout: normalizeLayout(source.layout, fallback.layout),
      richText: normalizeRichText(source.richText),
    } as LandingSection;
}

export function normalizeLandingContent(value: unknown): LandingPageContent {
  const raw = isRecord(value) ? value : {};
  const sources = Array.isArray(raw.sections) ? raw.sections.filter(isRecord) : [];
  const normalized = sources.flatMap(source => {
    const component = text(source.component, text(source.id)) as LandingSectionKey;
    const fallback = defaultLandingSections.find(candidate => candidate.component === component);
    return fallback ? [normalizeSection(source, fallback)] : [];
  });
  if (!normalized.length) return defaultLandingContent();
  const present = new Set(normalized.map(section => section.component));
  const missing = defaultLandingSections.filter(section => !present.has(section.component)).map(section => structuredClone(section));
  const header = missing.find(section => section.component === "header");
  const statistics = missing.find(section => section.component === "statistics");
  const footer = missing.find(section => section.component === "footer");
  const otherMissing = missing.filter(section => !["header", "statistics", "footer"].includes(section.component));
  if (header) normalized.unshift(header);
  if (statistics) {
    const heroIndex = normalized.findIndex(section => section.component === "hero");
    normalized.splice(heroIndex >= 0 ? heroIndex + 1 : Math.min(1, normalized.length), 0, statistics);
  }
  normalized.push(...otherMissing);
  if (footer) normalized.push(footer);
  return { schemaVersion: LANDING_SCHEMA_VERSION, sections: normalized };
}
