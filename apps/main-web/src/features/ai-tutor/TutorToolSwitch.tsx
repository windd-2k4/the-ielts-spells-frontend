"use client";
import { useEffect, useState } from "react";
import { Wrench } from "@phosphor-icons/react";
import type { TutorSelection, TutorToolInventory } from "@ielts/contracts";
import { tutorToolInventory } from "./tutorToolsApi";
import styles from "./TutorToolActions.module.css";

export function TutorToolSwitch({ conversation, contextKey, selection, enabled, setEnabled, disabled, metadata }: {
  conversation?: string; contextKey?: string; selection?: TutorSelection; enabled: boolean; setEnabled: (v: boolean) => void;
  disabled: boolean; metadata: (v: TutorToolInventory | null) => void;
}) {
  const [state, setState] = useState<TutorToolInventory | null>(null), [error, setError] = useState("");
  useEffect(() => {
    let live = true; setError("");
    void tutorToolInventory(conversation).then(v => { if (live) { setState(v); metadata(v); } }).catch(() => { if (live) { setError("Chưa tải được công cụ. Chat thông thường vẫn khả dụng."); setState(null); metadata(null); setEnabled(false); } });
    return () => { live = false; };
  }, [conversation, contextKey, metadata, setEnabled]);
  const available = !!state?.enabled && state.models.some(m => m.source === selection?.source && m.provider === selection?.provider && m.model === selection?.model && m.nativeTools);
  useEffect(() => { if (state && !available && enabled) setEnabled(false); }, [available, enabled, setEnabled, state]);
  return <div className={styles.switch}><label><input type="checkbox" checked={enabled} disabled={disabled || !available} onChange={e => setEnabled(e.target.checked)} /><Wrench size={17} />Công cụ học tập</label><small>{error || (!state ? "Đang kiểm tra công cụ…" : !available ? "Model đang chọn dùng chat thường; công cụ chưa được xác minh hoặc chưa được bật." : enabled ? "Chỉ lưu sau xác nhận. Công cụ có thể dùng nhiều lượt AI trong hạn mức." : "Cho phép Spellie đọc dữ liệu và chuẩn bị thao tác để bạn xem trước.")}</small></div>;
}
