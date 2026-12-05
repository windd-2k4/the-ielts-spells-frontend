import { useEffect, useId, useRef, type ReactElement, type ReactNode } from "react";
import { X, PlugsConnected } from "@phosphor-icons/react";
import { type AiProvider } from "../../lib/aiSettings";

export function ProviderMark({ provider, size = "md" }: { provider: AiProvider; size?: "sm" | "md" }) {
  const icons: Partial<Record<AiProvider, ReactElement>> = {
    GEMINI: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="gemini-grad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4285F4" />
            <stop offset="50%" stopColor="#9B72CB" />
            <stop offset="100%" stopColor="#D96570" />
          </linearGradient>
        </defs>
        <path
          d="M12 2C12.35 7.35 16.65 11.65 22 12C16.65 12.35 12.35 16.65 12 22C11.65 16.65 7.35 12.35 2 12C7.35 11.65 11.65 7.35 12 2Z"
          fill="url(#gemini-grad)"
        />
      </svg>
    ),
    NVIDIA: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M9.6 8.2V6.4C9.8 6.38 10 6.37 10.2 6.36C15.5 6.2 19 10.9 19 10.9C19 10.9 15.1 16.3 11 16.3C10.5 16.3 10.02 16.2 9.6 16.05V10.6C11.45 10.82 11.82 11.64 12.93 13.5L15.4 11.42C15.4 11.42 13.6 9.05 10.55 9.05C10.22 9.05 9.9 9.08 9.6 9.13V8.2ZM9.6 3.5V5.32C9.8 5.3 10 5.29 10.2 5.28C17.4 5.04 22.1 11.2 22.1 11.2C22.1 11.2 16.7 17.75 11.05 17.75C10.54 17.75 10.05 17.7 9.6 17.6V19.05C10 19.1 10.42 19.14 10.85 19.14C16.15 19.14 20 16.43 23.7 13.22C24.32 12.68 24.5 12.3 24.5 12.3C24.5 12.3 24.1 11.45 23.2 10.45C19.8 6.65 15.4 3.5 10.2 3.5H9.6ZM9.6 16.05V17.6C5.65 16.9 4.55 12.8 4.55 12.8C4.55 12.8 6.45 10.7 9.6 10.37V11.85C9.58 11.85 9.57 11.85 9.55 11.85C7.9 11.65 6.6 13.2 6.6 13.2C6.6 13.2 7.33 15.82 9.6 16.05ZM3.1 12.6C3.1 12.6 5.45 9.15 9.6 8.82V7.2C4.7 7.6 0.5 11.75 0.5 11.75C0.5 11.75 2.9 18.7 9.6 19.32V17.65C4.85 17.05 3.1 12.6 3.1 12.6Z"
          fill="#76B900"
        />
      </svg>
    ),
    OPENAI: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M22.28 9.82a5.98 5.98 0 0 0-.51-4.91 6.05 6.05 0 0 0-6.51-2.9A6.06 6.06 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.07Zm-9.02 12.61a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.79.79 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5Zm-9.66-4.13a4.47 4.47 0 0 1-.53-3.01l.14.08 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65ZM2.34 7.9a4.48 4.48 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.87Zm16.6 3.85-5.84-3.38 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.67a.79.79 0 0 0-.4-.68Zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66ZM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08-4.78 2.76a.79.79 0 0 0-.4.68Zm1.1-2.37 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5Z" />
      </svg>
    ),
    ANTHROPIC: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M13.83 4h2.98L22.5 20h-2.97l-1.15-3.32h-5.32L11.9 20H8.93L13.83 4Zm.07 10.17h3.63l-1.81-5.28-1.82 5.28ZM7.17 4h3.02L15.1 20h-2.98L7.21 4h-.04ZM6.64 4h2.97L4.7 20H1.5L6.64 4Z" />
      </svg>
    ),
    OPENROUTER: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 12h4l3-6h6" />
        <path d="M3 12h4l3 6h6" />
        <path d="M15 4l3 2-3 2" />
        <path d="M15 16l3 2-3 2" />
        <circle cx="19.5" cy="6" r="1.5" fill="currentColor" stroke="none" />
        <circle cx="19.5" cy="18" r="1.5" fill="currentColor" stroke="none" />
      </svg>
    ),
  };
  return (
    <span className={`ai-provider-mark ai-mark-${provider.startsWith("CUSTOM_") ? "custom" : provider.toLowerCase()} ai-mark-${size}`} aria-hidden="true">
      {icons[provider] ?? <PlugsConnected size={18} />}
    </span>
  );
}


export function SettingsDialog({ title, icon, children, onClose, busy = false, dirty = false, drawer = false }: { title: string; icon?: ReactNode; children: ReactNode; onClose: () => void; busy?: boolean; dirty?: boolean; drawer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = () => { if (!busy && (!dirty || window.confirm("Bỏ các thay đổi chưa lưu?"))) onClose(); };
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    dialog?.showModal(); document.body.style.overflow = "hidden";
    return () => { dialog?.close(); document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return <dialog ref={ref} className={`ai-dialog${drawer ? " ai-drawer" : ""}`} aria-labelledby={titleId} onCancel={e => { e.preventDefault(); close(); }}>
    <div className="ai-dialog-heading"><div className="ai-dialog-title">{icon}<h2 id={titleId}>{title}</h2></div><button type="button" className="ai-icon-button" aria-label="Đóng" disabled={busy} onClick={close}><X size={20} /></button></div>{children}
  </dialog>;
}

