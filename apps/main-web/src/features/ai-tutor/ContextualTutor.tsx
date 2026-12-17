"use client";
import { useEffect, useRef, useState } from "react";
import type { TutorContextRef } from "@ielts/contracts";
import { createPortal } from "react-dom";
import { Sparkle, X } from "@phosphor-icons/react";
import { TutorWorkspace } from "./TutorWorkspace";
import styles from "./TutorContextPanel.module.css";

export function ContextualTutor({ reference }: { reference: TutorContextRef }) {
  const [open, setOpen] = useState(false), [conversation, setConversation] = useState<string | null>(null);
  const panel = useRef<HTMLDialogElement>(null), trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const node = panel.current;
    if (node && !node.open) { if (window.innerWidth < 700 || trigger.current?.closest("dialog[open]")) node.showModal(); else node.show(); }
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); setOpen(false); }
      if (e.key === "Tab" && window.innerWidth < 700) {
        const nodes = panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input,textarea,select,summary');
        if (!nodes?.length) return; const first = nodes[0], last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", key, true); const old = document.body.style.overflow;
    const source = () => setOpen(false); window.addEventListener("spellie-open-source", source);
    if (window.innerWidth < 700) { document.body.style.overflow = "hidden"; panel.current?.focus(); }
    return () => { document.removeEventListener("keydown", key, true); window.removeEventListener("spellie-open-source", source); if (node?.open) node.close(); document.body.style.overflow = old; trigger.current?.focus(); };
  }, [open]);
  return <><button ref={trigger} className={styles.launcher} onClick={() => setOpen(true)}><Sparkle size={16} weight="fill" />Hỏi Spellie</button>{open && createPortal(<dialog ref={panel} tabIndex={-1} aria-label="Spellie giải thích ngữ cảnh" onCancel={e => { e.preventDefault(); setOpen(false); }} className={styles.drawer}>
    <header><strong>{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/images/spellie-v2/spellie_owl_greeting.webp" width={30} height={30} alt="" />Spellie · Cùng hiểu bài</strong>{conversation && <a href={`/student/ai-tutor?conversation=${encodeURIComponent(conversation)}`}>Mở trong AI Tutor Workspace</a>}<button aria-label="Đóng Spellie" onClick={() => setOpen(false)}><X size={18} /></button></header>
    <div className={styles.embedded}><TutorWorkspace initialContext={reference} embedded conversationId={conversation} onConversation={setConversation} /></div>
  </dialog>, document.body)}</>;
}
