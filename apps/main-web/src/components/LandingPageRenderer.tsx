"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  defaultLandingContent, type LandingItem, type LandingLayout, type LandingRichTextDocument,
  type LandingRichTextMark, type LandingSection,
} from "@ielts/contracts/landing-cms";
import Navbar from "./Navbar";
import Hero from "./Hero";
import TrustStrip from "./TrustStrip";
import AboutSection from "./AboutSection";
import BenefitsSection from "./BenefitsSection";
import CoursesSection from "./CoursesSection";
import RoadmapSection from "./RoadmapSection";
import TeachersSection from "./TeachersSection";
import FeedbackSection from "./FeedbackSection";
import ConsultationForm from "./ConsultationForm";
import Footer from "./Footer";
import { LandingContentProvider } from "./LandingContentProvider";
import { LandingFlexibleContent } from "./LandingFlexibleContent";
import { parseLandingContent, type PublicLandingContent, type PublicLandingSection } from "@/lib/landingContent";

const sectionRegistry = {
  header: Navbar, hero: Hero, statistics: TrustStrip, about: AboutSection, benefits: BenefitsSection,
  courses: CoursesSection, roadmap: RoadmapSection, teachers: TeachersSection, feedback: FeedbackSection,
  consultation: ConsultationForm, footer: Footer,
} as const;
type SectionKey = keyof typeof sectionRegistry;
type InteractionMode = "edit" | "visual" | "clean";
type SelectionBox = { top: number; left: number; width: number; height: number };

const inlineProperties = new Set([
  "eyebrow", "title", "titleAccent", "description", "subtitle", "badge", "value", "prefix", "suffix", "score", "subScore",
  "primaryCta", "secondaryCta",
]);

function sectionKey(section: PublicLandingSection): SectionKey | null {
  return section.component in sectionRegistry ? section.component as SectionKey : null;
}

function allowedParentOrigin() {
  if (typeof document === "undefined" || !document.referrer) return "";
  try { return new URL(document.referrer).origin; } catch { return ""; }
}

function isInlinePath(path: string) {
  const property = path.split(".").at(-1) ?? "";
  return inlineProperties.has(property);
}

function postToEditor(message: Record<string, unknown>) {
  const parentOrigin = allowedParentOrigin();
  if (parentOrigin) window.parent.postMessage(message, parentOrigin);
}

function nodeAtPath(section: LandingSection, path: string): LandingSection | LandingItem | null {
  const parts = path.split(".").filter(Boolean);
  let node: LandingSection | LandingItem = section;
  let index = 1;
  while (index < parts.length) {
    if (parts[index] !== "items" && parts[index] !== "flexibleContent") break;
    const collection: LandingItem[] = parts[index] === "flexibleContent" && "flexibleContent" in node ? node.flexibleContent : node.items;
    const child: LandingItem | undefined = collection.find((item: LandingItem) => item.id === parts[index + 1]);
    if (!child) return null;
    node = child;
    index += 2;
  }
  return node;
}

function safeLink(value: string) {
  return /^(https?:\/\/|\/|#|mailto:)/i.test(value) ? value : "#";
}

function renderRichRun(run: { text: string; marks: LandingRichTextMark[] }): Node {
  let node: Node = document.createTextNode(run.text);
  for (const mark of run.marks) {
    const element = document.createElement(mark.type === "bold" ? "strong" : mark.type === "italic" ? "em" : mark.type === "underline" ? "u" : mark.type === "link" ? "a" : "span");
    if (mark.type === "color" && mark.value && /^#[0-9a-f]{6}$/i.test(mark.value)) element.style.color = mark.value;
    if (mark.type === "link") { element.setAttribute("href", safeLink(mark.value || "#")); element.setAttribute("rel", "noopener noreferrer"); }
    element.append(node); node = element;
  }
  return node;
}

function applyRichDocument(element: HTMLElement, rich: LandingRichTextDocument) {
  if (element.hasAttribute("data-cms-inline-editing")) return;
  element.replaceChildren();
  rich.blocks.forEach((block, index) => {
    if (index) element.append(document.createElement("br"));
    const wrapper = document.createElement("span");
    wrapper.style.textAlign = block.align;
    wrapper.style.display = "inline";
    block.runs.forEach(run => wrapper.append(renderRichRun(run)));
    element.append(wrapper);
  });
}

function marksForElement(element: HTMLElement, inherited: LandingRichTextMark[]): LandingRichTextMark[] {
  const marks = [...inherited];
  if (element.tagName === "STRONG" || element.tagName === "B") marks.push({ type: "bold" });
  if (element.tagName === "EM" || element.tagName === "I") marks.push({ type: "italic" });
  if (element.tagName === "U") marks.push({ type: "underline" });
  if (element.tagName === "A") marks.push({ type: "link", value: safeLink(element.getAttribute("href") || "#") });
  const color = element.style.color;
  if (color && /^#[0-9a-f]{6}$/i.test(color)) marks.push({ type: "color", value: color });
  return marks;
}

function serializeRichElement(element: HTMLElement): LandingRichTextDocument {
  const runs: { text: string; marks: LandingRichTextMark[] }[] = [];
  const visit = (node: Node, inherited: LandingRichTextMark[]) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.textContent || "";
      if (value) runs.push({ text: value, marks: inherited });
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName === "SCRIPT" || node.tagName === "STYLE") return;
    const marks = marksForElement(node, inherited);
    node.childNodes.forEach(child => visit(child, marks));
    if (node.tagName === "BR") runs.push({ text: "\n", marks: [] });
  };
  element.childNodes.forEach(child => visit(child, []));
  return { type: "doc", blocks: [{ type: element.tagName === "H1" ? "heading-1" : element.tagName === "H2" ? "heading-2" : element.tagName === "H3" ? "heading-3" : "paragraph", align: (element.style.textAlign || "left") as "left" | "center" | "right", runs }] };
}

export default function LandingPageRenderer({ initialContent }: { initialContent: PublicLandingContent | null }) {
  const [content, setContent] = useState<PublicLandingContent>(initialContent ?? defaultLandingContent());
  const [previewMode, setPreviewMode] = useState(false);
  const [interactionMode, setInteractionMode] = useState<InteractionMode>("edit");
  const [selectedPath, setSelectedPath] = useState("");
  const [selectedLabel, setSelectedLabel] = useState("Section");
  const [toolbarPosition, setToolbarPosition] = useState({ top: 12, left: 16 });
  const [selectionBox, setSelectionBox] = useState<SelectionBox | null>(null);
  const [resizeValue, setResizeValue] = useState("");
  const [dropState, setDropState] = useState<"valid" | "invalid" | "">("");
  const [richEditing, setRichEditing] = useState(false);
  const editingRef = useRef<{ element: HTMLElement; value: string; html: string; contentPath: string; rich: boolean; composing: boolean } | null>(null);
  const draggedSectionRef = useRef("");
  const draggedComponentRef = useRef("");

  const locateToolbar = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const rect = element.getBoundingClientRect();
    setToolbarPosition({
      top: Math.max(8, Math.min(window.innerHeight - 48, rect.top - 42)),
      left: Math.max(8, Math.min(window.innerWidth - 300, rect.left)),
    });
    setSelectedLabel(element.dataset.cmsLabel || "Section");
    setSelectionBox({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
  }, []);

  const rebasePath = (path: string, section: PublicLandingSection, toInstance = true) => {
    const [root, ...rest] = path.split(".");
    const from = toInstance ? section.component : section.id;
    const to = toInstance ? section.id : section.component;
    return root === from ? [to, ...rest].join(".") : path;
  };

  const selectElement = (element: HTMLElement, section: PublicLandingSection) => {
    const contentPath = rebasePath(element.dataset.cmsPath || section.id, section);
    setSelectedPath(contentPath);
    locateToolbar(element);
    postToEditor({ type: "cms-section-selected", sectionId: section.id, contentPath });
  };

  const finishInlineEdit = (commit: boolean) => {
    const editing = editingRef.current;
    if (!editing) return;
    editing.element.removeAttribute("contenteditable");
    editing.element.removeAttribute("data-cms-inline-editing");
    const value = (editing.element.textContent ?? "").trim();
    if (!commit) editing.element.innerHTML = editing.html;
    else if (editing.rich) postToEditor({ type: "cms-rich-text-commit", contentPath: editing.contentPath, document: serializeRichElement(editing.element) });
    else if (value !== editing.value) postToEditor({ type: "cms-inline-commit", contentPath: editing.contentPath, value });
    editingRef.current = null;
    setRichEditing(false);
  };

  const beginInlineEdit = (element: HTMLElement, contentPath: string) => {
    if (!isInlinePath(contentPath)) return;
    finishInlineEdit(true);
    const rich = /\.(title|titleAccent|description|subtitle)$/.test(contentPath);
    editingRef.current = { element, value: (element.textContent ?? "").trim(), html: element.innerHTML, contentPath, rich, composing: false };
    setRichEditing(rich);
    element.setAttribute("contenteditable", "true");
    element.setAttribute("data-cms-inline-editing", "true");
    element.focus();
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isPreview = params.get("cmsPreview") === "1";
    const parentOrigin = allowedParentOrigin();
    setPreviewMode(isPreview);
    const onMessage = (event: MessageEvent) => {
      if (!isPreview || !parentOrigin || event.origin !== parentOrigin || event.source !== window.parent || !event.data || typeof event.data !== "object") return;
      if (event.data.type === "cms-preview-content") {
        const parsed = parseLandingContent(event.data.content);
        if (parsed) setContent(parsed);
      }
      if (event.data.type === "cms-preview-mode" && ["edit", "visual", "clean"].includes(event.data.mode)) {
        finishInlineEdit(true);
        setInteractionMode(event.data.mode as InteractionMode);
      }
      if (event.data.type === "cms-select-component" && typeof event.data.contentPath === "string") {
        setSelectedPath(event.data.contentPath);
        const target = document.querySelector<HTMLElement>(`[data-cms-path="${CSS.escape(event.data.contentPath)}"]`) ?? (typeof event.data.sectionId === "string" ? document.querySelector<HTMLElement>(`[data-cms-section-id="${CSS.escape(event.data.sectionId)}"]`) : null);
        locateToolbar(target);
        target?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!editingRef.current) return;
      if (event.key === "Escape") { event.preventDefault(); finishInlineEdit(false); }
      if (event.key === "Enter" && !event.shiftKey && !editingRef.current.rich && !editingRef.current.composing) { event.preventDefault(); finishInlineEdit(true); }
    };
    const onFocusOut = (event: FocusEvent) => {
      if (editingRef.current?.element === event.target) finishInlineEdit(true);
    };
    const onCompositionStart = () => { if (editingRef.current) editingRef.current.composing = true; };
    const onCompositionEnd = () => { if (editingRef.current) editingRef.current.composing = false; };
    const onPaste = (event: ClipboardEvent) => {
      if (!editingRef.current) return;
      event.preventDefault();
      document.execCommand("insertText", false, event.clipboardData?.getData("text/plain") || "");
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("compositionstart", onCompositionStart);
    document.addEventListener("compositionend", onCompositionEnd);
    document.addEventListener("paste", onPaste);
    if (isPreview && parentOrigin) window.parent.postMessage({ type: "cms-preview-ready" }, parentOrigin);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("compositionstart", onCompositionStart);
      document.removeEventListener("compositionend", onCompositionEnd);
      document.removeEventListener("paste", onPaste);
    };
  }, []);

  useEffect(() => {
    document.querySelectorAll("[data-cms-selected]").forEach(node => node.removeAttribute("data-cms-selected"));
    if (!previewMode || interactionMode === "clean") return;
    const sectionId = selectedPath.split(".")[0];
    const section = content.sections.find(candidate => candidate.id === sectionId);
    const boundary = section ? document.querySelector<HTMLElement>(`[data-cms-section-id="${CSS.escape(section.id)}"]`) : null;
    const domPath = section ? rebasePath(selectedPath, section, false) : selectedPath;
    const node = boundary?.querySelector<HTMLElement>(`[data-cms-path="${CSS.escape(domPath)}"]`) ?? document.querySelector<HTMLElement>(`[data-cms-path="${CSS.escape(selectedPath)}"]`);
    node?.setAttribute("data-cms-selected", "true");
    locateToolbar(node);
  }, [previewMode, interactionMode, selectedPath, content]);

  useEffect(() => {
    const radius = { inherit: "", none: "0", small: "8px", medium: "16px", large: "28px", pill: "999px" } as const;
    for (const section of content.sections) {
      const boundary = document.querySelector<HTMLElement>(`[data-cms-section-id="${CSS.escape(section.id)}"]`);
      if (!boundary) continue;
      const applyNode = (node: LandingSection | LandingItem, path: string, flexible = false) => {
        const base = boundary.querySelector<HTMLElement>(`[data-cms-path="${CSS.escape(path)}"]`);
        const media = boundary.querySelector<HTMLElement>(`[data-cms-path="${CSS.escape(`${path}.mediaPath`)}"]`);
        const target = media || base;
        if (target) {
          const layout = node.layout;
          if (layout.widthPercent !== 100) target.style.width = `${layout.widthPercent}%`;
          if (layout.maxWidth > 0) target.style.maxWidth = `${layout.maxWidth}px`;
          if (layout.aspectRatio !== "auto") target.style.aspectRatio = layout.aspectRatio;
          if (layout.alignment !== "left") { target.style.marginLeft = layout.alignment === "center" ? "auto" : "auto"; target.style.marginRight = layout.alignment === "center" ? "auto" : "0"; target.style.textAlign = layout.alignment; }
          if (media) { media.style.objectFit = layout.objectFit; media.style.objectPosition = layout.objectPosition; }
          if (layout.borderRadius !== "inherit") target.style.borderRadius = radius[layout.borderRadius];
        }
        for (const [field, rich] of Object.entries(node.richText || {})) {
          const target = boundary.querySelector<HTMLElement>(`[data-cms-path="${CSS.escape(`${path}.${field}`)}"]`);
          if (target) applyRichDocument(target, rich);
        }
        if ("flexibleContent" in node) node.flexibleContent.forEach(item => applyNode(item, `${section.id}.flexibleContent.${item.id}`, true));
        node.items.forEach(item => applyNode(item, `${path}.items.${item.id}`, flexible));
      };
      applyNode(section, section.component);
    }
  }, [content]);

  useEffect(() => {
    if (!previewMode || interactionMode === "clean" || !selectedPath) { setSelectionBox(null); return; }
    const update = () => {
      const section = content.sections.find(candidate => candidate.id === selectedPath.split(".")[0]);
      const domPath = section ? rebasePath(selectedPath, section, false) : selectedPath;
      const element = document.querySelector<HTMLElement>(`[data-cms-path="${CSS.escape(domPath)}"]`);
      if (element) locateToolbar(element);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => { window.removeEventListener("resize", update); window.removeEventListener("scroll", update, true); };
  }, [previewMode, interactionMode, selectedPath, content, locateToolbar]);

  const sections = useMemo(() => content.sections.filter(section => section.enabled !== false), [content.sections]);
  const interactive = previewMode && interactionMode !== "clean";
  const selectedIsImage = /\.(mediaPath|detailMediaPath)$/.test(selectedPath);
  const selectedSection = content.sections.find(section => section.id === selectedPath.split(".")[0]);
  const selectedNode = selectedSection ? nodeAtPath(selectedSection, selectedPath.replace(/\.(mediaPath|detailMediaPath)$/, "")) : null;
  const selectedKind = selectedIsImage ? "image" : selectedNode && "kind" in selectedNode ? selectedNode.kind : selectedPath === selectedSection?.id ? "container" : "text";
  const canResize = Boolean(selectedNode && ["image", "card", "text", "container"].includes(selectedKind));
  const selectedIsItem = selectedPath.includes(".items.");
  const canDuplicate = selectedIsItem || Boolean(selectedSection && !["header", "hero", "consultation", "footer"].includes(selectedSection.component));
  const canChangeVisibility = selectedIsItem || Boolean(selectedSection && !["header", "footer"].includes(selectedSection.id));
  const canDelete = canChangeVisibility;

  const formatRichText = (command: string, value?: string) => {
    if (!editingRef.current?.rich) return;
    editingRef.current.element.focus();
    document.execCommand(command, false, value);
  };

  const startComponentResize = (event: ReactPointerEvent<HTMLButtonElement>, direction: "width" | "ratio") => {
    if (!selectionBox || !selectedNode) return;
    event.preventDefault(); event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const section = content.sections.find(candidate => candidate.id === selectedPath.split(".")[0]);
    const domPath = section ? rebasePath(selectedPath, section, false) : selectedPath;
    const element = document.querySelector<HTMLElement>(`[data-cms-path="${CSS.escape(domPath)}"]`);
    const parent = element?.parentElement;
    if (!element || !parent) return;
    const startX = event.clientX; const startY = event.clientY;
    const startRect = element.getBoundingClientRect(); const parentRect = parent.getBoundingClientRect();
    let widthPercent = selectedNode.layout.widthPercent;
    let aspectRatio = selectedNode.layout.aspectRatio;
    const move = (pointer: PointerEvent) => {
      widthPercent = Math.round(Math.max(10, Math.min(100, ((startRect.width + pointer.clientX - startX) / parentRect.width) * 100)));
      element.style.width = `${widthPercent}%`;
      if (direction === "ratio") {
        const ratio = Math.max(.45, Math.min(3, (startRect.width + pointer.clientX - startX) / Math.max(40, startRect.height + pointer.clientY - startY)));
        const presets: [LandingLayout["aspectRatio"], number][] = [["1/1", 1], ["4/3", 4 / 3], ["3/2", 1.5], ["16/9", 16 / 9], ["21/9", 21 / 9]];
        aspectRatio = presets.reduce((best, current) => Math.abs(current[1] - ratio) < Math.abs(best[1] - ratio) ? current : best)[0];
        element.style.aspectRatio = aspectRatio;
      }
      setResizeValue(direction === "ratio" ? `${widthPercent}% · ${aspectRatio}` : `${widthPercent}%`);
      locateToolbar(element);
    };
    const stop = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", stop);
      setResizeValue("");
      postToEditor({ type: "cms-resize-commit", contentPath: selectedPath, patch: { widthPercent, ...(direction === "ratio" ? { aspectRatio } : {}) } });
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", stop, { once: true });
  };

  return <main className={`min-h-screen bg-[#FEFDF5] text-[#1E1B18] font-sans antialiased ${interactive ? "cms-landing-preview" : ""} ${interactionMode === "visual" ? "cms-landing-visual" : ""}`}>
    {sections.map((section, index) => {
      const key = sectionKey(section);
      if (!key) return null;
      const Component = sectionRegistry[key];
      const aliasedSection = { ...section, id: key };
      const canMove = interactionMode === "visual" && !["header", "footer"].includes(section.id);
      return <Fragment key={section.id}>
        {interactionMode === "visual" && index > 0 && section.id !== "footer" && <button type="button" className="cms-add-section-control" onClick={() => postToEditor({ type: "cms-add-section", index })}>+ Thêm section</button>}
        <div data-cms-section-id={section.id} data-cms-path={section.id} data-cms-label={section.label} data-cms-component-kind="container" draggable={canMove}
          className={`${interactive ? "cms-preview-section-boundary" : ""} cms-section-spacing-${section.settings.spacing}`}
          onDragStart={canMove ? event => {
            const component = (event.target as HTMLElement).closest<HTMLElement>("[data-cms-component-kind]");
            const componentPath = component?.dataset.cmsPath || "";
            if (component && componentPath !== section.component && componentPath !== section.id) {
              draggedComponentRef.current = rebasePath(componentPath, section); event.dataTransfer.effectAllowed = "move"; event.stopPropagation(); return;
            }
            draggedSectionRef.current = section.id; event.dataTransfer.effectAllowed = "move";
          } : undefined}
          onDragOver={interactionMode === "visual" ? event => {
            if (event.clientY < 72) window.scrollBy({ top: -18, behavior: "auto" });
            else if (event.clientY > window.innerHeight - 72) window.scrollBy({ top: 18, behavior: "auto" });
            const directTarget = (event.target as HTMLElement).closest<HTMLElement>("[data-cms-path]") ?? event.currentTarget;
            const target = draggedComponentRef.current && directTarget.dataset.cmsComponentKind !== "container"
              ? directTarget.closest<HTMLElement>('[data-cms-component-kind="container"]') ?? directTarget
              : directTarget;
            const targetKind = /\.(mediaPath|detailMediaPath)$/.test(target.dataset.cmsPath || "") ? "image" : target.dataset.cmsComponentKind || "";
            const acceptsFile = event.dataTransfer.types.includes("Files") && (targetKind === "image" || targetKind === "container");
            const acceptsComponent = Boolean(draggedComponentRef.current && targetKind === "container");
            if (acceptsFile || acceptsComponent || (!draggedComponentRef.current && canMove)) { event.preventDefault(); event.dataTransfer.dropEffect = acceptsFile ? "copy" : "move"; target.setAttribute("data-cms-drop-target", "true"); setDropState("valid"); }
            else setDropState("invalid");
          } : undefined}
          onDragLeave={interactionMode === "visual" ? event => { (event.target as HTMLElement).closest<HTMLElement>("[data-cms-drop-target]")?.removeAttribute("data-cms-drop-target"); setDropState(""); } : undefined}
          onDrop={interactionMode === "visual" ? event => {
            const directTarget = (event.target as HTMLElement).closest<HTMLElement>("[data-cms-path]") ?? event.currentTarget;
            const target = draggedComponentRef.current && directTarget.dataset.cmsComponentKind !== "container"
              ? directTarget.closest<HTMLElement>('[data-cms-component-kind="container"]') ?? directTarget
              : directTarget;
            document.querySelectorAll("[data-cms-drop-target]").forEach(node => node.removeAttribute("data-cms-drop-target")); setDropState("");
            const targetDomPath = target.dataset.cmsPath || section.component;
            const targetPath = rebasePath(targetDomPath, section);
            const targetKind = /\.(mediaPath|detailMediaPath)$/.test(targetDomPath) ? "image" : target.dataset.cmsComponentKind || "";
            const file = event.dataTransfer.files?.[0];
            if (file && (targetKind === "image" || targetKind === "container")) { event.preventDefault(); event.stopPropagation(); postToEditor({ type: "cms-file-drop", contentPath: targetPath, targetKind, file }); return; }
            if (draggedComponentRef.current && targetKind === "container") { event.preventDefault(); event.stopPropagation(); postToEditor({ type: "cms-move-component", sourcePath: draggedComponentRef.current, targetParentPath: targetPath.replace(/\.flexibleContent$/, "") }); draggedComponentRef.current = ""; return; }
            if (canMove && draggedSectionRef.current) { event.preventDefault(); postToEditor({ type: "cms-move-section", sourceId: draggedSectionRef.current, targetId: section.id }); }
          } : undefined}
          onMouseOverCapture={interactive ? event => {
            document.querySelectorAll("[data-cms-hover]").forEach(node => node.removeAttribute("data-cms-hover"));
            (event.target as HTMLElement).closest("[data-cms-path]")?.setAttribute("data-cms-hover", "true");
          } : undefined}
          onMouseOutCapture={interactive ? event => (event.target as HTMLElement).closest("[data-cms-path]")?.removeAttribute("data-cms-hover") : undefined}
          onDoubleClickCapture={interactionMode === "visual" ? event => {
            const target = (event.target as HTMLElement).closest<HTMLElement>("[data-cms-path]");
            const contentPath = target ? rebasePath(target.dataset.cmsPath || section.id, section) : "";
            if (target && isInlinePath(contentPath)) { event.preventDefault(); event.stopPropagation(); beginInlineEdit(target, contentPath); }
          } : undefined}
          onContextMenuCapture={interactionMode === "visual" ? event => {
            event.preventDefault(); event.stopPropagation();
            const target = (event.target as HTMLElement).closest<HTMLElement>("[data-cms-path]") ?? event.currentTarget;
            selectElement(target, section);
          } : undefined}
          onClickCapture={interactive ? event => {
            if (editingRef.current) return;
            event.preventDefault(); event.stopPropagation();
            const target = (event.target as HTMLElement).closest<HTMLElement>("[data-cms-path]") ?? event.currentTarget;
            selectElement(target, section);
          } : undefined}>
          <LandingContentProvider content={{ schemaVersion: content.schemaVersion, sections: [aliasedSection] }}><Component /></LandingContentProvider>
          <LandingFlexibleContent section={section} />
        </div>
      </Fragment>;
    })}

    {interactionMode === "visual" && selectedPath && <div className="cms-context-toolbar" style={toolbarPosition}>
      <strong>{selectedLabel}</strong>
      <span className="cms-context-path" title={selectedPath}>{selectedPath.split(".").slice(-2).join(" / ")}</span>
      {selectedIsImage && <button type="button" onClick={() => postToEditor({ type: "cms-node-action", action: "media", contentPath: selectedPath })}>Thay ảnh</button>}
      <button type="button" onClick={() => postToEditor({ type: "cms-node-action", action: "settings", contentPath: selectedPath })}>Thuộc tính</button>
      {canDuplicate && <button type="button" onClick={() => postToEditor({ type: "cms-node-action", action: "duplicate", contentPath: selectedPath })}>Nhân bản</button>}
      {canChangeVisibility && <button type="button" onClick={() => postToEditor({ type: "cms-node-action", action: "toggle", contentPath: selectedPath })}>Ẩn/hiện</button>}
      {canDelete && <button type="button" className="is-danger" onClick={() => postToEditor({ type: "cms-node-action", action: "delete", contentPath: selectedPath })}>Xóa</button>}
    </div>}

    {interactionMode === "visual" && canResize && selectionBox && <div className="cms-resize-outline" style={selectionBox} aria-hidden="true">
      <button type="button" className="cms-resize-handle is-right" aria-label="Thay đổi chiều rộng" onPointerDown={event => startComponentResize(event, "width")} />
      {(selectedKind === "image" || selectedKind === "card" || selectedKind === "container") && <button type="button" className="cms-resize-handle is-corner" aria-label="Thay đổi tỷ lệ" onPointerDown={event => startComponentResize(event, "ratio")} />}
      {resizeValue && <span className="cms-resize-value">{resizeValue}</span>}
      <button type="button" className="cms-resize-reset" onClick={() => postToEditor({ type: "cms-resize-reset", contentPath: selectedPath })}>Đặt lại</button>
    </div>}

    {interactionMode === "visual" && richEditing && <div className="cms-rich-toolbar" style={{ top: Math.min(window.innerHeight - 50, toolbarPosition.top + 42), left: toolbarPosition.left }} onPointerDown={event => event.preventDefault()}>
      <button type="button" onClick={() => formatRichText("bold")} aria-label="In đậm"><strong>B</strong></button>
      <button type="button" onClick={() => formatRichText("italic")} aria-label="In nghiêng"><em>I</em></button>
      <button type="button" onClick={() => formatRichText("underline")} aria-label="Gạch chân"><u>U</u></button>
      {["#1e1b18", "#93465b", "#c79a16"].map(color => <button key={color} type="button" className="cms-rich-color" style={{ background: color }} onClick={() => formatRichText("foreColor", color)} aria-label={`Màu ${color}`} />)}
      <button type="button" onClick={() => { const href = window.prompt("Nhập liên kết (https://, /path, #anchor hoặc mailto:)", "https://"); if (href) formatRichText("createLink", safeLink(href)); }}>Liên kết</button>
      <button type="button" onClick={() => formatRichText("justifyLeft")}>Trái</button><button type="button" onClick={() => formatRichText("justifyCenter")}>Giữa</button><button type="button" onClick={() => formatRichText("justifyRight")}>Phải</button>
      <select aria-label="Kiểu tiêu đề" defaultValue="p" onChange={event => formatRichText("formatBlock", event.target.value)}><option value="p">Đoạn</option><option value="h1">H1</option><option value="h2">H2</option><option value="h3">H3</option></select>
      <button type="button" onClick={() => formatRichText("removeFormat")}>Xóa định dạng</button>
    </div>}

    {interactionMode === "visual" && dropState && <div className={`cms-drop-status is-${dropState}`}>{dropState === "valid" ? "Thả để chèn hoặc thay ảnh" : "Vị trí này không nhận component"}</div>}

    {interactive && <style jsx global>{`
      .cms-preview-section-boundary{position:relative}.cms-landing-preview [data-cms-path]{cursor:pointer}
      .cms-section-spacing-compact>section{padding-top:3rem!important;padding-bottom:3rem!important}
      .cms-section-spacing-spacious>section{padding-top:8rem!important;padding-bottom:8rem!important}
      .cms-landing-preview [data-cms-hover=true]{outline:2px dashed rgba(143,68,88,.72)!important;outline-offset:2px}
      .cms-landing-preview [data-cms-selected=true]{outline:3px solid #8f4458!important;outline-offset:2px}
      .cms-landing-preview [data-cms-hover=true]::after{content:attr(data-cms-label);position:absolute;z-index:9999;top:2px;left:2px;padding:3px 7px;border-radius:5px;background:#8f4458;color:white;font:700 10px/1.2 system-ui;pointer-events:none}
      .cms-landing-preview a,.cms-landing-preview button:not(.cms-add-section-control),.cms-landing-preview input,.cms-landing-preview textarea,.cms-landing-preview select{pointer-events:none!important}
      .cms-landing-visual [data-cms-inline-editing=true]{cursor:text!important;outline:3px solid #f5c842!important;background:rgba(255,255,255,.92)!important;color:#211a1d!important;pointer-events:auto!important}
      .cms-preview-section-boundary[data-cms-drop-target=true]{box-shadow:inset 0 5px 0 #f5c842}
      .cms-landing-preview [data-cms-drop-target=true]{outline:3px solid #f5c842!important;outline-offset:4px;background-color:rgba(245,200,66,.08)!important}
      .cms-add-section-control{position:relative;z-index:9997;display:block;margin:-15px auto -15px;border:1px solid #8f4458;border-radius:999px;background:#8f4458;padding:6px 13px;color:white;font:700 11px/1 system-ui;box-shadow:0 5px 18px rgba(76,34,47,.22)}
      .cms-context-toolbar{position:fixed;z-index:10000;display:flex;max-width:calc(100vw - 16px);align-items:center;gap:2px;border:1px solid rgba(255,255,255,.12);border-radius:8px;background:#251d20;padding:4px;box-shadow:0 12px 30px rgba(25,14,18,.28);color:white;font:600 11px/1.2 system-ui}
      .cms-context-toolbar strong{max-width:110px;overflow:hidden;padding:0 7px;text-overflow:ellipsis;white-space:nowrap}.cms-context-path{max-width:120px;overflow:hidden;border-left:1px solid #4e3d43;padding:0 7px;color:#cbbfc3;text-overflow:ellipsis;white-space:nowrap}.cms-landing-preview .cms-context-toolbar button{pointer-events:auto!important;border-radius:5px;padding:7px 8px;color:#f8f4f5}.cms-context-toolbar button:hover{background:#45333a}.cms-context-toolbar button.is-danger{color:#ffb5c0}
      .cms-resize-outline{position:fixed;z-index:9998;border:2px solid #8f4458;pointer-events:none}.cms-resize-handle{position:absolute;z-index:2;width:13px;height:13px;border:2px solid white;border-radius:3px;background:#8f4458;box-shadow:0 1px 4px rgba(0,0,0,.25);pointer-events:auto!important}.cms-resize-handle.is-right{right:-7px;top:calc(50% - 7px);cursor:ew-resize}.cms-resize-handle.is-corner{right:-7px;bottom:-7px;cursor:nwse-resize}.cms-resize-value{position:absolute;right:8px;bottom:8px;border-radius:5px;background:#251d20;padding:5px 7px;color:white;font:700 10px/1 system-ui}.cms-resize-reset{position:absolute;right:0;top:-30px;border-radius:5px;background:white;padding:5px 8px;color:#7e3549;font:700 10px/1 system-ui;box-shadow:0 3px 10px rgba(0,0,0,.16);pointer-events:auto!important}
      .cms-rich-toolbar{position:fixed;z-index:10001;display:flex;max-width:calc(100vw - 16px);align-items:center;gap:2px;overflow:auto;border:1px solid #4f3e44;border-radius:8px;background:#251d20;padding:4px;color:white;box-shadow:0 12px 30px rgba(25,14,18,.28)}.cms-landing-preview .cms-rich-toolbar button,.cms-rich-toolbar select{pointer-events:auto!important;min-width:30px;border-radius:5px;padding:7px;background:#362a2e;color:white;font:700 11px/1 system-ui}.cms-rich-toolbar .cms-rich-color{min-width:22px;width:22px;height:22px;padding:0;border:2px solid rgba(255,255,255,.7);border-radius:50%}.cms-rich-toolbar select{border:0}
      .cms-drop-status{position:fixed;z-index:10002;left:50%;bottom:18px;transform:translateX(-50%);border-radius:7px;padding:9px 13px;color:white;font:700 12px/1 system-ui;box-shadow:0 8px 24px rgba(0,0,0,.22)}.cms-drop-status.is-valid{background:#226a50}.cms-drop-status.is-invalid{background:#9a3848}
    `}</style>}
  </main>;
}
