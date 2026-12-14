"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { ReadingAnnotationColor } from "@ielts/contracts";
import { Translate, Cards, Eraser, NotePencil, SpinnerGap, Trash } from "@phosphor-icons/react";
import styles from "./SelectionToolbar.module.css";

export function SelectionToolbar({ position, below = false, busy = false, selected = false, onClear, onDelete, onHighlight, onUnderline, onStrike, onNote, onFlashcard, onLookup }: {
  position: { left: number; top: number }; below?: boolean; busy?: boolean; selected?: boolean;
  onClear: () => void; onDelete?: () => void; onHighlight?: (color: ReadingAnnotationColor) => void;
  onUnderline?: () => void; onStrike?: () => void; onNote?: () => void;
  onFlashcard?: () => void; onLookup?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState(position);
  useLayoutEffect(() => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    setPlaced({ left: Math.max(rect.width / 2 + 8, Math.min(window.innerWidth - rect.width / 2 - 8, position.left)),
      top: below ? Math.max(8, Math.min(window.innerHeight - rect.height - 8, position.top)) : Math.max(rect.height + 8, Math.min(window.innerHeight - 8, position.top)) });
  }, [position.left, position.top, below]);
  return <div ref={ref} role="toolbar" aria-label="Công cụ văn bản" data-text-selection-toolbar className={styles.toolbar}
    style={{ left: placed.left, top: placed.top, transform: below ? "translateX(-50%)" : undefined }}
    onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()}>
    {onDelete ? <button type="button" title="Xóa đánh dấu" aria-label="Xóa đánh dấu" disabled={busy || !selected} onClick={onDelete}><Trash size={18} /></button> : null}
    <button type="button" title="Bỏ chọn" aria-label="Bỏ chọn đoạn văn" disabled={busy} onClick={onClear}><Eraser size={19} /></button>
    {onHighlight ? <>
      <span className={styles.divider} />
      {(["CYAN", "PINK", "GREEN", "YELLOW"] as const).map((color) => <button key={color} type="button" className={styles.swatchButton} title={`Tô ${COLOR_NAMES[color]}`} aria-label={`Tô ${COLOR_NAMES[color]}`} disabled={busy} onClick={() => onHighlight(color)}><span className={`${styles.swatch} ${styles[color.toLowerCase()]}`} /></button>)}
    </> : null}
    {onUnderline ? <button type="button" title="Gạch chân" aria-label="Gạch chân đoạn đã chọn" disabled={busy} onClick={onUnderline}><span className={styles.underline}>abc</span></button> : null}
    {onStrike ? <button type="button" title="Gạch ngang" aria-label="Gạch ngang đoạn đã chọn" disabled={busy} onClick={onStrike}><span className={styles.strike}>abc</span></button> : null}
    {onNote ? <button type="button" title="Ghi chú" aria-label="Ghi chú cho đoạn đã chọn" disabled={busy} onClick={onNote}><NotePencil size={20} /></button> : null}
    {onFlashcard ? <button type="button" title="Flashcard" aria-label="Thêm từ đã chọn vào flashcard" disabled={busy} onClick={onFlashcard}>{busy ? <SpinnerGap size={20} /> : <Cards size={21} />}</button> : null}
    {onLookup ? <button type="button" title="Tra từ điển" aria-label="Tra từ điển" disabled={busy} onClick={onLookup}><Translate size={21} /></button> : null}
  </div>;
}
const COLOR_NAMES = { CYAN: "xanh dương", PINK: "hồng", GREEN: "xanh lá", YELLOW: "vàng" };
