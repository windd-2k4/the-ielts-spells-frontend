"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { ReadingAnnotation, ReadingAnnotationColor, ReadingAnnotationType, SaveReadingAnnotationRequest } from "@ielts/contracts";
import { NotePencil, X } from "@phosphor-icons/react";
import { apiFetch } from "@/lib/api";
import { requestMessage } from "./readingFormat";
import styles from "./AttemptAnnotations.module.css";
// Inline rules keep native ::highlight selectors intact through the CSS compiler.
const highlightStyles = `
::highlight(student-mark-yellow) { background-color: #fde68a; color: #292528; }
::highlight(student-mark-green) { background-color: #bbf7d0; color: #292528; }
::highlight(student-mark-pink) { background-color: #fbcfe8; color: #292528; }
::highlight(student-mark-cyan) { background-color: #a5f3fc; color: #292528; }
::highlight(student-mark-red) { background-color: #fb7185; color: #292528; }
::highlight(student-mark-ink) { background-color: #292528; color: white; }
::highlight(student-mark-underline) { text-decoration: underline solid #e11d48 2px; }
::highlight(student-mark-strikethrough) { text-decoration: line-through solid currentColor 2px; }
::highlight(student-mark-note) { background-color: #fde68a; color: #292528; text-decoration: underline dotted #894c5b; }
`;

export type AnnotationAnchor = Omit<SaveReadingAnnotationRequest, "type" | "color" | "note">;
interface AnnotationContextValue {
  annotations: ReadingAnnotation[]; ready: boolean; busy: boolean;
  save: (anchor: AnnotationAnchor, type: ReadingAnnotationType, color: ReadingAnnotationColor, note?: string | null) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  note: (anchor: AnnotationAnchor, existing?: ReadingAnnotation) => void;
}
const AnnotationContext = createContext<AnnotationContextValue | null>(null);
export const useAttemptAnnotations = () => useContext(AnnotationContext);

export function AttemptAnnotationsProvider({ attemptId, initialAnnotations, children }: {
  attemptId: string; initialAnnotations?: ReadingAnnotation[]; children: ReactNode;
}) {
  const [annotations, setAnnotations] = useState(initialAnnotations ?? []);
  const [ready, setReady] = useState(initialAnnotations !== undefined);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<{ anchor: AnnotationAnchor; existing?: ReadingAnnotation } | null>(null);
  const [noteText, setNoteText] = useState("");
  const [showList, setShowList] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const loadId = useRef(0);
  const base = `/student/attempts/${attemptId}/annotations`;

  async function load() {
    const id = ++loadId.current;
    setError(""); setReady(false);
    try {
      const value = await apiFetch<ReadingAnnotation[]>(base);
      if (id === loadId.current) { setAnnotations(value); setReady(true); }
    } catch (failure) { if (id === loadId.current) setError(requestMessage(failure)); }
  }
  useEffect(() => {
    if (initialAnnotations === undefined) void load();
    else { setAnnotations(initialAnnotations); setReady(true); }
    return () => { loadId.current++; };
  }, [attemptId, initialAnnotations]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (pending || showList) dialog?.showModal(); else dialog?.close();
  }, [pending, showList]);

  async function save(anchor: AnnotationAnchor, type: ReadingAnnotationType, color: ReadingAnnotationColor, note: string | null = null) {
    if (!ready || busyRef.current) return false;
    busyRef.current = true; setBusy(true); setError("");
    const existing = annotations.find(item => item.sectionKey === anchor.sectionKey && item.type === type && item.startOffset === anchor.startOffset && item.endOffset === anchor.endOffset);
    const id = existing?.id ?? crypto.randomUUID();
    try {
      const saved = await apiFetch<ReadingAnnotation>(`${base}/${id}`, { method: "PUT", body: JSON.stringify({ sectionKey: anchor.sectionKey, startOffset: anchor.startOffset, endOffset: anchor.endOffset, selectedText: anchor.selectedText, prefix: anchor.prefix, suffix: anchor.suffix, type, color, note }) });
      setAnnotations(current => [...current.filter(item => item.id !== saved.id), saved]);
      return true;
    } catch (failure) { setError(requestMessage(failure)); return false; }
    finally { busyRef.current = false; setBusy(false); }
  }
  async function remove(id: string) {
    if (!ready || busyRef.current) return false;
    busyRef.current = true; setBusy(true); setError("");
    try {
      await apiFetch<void>(`${base}/${id}`, { method: "DELETE" });
      setAnnotations(current => current.filter(item => item.id !== id));
      return true;
    } catch (failure) { setError(requestMessage(failure)); return false; }
    finally { busyRef.current = false; setBusy(false); }
  }
  return <AnnotationContext.Provider value={{ annotations, ready, busy, save, remove, note: (anchor, existing) => {
    setPending({ anchor, existing }); setNoteText(existing?.note ?? ""); setShowList(false);
  } }}>
    <style>{highlightStyles}</style>
    {children}
    <button type="button" className={styles.notesToggle} onClick={() => setShowList(true)} aria-label={`Đánh dấu và ghi chú (${annotations.length})`}><NotePencil size={20} /><span>Ghi chú ({annotations.length})</span></button>
    {error ? <div className={styles.error} role="alert"><span>{error}</span>{!ready ? <button type="button" onClick={() => void load()}>Tải lại đánh dấu</button> : null}<button type="button" aria-label="Đóng thông báo đánh dấu" onClick={() => setError("")}><X size={18} /></button></div> : null}
    <dialog ref={dialogRef} className={styles.dialog} onCancel={() => { setPending(null); setShowList(false); }}>
      <header><h2>{pending ? "Ghi chú cho đoạn đã chọn" : "Đánh dấu và ghi chú của lượt làm bài"}</h2><button type="button" aria-label="Đóng ghi chú" onClick={() => { setPending(null); setShowList(false); }}><X size={20} /></button></header>
      {error ? <p role="alert">{error}</p> : null}
      {pending ? <form onSubmit={async event => {
        event.preventDefault();
        if (await save(pending.anchor, "NOTE", pending.existing?.color ?? "YELLOW", noteText.trim())) setPending(null);
      }}>
        <blockquote>{pending.anchor.selectedText}</blockquote>
        <label>Nội dung ghi chú<textarea autoFocus maxLength={2000} value={noteText} onChange={event => setNoteText(event.target.value)} /></label>
        <button type="submit" disabled={busy || !noteText.trim()}>{busy ? "Đang lưu…" : "Lưu ghi chú"}</button>
      </form> : <>
        {!ready ? <p>Chưa tải được đánh dấu. <button type="button" onClick={() => void load()}>Thử lại</button></p> : !annotations.length ? <p>Lượt làm bài này chưa có đánh dấu hoặc ghi chú.</p> : null}
        {annotations.map(item => <article key={item.id} className={styles.item}>
          <strong>{({ HIGHLIGHT: "Tô sáng", UNDERLINE: "Gạch chân", STRIKETHROUGH: "Gạch ngang", NOTE: "Ghi chú" })[item.type]}</strong>
          <blockquote>{item.selectedText}</blockquote>{item.note ? <p>{item.note}</p> : null}
          <button type="button" disabled={busy} onClick={() => void remove(item.id)}>Xóa đánh dấu</button>
        </article>)}
      </>}
    </dialog>
  </AnnotationContext.Provider>;
}

// CSS ranges preserve React-owned text and evidence links instead of rewriting their DOM.
const surfaceRanges = new Map<string, Array<{ range: Range; annotation: ReadingAnnotation }>>();
const highlightNames = ["YELLOW", "PINK", "GREEN", "CYAN", "RED", "INK", "UNDERLINE", "STRIKETHROUGH", "NOTE"];
export function registerAnnotationRanges(surface: string, ranges?: Array<{ range: Range; annotation: ReadingAnnotation }>) {
  if (ranges) surfaceRanges.set(surface, ranges); else surfaceRanges.delete(surface);
  if (typeof CSS === "undefined" || !CSS.highlights || typeof Highlight === "undefined") return;
  for (const key of highlightNames) {
    const matching = [...surfaceRanges.values()].flat().filter(item => (item.annotation.type === "HIGHLIGHT" ? item.annotation.color : item.annotation.type) === key);
    const name = `student-mark-${key.toLowerCase()}`;
    if (matching.length) CSS.highlights.set(name, new Highlight(...matching.map(item => item.range)));
    else CSS.highlights.delete(name);
  }
}

export function rangeAtOffsets(root: HTMLElement, start: number, end: number) {
  if (start < 0 || end <= start) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let position = 0, node: Node | null;
  const range = document.createRange();
  let started = false;
  while ((node = walker.nextNode())) {
    const next = position + (node.textContent?.length ?? 0);
    if (!started && start < next) { range.setStart(node, start - position); started = true; }
    if (started && end <= next) { range.setEnd(node, end - position); return range; }
    position = next;
  }
  return null;
}
