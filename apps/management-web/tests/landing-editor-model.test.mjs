import assert from "node:assert/strict";
import test from "node:test";
import { normalizeLandingContent } from "@ielts/contracts/landing-cms";
import {
  canAcceptLandingChild,
  createLandingItem,
  createSection,
  currentLandingDraft,
  draftFromPage,
  editableFingerprint,
  insertLandingComponent,
  moveLandingComponent,
  moveLandingItem,
  moveLandingSection,
  updateLandingLayoutAtPath,
  updateLandingRichTextAtPath,
  updateLandingTextAtPath,
} from "../src/features/cms/landingEditorModel.ts";

test("landing draft starts with every supported section in public order", () => {
  const draft = currentLandingDraft();
  assert.deepEqual(draft.sections.map((section) => section.component), [
    "header", "hero", "statistics", "about", "benefits", "courses", "roadmap", "teachers", "feedback", "consultation", "footer",
  ]);
  assert.equal(new Set(draft.sections.map((section) => section.id)).size, 11);
});

test("CMS payload parsing keeps order, visibility and repeater defaults", () => {
  const draft = draftFromPage({
    id: "page-1",
    slug: "trang-chu",
    title: "Trang chủ",
    excerpt: null,
    content: { sections: [
      { id: "roadmap", type: "feature", label: "Lộ trình", title: "Roadmap", enabled: false },
      { id: "hero", type: "hero", title: "Hero", enabled: true },
    ] },
    seoMetadata: {},
    status: "PUBLISHED",
    publishedAt: null,
    createdBy: null,
    updatedBy: null,
    createdAt: "2026-11-27T00:00:00Z",
    updatedAt: "2026-11-27T00:00:00Z",
    hasUnpublishedChanges: true,
  });

  assert.deepEqual(draft.sections.slice(0, 4).map((section) => section.component), ["header", "roadmap", "hero", "statistics"]);
  assert.equal(draft.sections.find(section => section.component === "roadmap").enabled, false);
  assert.equal(draft.sections.find(section => section.component === "roadmap").items.length, 4);
  assert.equal(draft.hasUnpublishedChanges, true);
});

test("v1 migration retains copy and upgrades string CTA without losing defaults", () => {
  const draft = draftFromPage({
    id: "page-2", slug: "trang-chu", title: "Trang chủ", excerpt: null,
    content: { sections: [{ id: "hero", component: "hero", title: "Tiêu đề đã sửa", primaryCta: "Đăng ký ngay", items: [{ id: "stable", title: "Giữ ID" }] }] },
    seoMetadata: {}, status: "DRAFT", publishedAt: null, createdBy: null, updatedBy: null,
    createdAt: "2026-11-27T00:00:00Z", updatedAt: "2026-11-27T00:00:00Z", hasUnpublishedChanges: false,
  });
  const hero = draft.sections.find(section => section.component === "hero");
  assert.equal(hero.title, "Tiêu đề đã sửa");
  assert.equal(hero.primaryCta.label, "Đăng ký ngay");
  assert.equal(hero.items[0].id, "stable");
  assert.ok(draft.sections.some(section => section.component === "footer"));
});

test("duplicated section instances keep a canonical renderer component", () => {
  const section = createSection("about", "about-copy");
  assert.equal(section.id, "about-copy");
  assert.equal(section.component, "about");
});

test("dirty fingerprint ignores publication metadata but tracks editable content", () => {
  const draft = currentLandingDraft();
  const published = { ...draft, status: "PUBLISHED", updatedAt: "2026-11-27T01:00:00Z" };
  const edited = { ...draft, sections: draft.sections.map((section, index) => index === 0 ? { ...section, title: "Tiêu đề mới" } : section) };
  assert.equal(editableFingerprint(draft), editableFingerprint(published));
  assert.notEqual(editableFingerprint(draft), editableFingerprint(edited));
});

test("inline text updates stable section and item paths without mutating the source", () => {
  const draft = currentLandingDraft();
  const hero = draft.sections.find(section => section.id === "hero");
  const itemId = hero.items[0].id;
  const titleChanged = updateLandingTextAtPath(draft, "hero.title", "Tiêu đề trực tiếp");
  const itemChanged = updateLandingTextAtPath(titleChanged, `hero.items.${itemId}.title`, "Quyền lợi mới");
  assert.notEqual(titleChanged, draft);
  assert.equal(draft.sections.find(section => section.id === "hero").title, "Cast the Spells");
  assert.equal(itemChanged.sections.find(section => section.id === "hero").title, "Tiêu đề trực tiếp");
  assert.equal(itemChanged.sections.find(section => section.id === "hero").items[0].title, "Quyền lợi mới");
  assert.equal(updateLandingTextAtPath(draft, "hero.mediaPath", "không hợp lệ"), draft);
});

test("section reorder keeps header and footer protected", () => {
  const draft = currentLandingDraft();
  const moved = moveLandingSection(draft, "about", "hero");
  assert.deepEqual(moved.sections.slice(0, 3).map(section => section.id), ["header", "about", "hero"]);
  assert.equal(moveLandingSection(draft, "header", "hero"), draft);
  const beforeFooter = moveLandingSection(draft, "about", "footer");
  assert.deepEqual(beforeFooter.sections.slice(-2).map(section => section.id), ["about", "footer"]);
  assert.equal(moveLandingSection(draft, "about", "header"), draft);
});

test("item reorder only changes the selected section", () => {
  const draft = currentLandingDraft();
  const hero = draft.sections.find(section => section.id === "hero");
  const moved = moveLandingItem(draft, "hero", hero.items[2].id, hero.items[0].id);
  assert.deepEqual(moved.sections.find(section => section.id === "hero").items.map(item => item.id), [hero.items[2].id, hero.items[0].id, hero.items[1].id]);
  assert.deepEqual(moved.sections.find(section => section.id === "about").items, draft.sections.find(section => section.id === "about").items);
  const movedForward = moveLandingItem(draft, "hero", hero.items[0].id, hero.items[2].id);
  assert.deepEqual(movedForward.sections.find(section => section.id === "hero").items.map(item => item.id), [hero.items[1].id, hero.items[0].id, hero.items[2].id]);
});

test("schema v3 migration adds safe layout, rich text and flexible content defaults", () => {
  const draft = draftFromPage({
    id: "legacy", slug: "trang-chu", title: "Trang chủ", excerpt: null,
    content: { schemaVersion: 2, sections: [{
      id: "hero", component: "hero", title: "Nội dung cũ", enabled: false,
      mediaPath: "/api/files/hero.png",
      items: [
        { id: "second", title: "Mục 2", mediaPath: "/api/files/second.png" },
        { id: "first", title: "Mục 1", mediaPath: "/api/files/first.png" },
      ],
    }] },
    seoMetadata: {}, status: "DRAFT", publishedAt: null, createdBy: null, updatedBy: null,
    createdAt: "2026-11-27T00:00:00Z", updatedAt: "2026-11-27T00:00:00Z", hasUnpublishedChanges: false,
  });
  const hero = draft.sections.find(section => section.component === "hero");
  assert.equal(hero.schemaVersion, 3);
  assert.equal(hero.layout.widthPercent, 100);
  assert.equal(hero.layout.borderRadius, "inherit");
  assert.deepEqual(hero.flexibleContent, []);
  assert.deepEqual(hero.richText, {});
  assert.equal(hero.title, "Nội dung cũ");
  assert.equal(hero.enabled, false);
  assert.equal(hero.mediaPath, "/api/files/hero.png");
  assert.deepEqual(hero.items.map(item => item.id), ["second", "first"]);
  assert.deepEqual(hero.items.map(item => item.mediaPath), ["/api/files/second.png", "/api/files/first.png"]);
});

test("schema validation removes arbitrary rich-text links and clamps responsive values", () => {
  const content = normalizeLandingContent({ sections: [{
    id: "hero", component: "hero", layout: { widthPercent: 999, maxWidth: -50, columnSpan: 99 },
    richText: { title: { type: "doc", blocks: [{ type: "heading-1", align: "center", runs: [{ text: "An toàn", marks: [
      { type: "link", value: "javascript:alert(1)" }, { type: "color", value: "red" }, { type: "bold" },
      { type: "unknown-mark" },
    ] }] }] } },
  }] });
  const hero = content.sections.find(section => section.component === "hero");
  assert.equal(hero.layout.widthPercent, 100);
  assert.equal(hero.layout.maxWidth, 0);
  assert.equal(hero.layout.columnSpan, 12);
  assert.deepEqual(hero.richText.title.blocks[0].runs[0].marks, [{ type: "bold" }]);
});

test("responsive resize is immutable and clamps through normalized persistence", () => {
  const draft = currentLandingDraft();
  const changed = updateLandingLayoutAtPath(draft, "hero", { widthPercent: 72, maxWidth: 1080, aspectRatio: "16/9" });
  assert.equal(draft.sections.find(section => section.id === "hero").layout.widthPercent, 100);
  assert.equal(changed.sections.find(section => section.id === "hero").layout.widthPercent, 72);
  assert.equal(changed.sections.find(section => section.id === "hero").layout.aspectRatio, "16/9");
});

test("rich text transaction stores structured marks and keeps a plain-text fallback", () => {
  const draft = currentLandingDraft();
  const document = { type: "doc", blocks: [{ type: "heading-1", align: "left", runs: [
    { text: "Cast the Spells, ", marks: [{ type: "bold" }] },
    { text: "Claim the Band", marks: [{ type: "italic" }, { type: "color", value: "#93465b" }] },
  ] }] };
  const changed = updateLandingRichTextAtPath(draft, "hero.title", document);
  const hero = changed.sections.find(section => section.id === "hero");
  assert.equal(hero.title, "Cast the Spells, Claim the Band");
  assert.deepEqual(hero.richText.title, document);
  assert.deepEqual(draft.sections.find(section => section.id === "hero").richText, {});
});

test("flexible containers accept compatible components and reject business items", () => {
  const draft = currentLandingDraft();
  const container = createLandingItem("container", { title: "Grid", layout: { ...createLandingItem("container").layout, containerLayout: "grid", columnSpan: 12 } });
  const insertedContainer = insertLandingComponent(draft, "about", container);
  assert.equal(insertedContainer.accepted, true);
  const text = createLandingItem("text", { title: "Nội dung thật" });
  const insertedText = insertLandingComponent(insertedContainer.draft, insertedContainer.selectedPath, text);
  assert.equal(insertedText.accepted, true);
  assert.equal(insertedText.draft.sections.find(section => section.id === "about").flexibleContent[0].items[0].title, "Nội dung thật");
  assert.equal(canAcceptLandingChild(container, createLandingItem("auto")).accepted, false);
  assert.equal(insertLandingComponent(draft, "consultation", text).accepted, false);
});

test("cross-container drag moves stable IDs and invalid drop leaves draft untouched", () => {
  const draft = currentLandingDraft();
  const first = createLandingItem("container", { title: "A", layout: { ...createLandingItem("container").layout, containerLayout: "vertical" } });
  const second = createLandingItem("container", { title: "B", layout: { ...createLandingItem("container").layout, containerLayout: "grid" } });
  const one = insertLandingComponent(draft, "benefits", first);
  const two = insertLandingComponent(one.draft, "benefits", second);
  const card = createLandingItem("card", { title: "Thẻ cần chuyển" });
  const withCard = insertLandingComponent(two.draft, one.selectedPath, card);
  const moved = moveLandingComponent(withCard.draft, withCard.selectedPath, two.selectedPath);
  assert.equal(moved.accepted, true);
  const benefits = moved.draft.sections.find(section => section.id === "benefits");
  assert.equal(benefits.flexibleContent[0].items.length, 0);
  assert.equal(benefits.flexibleContent[1].items[0].id, card.id);
  const invalid = moveLandingComponent(moved.draft, moved.selectedPath, "consultation");
  assert.equal(invalid.accepted, false);
  assert.equal(invalid.draft, moved.draft);
});
