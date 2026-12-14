"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "@phosphor-icons/react";
import type { ReadingAnnotation, ReadingAnnotationColor, ReadingAnnotationType } from "@ielts/contracts";
import { useVocabularySave } from "./VocabularySaveDialog";
import { vocabularyExampleAtOffsets } from "./vocabularyExample";
import { requestMessage } from "@/features/reading/readingFormat";
import { VocabLookupModal } from "@/features/reading/PracticeChrome";
import { SelectionToolbar } from "@/features/reading/SelectionToolbar";
import { useAttemptAnnotations, registerAnnotationRanges, rangeAtOffsets, type AnnotationAnchor } from "@/features/reading/AttemptAnnotations";
import styles from "./VocabularySelection.module.css";

interface SelectedText extends AnnotationAnchor { x: number; y: number; annotationId?: string; }
export function VocabularySelection({ children, sourceLabel, sectionKey = "surface:reading:review", offsetBase = 0, examMode = false, inline = false }: {
  children: ReactNode; sourceLabel: string; sectionKey?: string; offsetBase?: number; examMode?: boolean; inline?: boolean;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const { saveVocabularyCard, vocabularySaveDialog } = useVocabularySave({ examMode });
  const savingRef = useRef(false);
  const id = useId();
  const context = useAttemptAnnotations();
  const annotations = context?.annotations;
  const [selected, setSelected] = useState<SelectedText | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [lookup, setLookup] = useState<{ term: string; context: string } | null>(null);
  const visibleRanges = useRef<Array<{ range: Range; annotation: ReadingAnnotation }>>([]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !annotations) return;
    function updateMarks() {
      const ranges = annotations!.filter(item => item.sectionKey === sectionKey && item.startOffset >= offsetBase && item.endOffset < offsetBase + (offsetBase ? 100_000 : 1_000_000))
        .flatMap(annotation => {
          const range = rangeAtOffsets(root!, annotation.startOffset - offsetBase, annotation.endOffset - offsetBase);
          return range && range.toString() === annotation.selectedText ? [{ range, annotation }] : [];
        });
      visibleRanges.current = ranges;
      registerAnnotationRanges(id, ranges);
    }
    updateMarks();
    const observer = new MutationObserver(updateMarks);
    observer.observe(root, { childList: true, characterData: true, subtree: true });
    return () => { observer.disconnect(); registerAnnotationRanges(id); visibleRanges.current = []; };
  }, [annotations, sectionKey, offsetBase, id]);

  useEffect(() => {
    setSelected(null);
    function readSelection() {
      if (savingRef.current || document.activeElement?.closest("[data-text-selection-toolbar]")) return;
      const root = rootRef.current;
      const selection = window.getSelection();
      if (!root || !selection || selection.isCollapsed || !selection.rangeCount) { setSelected(null); return; }
      const range = selection.getRangeAt(0);
      if (!root.contains(range.startContainer) || !root.contains(range.endContainer)
          || range.startContainer.parentElement?.closest("[data-annotation-surface]") !== root) { setSelected(null); return; }
      if (range.startContainer.parentElement?.closest("button,input,textarea,select,[contenteditable=true]")) return;
      const selectedText = selection.toString();
      if (!selectedText.trim()) return;
      const before = range.cloneRange(); before.selectNodeContents(root); before.setEnd(range.startContainer, range.startOffset);
      const after = range.cloneRange(); after.selectNodeContents(root); after.setStart(range.endContainer, range.endOffset);
      const startOffset = offsetBase + before.toString().length;
      const existing = annotations?.find(item => item.sectionKey === sectionKey && item.startOffset === startOffset && item.endOffset === startOffset + selectedText.length);
      const rect = range.getBoundingClientRect();
      setSelected({ sectionKey, startOffset, endOffset: startOffset + selectedText.length, selectedText,
        prefix: before.toString().slice(-80), suffix: after.toString().slice(0, 80), x: rect.left + rect.width / 2, y: rect.bottom + 8, annotationId: existing?.id });
    }
    function clickMark(event: MouseEvent) {
      if (!window.getSelection()?.isCollapsed) return;
      const hit = visibleRanges.current.find(item => [...item.range.getClientRects()].some(rect => event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom));
      if (!hit) return;
      const rect = hit.range.getBoundingClientRect();
      setSelected({ ...hit.annotation, x: rect.left + rect.width / 2, y: rect.bottom + 8, annotationId: hit.annotation.id });
    }
    function dismiss() { if (!savingRef.current) setSelected(null); }
    function onKey(event: KeyboardEvent) { if (event.key === "Escape") dismiss(); }
    const root = rootRef.current;
    document.addEventListener("selectionchange", readSelection);
    document.addEventListener("keydown", onKey);
    root?.addEventListener("click", clickMark);
    window.addEventListener("scroll", dismiss, true); window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("selectionchange", readSelection); document.removeEventListener("keydown", onKey);
      root?.removeEventListener("click", clickMark);
      window.removeEventListener("scroll", dismiss, true); window.removeEventListener("resize", dismiss);
    };
  }, [sectionKey, offsetBase, annotations]);

  function clear() { setSelected(null); window.getSelection()?.removeAllRanges(); }
  async function format(type: ReadingAnnotationType, color: ReadingAnnotationColor) {
    if (selected && context && await context.save(selected, type, color)) clear();
  }
  async function save() {
    if (!selected || savingRef.current) return;
    const term = selected.selectedText.trim().replace(/\s+/g, " ");
    if (term.length > 200) { setError("Chọn một từ hoặc cụm từ tối đa 200 ký tự để lưu vào sổ từ."); return; }
    savingRef.current = true; setSaving(true); setError(""); setMessage("");
    try {
      const saved = await saveVocabularyCard({ term, exampleSentence: vocabularyExampleAtOffsets(rootRef.current, selected.startOffset - offsetBase, selected.endOffset - offsetBase), sourceLabel: sourceLabel.slice(0, 250) });
      if (!saved) return;
      setMessage(`Đã lưu “${saved.term}” vào Sổ từ vựng.`); clear();
    } catch (failure) { setError(requestMessage(failure)); }
    finally { savingRef.current = false; setSaving(false); }
  }
  const rootProps = { className: styles.content, "data-vocabulary-selection": true, "data-annotation-surface": sectionKey };
  return <>
    {vocabularySaveDialog}
    {inline ? <span ref={node => { rootRef.current = node; }} {...rootProps}>{children}</span> : <div ref={node => { rootRef.current = node; }} {...rootProps}>{children}</div>}
    {selected ? createPortal(<SelectionToolbar below position={{ left: selected.x, top: selected.y }} busy={saving || context?.busy || (context !== null && !context.ready)}
      selected={!!selected.annotationId} onClear={clear}
      onDelete={context ? () => { if (selected.annotationId) void context.remove(selected.annotationId).then(ok => { if (ok) clear(); }); } : undefined}
      onHighlight={context ? color => void format("HIGHLIGHT", color) : undefined}
      onUnderline={context ? () => void format("UNDERLINE", "RED") : undefined}
      onStrike={context ? () => void format("STRIKETHROUGH", "INK") : undefined}
      onNote={context ? () => { context.note(selected, annotations?.find(item => item.id === selected.annotationId && item.type === "NOTE")); clear(); } : undefined}
      onFlashcard={() => void save()}
      onLookup={examMode ? undefined : () => { setLookup({ term: selected.selectedText.trim(), context: vocabularyExampleAtOffsets(rootRef.current, selected.startOffset - offsetBase, selected.endOffset - offsetBase) }); clear(); }}
    />, document.body) : null}
    {lookup && !examMode ? createPortal(<VocabLookupModal open={true} initialTerm={lookup?.term ?? ""} contextSentence={lookup?.context ?? ""} sourceLabel={sourceLabel} onClose={() => setLookup(null)} />, document.body) : null}
    {message || error ? createPortal(<div className={styles.notice} role={error ? "alert" : "status"}>
      <span>{error || message}</span>{!error ? <a href="/student/flashcards">Mở sổ từ</a> : null}
      <button type="button" aria-label="Đóng thông báo" onClick={() => { setError(""); setMessage(""); }}><X size={18} /></button>
    </div>, document.body) : null}
  </>;
}
