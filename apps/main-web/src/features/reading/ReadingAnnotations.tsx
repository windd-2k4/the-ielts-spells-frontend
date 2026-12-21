"use client";

import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from "react";
import type { ReadingAnnotation, ReadingAnnotationColor, ReadingAnnotationType, SaveReadingAnnotationRequest } from "@ielts/contracts";
import { Cards, Check, Highlighter, NotePencil, PencilSimpleLine, SpinnerGap, Translate, Trash, WarningCircle, X } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useVocabularySave } from "@/features/flashcards/VocabularySaveDialog";
import { vocabularyExample, vocabularyExampleAtOffsets } from "@/features/flashcards/vocabularyExample";
import { deleteReadingAnnotation, saveReadingAnnotation } from "./readingApi";
import { requestMessage } from "./readingFormat";
import type { PracticeToolMode } from "./PracticeChrome";
import styles from "./ReadingAnnotations.module.css";
import { SelectionToolbar } from "./SelectionToolbar";

export interface ReadingTextAnchor {
  startOffset: number;
  endOffset: number;
  selectedText: string;
  prefix: string;
  suffix: string;
}

interface ToolbarPosition {
  left: number;
  top: number;
}

interface ReadingAnnotationsProps {
  attemptId: string;
  sectionKey: string;
  html: string;
  contentClassName: string;
  annotations: ReadingAnnotation[];
  notesOpen: boolean;
  onNotesOpenChange: (open: boolean) => void;
  onAnnotationsChange: (annotations: ReadingAnnotation[]) => void;
  skill?: "reading" | "listening";
  activeTool?: PracticeToolMode;
  activeHighlightColor?: ReadingAnnotationColor;
  examMode?: boolean;
  onLookupVocab?: (term: string, contextSentence: string) => void;
  pendingAnchor?: ReadingTextAnchor | null;
  onPendingAnchorChange?: (anchor: ReadingTextAnchor | null) => void;
  annotationOffsetBase?: number;
  annotationOffsetStart?: number;
}

const CONTEXT_LENGTH = 80;
const TOOLBAR_HALF_WIDTH = 210;
const QUESTION_ANNOTATION_OFFSET = 1_000_000;
const QUESTION_ANNOTATION_STRIDE = 100_000;

function selectionRangeWithinElement(range: Range, element: HTMLElement) {
  if (!range.intersectsNode(element)) return null;
  const elementRange = document.createRange();
  elementRange.selectNodeContents(element);

  const intersection = document.createRange();
  const startsBeforeElement = range.compareBoundaryPoints(Range.START_TO_START, elementRange) < 0;
  const endsAfterElement = range.compareBoundaryPoints(Range.END_TO_END, elementRange) > 0;
  if (startsBeforeElement) intersection.setStart(elementRange.startContainer, elementRange.startOffset);
  else intersection.setStart(range.startContainer, range.startOffset);
  if (endsAfterElement) intersection.setEnd(elementRange.endContainer, elementRange.endOffset);
  else intersection.setEnd(range.endContainer, range.endOffset);
  return intersection;
}

function questionSelectionAnchors(range: Range, attemptId: string, sectionKey: string) {
  return [...document.querySelectorAll<HTMLElement>("[data-question-annotation-surface]")]
    .filter((element) => element.dataset.attemptId === attemptId
      && element.dataset.sectionKey === sectionKey && range.intersectsNode(element))
    .flatMap((element) => {
      const localRange = selectionRangeWithinElement(range, element);
      if (!localRange) return [];
      const before = document.createRange();
      before.selectNodeContents(element);
      before.setEnd(localRange.startContainer, localRange.startOffset);
      const selected = localRange.toString();
      const start = before.toString().length;
      const text = element.textContent ?? "";
      if (!selected.trim() || !Number.isFinite(Number(element.dataset.offsetBase))) return [];
      const base = Number(element.dataset.offsetBase);
      return [{ element, anchor: {
        startOffset: base + start,
        endOffset: base + start + selected.length,
        selectedText: selected,
        prefix: text.slice(Math.max(0, start - CONTEXT_LENGTH), start),
        suffix: text.slice(start + selected.length, start + selected.length + CONTEXT_LENGTH),
      } satisfies ReadingTextAnchor }];
    });
}

interface ReadingQuestionTextProps {
  attemptId: string;
  sectionKey: string;
  questionNumber: number;
  text: string;
  annotations: ReadingAnnotation[];
  onAnnotationsChange: (annotations: ReadingAnnotation[]) => void;
  skill?: "reading" | "listening";
  activeTool?: PracticeToolMode;
  activeHighlightColor?: ReadingAnnotationColor;
  examMode?: boolean;
  onLookupVocab?: (term: string, contextSentence: string) => void;
  onRequestNote?: (anchor: ReadingTextAnchor) => void;
  annotationOffsetBase?: number;
  annotationOffsetStart?: number;
}

export function ReadingQuestionText({
  attemptId,
  sectionKey,
  questionNumber,
  text,
  annotations,
  onAnnotationsChange,
  skill = "reading",
  activeTool = "cursor",
  activeHighlightColor = "YELLOW",
  examMode = false,
  onLookupVocab,
  onRequestNote,
  annotationOffsetBase,
  annotationOffsetStart = 0,
}: ReadingQuestionTextProps) {
  const contentRef = useRef<HTMLSpanElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const [anchor, setAnchor] = useState<ReadingTextAnchor | null>(null);
  const [selectionAnchors, setSelectionAnchors] = useState<ReadingTextAnchor[]>([]);
  const [toolbarPosition, setToolbarPosition] = useState<ToolbarPosition | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [addingVocabulary, setAddingVocabulary] = useState(false);
  const { saveVocabularyCard, vocabularySaveDialog } = useVocabularySave({ examMode });
  const [vocabularyMessage, setVocabularyMessage] = useState("");
  async function addQuestionVocabulary() {
    const target = anchor ?? questionAnnotations.find(item => item.id === selectedAnnotationId);
    if (!target || addingVocabulary) return;
    const term = target.selectedText.trim().replace(/\s+/g, " ");
    if (term.length > 200) { setError("Flashcard chỉ nhận một từ hoặc cụm từ tối đa 200 ký tự."); return; }
    setAddingVocabulary(true); setError("");
    try {
      const saved = await saveVocabularyCard({ term, exampleSentence: vocabularyExample(text, target.startOffset - offsetBase, target.endOffset - offsetBase), sourceLabel: `${skill} · ${sectionKey}` });
      if (!saved) return;
      setVocabularyMessage(`Đã thêm “${saved.term}” vào Sổ từ vựng.`); clearSelection();
    } catch (failure) { setError(requestMessage(failure)); }
    finally { setAddingVocabulary(false); }
  }
  const offsetBase = (annotationOffsetBase ?? QUESTION_ANNOTATION_OFFSET + questionNumber * QUESTION_ANNOTATION_STRIDE) + annotationOffsetStart;
  const offsetLimit = offsetBase + text.length + 1;
  const questionAnnotations = useMemo(
    () => annotations
      .filter((annotation) => annotation.sectionKey === sectionKey
        && annotation.startOffset >= offsetBase
        && annotation.endOffset < offsetLimit)
      .sort((left, right) => left.startOffset - right.startOffset),
    [annotations, offsetBase, offsetLimit, sectionKey],
  );

  useEffect(() => {
    setAnchor(null);
    setSelectionAnchors([]);
    setToolbarPosition(null);
    setSelectedAnnotationId(null);
    setError("");
  }, [sectionKey, questionNumber]);

  useEffect(() => {
    if (!error) return;
    const timeoutId = window.setTimeout(() => setError(""), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [error]);

  useEffect(() => {
    if (!toolbarPosition) return;

    const dismissOnOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && toolbarRef.current?.contains(target)) return;
      window.getSelection()?.removeAllRanges();
      setAnchor(null);
      setSelectionAnchors([]);
      setToolbarPosition(null);
      setSelectedAnnotationId(null);
    };

    document.addEventListener("pointerdown", dismissOnOutsidePointerDown);
    return () => document.removeEventListener("pointerdown", dismissOnOutsidePointerDown);
  }, [toolbarPosition]);

  const persistHighlightWithAnchor = useCallback(async (targetAnchor: ReadingTextAnchor, color: ReadingAnnotationColor, type: ReadingAnnotationType = "HIGHLIGHT") => {
    if (saving) return;
    const existingHighlight = questionAnnotations.find((annotation) =>
      annotation.type === type
      && annotation.startOffset === targetAnchor.startOffset
      && annotation.endOffset === targetAnchor.endOffset);
    if (existingHighlight) {
      setError("");
      window.getSelection()?.removeAllRanges();
      setAnchor(null);
      setToolbarPosition(null);
      setSelectedAnnotationId(null);
      if (existingHighlight.color === color) return;

      setSaving(true);
      setError("");
      const previous = annotations;
      const timestamp = new Date().toISOString();
      onAnnotationsChange(previous.map((annotation) => annotation.id === existingHighlight.id
        ? { ...annotation, color, updatedAt: timestamp }
        : annotation));
      const request: SaveReadingAnnotationRequest = {
        sectionKey,
        type,
        color,
        ...targetAnchor,
        note: null,
      };
      try {
        const saved = await saveReadingAnnotation(attemptId, existingHighlight.id, request, skill);
        onAnnotationsChange(previous.map((annotation) => annotation.id === saved.id ? saved : annotation));
      } catch (failure) {
        onAnnotationsChange(previous);
        setError(requestMessage(failure));
      } finally {
        setSaving(false);
      }
      return;
    }
    if (questionAnnotations.some((annotation) =>
      annotation.type === type && targetAnchor.startOffset < annotation.endOffset && targetAnchor.endOffset > annotation.startOffset)) {
      setError("Đoạn này đã được tô sáng.");
      window.getSelection()?.removeAllRanges();
      setAnchor(null);
      setToolbarPosition(null);
      setSelectedAnnotationId(null);
      return;
    }
    setSaving(true);
    setError("");
    const annotationId = crypto.randomUUID();
    const request: SaveReadingAnnotationRequest = {
      sectionKey,
      type,
      color,
      ...targetAnchor,
      note: null,
    };
    const timestamp = new Date().toISOString();
    const optimistic: ReadingAnnotation = { id: annotationId, ...request, createdAt: timestamp, updatedAt: timestamp };
    const previous = annotations;
    onAnnotationsChange([...previous, optimistic]);
    window.getSelection()?.removeAllRanges();
    setAnchor(null);
    setToolbarPosition(null);
    setSelectedAnnotationId(null);
    try {
      const saved = await saveReadingAnnotation(attemptId, annotationId, request, skill);
      onAnnotationsChange([...previous, saved]);
    } catch (failure) {
      onAnnotationsChange(previous);
      setError(requestMessage(failure));
    } finally {
      setSaving(false);
    }
  }, [annotations, attemptId, onAnnotationsChange, questionAnnotations, saving, sectionKey, skill]);

  const persistSelection = useCallback(async (color: ReadingAnnotationColor, type: ReadingAnnotationType = "HIGHLIGHT") => {
    const target = anchor ?? questionAnnotations.find((item) => item.id === selectedAnnotationId);
    if (saving || !target) return;
    if (selectionAnchors.length <= 1) {
      await persistHighlightWithAnchor(target, color, type);
      return;
    }
    const candidates = selectionAnchors.filter((item) => item.selectedText.trim());
    if (candidates.some((item) => annotations.some((mark) => mark.sectionKey === sectionKey
      && mark.type === type && item.startOffset < mark.endOffset && item.endOffset > mark.startOffset
      && (item.startOffset !== mark.startOffset || item.endOffset !== mark.endOffset)))) {
      setError("Một phần đoạn chọn đã có định dạng. Hãy chọn đoạn khác.");
      return;
    }
    setSaving(true);
    setError("");
    setAnchor(null);
    setSelectionAnchors([]);
    setToolbarPosition(null);
    window.getSelection()?.removeAllRanges();
    const next = [...annotations];
    try {
      for (const item of candidates) {
        const existing = next.find((mark) => mark.sectionKey === sectionKey && mark.type === type
          && mark.startOffset === item.startOffset && mark.endOffset === item.endOffset);
        if (existing?.color === color) continue;
        const id = existing?.id ?? crypto.randomUUID();
        const saved = await saveReadingAnnotation(attemptId, id,
          { sectionKey, type, color, ...item, note: null }, skill);
        if (existing) next.splice(next.findIndex((mark) => mark.id === id), 1, saved);
        else next.push(saved);
      }
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      onAnnotationsChange(next);
      setSaving(false);
    }
  }, [anchor, annotations, attemptId, onAnnotationsChange, persistHighlightWithAnchor, questionAnnotations, saving, sectionKey, selectedAnnotationId, selectionAnchors, skill]);

  const detectSelection = useCallback(() => {
    window.setTimeout(() => {
      const root = contentRef.current;
      const selection = window.getSelection();
      if (!root || !selection || selection.rangeCount === 0 || selection.isCollapsed) return;
      const range = selection.getRangeAt(0);
      // Gap fill questions render each text fragment in its own annotation
      // surface, with answer inputs between them. Use the part of a selection
      // that intersects this surface so text on either side of an input can
      // still be annotated when the learner drags across the whole sentence.
      const selections = questionSelectionAnchors(range, attemptId, sectionKey);
      if (!selections.length) return;
      if (selections[0].element !== root) {
        setAnchor(null);
        setSelectionAnchors([]);
        setToolbarPosition(null);
        return;
      }
      const nextAnchor = selections[0].anchor;
      if (selections.some((item) => item.anchor.selectedText.length > 5000)) return;
      const localStart = nextAnchor.startOffset - offsetBase;
      const localEnd = nextAnchor.endOffset - offsetBase;

      if (!examMode && activeTool === "vocab" && onLookupVocab) {
        selection.removeAllRanges();
        onLookupVocab(nextAnchor.selectedText.trim(), vocabularyExample(text, localStart, localEnd));
        return;
      }

      if (activeTool === "highlight") {
        setAnchor(nextAnchor);
        setSelectionAnchors(selections.map((item) => item.anchor));
        if (selections.length === 1) void persistHighlightWithAnchor(nextAnchor, activeHighlightColor);
        else {
          setToolbarPosition(toolbarAt(range.getBoundingClientRect()));
        }
        return;
      }

      if (activeTool === "note" && onRequestNote) {
        selection.removeAllRanges();
        onRequestNote(nextAnchor);
        return;
      }

      const rect = range.getBoundingClientRect();
      setAnchor(nextAnchor);
      setSelectionAnchors(selections.map((item) => item.anchor));
      setSelectedAnnotationId(null);
      setToolbarPosition(toolbarAt(rect));
      setError("");
    }, 0);
  }, [attemptId, examMode, activeHighlightColor, activeTool, offsetBase, onLookupVocab, onRequestNote, persistHighlightWithAnchor, sectionKey, text]);

  useEffect(() => {
    const questionHasSelection = () => {
      const root = contentRef.current;
      const selection = window.getSelection();
      if (!root || !selection || selection.isCollapsed || selection.rangeCount === 0) return false;
      const range = selection.getRangeAt(0);
      return selectionRangeWithinElement(range, root) !== null;
    };
    const detectQuestionSelection = (event: MouseEvent) => {
      if (event.button === 2) return;
      const target = event.target;
      // Chromium may finalize the text selection after the capture-phase
      // pointerup listener. Read it on the next task so the first drag opens
      // the toolbar instead of requiring another click.
      window.setTimeout(() => {
        if (!questionHasSelection()) {
          if (target instanceof Node && toolbarRef.current?.contains(target)) return;
          setAnchor(null);
          setSelectionAnchors([]);
          setToolbarPosition(null);
          setSelectedAnnotationId(null);
          return;
        }
        detectSelection();
      }, 0);
    };
    const detectKeyboardSelection = (event: KeyboardEvent) => {
      if (event.shiftKey && questionHasSelection()) detectSelection();
    };

    document.addEventListener("pointerup", detectQuestionSelection, true);
    document.addEventListener("keyup", detectKeyboardSelection, true);
    return () => {
      document.removeEventListener("pointerup", detectQuestionSelection, true);
      document.removeEventListener("keyup", detectKeyboardSelection, true);
    };
  }, [detectSelection]);

  function clearSelection() {
    window.getSelection()?.removeAllRanges();
    setAnchor(null);
    setSelectionAnchors([]);
    setToolbarPosition(null);
    setSelectedAnnotationId(null);
  }

  async function persistHighlight(color: ReadingAnnotationColor) {
    if (!anchor) return;
    await persistHighlightWithAnchor(anchor, color);
  }

  async function removeHighlight() {
    if (!selectedAnnotationId || saving) return;
    setSaving(true);
    setError("");
    try {
      await deleteReadingAnnotation(attemptId, selectedAnnotationId, skill);
      onAnnotationsChange(annotations.filter((annotation) => annotation.id !== selectedAnnotationId));
      clearSelection();
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  function selectExisting(annotation: ReadingAnnotation, target: HTMLElement) {
    if (window.getSelection()?.toString().trim()) return;
    const rect = target.getBoundingClientRect();
    setAnchor(null);
    setSelectionAnchors([]);
    setSelectedAnnotationId(annotation.id);
    setToolbarPosition(toolbarAt(rect));
    window.getSelection()?.removeAllRanges();
  }

  const content: ReactNode[] = [];
  const boundaries = [...new Set([0, text.length, ...questionAnnotations.flatMap(item => [Math.max(0, item.startOffset - offsetBase), Math.min(text.length, item.endOffset - offsetBase)])])].sort((a, b) => a - b);
  for (let index = 0; index < boundaries.length - 1; index++) {
    const start = boundaries[index], end = boundaries[index + 1];
    if (end <= start) continue;
    const marks = questionAnnotations.filter(item => item.startOffset - offsetBase <= start && item.endOffset - offsetBase >= end);
    if (!marks.length) { content.push(text.slice(start, end)); continue; }
    const selected = marks.find(item => item.type === "NOTE") ?? marks[0];
    const highlight = [...marks].reverse().find(item => item.type === "HIGHLIGHT" || item.type === "NOTE");
    const decoration = [marks.some(item => item.type === "UNDERLINE") ? "underline" : "", marks.some(item => item.type === "STRIKETHROUGH") ? "line-through" : ""].filter(Boolean).join(" ");
    content.push(<mark key={`${start}-${selected.id}`} data-reading-annotation={selected.id} data-annotation-type={selected.type === "NOTE" ? "NOTE" : "HIGHLIGHT"}
      className={`${styles.annotationMark} ${highlight ? colorClass(highlight.color) : ""}`}
      style={{ backgroundColor: highlight ? undefined : "transparent", textDecorationLine: decoration || undefined, textDecorationColor: "#e11d48", textDecorationThickness: "2px" }}
      role="button" tabIndex={0} aria-label={`${annotationLabel(selected.type)}: ${selected.selectedText.trim().slice(0, 120)}`}
      onClick={event => { event.stopPropagation(); selectExisting(selected, event.currentTarget); }}
      onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectExisting(selected, event.currentTarget); } }}
    >{text.slice(start, end)}</mark>);
  }

  const handleQuestionContextMenu = useCallback((event: ReactMouseEvent<HTMLSpanElement>) => {
    if (!examMode) return;
    const target = event.target as HTMLElement;
    const mark = target.closest<HTMLElement>("mark[data-reading-annotation]");
    if (mark && mark.dataset.readingAnnotation) {
      event.preventDefault();
      event.stopPropagation();
      const rect = mark.getBoundingClientRect();
      setAnchor(null);
      setSelectedAnnotationId(mark.dataset.readingAnnotation);
      setToolbarPosition(toolbarAt(rect));
      window.getSelection()?.removeAllRanges();
      return;
    }
    const root = contentRef.current;
    const selection = window.getSelection();
    if (!root || !selection || selection.rangeCount === 0 || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    if (!selectionRangeWithinElement(range, root)) return;
    event.preventDefault();
    event.stopPropagation();
    detectSelection();
  }, [detectSelection, examMode]);

  return <>
    {vocabularySaveDialog}
    <span ref={contentRef} data-question-annotation-surface data-attempt-id={attemptId}
      data-section-key={sectionKey} data-offset-base={offsetBase}
      onContextMenu={handleQuestionContextMenu}>{content}</span>
    {toolbarPosition && (anchor || selectedAnnotationId) && typeof document !== "undefined" ? createPortal(<div ref={toolbarRef}>
      <SelectionToolbar position={toolbarPosition} busy={saving || addingVocabulary} selected={!!selectedAnnotationId}
        onClear={clearSelection} onDelete={() => void removeHighlight()}
        onHighlight={color => { const target = anchor ?? questionAnnotations.find(item => item.id === selectedAnnotationId); if (target) void persistSelection(color); }}
        onUnderline={() => { const target = anchor ?? questionAnnotations.find(item => item.id === selectedAnnotationId); if (target) void persistSelection("RED", "UNDERLINE"); }}
        onStrike={() => { const target = anchor ?? questionAnnotations.find(item => item.id === selectedAnnotationId); if (target) void persistSelection("INK", "STRIKETHROUGH"); }}
        onNote={selectionAnchors.length > 1 ? undefined : onRequestNote ? () => { const target = anchor ?? questionAnnotations.find(item => item.id === selectedAnnotationId); if (target) { clearSelection(); onRequestNote(target); } } : undefined}
        onFlashcard={selectionAnchors.length > 1 ? undefined : () => void addQuestionVocabulary()}
        onLookup={selectionAnchors.length > 1 ? undefined : !examMode && onLookupVocab ? () => { const target = anchor ?? questionAnnotations.find(item => item.id === selectedAnnotationId); if (target) { clearSelection(); onLookupVocab(target.selectedText.trim(), vocabularyExample(text, target.startOffset - offsetBase, target.endOffset - offsetBase)); } } : undefined}
      />
    </div>, document.body) : null}
    {vocabularyMessage ? <div className={styles.annotationSuccess} role="status"><Check size={18} /><span>{vocabularyMessage}</span><button type="button" aria-label="Đóng thông báo" onClick={() => setVocabularyMessage("")}><X size={18} /></button></div> : null}
    {error ? <div className={styles.annotationToast} role="alert">
      <WarningCircle size={19} weight="fill" aria-hidden="true" />
      <span>{error}</span>
      <button type="button" onClick={() => setError("")} aria-label="Đóng thông báo"><X size={17} /></button>
    </div> : null}
  </>;
}

function toolbarAt(rect: DOMRect): ToolbarPosition {
  return {
    left: Math.min(window.innerWidth - TOOLBAR_HALF_WIDTH, Math.max(TOOLBAR_HALF_WIDTH, rect.left + rect.width / 2)),
    top: Math.max(64, rect.top - 12),
  };
}

export function ReadingAnnotations({
  attemptId,
  sectionKey,
  html,
  contentClassName,
  annotations,
  notesOpen,
  onNotesOpenChange,
  onAnnotationsChange,
  skill = "reading",
  activeTool = "cursor",
  activeHighlightColor = "YELLOW",
  examMode = false,
  onLookupVocab,
  pendingAnchor,
  onPendingAnchorChange,
}: ReadingAnnotationsProps) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const renderedContentRef = useRef<{ root: HTMLDivElement; signature: string } | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const [anchor, setAnchor] = useState<ReadingTextAnchor | null>(null);
  const [toolbarPosition, setToolbarPosition] = useState<ToolbarPosition | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [addingVocabulary, setAddingVocabulary] = useState(false);
  const { saveVocabularyCard, vocabularySaveDialog } = useVocabularySave({ examMode });
  const [vocabularyMessage, setVocabularyMessage] = useState("");
  const [error, setError] = useState("");

  const sectionAnnotations = useMemo(
    () => annotations.filter((annotation) => annotation.sectionKey === sectionKey),
    [annotations, sectionKey],
  );

  useEffect(() => {
    setAnchor(null);
    setToolbarPosition(null);
    setSelectedAnnotationId(null);
    setVocabularyMessage("");
    setError("");
  }, [sectionKey]);

  useEffect(() => {
    if (!error) return;
    const timeoutId = window.setTimeout(() => setError(""), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [error]);

  useEffect(() => {
    if (!toolbarPosition) return;

    const dismissOnOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && toolbarRef.current?.contains(target)) return;
      window.getSelection()?.removeAllRanges();
      setAnchor(null);
      setToolbarPosition(null);
      setSelectedAnnotationId(null);
    };

    document.addEventListener("pointerdown", dismissOnOutsidePointerDown);
    return () => document.removeEventListener("pointerdown", dismissOnOutsidePointerDown);
  }, [toolbarPosition]);

  useEffect(() => {
    if (!vocabularyMessage) return;
    const timeoutId = window.setTimeout(() => setVocabularyMessage(""), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [vocabularyMessage]);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (toolbarPosition) {
        setToolbarPosition(null);
        setAnchor(null);
      } else if (notesOpen) {
        onNotesOpenChange(false);
      }
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [notesOpen, onNotesOpenChange, toolbarPosition]);

  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;
    // A save acknowledgement changes timestamps but must not replace the DOM
    // again: the learner may already be selecting the next phrase.
    const signature = JSON.stringify([html, sectionAnnotations.map(mark => [
      mark.id, mark.type, mark.color, mark.startOffset, mark.endOffset, mark.selectedText, mark.note,
    ])]);
    if (renderedContentRef.current?.root === root && renderedContentRef.current.signature === signature) return;
    renderedContentRef.current = { root, signature };
    root.innerHTML = html;

    [...sectionAnnotations]
      .filter((annotation) => annotation.startOffset < QUESTION_ANNOTATION_OFFSET)
      .sort((left, right) => right.startOffset - left.startOffset)
      .forEach((annotation) => applyAnnotationMark(root, annotation));
  }, [html, sectionAnnotations]);

  function clearSelection() {
    window.getSelection()?.removeAllRanges();
    setToolbarPosition(null);
  }

  function overlapsExisting(candidate: ReadingTextAnchor, type: ReadingAnnotationType) {
    return sectionAnnotations.some((annotation) =>
      annotation.type === type && candidate.startOffset < annotation.endOffset && candidate.endOffset > annotation.startOffset);
  }

  const persistAnnotationWithAnchor = useCallback(async (
    targetAnchor: ReadingTextAnchor,
    type: ReadingAnnotationType,
    color: ReadingAnnotationColor,
    note: string | null,
  ) => {
    if (saving) return;
    const existingHighlight = sectionAnnotations.find((annotation) => annotation.type === type
        && annotation.startOffset === targetAnchor.startOffset
        && annotation.endOffset === targetAnchor.endOffset);
    if (existingHighlight) {
      setError("");
      setAnchor(null);
      clearSelection();
      if (existingHighlight.color === color && existingHighlight.note === note) return;

      setSaving(true);
      setError("");
      const previous = annotations;
      const timestamp = new Date().toISOString();
      onAnnotationsChange(previous.map((annotation) => annotation.id === existingHighlight.id
        ? { ...annotation, color, updatedAt: timestamp }
        : annotation));
      const request: SaveReadingAnnotationRequest = { sectionKey, type, color, ...targetAnchor, note };
      try {
        const saved = await saveReadingAnnotation(attemptId, existingHighlight.id, request, skill);
        onAnnotationsChange(previous.map((annotation) => annotation.id === saved.id ? saved : annotation));
      } catch (failure) {
        onAnnotationsChange(previous);
        setError(requestMessage(failure));
      } finally {
        setSaving(false);
      }
      return;
    }
    if (overlapsExisting(targetAnchor, type)) {
      setError("Đoạn này đã có định dạng hoặc ghi chú. Hãy chọn một đoạn khác.");
      clearSelection();
      return;
    }
    setSaving(true);
    setError("");
    const annotationId = crypto.randomUUID();
    const request: SaveReadingAnnotationRequest = { sectionKey, type, color, ...targetAnchor, note };
    const timestamp = new Date().toISOString();
    const optimistic: ReadingAnnotation = {
      id: annotationId,
      ...request,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    onAnnotationsChange([...annotations, optimistic]);
    setAnchor(null);
    clearSelection();
    try {
      const saved = await saveReadingAnnotation(attemptId, annotationId, request, skill);
      onAnnotationsChange([...annotations, saved]);
      setSelectedAnnotationId(saved.id);
      if (type === "NOTE") onNotesOpenChange(true);
    } catch (failure) {
      onAnnotationsChange(annotations);
      if (type === "NOTE") {
        onPendingAnchorChange?.(targetAnchor);
        onNotesOpenChange(true);
      }
      setError(requestMessage(failure));
    } finally {
      setSaving(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annotations, attemptId, onAnnotationsChange, onNotesOpenChange, onPendingAnchorChange, saving, sectionAnnotations, sectionKey, skill]);

  const detectSelection = useCallback(() => {
    window.setTimeout(() => {
      const root = contentRef.current;
      const selection = window.getSelection();
      if (!root || !selection || selection.rangeCount === 0 || selection.isCollapsed) return;
      const range = selection.getRangeAt(0);
      if (!root.contains(range.commonAncestorContainer)) return;

      const text = root.textContent ?? "";
      const startRange = document.createRange();
      startRange.selectNodeContents(root);
      startRange.setEnd(range.startContainer, range.startOffset);
      const endRange = document.createRange();
      endRange.selectNodeContents(root);
      endRange.setEnd(range.endContainer, range.endOffset);
      const startOffset = startRange.toString().length;
      const endOffset = endRange.toString().length;
      const selectedText = text.slice(startOffset, endOffset);
      if (!selectedText.trim() || endOffset <= startOffset || selectedText.length > 5000) return;

      const nextAnchor: ReadingTextAnchor = {
        startOffset,
        endOffset,
        selectedText,
        prefix: text.slice(Math.max(0, startOffset - CONTEXT_LENGTH), startOffset),
        suffix: text.slice(endOffset, endOffset + CONTEXT_LENGTH),
      };

      if (!examMode && activeTool === "vocab" && onLookupVocab) {
        selection.removeAllRanges();
        onLookupVocab(selectedText.trim(), vocabularyExampleAtOffsets(root, startOffset, endOffset));
        return;
      }

      if (activeTool === "highlight") {
        void persistAnnotationWithAnchor(nextAnchor, "HIGHLIGHT", activeHighlightColor, null);
        return;
      }

      if (activeTool === "note") {
        selection.removeAllRanges();
        onPendingAnchorChange?.(nextAnchor);
        setAnchor(nextAnchor);
        setSelectedAnnotationId(null);
        onNotesOpenChange(true);
        return;
      }

      const rect = range.getBoundingClientRect();
      setAnchor(nextAnchor);
      setToolbarPosition({
        left: Math.min(window.innerWidth - TOOLBAR_HALF_WIDTH, Math.max(TOOLBAR_HALF_WIDTH, rect.left + rect.width / 2)),
        top: Math.max(64, rect.top - 12),
      });
      setError("");
    }, 0);
  }, [examMode, activeHighlightColor, activeTool, onLookupVocab, onNotesOpenChange, onPendingAnchorChange, persistAnnotationWithAnchor]);

  async function persistAnnotation(type: ReadingAnnotationType, color: ReadingAnnotationColor, note: string | null) {
    if (!anchor) return;
    await persistAnnotationWithAnchor(anchor, type, color, note);
  }

  function beginNote(target = anchor) {
    if (target) {
      setAnchor(target);
      onPendingAnchorChange?.(target);
    }
    clearSelection();
    setSelectedAnnotationId(null);
    onNotesOpenChange(true);
  }

  function dismissSelection() {
    setAnchor(null);
    clearSelection();
  }

  async function addSelectedToVocabulary() {
    const target = anchor ?? sectionAnnotations.find(item => item.id === selectedAnnotationId);
    if (!target || addingVocabulary) return;
    const term = target.selectedText.trim().replace(/\s+/g, " ");
    if (term.length > 200) {
      setError("Flashcard chỉ nhận một từ hoặc cụm từ tối đa 200 ký tự.");
      return;
    }
    setAddingVocabulary(true);
    setError("");
    setVocabularyMessage("");
    try {
      const saved = await saveVocabularyCard({
        term,
        exampleSentence: vocabularyExampleAtOffsets(contentRef.current, target.startOffset, target.endOffset),
        sourceLabel: `${skill === "listening" ? "Listening" : "Reading"} · ${sectionKey}`,
      });
      if (!saved) return;
      setVocabularyMessage(`Đã thêm “${saved.term}” vào Sổ từ vựng.`);
      setAnchor(null);
      clearSelection();
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      setAddingVocabulary(false);
    }
  }

  function onContentClick(event: ReactMouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    const mark = target.closest<HTMLElement>("mark[data-reading-annotation]");
    if (!mark) return;
    setSelectedAnnotationId(mark.dataset.readingAnnotation ?? null);
    setAnchor(null);
    setToolbarPosition(toolbarAt(mark.getBoundingClientRect()));
  }

  function onContentContextMenu(event: ReactMouseEvent<HTMLDivElement>) {
    if (!examMode) return;
    const target = event.target as HTMLElement;
    const mark = target.closest<HTMLElement>("mark[data-reading-annotation]");
    if (mark && mark.dataset.readingAnnotation) {
      event.preventDefault();
      event.stopPropagation();
      const rect = mark.getBoundingClientRect();
      setAnchor(null);
      setSelectedAnnotationId(mark.dataset.readingAnnotation);
      setToolbarPosition(toolbarAt(rect));
      window.getSelection()?.removeAllRanges();
      return;
    }
    const root = contentRef.current;
    const selection = window.getSelection();
    if (!root || !selection || selection.rangeCount === 0 || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return;
    event.preventDefault();
    event.stopPropagation();
    detectSelection();
  }

  async function removeExistingMark() {
    if (!selectedAnnotationId || saving) return;
    setSaving(true);
    setError("");
    try {
      await deleteReadingAnnotation(attemptId, selectedAnnotationId, skill);
      onAnnotationsChange(annotations.filter((annotation) => annotation.id !== selectedAnnotationId));
      setSelectedAnnotationId(null);
      clearSelection();
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  function onContentKeyUp(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.shiftKey || event.key === "ContextMenu") detectSelection();
  }

  const effectivePendingAnchor = pendingAnchor !== undefined ? pendingAnchor : anchor;

  return <>
    {vocabularySaveDialog}
    <div
      ref={contentRef}
      className={contentClassName}
      onMouseUp={detectSelection}
      onTouchEnd={detectSelection}
      onKeyUp={onContentKeyUp}
      onClick={onContentClick}
      onContextMenu={onContentContextMenu}
    />

    {toolbarPosition && (anchor || selectedAnnotationId) ? <div ref={toolbarRef}>
      <SelectionToolbar position={toolbarPosition} busy={saving || addingVocabulary} selected={!!selectedAnnotationId}
        onClear={dismissSelection} onDelete={() => void removeExistingMark()}
        onHighlight={color => { const target = anchor ?? sectionAnnotations.find(item => item.id === selectedAnnotationId); if (target) void persistAnnotationWithAnchor(target, "HIGHLIGHT", color, null); }}
        onUnderline={() => { const target = anchor ?? sectionAnnotations.find(item => item.id === selectedAnnotationId); if (target) void persistAnnotationWithAnchor(target, "UNDERLINE", "RED", null); }}
        onStrike={() => { const target = anchor ?? sectionAnnotations.find(item => item.id === selectedAnnotationId); if (target) void persistAnnotationWithAnchor(target, "STRIKETHROUGH", "INK", null); }}
        onNote={() => { const target = anchor ?? sectionAnnotations.find(item => item.id === selectedAnnotationId); if (target) beginNote(target); else onNotesOpenChange(true); }}
        onFlashcard={() => void addSelectedToVocabulary()}
        onLookup={!examMode && onLookupVocab ? () => { const target = anchor ?? sectionAnnotations.find(item => item.id === selectedAnnotationId); if (target) { setAnchor(null); clearSelection(); onLookupVocab(target.selectedText.trim(), vocabularyExampleAtOffsets(contentRef.current, target.startOffset, target.endOffset)); } } : undefined}
      />
    </div> : null}

    {vocabularyMessage ? <div className={styles.annotationSuccess} role="status">
      <Check size={19} weight="bold" aria-hidden="true" />
      <span>{vocabularyMessage}</span>
      <button type="button" onClick={() => setVocabularyMessage("")} aria-label="Đóng thông báo"><X size={17} /></button>
    </div> : null}

    {error && !notesOpen ? <div className={styles.annotationToast} role="alert">
      <WarningCircle size={19} weight="fill" aria-hidden="true" />
      <span>{error}</span>
      <button type="button" onClick={() => setError("")} aria-label="Đóng thông báo"><X size={17} /></button>
    </div> : null}

    <PracticeNotesDrawer
      attemptId={attemptId}
      sectionKey={sectionKey}
      skill={skill}
      annotations={annotations}
      open={notesOpen}
      onOpenChange={onNotesOpenChange}
      onAnnotationsChange={onAnnotationsChange}
      pendingAnchor={effectivePendingAnchor}
      onPendingAnchorChange={(next) => {
        setAnchor(next);
        onPendingAnchorChange?.(next);
      }}
      selectedAnnotationId={selectedAnnotationId}
      onSelectAnnotationId={setSelectedAnnotationId}
    />
  </>;
}

export interface PracticeNotesDrawerProps {
  attemptId: string;
  sectionKey: string;
  skill?: "reading" | "listening";
  annotations: ReadingAnnotation[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAnnotationsChange: (annotations: ReadingAnnotation[]) => void;
  pendingAnchor?: ReadingTextAnchor | null;
  onPendingAnchorChange?: (anchor: ReadingTextAnchor | null) => void;
  selectedAnnotationId?: string | null;
  onSelectAnnotationId?: (id: string | null) => void;
}

export function PracticeNotesDrawer({
  attemptId,
  sectionKey,
  skill = "reading",
  annotations,
  open,
  onOpenChange,
  onAnnotationsChange,
  pendingAnchor = null,
  onPendingAnchorChange,
  selectedAnnotationId = null,
  onSelectAnnotationId,
}: PracticeNotesDrawerProps) {
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const sectionAnnotations = useMemo(
    () => annotations.filter((annotation) => annotation.sectionKey === sectionKey),
    [annotations, sectionKey],
  );

  useEffect(() => {
    if (open && pendingAnchor) {
      window.setTimeout(() => noteInputRef.current?.focus(), 0);
    }
  }, [open, pendingAnchor]);

  useEffect(() => {
    if (!open) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [open, onOpenChange]);

  async function saveNote() {
    if (!pendingAnchor || saving || !noteDraft.trim()) return;
    setSaving(true);
    setError("");
    const annotationId = crypto.randomUUID();
    const request: SaveReadingAnnotationRequest = {
      sectionKey,
      type: "NOTE",
      color: "YELLOW",
      ...pendingAnchor,
      note: noteDraft.trim(),
    };
    const timestamp = new Date().toISOString();
    const optimistic: ReadingAnnotation = {
      id: annotationId,
      ...request,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const previous = annotations;
    onAnnotationsChange([...previous, optimistic]);
    onPendingAnchorChange?.(null);
    setNoteDraft("");
    try {
      const saved = await saveReadingAnnotation(attemptId, annotationId, request, skill);
      onAnnotationsChange([...previous, saved]);
      onSelectAnnotationId?.(saved.id);
    } catch (failure) {
      onAnnotationsChange(previous);
      onPendingAnchorChange?.(pendingAnchor);
      setError(requestMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  async function removeAnnotation(annotationId: string) {
    if (deletingId) return;
    setDeletingId(annotationId);
    setError("");
    try {
      await deleteReadingAnnotation(attemptId, annotationId, skill);
      onAnnotationsChange(annotations.filter((annotation) => annotation.id !== annotationId));
      if (selectedAnnotationId === annotationId) onSelectAnnotationId?.(null);
      setConfirmDeleteId(null);
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      setDeletingId(null);
    }
  }

  function focusAnnotation(annotationId: string) {
    const mark = document.querySelector<HTMLElement>(`mark[data-reading-annotation="${annotationId}"]`);
    mark?.scrollIntoView({ behavior: "smooth", block: "center" });
    mark?.focus({ preventScroll: true });
    onSelectAnnotationId?.(annotationId);
  }

  if (!open) return null;

  return (
    <>
      <button type="button" className={styles.drawerBackdrop} onClick={() => onOpenChange(false)} aria-label="Đóng ngăn ghi chú" />
      <aside className={styles.notesDrawer} aria-label="Ghi chú và đoạn tô sáng">
        <header className={styles.drawerHeader}>
          <div>
            <span>{skill === "listening" ? "CÔNG CỤ NGHE" : "CÔNG CỤ ĐỌC"}</span>
            <h2>Ghi chú &amp; tô sáng</h2>
          </div>
          <button type="button" onClick={() => onOpenChange(false)} aria-label="Đóng ghi chú"><X size={21} /></button>
        </header>

        <div className={styles.drawerBody}>
          {error ? <div className={styles.annotationError} role="alert">{error}</div> : null}

          {pendingAnchor ? (
            <section className={styles.noteComposer} aria-labelledby="new-note-title">
              <div className={styles.composerLabel}><NotePencil size={18} aria-hidden="true" /><strong id="new-note-title">Ghi chú mới</strong></div>
              <blockquote>{pendingAnchor.selectedText.trim()}</blockquote>
              <label htmlFor="reading-note-draft">Nội dung ghi chú</label>
              <textarea
                ref={noteInputRef}
                id="reading-note-draft"
                value={noteDraft}
                onChange={(event) => setNoteDraft(event.target.value)}
                maxLength={2000}
                rows={4}
                placeholder="Ví dụ: Ý chính của đoạn, từ khóa cần đối chiếu..."
              />
              <div className={styles.composerFooter}>
                <span>{noteDraft.length}/2000</span>
                <button type="button" onClick={() => { onPendingAnchorChange?.(null); setNoteDraft(""); }} disabled={saving}>Hủy</button>
                <button type="button" onClick={() => void saveNote()} disabled={saving || !noteDraft.trim()}>
                  {saving ? <SpinnerGap size={17} className={styles.spin} /> : <Check size={17} />}
                  Lưu ghi chú
                </button>
              </div>
            </section>
          ) : null}

          <div className={styles.annotationListHeading}>
            <strong>{skill === "listening" ? "Phần nghe hiện tại" : "Passage hiện tại"}</strong>
            <span>{sectionAnnotations.length} mục</span>
          </div>

          {sectionAnnotations.length === 0 && !pendingAnchor ? (
            <div className={styles.emptyNotes}>
              <Highlighter size={28} weight="duotone" aria-hidden="true" />
              <strong>Chưa có ghi chú</strong>
              <p>Bôi đen một đoạn văn bản, sau đó chọn Ghi chú (N) hoặc Tô sáng (H).</p>
            </div>
          ) : null}

          <div className={styles.annotationList}>
            {sectionAnnotations.map((annotation) => (
              <article key={annotation.id} className={`${styles.annotationCard} ${selectedAnnotationId === annotation.id ? styles.annotationCardActive : ""}`}>
                <button type="button" className={styles.annotationSummary} onClick={() => focusAnnotation(annotation.id)}>
                  <span className={`${styles.colorSwatch} ${colorClass(annotation.color)}`} aria-hidden="true" />
                  <span>{annotationLabel(annotation.type)}</span>
                </button>
                <blockquote>{annotation.selectedText.trim()}</blockquote>
                {annotation.note ? <p>{annotation.note}</p> : null}
                <div className={styles.annotationActions}>
                  {confirmDeleteId === annotation.id ? (
                    <>
                      <span>Xóa mục này?</span>
                      <button type="button" onClick={() => setConfirmDeleteId(null)} disabled={deletingId === annotation.id}>Giữ lại</button>
                      <button type="button" className={styles.deleteConfirm} onClick={() => void removeAnnotation(annotation.id)} disabled={deletingId === annotation.id}>
                        {deletingId === annotation.id ? <SpinnerGap size={15} className={styles.spin} /> : null} Xóa
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setConfirmDeleteId(annotation.id)}><Trash size={16} />Xóa</button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      </aside>
    </>
  );
}

function colorClass(color: ReadingAnnotationColor) {
  if (color === "CYAN") return styles.swatchCyan;
  if (color === "GREEN") return styles.swatchGreen;
  if (color === "PINK") return styles.swatchPink;
  if (color === "RED") return styles.swatchRed;
  if (color === "INK") return styles.swatchInk;
  return styles.swatchYellow;
}

function annotationLabel(type: ReadingAnnotationType) {
  if (type === "NOTE") return "Ghi chú";
  if (type === "UNDERLINE") return "Đã gạch chân";
  if (type === "STRIKETHROUGH") return "Đã gạch ngang";
  return "Đã tô sáng";
}

function ColorTool({
  color,
  label,
  disabled,
  onSelect,
}: {
  color: ReadingAnnotationColor;
  label: string;
  disabled: boolean;
  onSelect: (color: ReadingAnnotationColor) => void;
}) {
  return <button
    type="button"
    className={styles.colorToolButton}
    onClick={() => onSelect(color)}
    disabled={disabled}
    aria-label={label}
    title={label}
  ><span className={`${styles.toolbarSwatch} ${colorClass(color)}`} aria-hidden="true" /></button>;
}

function applyAnnotationMark(root: HTMLElement, annotation: ReadingAnnotation) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const segments: Array<{ node: Text; start: number; end: number }> = [];
  let position = 0;
  let current = walker.nextNode() as Text | null;
  while (current) {
    const nextPosition = position + current.data.length;
    const segmentStart = Math.max(annotation.startOffset, position);
    const segmentEnd = Math.min(annotation.endOffset, nextPosition);
    if (segmentStart < segmentEnd) {
      segments.push({ node: current, start: segmentStart - position, end: segmentEnd - position });
    }
    position = nextPosition;
    if (position >= annotation.endOffset) break;
    current = walker.nextNode() as Text | null;
  }

  segments.reverse().forEach((segment) => {
    const range = document.createRange();
    range.setStart(segment.node, segment.start);
    range.setEnd(segment.node, segment.end);
    const mark = document.createElement("mark");
    mark.dataset.readingAnnotation = annotation.id;
    mark.dataset.annotationType = annotation.type;
    mark.className = `${styles.annotationMark} ${colorClass(annotation.color)}`;
    mark.tabIndex = 0;
    mark.setAttribute("role", "button");
    const excerpt = annotation.selectedText.trim().slice(0, 120);
    mark.setAttribute("aria-label", `${annotationLabel(annotation.type)}: ${excerpt}`);
    try {
      range.surroundContents(mark);
    } catch {
      // Ignore one stale text segment without affecting the immutable passage.
    }
  });
}
