"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowClockwise, ArrowSquareOut, BookmarkSimple, Check, ListChecks, PencilSimple, X } from "@phosphor-icons/react";
import type { TutorGeneration, TutorToolAction, TutorToolInventory } from "@ielts/contracts";
import { cancelTutorTool, confirmTutorTool, reviseTutorTool, tutorToolActions } from "./tutorToolsApi";
import { isGenerating } from "./useTutorWorkspace";
import styles from "./TutorToolActions.module.css";

const titles: Record<string, string> = { save_vocabulary: "Lưu từ vào sổ", create_flashcard: "Tạo flashcard", create_practice_session: "Tạo bài luyện Reading", create_mistake_review: "Tạo lượt ôn lỗi sai", get_learning_profile: "Hồ sơ học tập", get_recent_attempts: "Bài làm gần đây", get_pending_assignments: "Tiến độ bài tập", get_study_goal: "Mục tiêu đã lưu", get_mistake_summary: "Lỗi sai được phép xem", get_due_flashcards: "Từ đến hạn và từ mới", search_vocabulary: "Tìm trong sổ từ", get_adaptive_profile: "Năng lực Reading", get_adaptive_recommendations: "Đề xuất của hệ thống", get_knowledge_component: "Thành phần kiến thức", search_practice_questions: "Nhóm câu Reading khả dụng" };
const statusText = { AWAITING_CONFIRMATION: "Chờ bạn xác nhận", EXECUTING: "Đang thực hiện", SUCCEEDED: "Đã kiểm chứng kết quả", FAILED: "Chưa thực hiện được", CANCELLED: "Đã hủy", EXPIRED: "Đã hết hạn", REQUIRES_RECONCILIATION: "Cần đối chiếu kết quả" };
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const uuid = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{8}-[a-f0-9-]{27}$/i.test(v);
const value = (v: unknown) => typeof v === "string" || typeof v === "number" ? String(v) : "";
function valid(v: unknown): v is TutorToolAction { return object(v) && uuid(v.id) && typeof v.tool === "string" && v.schemaVersion === 1 && typeof v.status === "string" && v.status in statusText && object(v.preview) && object(v.result) && typeof v.revision === "number" && typeof v.expiresAt === "string" && ["READ", "WRITE"].includes(String(v.classification)) && ["CURRENT", "STALE", "DENIED"].includes(String(v.freshness)) && typeof v.canConfirm === "boolean" && (v.arguments === null || object(v.arguments) && Object.values(v.arguments).every(x => typeof x === "string" || typeof x === "number")); }

export function TutorToolActions({ generation, collections = [] }: { generation: TutorGeneration; collections?: TutorToolInventory["collections"] }) {
  const [actions, setActions] = useState<TutorToolAction[] | null>(null), [error, setError] = useState("");
  const mounted = useRef(true);
  const load = useCallback(async () => {
    const data: unknown = await tutorToolActions(generation.id);
    if (!Array.isArray(data) || !data.every(valid)) throw new Error("Chưa xác minh được trạng thái thao tác. Hãy tải lại.");
    if (mounted.current) { setActions(data); setError(""); }
  }, [generation.id]);
  useEffect(() => {
    mounted.current = true; const run = () => void load().catch(e => { if (mounted.current) setError(e instanceof Error ? e.message : "Chưa tải được thao tác."); });run();
    const timer = isGenerating(generation) || actions?.some(a => a.status === "EXECUTING") ? setInterval(run, 1800) : null;
    return () => { mounted.current = false; if (timer) clearInterval(timer); };
  }, [generation.status, load, actions?.some(a => a.status === "EXECUTING")]);
  if (actions === null && !error) return <p role="status">Đang đọc thao tác học tập…</p>;
  return <section className={styles.actions} aria-label="Thao tác học tập của Spellie">
    {error && <div role="alert" className={styles.error}>{error}<div className={styles.buttons}><button onClick={() => void load().catch(e => setError(e instanceof Error ? e.message : "Chưa tải được trạng thái."))}><ArrowClockwise size={16} />Tải lại thao tác</button></div></div>}
    {actions?.map(a => <Action key={a.id} action={a} collections={collections} blocked={!!error} changed={load} />)}
  </section>;
}
function Action({ action: a, collections, blocked, changed }: { action: TutorToolAction; collections: TutorToolInventory["collections"]; blocked: boolean; changed: () => Promise<void> }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [editing, setEditing] = useState(false), [now, setNow] = useState(Date.now());
  const [draft, setDraft] = useState<Record<string, string | number>>(a.arguments ?? {});
  const lock = useRef(false), confirmation = useRef<string | null>(null), first = useRef<HTMLInputElement>(null), editButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { setDraft(a.arguments ?? {}); }, [a.arguments]);
  useEffect(() => { if (a.status === "SUCCEEDED") setError(""); }, [a.status]);
  useEffect(() => { if (editing) first.current?.focus(); }, [editing]);
  useEffect(() => { if (a.status !== "AWAITING_CONFIRMATION") return; const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [a.status]);
  const expired = new Date(a.expiresAt).getTime() <= now;
  const word = a.tool === "save_vocabulary" || a.tool === "create_flashcard";
  const existing = a.preview.existing === true && object(a.preview.existingContent) ? a.preview.existingContent : null;
  const receipt = a.status === "SUCCEEDED" && a.classification === "WRITE";
  const href = receipt && uuid(a.resourceId) ? a.resourceKind === "VOCABULARY_CARD" ? "/student/flashcards" : a.resourceKind === "READING_PRACTICE" ? `/student/reading/attempts/${a.resourceId}` : null : null;
  async function perform(task: () => Promise<unknown>) {
    if (lock.current) return;lock.current = true;setBusy(true);setError("");
    try { await task();setEditing(false);await changed(); }
    catch (e) { setError(e instanceof Error ? e.message : "Thao tác chưa hoàn tất. Tải lại để kiểm tra kết quả trước khi thử lại.");await changed().catch(() => {}); }
    finally { lock.current = false;setBusy(false); }
  }
  const editable = a.classification === "WRITE" && a.arguments && a.freshness !== "DENIED" && !["EXECUTING", "SUCCEEDED", "REQUIRES_RECONCILIATION"].includes(a.status);
  const field = (key: string, text: string) => <label>{text}<input ref={key === "word" || key === "count" ? first : undefined} value={value(draft[key])} type={key === "count" ? "number" : "text"} min={key === "count" ? 1 : undefined} max={key === "count" ? 40 : undefined} maxLength={key === "word" ? 200 : 1000} onChange={e => setDraft(d => ({ ...d, [key]: key === "count" ? Number(e.target.value) : e.target.value }))} /></label>;
  return <section className={styles.card} aria-label={titles[a.tool] ?? "Thao tác học tập"} data-tool-id={a.id}>
    <header><strong>{word ? <BookmarkSimple size={19} /> : <ListChecks size={19} />}{titles[a.tool] ?? "Thao tác học tập"}</strong><span className={styles.badge}>{expired && a.status === "AWAITING_CONFIRMATION" ? "Hết thời gian xác nhận" : statusText[a.status]}</span></header>
    {a.freshness !== "CURRENT" && <p role="status" className={styles.notice}>{receipt ? "Nguồn xem trước đã thay đổi hoặc không còn khả dụng. Kết quả đã lưu của bạn vẫn được giữ ở liên kết bên dưới." : a.freshness === "DENIED" ? "Nguồn không còn được phép xem. Không thể thực hiện từ bản xem trước này." : a.classification === "READ" ? "Nguồn đã cập nhật. Hãy gửi yêu cầu mới để đọc dữ liệu hiện tại." : "Nguồn đã cập nhật. Hãy tạo bản xem trước mới và xác nhận lại."}</p>}
    {a.classification === "READ" ? <ReadResult action={a} /> : <>
      {word && a.freshness === "CURRENT" && !receipt && <><h4>{value(existing?.term ?? a.preview.word)}</h4><p>{value(existing?.meaning ?? a.preview.meaning)}</p><small>Bộ từ: {value(a.preview.collection)}</small>{existing ? <p className={styles.notice}>Từ đã có. Sẽ giữ nguyên thẻ hiện tại, không ghi đè nghĩa hoặc ví dụ.</p> : <small>Nghĩa/ví dụ là nội dung AI đề xuất hoặc bạn nhập; chưa được lưu.</small>}
        <details><summary>{a.tool === "create_flashcard" ? "Xem mặt sau và ví dụ" : "Xem ví dụ và ghi chú"}</summary><p>{value(existing?.example_sentence ?? a.preview.example) || "Chưa có ví dụ."}</p>{value(a.preview.note) && <p>{value(a.preview.note)}</p>}<small>Không tự chấm mức nhớ hoặc thay lịch ôn FSRS.</small></details></>}
      {!word && a.freshness === "CURRENT" && !receipt && <><h4>{value(a.preview.title)}</h4><div className={styles.meta}><span>Yêu cầu {value(a.preview.requestedQuestions)} câu</span><span>Khả dụng: <strong>{value(a.preview.actualQuestions)} câu</strong></span><span>Khoảng {value(a.preview.suggestedMinutes)} phút gợi ý</span></div><p>{value(a.preview.limitation)}</p><small>{a.preview.selectionSource === "OFFICIAL_ADAPTIVE_RECOMMENDATION" ? "Từ đề xuất Adaptive chính thức." : a.preview.selectionSource === "OWN_RELEASED_MISTAKE" ? "Nhóm câu chứa lỗi sai được phép xem của bạn." : "Nhóm câu có thật từ đề đã xuất bản."}</small></>}
      {receipt && <><p>{word ? `${a.result.created === false ? "Đã giữ nguyên thẻ có sẵn" : "Đã lưu thẻ"}: ${value(a.result.term)}` : `Đã tạo ${value(a.result.questions)} câu trong lượt luyện của bạn.`}</p><small>Bạn có thể mở kết quả bên dưới để tiếp tục học.</small></>}
      {a.status === "FAILED" && <p role="alert" className={styles.notice}>Thao tác chưa hoàn tất và chưa lưu thay đổi. Hãy tạo lại bản xem trước để kiểm tra trước khi xác nhận.</p>}
      {a.status === "REQUIRES_RECONCILIATION" && <p role="alert" className={styles.notice}>Chưa xác định được kết quả. Không tự thực hiện lại. Hãy kiểm tra phân hệ liên quan và đối chiếu thao tác.</p>}
      {editing && <form className={styles.editor} onSubmit={e => { e.preventDefault();const args = { ...draft };for (const key of ["topicId", "example", "partOfSpeech", "note"]) if (typeof args[key] === "string" && !String(args[key]).trim()) delete args[key];void perform(() => reviseTutorTool(a, args)); }}>
        {word ? <>{field("word", "Từ vựng")}{field("meaning", "Nghĩa")}<label>Ví dụ<textarea value={value(draft.example)} maxLength={2000} onChange={e => setDraft(d => ({ ...d, example: e.target.value }))} /></label><label>Bộ từ<select value={value(draft.topicId)} onChange={e => setDraft(d => ({ ...d, topicId: e.target.value }))}><option value="">Từ Reading (mặc định)</option>{collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label></> : field("count", "Số câu mong muốn")}
        <small>Lưu thay đổi sẽ tạo bản xem trước mới; xác nhận cũ mất hiệu lực.</small><div className={styles.buttons}><button type="submit" disabled={busy}>Tạo bản xem trước mới</button><button type="button" disabled={busy} onClick={() => { setEditing(false);editButton.current?.focus(); }}>Đóng chỉnh sửa</button></div>
      </form>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <div className={styles.buttons}>
        {a.canConfirm && !expired && !editing && <button className={styles.primary} disabled={busy || blocked} onClick={() => { confirmation.current ??= crypto.randomUUID();void perform(() => confirmTutorTool(a, confirmation.current!)); }}><Check size={16} />{busy ? "Đang kiểm tra và thực hiện…" : "Xác nhận thực hiện"}</button>}
        {a.status === "AWAITING_CONFIRMATION" && !expired && <button disabled={busy || blocked} onClick={() => void perform(() => cancelTutorTool(a))}><X size={16} />Hủy thao tác</button>}
        {editable && !editing && <button ref={editButton} disabled={busy || blocked} onClick={() => setEditing(true)}><PencilSimple size={16} />{a.freshness === "STALE" || expired || a.status === "FAILED" ? "Xem lại đề xuất" : "Điều chỉnh"}</button>}
        {href && <a href={href} onClick={() => window.dispatchEvent(new Event("spellie-open-source"))}><ArrowSquareOut size={16} />{word ? "Mở trong Sổ từ" : "Mở bài luyện đã tạo"}</a>}
      </div>
      {a.status === "AWAITING_CONFIRMATION" && <small>Có hiệu lực đến {new Date(a.expiresAt).toLocaleString("vi-VN")}. Xác nhận này không gọi thêm AI.</small>}
    </>}
  </section>;
}
function ReadResult({ action }: { action: TutorToolAction }) {
  if (action.freshness !== "CURRENT") return null;
  const data = object(action.result.data) ? action.result.data : {};
  const adaptive = object(data.adaptive) ? data.adaptive : null;
  const rows = Array.isArray(data.items) ? data.items : Array.isArray(data.cards) ? data.cards : Array.isArray(data.groups) ? data.groups : Array.isArray(data.sources) ? data.sources : Array.isArray(data.skills) ? data.skills : Array.isArray(data.components) ? data.components : adaptive && Array.isArray(adaptive.components) ? adaptive.components : [];
  const recommendation = object(data.recommendation) ? data.recommendation : adaptive && object(adaptive.recommendation) ? adaptive.recommendation : null;
  const mistakes = Array.isArray(data.mistakes) ? data.mistakes.filter(object) : [];
  return <details><summary>Dữ liệu đã được kiểm tra quyền</summary>
    {action.tool === "get_study_goal" && <p>Overall {value(data.overall) || "chưa đặt"} · Reading {value(data.reading) || "chưa đặt"}. Đây là mục tiêu, không phải band đã đạt.</p>}
    {action.tool === "get_due_flashcards" && <p>{value(data.dueCount)} thẻ đến hạn · {value(data.newCount)} từ mới; không tự ghi nhận lượt ôn.</p>}
    {action.tool === "get_pending_assignments" && object(data.assignments) && <p>{value(data.assignments.available)} bài tập khả dụng · {value(data.assignments.submitted)} bài đã nộp trong phạm vi thống kê.</p>}
    {recommendation && <><p><strong>{value(recommendation.title)}</strong></p><p>{value(recommendation.officialReason)}</p><small>Lý do đã lưu của hệ thống, chưa tạo phiên luyện.</small></>}
    {action.tool === "get_adaptive_recommendations" && !recommendation && <p>Chưa có đề xuất khả dụng trong dữ liệu hiện tại.</p>}
    {mistakes.length > 0 && <ul>{mistakes.map((m, i) => <li key={i}>{uuid(m.attemptId) ? <a href={`/student/reading/attempts/${m.attemptId}/result`}>Mở lượt làm nguồn</a> : "Lượt nguồn"} · {Array.isArray(m.questions) ? m.questions.length : 0} câu sai trong phạm vi đã chọn.</li>)}</ul>}
    {action.tool === "get_mistake_summary" && !mistakes.length && <p>Chưa có câu sai được phép xem trong phạm vi này.</p>}
    {typeof data.question === "string" && <><p>{data.question}</p>{typeof data.curatedExplanation === "string" && data.curatedExplanation && <p>Lời giải đã công bố: {data.curatedExplanation}</p>}</>}
    {rows.length ? <ul>{rows.slice(0, 6).map((row, i) => <li key={i}>{object(row) ? value(row.term ?? row.name ?? row.title ?? row.skill ?? row.questionType) : ""}{object(row) && typeof row.mastery === "number" ? ` · mastery ${(row.mastery * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%` : ""}{object(row) && typeof row.questions === "number" ? ` · ${row.questions} câu` : ""}</li>)}</ul> : <p>Đã lấy dữ liệu trong phạm vi được phép. Khi thiếu dữ liệu, hệ thống không tạo số liệu thay thế.</p>}
    {action.tool === "get_learning_profile" && <p>{value(data.attemptCount)} lượt làm đủ điều kiện trong cửa sổ đang phân tích.</p>}
    {data.componentsTruncated === true && <p>Đang hiển thị tối đa {value(data.componentLimit)} trong {value(data.componentTotal)} thành phần. Chọn một thành phần kiến thức để xem chi tiết.</p>}
    {typeof data.limitation === "string" && <p>{data.limitation}</p>}
    <small>Chỉ đọc dữ liệu. Không tạo bài luyện, chấm điểm hoặc cập nhật năng lực.</small>
  </details>;
}
