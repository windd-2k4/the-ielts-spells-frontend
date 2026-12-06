"use client";

import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from "react";
import type { ReadingAnnotation, ReadingAnnotationColor, ReadingAnnotationType, SaveReadingAnnotationRequest } from "@ielts/contracts";
import { Cards, Check, Highlighter, NotePencil, PencilSimpleLine, SpinnerGap, Translate, Trash, WarningCircle, X } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addVocabularyCard } from "@/features/flashcards/flashcardApi";
import { deleteReadingAnnotation, saveReadingAnnotation } from "./readingApi";
import { requestMessage } from "./readingFormat";
import type { PracticeToolMode } from "./PracticeChrome";
import styles from "./ReadingAnnotations.module.css";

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
}

const CONTEXT_LENGTH = 80;
const TOOLBAR_HALF_WIDTH = 210;
const QUESTION_ANNOTATION_OFFSET = 1_000_000;
const QUESTION_ANNOTATION_STRIDE = 100_000;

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
}: ReadingQuestionTextProps) {
  const contentRef = useRef<HTMLSpanElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const [anchor, setAnchor] = useState<ReadingTextAnchor | null>(null);
  const [toolbarPosition, setToolbarPosition] = useState<ToolbarPosition | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const offsetBase = QUESTION_ANNOTATION_OFFSET + questionNumber * QUESTION_ANNOTATION_STRIDE;
  const offsetLimit = offsetBase + QUESTION_ANNOTATION_STRIDE;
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
    setToolbarPosition(null);
    setSelectedAnnotationId(null);
    setError("");
  }, [sectionKey, questionNumber]);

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

  const persistHighlightWithAnchor = useCallback(async (targetAnchor: ReadingTextAnchor, color: ReadingAnnotationColor) => {
    if (saving) return;
    if (questionAnnotations.some((annotation) =>
      targetAnchor.startOffset < annotation.endOffset && targetAnchor.endOffset > annotation.startOffset)) {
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
      type: "HIGHLIGHT",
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

  const detectSelection = useCallback(() => {
    window.setTimeout(() => {
      const root = contentRef.current;
      const selection = window.getSelection();
      if (!root || !selection || selection.rangeCount === 0 || selection.isCollapsed) return;
      const range = selection.getRangeAt(0);
      if (!root.contains(range.commonAncestorContainer)) return;

      const startRange = document.createRange();
      startRange.selectNodeContents(root);
      startRange.setEnd(range.startContainer, range.startOffset);
      const endRange = document.createRange();
      endRange.selectNodeContents(root);
      endRange.setEnd(range.endContainer, range.endOffset);
      const localStart = startRange.toString().length;
      const localEnd = endRange.toString().length;
      const selectedText = text.slice(localStart, localEnd);
      if (!selectedText.trim() || localEnd <= localStart || selectedText.length > 5000) return;

      const nextAnchor: ReadingTextAnchor = {
        startOffset: offsetBase + localStart,
        endOffset: offsetBase + localEnd,
        selectedText,
        prefix: text.slice(Math.max(0, localStart - CONTEXT_LENGTH), localStart),
        suffix: text.slice(localEnd, localEnd + CONTEXT_LENGTH),
      };

      if (activeTool === "vocab" && onLookupVocab) {
        selection.removeAllRanges();
        onLookupVocab(selectedText.trim(), `${nextAnchor.prefix}${selectedText}${nextAnchor.suffix}`.trim());
        return;
      }

      if (activeTool === "highlight") {
        void persistHighlightWithAnchor(nextAnchor, activeHighlightColor);
        return;
      }

      if (activeTool === "note" && onRequestNote) {
        selection.removeAllRanges();
        onRequestNote(nextAnchor);
        return;
      }

      const rect = range.getBoundingClientRect();
      setAnchor(nextAnchor);
      setSelectedAnnotationId(null);
      setToolbarPosition(toolbarAt(rect));
      setError("");
    }, 0);
  }, [activeHighlightColor, activeTool, offsetBase, onLookupVocab, onRequestNote, persistHighlightWithAnchor, text]);

  function clearSelection() {
    window.getSelection()?.removeAllRanges();
    setAnchor(null);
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
    const rect = target.getBoundingClientRect();
    setAnchor(null);
    setSelectedAnnotationId(annotation.id);
    setToolbarPosition(toolbarAt(rect));
    window.getSelection()?.removeAllRanges();
  }

  const content: ReactNode[] = [];
  let cursor = 0;
  for (const annotation of questionAnnotations) {
    const start = Math.max(0, annotation.startOffset - offsetBase);
    const end = Math.min(text.length, annotation.endOffset - offsetBase);
    if (start > cursor) content.push(text.slice(cursor, start));
    if (end > start) {
      content.push(
        <mark
          key={annotation.id}
          data-reading-annotation={annotation.id}
          data-annotation-type={annotation.type}
          className={`${styles.annotationMark} ${colorClass(annotation.color)}`}
          role="button"
          tabIndex={0}
          aria-label={`Đã tô sáng: ${annotation.selectedText.trim().slice(0, 120)}`}
          onClick={(event) => { event.stopPropagation(); selectExisting(annotation, event.currentTarget); }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            selectExisting(annotation, event.currentTarget);
          }}
        >
          {text.slice(start, end)}
        </mark>,
      );
      cursor = end;
    }
  }
  if (cursor < text.length) content.push(text.slice(cursor));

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
    if (!root.contains(range.commonAncestorContainer)) return;
    event.preventDefault();
    event.stopPropagation();
    detectSelection();
  }, [detectSelection, examMode]);

  return <>
    <span ref={contentRef} onMouseUp={detectSelection} onTouchEnd={detectSelection} onContextMenu={handleQuestionContextMenu}>{content}</span>
    {toolbarPosition && (anchor || selectedAnnotationId) ? (
      examMode ? (
        <div
          ref={toolbarRef}
          className={styles.examContextMenu}
          style={{ left: toolbarPosition.left, top: toolbarPosition.top }}
          role="menu"
          aria-label="Công cụ phòng thi CBT"
          onMouseDown={(event) => event.preventDefault()}
        >
          {selectedAnnotationId ? (
            <button
              type="button"
              className={`${styles.examContextBtn} ${styles.examContextBtnDanger}`}
              onClick={() => void removeHighlight()}
              disabled={saving}
            >
              <Trash size={15} weight="bold" aria-hidden="true" />
              <span>Xóa tô sáng</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                className={styles.examContextBtn}
                onClick={() => void persistHighlight("YELLOW")}
                disabled={saving}
              >
                <span className={styles.examContextSwatch} aria-hidden="true" />
                <span>Highlight</span>
              </button>
              {onRequestNote && anchor ? (
                <button
                  type="button"
                  className={styles.examContextBtn}
                  onClick={() => {
                    const pending = anchor;
                    clearSelection();
                    onRequestNote(pending);
                  }}
                  disabled={saving}
                >
                  <PencilSimpleLine size={15} weight="bold" aria-hidden="true" />
                  <span>Notes</span>
                </button>
              ) : null}
            </>
          )}
        </div>
      ) : (
        <div
          ref={toolbarRef}
          className={styles.selectionToolbar}
          style={{ left: toolbarPosition.left, top: toolbarPosition.top }}
          role="toolbar"
          aria-label={selectedAnnotationId ? "Công cụ cho đoạn đã tô sáng" : "Chọn màu tô sáng câu hỏi"}
          onMouseDown={(event) => event.preventDefault()}
        >
          <button type="button" className={styles.toolButton} onClick={() => void (selectedAnnotationId ? removeHighlight() : clearSelection())} disabled={saving} aria-label={selectedAnnotationId ? "Xóa tô sáng" : "Bỏ chọn đoạn văn"} title={selectedAnnotationId ? "Xóa tô sáng" : "Bỏ chọn"}>
            <Trash size={18} weight="fill" aria-hidden="true" />
          </button>
          {!selectedAnnotationId ? <>
            {onRequestNote && anchor ? (
              <button
                type="button"
                className={styles.toolButton}
                onClick={() => {
                  const pending = anchor;
                  clearSelection();
                  onRequestNote(pending);
                }}
                disabled={saving}
                aria-label="Ghi chú cho đoạn đã chọn"
                title="Thêm ghi chú"
              >
                <PencilSimpleLine size={18} weight="bold" aria-hidden="true" />
              </button>
            ) : null}
            <span className={styles.toolDivider} aria-hidden="true" />
            <ColorTool color="CYAN" label="Tô xanh dương" disabled={saving} onSelect={(color) => void persistHighlight(color)} />
            <ColorTool color="PINK" label="Tô hồng" disabled={saving} onSelect={(color) => void persistHighlight(color)} />
            <ColorTool color="GREEN" label="Tô xanh lá" disabled={saving} onSelect={(color) => void persistHighlight(color)} />
            <ColorTool color="YELLOW" label="Tô vàng" disabled={saving} onSelect={(color) => void persistHighlight(color)} />
            {onLookupVocab && anchor ? (
              <button
                type="button"
                className={styles.toolButton}
                onClick={() => {
                  const term = anchor.selectedText.trim();
                  const ctx = `${anchor.prefix}${anchor.selectedText}${anchor.suffix}`.trim();
                  clearSelection();
                  onLookupVocab(term, ctx);
                }}
                disabled={saving}
                aria-label="Tra từ vựng"
                title="Tra từ vựng"
              >
                <Translate size={18} weight="bold" aria-hidden="true" />
              </button>
            ) : null}
          </> : null}
        </div>
      )
    ) : null}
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
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const [anchor, setAnchor] = useState<ReadingTextAnchor | null>(null);
  const [toolbarPosition, setToolbarPosition] = useState<ToolbarPosition | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [addingVocabulary, setAddingVocabulary] = useState(false);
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

  function overlapsExisting(candidate: ReadingTextAnchor) {
    return sectionAnnotations.some((annotation) =>
      candidate.startOffset < annotation.endOffset && candidate.endOffset > annotation.startOffset);
  }

  const persistAnnotationWithAnchor = useCallback(async (
    targetAnchor: ReadingTextAnchor,
    type: ReadingAnnotationType,
    color: ReadingAnnotationColor,
    note: string | null,
  ) => {
    if (saving) return;
    if (overlapsExisting(targetAnchor)) {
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

      if (activeTool === "vocab" && onLookupVocab) {
        selection.removeAllRanges();
        onLookupVocab(selectedText.trim(), `${nextAnchor.prefix}${selectedText}${nextAnchor.suffix}`.trim());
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
  }, [activeHighlightColor, activeTool, onLookupVocab, onNotesOpenChange, onPendingAnchorChange, persistAnnotationWithAnchor]);

  async function persistAnnotation(type: ReadingAnnotationType, color: ReadingAnnotationColor, note: string | null) {
    if (!anchor) return;
    await persistAnnotationWithAnchor(anchor, type, color, note);
  }

  function beginNote() {
    if (anchor) {
      onPendingAnchorChange?.(anchor);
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
    if (!anchor || addingVocabulary) return;
    const term = anchor.selectedText.trim().replace(/\s+/g, " ");
    if (term.length > 200) {
      setError("Flashcard chỉ nhận một từ hoặc cụm từ tối đa 200 ký tự.");
      return;
    }
    setAddingVocabulary(true);
    setError("");
    setVocabularyMessage("");
    try {
      await addVocabularyCard({
        term,
        exampleSentence: `${anchor.prefix}${anchor.selectedText}${anchor.suffix}`.trim(),
        sourceLabel: `${skill === "listening" ? "Listening" : "Reading"} · ${sectionKey}`,
      });
      setVocabularyMessage(`Đã thêm “${term}” vào Sổ từ vựng.`);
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
    setToolbarPosition(null);
    onNotesOpenChange(true);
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
    <div
      ref={contentRef}
      className={contentClassName}
      onMouseUp={detectSelection}
      onTouchEnd={detectSelection}
      onKeyUp={onContentKeyUp}
      onClick={onContentClick}
      onContextMenu={onContentContextMenu}
    />

    {toolbarPosition && (anchor || (examMode && selectedAnnotationId)) ? (
      examMode ? (
        <div
          ref={toolbarRef}
          className={styles.examContextMenu}
          style={{ left: toolbarPosition.left, top: toolbarPosition.top }}
          role="menu"
          aria-label="Công cụ phòng thi CBT"
          onMouseDown={(event) => event.preventDefault()}
        >
          {selectedAnnotationId ? (
            <>
              <button
                type="button"
                className={styles.examContextBtn}
                onClick={() => {
                  setToolbarPosition(null);
                  onNotesOpenChange(true);
                }}
                disabled={saving}
              >
                <PencilSimpleLine size={15} weight="bold" aria-hidden="true" />
                <span>Xem ghi chú</span>
              </button>
              <button
                type="button"
                className={`${styles.examContextBtn} ${styles.examContextBtnDanger}`}
                onClick={() => void removeExistingMark()}
                disabled={saving}
              >
                <Trash size={15} weight="bold" aria-hidden="true" />
                <span>Xóa tô sáng</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={styles.examContextBtn}
                onClick={() => void persistAnnotation("HIGHLIGHT", "YELLOW", null)}
                disabled={saving}
              >
                <span className={styles.examContextSwatch} aria-hidden="true" />
                <span>Highlight</span>
              </button>
              <button
                type="button"
                className={styles.examContextBtn}
                onClick={beginNote}
                disabled={saving}
              >
                <PencilSimpleLine size={15} weight="bold" aria-hidden="true" />
                <span>Notes</span>
              </button>
            </>
          )}
        </div>
      ) : anchor ? (
        <div
          ref={toolbarRef}
          className={styles.selectionToolbar}
          style={{ left: toolbarPosition.left, top: toolbarPosition.top }}
          role="toolbar"
          aria-label="Công cụ cho đoạn văn đã chọn"
          onMouseDown={(event) => event.preventDefault()}
        >
          <button type="button" className={styles.toolButton} onClick={dismissSelection} disabled={saving} aria-label="Bỏ chọn đoạn văn" title="Bỏ chọn">
            <Trash size={18} weight="fill" aria-hidden="true" />
          </button>
          <button type="button" className={styles.toolButton} onClick={beginNote} disabled={saving} aria-label="Thêm ghi chú cho đoạn đã chọn" title="Thêm ghi chú">
            <PencilSimpleLine size={19} weight="bold" aria-hidden="true" />
          </button>
          <span className={styles.toolDivider} aria-hidden="true" />
          <ColorTool color="CYAN" label="Tô xanh dương" disabled={saving} onSelect={(color) => void persistAnnotation("HIGHLIGHT", color, null)} />
          <ColorTool color="PINK" label="Tô hồng" disabled={saving} onSelect={(color) => void persistAnnotation("HIGHLIGHT", color, null)} />
          <ColorTool color="GREEN" label="Tô xanh lá" disabled={saving} onSelect={(color) => void persistAnnotation("HIGHLIGHT", color, null)} />
          <ColorTool color="YELLOW" label="Tô vàng" disabled={saving} onSelect={(color) => void persistAnnotation("HIGHLIGHT", color, null)} />
          <button type="button" className={styles.textToolButton} onClick={() => void persistAnnotation("UNDERLINE", "RED", null)} disabled={saving} aria-label="Gạch chân đoạn đã chọn" title="Gạch chân">
            <span className={styles.underlineGlyph}>abc</span>
          </button>
          <button type="button" className={styles.textToolButton} onClick={() => void persistAnnotation("STRIKETHROUGH", "INK", null)} disabled={saving} aria-label="Gạch ngang đoạn đã chọn" title="Gạch ngang">
            <span className={styles.strikeGlyph}>abc</span>
          </button>
          {onLookupVocab ? (
            <button
              type="button"
              className={styles.toolButton}
              onClick={() => {
                const term = anchor.selectedText.trim();
                const ctx = `${anchor.prefix}${anchor.selectedText}${anchor.suffix}`.trim();
                setAnchor(null);
                clearSelection();
                onLookupVocab(term, ctx);
              }}
              disabled={saving}
              aria-label="Tra từ vựng"
              title="Tra từ vựng"
            >
              <Translate size={18} weight="bold" aria-hidden="true" />
            </button>
          ) : null}
          <button type="button" className={styles.toolButton} onClick={() => void addSelectedToVocabulary()} disabled={saving || addingVocabulary} aria-label="Thêm từ đã chọn vào flashcard" title="Thêm vào flashcard">
            {addingVocabulary ? <SpinnerGap size={18} className={styles.spin} aria-hidden="true" /> : <Cards size={19} weight="bold" aria-hidden="true" />}
          </button>
        </div>
      ) : null
    ) : null}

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
