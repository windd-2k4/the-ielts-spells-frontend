"use client";

import { useEffect, useState } from "react";
import { Translate } from "@phosphor-icons/react";
import { DictionaryWorkspace } from "./DictionaryWorkspace";
import styles from "./DictionaryWorkspace.module.css";

export function openQuickDictionary(query = "") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("ielts:open-dictionary", { detail: { query } }));
}

export function QuickLookupOverlay() {
  const [open, setOpen] = useState(false);
  const [drawerQuery, setDrawerQuery] = useState("");
  const [selectionPill, setSelectionPill] = useState<{ text: string; x: number; y: number } | null>(null);

  useEffect(() => {
    const onOpenEvent = (event: Event) => {
      const custom = event as CustomEvent<{ query?: string }>;
      setDrawerQuery(custom.detail?.query || "");
      setSelectionPill(null);
      setOpen(true);
    };
    window.addEventListener("ielts:open-dictionary", onOpenEvent);
    return () => window.removeEventListener("ielts:open-dictionary", onOpenEvent);
  }, []);

  useEffect(() => {
    const onMouseUp = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [data-dictionary-drawer]")) {
        return;
      }
      const selection = window.getSelection();
      const text = selection?.toString().trim() ?? "";
      if (!text || text.length < 2 || text.length > 80 || !selection?.rangeCount) {
        setSelectionPill(null);
        return;
      }
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setSelectionPill(null);
        return;
      }
      const x = Math.min(Math.max(16, rect.left + rect.width / 2 - 42), window.innerWidth - 130);
      const y = Math.max(12, rect.top - 42);
      setSelectionPill({ text, x, y });
    };

    const onScrollOrDown = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-selection-lookup]")) return;
      setSelectionPill(null);
    };

    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("mousedown", onScrollOrDown);
    return () => {
      document.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("mousedown", onScrollOrDown);
    };
  }, []);

  return (
    <>
      {selectionPill && !open && (
        <button
          type="button"
          data-selection-lookup
          className={styles.selectionBubble}
          style={{ left: selectionPill.x, top: selectionPill.y }}
          onClick={() => {
            setDrawerQuery(selectionPill.text);
            setSelectionPill(null);
            setOpen(true);
          }}
        >
          <Translate size={14} weight="bold" />
          Tra từ
        </button>
      )}

      {open && (
        <div
          className={styles.drawerBackdrop}
          data-dictionary-drawer
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Tra từ điển nhanh"
        >
          <div className={styles.drawerPanel} onClick={(e) => e.stopPropagation()}>
            <DictionaryWorkspace compact initialQuery={drawerQuery} onClose={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
