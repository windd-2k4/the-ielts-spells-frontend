"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowClockwise, Archive, ChatCircle, Check, Copy, GearSix, List, MagnifyingGlass, NotePencil, PaperPlaneTilt, PencilSimple, Plus, SidebarSimple, Sparkle, Stop, ThumbsDown, ThumbsUp, Trash, X } from "@phosphor-icons/react";
import { TutorMarkdown } from "./TutorMarkdown";
import { isGenerating, useTutorWorkspace } from "./useTutorWorkspace";
import styles from "./TutorWorkspace.module.css";
import type { TutorContextRef, TutorToolInventory } from "@ielts/contracts";
import { TutorContextPanel, TutorContextBlocks } from "./TutorContextPanel";
import { TutorToolSwitch } from "./TutorToolSwitch";
import { TutorToolActions } from "./TutorToolActions";
import { spellieQuota, availableTutorModel, initializeTutorModel, selectTutorSource } from "./tutorSelection";

const statusLabels = { PENDING: "Đang chuẩn bị", STREAMING: "Đang trả lời", COMPLETED: "Hoàn thành", CANCELLED: "Đã dừng", FAILED: "Chưa tạo được phản hồi", INTERRUPTED: "Phản hồi gián đoạn" };
const suggestions = [
  { icon: ChatCircle, title: "Nói tự nhiên hơn", text: "Hãy đóng vai giám khảo IELTS Speaking Part 1 và hỏi tôi từng câu về sở thích." },
  { icon: NotePencil, title: "Cùng phát triển ý viết", text: "Hướng dẫn tôi lập dàn ý Writing Task 2 về lợi ích và hạn chế của học trực tuyến." },
  { icon: Sparkle, title: "Hiểu từ trong ngữ cảnh", text: "Giải thích sự khác nhau giữa affect và effect, kèm ví dụ và một câu hỏi luyện tập." },
  { icon: ArrowRight, title: "Chiến lược IELTS", text: "Tôi nên phân bổ thời gian như thế nào khi làm IELTS Reading?" },
];
function timeGroup(value: string) {
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86400000);
  return days < 1 ? "Hôm nay" : days < 7 ? "7 ngày gần đây" : "Trước đó";
}

export function TutorWorkspace({ initialContext, embedded = false, compact = false, conversationId, onConversation }: { initialContext?: TutorContextRef; embedded?: boolean; compact?: boolean; conversationId?: string | null; onConversation?: (id: string) => void } = {}) {
  const t = useTutorWorkspace(initialContext, embedded, conversationId);
  const messageId = useId();
  const [toolInventory, setToolInventory] = useState<TutorToolInventory | null>(null);
  useEffect(() => { if (t.history) onConversation?.(t.history.conversation.id); }, [t.history?.conversation.id, onConversation]);
  const [sidebar, setSidebar] = useState(true);
  const [mobile, setMobile] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [latest, setLatest] = useState(true);
  const scroll = useRef<HTMLDivElement>(null), textarea = useRef<HTMLTextAreaElement>(null), drawer = useRef<HTMLElement>(null), historyButton = useRef<HTMLButtonElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    const node = textarea.current; if (node) { node.style.height = "auto"; node.style.height = `${Math.min(node.scrollHeight, 160)}px`; }
  }, [t.draft]);
  useEffect(() => { if (follow.current) scroll.current?.scrollTo({ top: scroll.current.scrollHeight }); }, [t.history?.messages]);
  useEffect(() => { follow.current = true; setLatest(true); }, [t.history?.conversation.id]);
  useEffect(() => {
    if (!mobile) return;
    const previous = document.body.style.overflow; document.body.style.overflow = "hidden";
    drawer.current?.querySelector<HTMLElement>("button")?.focus();
    return () => { document.body.style.overflow = previous; historyButton.current?.focus(); };
  }, [mobile]);
  const sources = [...new Set(t.options?.options.map(o => o.source) ?? [])];
  const source = t.selection.source ?? availableTutorModel(t.selection, t.options?.options ?? [])?.source ?? "SYSTEM";
  const exhausted = source === "SYSTEM" && t.usage?.spellieSystemLimit != null &&
    (t.usage.spellieSystemUsed ?? 0) >= t.usage.spellieSystemLimit;
  useEffect(() => {
    if (!exhausted) return;
    const now = Date.now();
    const timer = window.setTimeout(() => {
      void t.refreshOptions().catch(() => undefined);
    }, 86_400_000 - now % 86_400_000 + 1000);
    return () => window.clearTimeout(timer);
  }, [exhausted, t.refreshOptions]);
  const chosen = availableTutorModel(t.selection, t.options?.options ?? []);
  useEffect(() => {
    const available = t.options?.options;
    if (available) t.setSelection(current => initializeTutorModel(current, available));
  }, [t.options, t.setSelection]);
  const selectors = <div className={styles.selectors}><label><span className="sr-only">Nguồn AI ưu tiên</span><select aria-label="Nguồn AI ưu tiên" value={source} disabled={!!t.active || t.busy} onChange={e => t.setSelection(selectTutorSource(e.target.value as "SYSTEM" | "PERSONAL", t.options?.options ?? []))}><option value="SYSTEM" disabled={!sources.includes("SYSTEM")}>Khóa hệ thống</option><option value="PERSONAL" disabled={!sources.includes("PERSONAL")}>Khóa cá nhân</option></select></label></div>;
  const lastGeneration = t.history?.messages.slice().reverse().find(m => m.generation)?.generation;
  const contextType = t.history?.context?.reference.type;
  const contextPrompts = !contextType || contextType === "GENERAL" ? null : ["ADAPTIVE_PROFILE", "KNOWLEDGE_COMPONENT", "ADAPTIVE_RECOMMENDATION"].includes(contextType)
    ? ["Mastery khác accuracy như thế nào?", "Tôi đã đủ bằng chứng chưa?", "Vì sao có đề xuất này?", "Gợi ý kế hoạch từ bài luyện hiện có"]
    : contextType === "LEARNING_ANALYSIS"
    ? ["Tóm tắt kết quả trong cửa sổ", "Dạng câu nào cần ôn?", "Giải thích giới hạn số liệu", "Gợi ý cách học từ số liệu"]
    : contextType === "WRITING_SUBMISSION"
    ? ["Giải thích nhận xét hiện có", "Gợi ý phát triển ý", "Giải thích lỗi ngữ pháp", "So sánh cách diễn đạt"]
    : contextType === "SPEAKING_SESSION"
      ? ["Giải thích feedback của phiên", "Mở rộng câu trả lời", "Diễn đạt tự nhiên hơn", "Giới hạn của transcript"]
      : contextType === "VOCABULARY_ITEM"
        ? ["Giải thích nghĩa theo ngữ cảnh", "Collocation và word form", "Phân biệt từ dễ nhầm", "Ví dụ và paraphrase"]
        : ["Vì sao đáp án này đúng?", "Đối chiếu câu trả lời của tôi", "Tìm keyword và paraphrase", "Giải thích distractor"];
  const visibleSuggestions = contextPrompts ? contextPrompts.map((title, index) => ({ icon: suggestions[index]?.icon ?? Sparkle, title, text: `${title}. Hãy dựa vào ngữ cảnh đang chọn và nêu rõ điều chưa có dữ liệu.` })) : suggestions;
  async function copy(id: string, text: string) {
    await t.action(async () => { await navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied(null), 2000); });
  }
  function latestMessage() { follow.current = true; setLatest(true); scroll.current?.scrollTo({ top: scroll.current.scrollHeight, behavior: "smooth" }); }
  return <section className={`${styles.workspace} ${!sidebar || embedded ? styles.collapsed : ""} ${compact ? styles.compact : ""}`} aria-label="Không gian Spellie AI Tutor">
    {mobile && <button className={styles.backdrop} aria-label="Đóng lịch sử hội thoại" onClick={() => setMobile(false)} />}
    {!compact && <aside ref={drawer} className={`${styles.sidebar} ${mobile ? styles.mobileOpen : ""}`} aria-label="Lịch sử hội thoại" onKeyDown={e => {
      if (!mobile) return;
      if (e.key === "Escape") setMobile(false);
      if (e.key === "Tab") {
        const nodes = drawer.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a,input');
        if (!nodes?.length) return; const first = nodes[0], last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }}>
      <div className={styles.sidebarTop}><span className={styles.wordmark}><Sparkle size={20} weight="fill" />Spellie</span><button className={styles.mobileClose} aria-label="Đóng menu lịch sử" onClick={() => setMobile(false)}><X size={19} /></button><button className={styles.desktopToggle} aria-label="Thu gọn lịch sử" onClick={() => setSidebar(false)}><SidebarSimple size={20} /></button></div>
      <button className={styles.newChat} disabled={t.busy} onClick={() => { void t.newConversation(); setMobile(false); textarea.current?.focus(); }}><Plus size={18} />Cuộc trò chuyện mới</button>
      <label className={styles.search}><MagnifyingGlass size={17} /><input aria-label="Tìm hội thoại" placeholder="Tìm cuộc trò chuyện…" value={t.query} onChange={e => t.setQuery(e.target.value)} /></label>
      <div className={styles.historyTabs}><button aria-pressed={!t.archived} onClick={() => t.setArchived(false)}>Gần đây</button><button aria-pressed={t.archived} onClick={() => t.setArchived(true)}>Đã lưu trữ</button></div>
      <nav className={styles.history} aria-label="Danh sách hội thoại">
        {!t.list ? <p>Đang tải lịch sử…</p> : !t.list.content.length ? <p>{t.query ? "Không tìm thấy hội thoại." : "Chưa có cuộc trò chuyện."}</p> : t.list.content.map((c, i, rows) => <div key={c.id}>{(i === 0 || timeGroup(rows[i - 1].updatedAt) !== timeGroup(c.updatedAt)) && <h3>{timeGroup(c.updatedAt)}</h3>}<button aria-label={`Mở hội thoại ${c.title}`} className={c.id === t.history?.conversation.id ? styles.selected : ""} aria-current={c.id === t.history?.conversation.id ? "page" : undefined} onClick={() => { void t.open(c.id); setMobile(false); }}><ChatCircle size={17} /><span>{c.title}</span></button></div>)}
        {t.list && !t.list.last && <button disabled={t.busy} onClick={() => void t.moreConversations()}>Xem thêm hội thoại</button>}
      </nav>
      <footer><Link href="/student/settings/ai-connections"><GearSix size={18} />Kết nối AI</Link><p>Trợ lý học tập của Smart IELTS</p></footer>
    </aside>}
    <div className={styles.main}>
      {!compact && <header className={styles.header}><div className={styles.titleRow}><button ref={historyButton} className={styles.mobileHistory} aria-label="Mở lịch sử hội thoại" aria-expanded={mobile} onClick={() => setMobile(true)}><List size={21} /></button>{!sidebar && <button className={styles.desktopToggle} aria-label="Mở rộng lịch sử" onClick={() => setSidebar(true)}><SidebarSimple size={20} /></button>}<div><h1>{t.history?.conversation.title ?? "Spellie AI Tutor"}</h1><p>{lastGeneration?.model ? `${lastGeneration.model} · ${lastGeneration.source === "PERSONAL" ? "Khóa cá nhân" : "Khóa hệ thống"}` : "Cùng bạn luyện tiếng Anh, từng cuộc trò chuyện."}</p></div></div>
        <div className={styles.headerActions}>{t.history && <><button title="Đổi tên" aria-label="Đổi tên hội thoại" disabled={t.busy} onClick={() => void t.rename()}><PencilSimple size={18} /></button><button aria-label={t.history.conversation.archived ? "Khôi phục hội thoại" : "Lưu trữ hội thoại"} title="Lưu trữ / khôi phục" disabled={t.busy || !!t.active} onClick={() => void t.archive()}><Archive size={18} /></button><button aria-label="Xóa hội thoại" title="Xóa" disabled={t.busy || !!t.active} onClick={() => void t.remove()}><Trash size={18} /></button></>}<Link aria-label="Mở cài đặt kết nối AI" href="/student/settings/ai-connections"><GearSix size={19} /></Link></div>
      </header>}
      {!compact && <TutorContextPanel context={t.history?.context} disabled={t.busy || !!t.active} change={t.changeContext} consent={t.contextConsent} setConsent={t.setContextConsent} provider={chosen?.provider} toolsEnabled={t.toolsEnabled} />}
      {t.error && <div className={styles.error} role="alert">{compact ? compactError(t.error) : t.error}<button onClick={() => void t.action(async () => { if (t.history) await t.open(t.history.conversation.id); await t.refreshOptions(); })} disabled={t.busy}><ArrowClockwise size={16} />{compact ? "Thử lại" : "Tải lại trạng thái"}</button></div>}
      {t.notice && <div role="status" className={styles.notice}>{compact ? t.notice.includes("Đã dừng") ? "Đã dừng phản hồi." : "Đã cập nhật cuộc trò chuyện." : t.notice}</div>}
      {t.connectionError && <div role="alert" className={styles.error}>{compact ? "Phản hồi bị gián đoạn. Bạn thử kết nối lại nhé." : t.connectionError}<button onClick={t.reconnect}>Kết nối lại phản hồi</button></div>}
      <div className={styles.messages} ref={scroll} onScroll={() => { const node = scroll.current; if (node) { follow.current = node.scrollHeight - node.scrollTop - node.clientHeight < 100; setLatest(follow.current); } }}>
        {t.loading ? <div className={styles.loading} role="status">Đang tải cuộc trò chuyện…</div> : !t.history?.messages.length ? <div className={styles.welcome}>
          {/* Official repository asset; no generated or remote mascot. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/spellie-v2/spellie_owl_greeting.webp" alt="Spellie chào bạn" width={124} height={124} />
          {!compact && <span className={styles.eyebrow}>MỘT CHÚT LUYỆN TẬP, MỖI NGÀY</span>}<h2>Hôm nay mình học gì cùng nhau?</h2><p>{compact ? "Hỏi Spellie về từ vựng, bài viết hay cách luyện IELTS nhé." : <>Một từ chưa rõ, một ý viết còn dang dở, hay vài phút luyện nói.<br />Bạn hỏi, Spellie cùng bạn tìm hiểu.</>}</p>
          <div className={styles.suggestions}>{(compact ? visibleSuggestions.slice(0, 2) : visibleSuggestions).map(s => <button key={s.title} onClick={() => { t.setDraft(s.text); textarea.current?.focus(); }}><s.icon size={22} weight="duotone" /><strong>{s.title}</strong><ArrowRight size={17} /></button>)}</div>
        </div> : <div className={styles.readingColumn}>
          {t.history.earlierMessagesAvailable && <button className={styles.older} disabled={t.busy} onClick={() => { follow.current = false; void t.older(); }}>Tải tin nhắn trước</button>}
          {t.history.messages.map(m => <article className={m.role === "user" ? styles.userMessage : styles.assistantMessage} key={m.id} aria-label={m.role === "user" ? "Tin nhắn của bạn" : "Phản hồi Spellie"}>
            {m.role === "assistant" && <div className={styles.speaker}><Sparkle size={18} weight="fill" />Spellie <span>{m.generation && statusLabels[m.generation.status]}</span></div>}
            {m.generation?.learningContext?.context && <p className={styles.partial}>Tham chiếu: {m.generation.learningContext.context.label} · Giải thích do AI tạo</p>}
            {m.generation?.learningContext?.freshness === "STALE" && <p role="status" className={styles.partial}>Dữ liệu đã cập nhật · tạo lại phản hồi để dùng ngữ cảnh mới.</p>}
            <div className={styles.messageBody}>{m.role === "user" ? <p>{m.content}</p> : <TutorMarkdown text={m.content} allowLinks={!m.generation?.learningContext && !m.generation?.toolsEnabled} />}{!m.content && m.generation && isGenerating(m.generation) && <p role="status" className={styles.thinking}>Spellie đang suy nghĩ<span>…</span></p>}</div>
            {!compact && m.generation?.toolsEnabled && <TutorToolActions generation={m.generation} collections={toolInventory?.collections} />}
            {m.generation && !isGenerating(m.generation) && <>
              {m.generation.status !== "COMPLETED" && <p className={styles.partial}>{statusLabels[m.generation.status]}{m.content ? " · Nội dung chưa hoàn tất" : ""}{m.generation.errorCode && m.generation.errorCode !== "CANCELLED" ? ` · ${compact ? "Bạn thử lại sau nhé." : errorLabel(m.generation.errorCode)}` : ""}</p>}
              {!compact && m.generation.contextTruncated && <p className={styles.partial}>Phản hồi dựa trên phần hội thoại gần đây trong giới hạn ngữ cảnh.</p>}
              {m.generation.learningContext && <TutorContextBlocks blocks={m.generation.learningContext.blocks} />}
              <div className={styles.responseActions}><button aria-label="Sao chép phản hồi" title="Sao chép" disabled={!m.content} onClick={() => void copy(m.id, m.content)}>{copied === m.id ? <Check size={16} /> : <Copy size={16} />}</button><button disabled={t.busy || !!t.active || t.history?.conversation.archived || exhausted || !chosen} onClick={() => void t.regenerate(m.generation!)}><ArrowClockwise size={16} />{m.generation.status === "FAILED" || m.generation.status === "INTERRUPTED" ? "Thử lại" : "Tạo lại"}</button>{m.generation.status === "COMPLETED" && <><button aria-label="Phản hồi hữu ích" title="Hữu ích" aria-pressed={m.feedback === "HELPFUL"} disabled={t.busy} onClick={() => void t.feedback(m, "HELPFUL")}><ThumbsUp size={16} weight={m.feedback === "HELPFUL" ? "fill" : "regular"} /></button><button aria-label="Phản hồi chưa hữu ích" title="Chưa hữu ích" aria-pressed={m.feedback === "NOT_HELPFUL"} disabled={t.busy} onClick={() => void t.feedback(m, "NOT_HELPFUL")}><ThumbsDown size={16} weight={m.feedback === "NOT_HELPFUL" ? "fill" : "regular"} /></button></>}</div>
            </>}
          </article>)}
        </div>}
      </div>
      {!latest && <button className={styles.jump} onClick={latestMessage}><ArrowDown size={17} />Tin nhắn mới nhất</button>}
      <footer className={styles.composerArea}>
        {!compact && <TutorToolSwitch conversation={t.history?.conversation.id} contextKey={t.history?.context?.reference.type} selection={chosen} enabled={t.toolsEnabled} setEnabled={t.setToolsEnabled} disabled={t.busy || !!t.active} metadata={setToolInventory} />}
        {t.options && (!t.options.enabled || !t.options.options.length || !chosen) && <p className={styles.unavailable}>{compact ? "Spellie chưa sẵn sàng trò chuyện. Bạn thử lại hoặc liên hệ trung tâm nhé." : <>{t.options.enabled && t.options.options.length ? "Nguồn hoặc model đang chọn chưa sẵn sàng. " : "Chưa có nguồn AI được phép sử dụng. "}<Link href="/student/settings/ai-connections">Kiểm tra kết nối, consent và hạn mức</Link>.</>}</p>}
        {t.history?.conversation.archived && <p className={styles.unavailable}>Hội thoại đã lưu trữ. Khôi phục để tiếp tục trò chuyện.</p>}
        {compact && selectors}
        <form className={styles.composer} onSubmit={e => { e.preventDefault(); if (exhausted || !chosen) return; follow.current = true; void t.send(); }}>
          <label className="sr-only" htmlFor={messageId}>Nhắn Spellie</label><textarea ref={textarea} id={messageId} rows={1} value={t.draft} maxLength={t.options?.maxInputChars ?? 4000} placeholder="Hỏi Spellie về IELTS, từ vựng, ngữ pháp…" onChange={e => t.setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!exhausted && !t.busy && !t.active && chosen && t.draft.trim() && ((!t.history?.context && !t.toolsEnabled) || t.contextConsent) && !t.history?.conversation.archived) { follow.current = true; void t.send(); } } }} />
          <div className={styles.composerBottom}>{!compact && <>{selectors}<span className={styles.counter}>{t.draft.length}/{t.options?.maxInputChars ?? 4000}</span></>}{t.active ? <button type="button" className={styles.stop} aria-label="Dừng phản hồi" disabled={t.busy} onClick={() => void t.stop()}><Stop size={18} weight="fill" /></button> : <button type="submit" className={styles.send} aria-label="Gửi tin nhắn" disabled={exhausted || t.busy || !chosen || !t.draft.trim() || ((!!t.history?.context || t.toolsEnabled) && !t.contextConsent) || !!t.history?.conversation.archived}><PaperPlaneTilt size={20} weight="fill" /></button>}</div>
        </form>
        <div className={styles.composerNote}><strong role="status">{chosen && (source === "PERSONAL" ? "Khóa cá nhân · Không giới hạn câu hỏi" : spellieQuota(t.usage?.spellieSystemUsed, t.usage?.spellieSystemLimit))}</strong>
          {exhausted && <Link href="/student/settings/ai-connections">Kết nối API key cá nhân</Link>}
          {!compact && <span>Spellie có thể nhầm. Hãy kiểm tra lại thông tin quan trọng.</span>}</div>
      </footer>
    </div>
  </section>;
}
function errorLabel(code: string) {
  if (code === "TOOL_SOURCE_STALE") return "Nguồn công cụ đã cập nhật; tạo bản xem trước mới";
  if (code === "TOOL_LOOP_LIMIT") return "Đã đạt giới hạn lượt công cụ; thu nhỏ yêu cầu";
  if (code === "TOOL_MODEL_NOT_SUPPORTED") return "Model chưa hỗ trợ thao tác; bạn có thể dùng chat thường";
  if (code === "TOOL_ARGUMENTS_INVALID") return "Thao tác thiếu thông tin hoặc tham số chưa hợp lệ";
  if (code === "CONTEXT_UPDATED") return "Dữ liệu ngữ cảnh đã cập nhật; tải lại hoặc tạo lại phản hồi";
  if (code === "CONTEXT_TOO_LARGE") return "Ngữ cảnh quá dài; chọn phạm vi nhỏ hơn";
  return ({ SPELLIE_LIMIT: "Bạn đã dùng hết 3 câu hệ thống hôm nay. Chọn khóa cá nhân để tiếp tục.", SYSTEM_QUOTA_EXCEEDED: "Hết hạn mức hệ thống", PERSONAL_QUOTA_EXCEEDED: "Hết hạn mức cá nhân", INVALID_CREDENTIAL: "Khóa không hợp lệ", PROVIDER_RATE_LIMITED: "Nhà cung cấp đang giới hạn lượt gọi", REQUEST_TIMEOUT: "Quá thời gian phản hồi", MODEL_NOT_SUPPORTED: "Model chưa được phép hoặc không hỗ trợ", ACCESS_DENIED: "Nguồn AI chưa được phép", CANCELLED: "Đã dừng" } as Record<string, string>)[code] ?? "Kết nối nhà cung cấp chưa sẵn sàng";
}

function compactError(message: string) {
  if (/hạn mức|giới hạn|quota/i.test(message)) return "Bạn đã dùng hết lượt trò chuyện lúc này. Hãy thử lại sau nhé.";
  if (/đăng nhập|phiên đăng nhập/i.test(message)) return "Bạn đăng nhập lại để tiếp tục trò chuyện nhé.";
  return "Spellie chưa thể trả lời lúc này. Bạn thử lại sau nhé.";
}
