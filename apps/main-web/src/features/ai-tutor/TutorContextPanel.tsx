"use client";
import { useEffect, useState } from "react";
import type { TutorContextOption, TutorContextRef, TutorLearningContext, TutorContextBlock } from "@ielts/contracts";
import { tutorContexts, tutorContextItems } from "./tutorApi";
import { TutorMarkdown } from "./TutorMarkdown";
import { TutorAnalysisCards } from "./TutorAnalysisCards";
import { TutorAdaptivePanel } from "./TutorAdaptivePanel";
import styles from "./TutorContextPanel.module.css";

const typeLabels = { GENERAL: "Hội thoại chung", READING_QUESTION: "Reading", LISTENING_QUESTION: "Listening", WRITING_SUBMISSION: "Writing", SPEAKING_SESSION: "Speaking", MISTAKE_ITEM: "Câu sai", VOCABULARY_ITEM: "Sổ từ", LEARNING_ANALYSIS: "Phân tích cá nhân", ADAPTIVE_PROFILE: "Học tập thích ứng", KNOWLEDGE_COMPONENT: "Kiến thức Reading", ADAPTIVE_RECOMMENDATION: "Đề xuất luyện tập" };

export function TutorContextPanel({ context, disabled, change, consent, setConsent, provider, toolsEnabled = false }: { context: TutorLearningContext | null | undefined; disabled: boolean; change: (ref: TutorContextRef) => Promise<void>; consent: boolean; setConsent: (v: boolean) => void; provider?: string; toolsEnabled?: boolean }) {
  const [options, setOptions] = useState<TutorContextOption[]>([]), [items, setItems] = useState<TutorContextOption[]>([]);
  const [error, setError] = useState(""), [loading, setLoading] = useState(false);
  const [range, setRange] = useState("DAYS_30");
  const adaptiveContext = !!context && ["ADAPTIVE_PROFILE", "KNOWLEDGE_COMPONENT", "ADAPTIVE_RECOMMENDATION"].includes(context.reference.type);
  useEffect(() => { if (context?.reference.type === "LEARNING_ANALYSIS" && context.reference.questionKey) setRange(context.reference.questionKey); }, [context?.reference.type, context?.reference.questionKey]);
  async function analyze() {
    setError(""); setLoading(true);
    try { await change({ type: "LEARNING_ANALYSIS", questionKey: range }); }
    catch (e) { setError(e instanceof Error ? e.message : "Chưa tải được phân tích."); }
    finally { setLoading(false); }
  }
  useEffect(() => { let alive = true; void tutorContexts().then(v => { if (alive) setOptions(v); }).catch(e => { if (alive) setError(e instanceof Error ? e.message : "Chưa tải được ngữ cảnh."); }); return () => { alive = false; }; }, []);
  async function select(index: string) {
    setItems([]); setError(""); if (!index) return;
    const option = options[Number(index)]; if (!option) return;
    setLoading(true);
    try { if (["VOCABULARY_ITEM", "LEARNING_ANALYSIS", "ADAPTIVE_PROFILE"].includes(option.reference.type)) await change(option.reference); else setItems(await tutorContextItems(option.reference)); }
    catch (e) { setError(e instanceof Error ? e.message : "Ngữ cảnh chưa được phép xem."); }
    finally { setLoading(false); }
  }
  const analysisControls = <>
    {!adaptiveContext && <div className={styles.analysisControls}><label htmlFor="spellie-analysis-range">Khoảng phân tích</label><select id="spellie-analysis-range" value={range} disabled={disabled || loading} onChange={e => setRange(e.target.value)}><option value="DAYS_7">7 ngày</option><option value="DAYS_30">30 ngày</option><option value="DAYS_90">90 ngày</option></select><button disabled={disabled || loading} onClick={() => void analyze()}>{loading ? "Đang tải…" : "Phân tích học tập"}</button></div>}
    <div className={styles.analysisControls}><button disabled={disabled || loading} onClick={() => void change({ type: "ADAPTIVE_PROFILE" })}>Reading thích ứng</button>{context && <button disabled={disabled || loading} onClick={() => void change({ type: "GENERAL" })}>Gỡ ngữ cảnh đang chọn</button>}</div>
  </>;
  return <div className={styles.panel}>
    {toolsEnabled ? <details><summary>Phân tích và hồ sơ Reading</summary>{analysisControls}</details> : analysisControls}
    {error && <p role="alert">{error}</p>}
    {context?.reference.type === "LEARNING_ANALYSIS" && <TutorAnalysisCards value={context.data.analysis} />}
    {context && ["ADAPTIVE_PROFILE", "KNOWLEDGE_COMPONENT", "ADAPTIVE_RECOMMENDATION"].includes(context.reference.type) && <details open><summary>Hồ sơ Reading · thu gọn để xem hội thoại</summary><TutorAdaptivePanel value={context.data.adaptive} goal={context.data.studyGoal} disabled={disabled || loading} change={change} /></details>}
    <details><summary>{context ? `Đang tham chiếu: ${context.label}` : "Chọn ngữ cảnh học tập"}</summary>
      <div className={styles.controls}><label>Bài làm hoặc từ vựng<select aria-label="Chọn tài nguyên học tập" defaultValue="" disabled={disabled || loading} onChange={e => void select(e.target.value)}><option value="">Chọn tài nguyên thuộc quyền của bạn</option>{options.map((o, i) => <option key={`${o.reference.type}/${o.reference.resourceId}`} value={i}>{o.label} · {typeLabels[o.reference.type]}</option>)}</select></label>
        {!!items.length && <label>Câu hỏi / phần bài làm<select aria-label="Chọn câu hỏi ngữ cảnh" defaultValue="" disabled={disabled} onChange={e => { const item = items[Number(e.target.value)]; if (item) void change(item.reference); }}><option value="" disabled>Chọn phần cần hỏi</option>{items.map((o, i) => <option key={o.reference.questionKey} value={i}>{o.label}</option>)}</select></label>}
        {loading && <p role="status">Đang kiểm tra quyền…</p>}{error && <p role="alert">{error}</p>}
        {context && <><p>{context.sizeBytes.toLocaleString("vi-VN")} byte nguồn · schema {context.schemaVersion}</p>{context.href && <a href={context.href}>Mở bài làm / nguồn</a>}<button disabled={disabled} onClick={() => void change({ type: "GENERAL" })}>Gỡ ngữ cảnh</button><p>Câu hỏi sau chỉ dùng ngữ cảnh đang chọn; phản hồi cũ giữ nhãn nguồn riêng.</p>{!!context.data.curatedExplanation && <div><strong>Lời giải đã biên soạn · không gọi AI</strong><TutorMarkdown text={String(context.data.curatedExplanation)} /></div>}{context.limitations.map(l => <p key={l}>{l}</p>)}</>}
      </div>
    </details>
    {(context || toolsEnabled) && <label className={styles.consent}><input type="checkbox" checked={consent} disabled={disabled || !provider} onChange={e => setConsent(e.target.checked)} />Tôi đồng ý gửi ngữ cảnh và dữ liệu học tập được công cụ truy xuất tới {provider ?? "nhà cung cấp đã chọn"}. Dữ liệu được xử lý theo chính sách của nhà cung cấp; có thể phát sinh phí khi dùng khóa cá nhân.</label>}
  </div>;
}
export function TutorContextBlocks({ blocks }: { blocks: TutorContextBlock[] }) {
  return <div className={styles.blocks}>{blocks.map((b, i) => <section key={`${b.type}/${i}`} className={styles.block}>
    <strong>{b.evidence ? "Dẫn chứng đã đối chiếu nguồn" : b.type === "ANSWER_COMPARISON" ? "Đối chiếu đáp án đã công bố" : b.provenance === "EXISTING_FEEDBACK" ? "Nhận xét hiện có · không phải đánh giá mới" : b.provenance === "CURATED" ? "Lời giải gốc đã biên soạn" : "Giới hạn dữ liệu nguồn"}</strong>
    {b.text && <TutorMarkdown text={b.text} />}{b.evidence && <><blockquote>{b.evidence.excerpt}</blockquote><a href={b.evidence.href} onClick={() => window.dispatchEvent(new Event("spellie-open-source"))}>Mở nguồn · {b.evidence.label}</a>{b.evidence.timestamp !== null && <span> · {b.evidence.timestamp}s</span>}</>}
  </section>)}</div>;
}
