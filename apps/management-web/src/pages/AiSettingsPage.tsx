import { useEffect, useState } from "react";
import { Link, useBlocker } from "react-router-dom";
import { ArrowClockwise, ArrowLeft, Translate, ChatCircle, CheckCircle, ClockCounterClockwise, FileArrowUp, MagnifyingGlass, Microphone, NotePencil, Plus, Robot, SlidersHorizontal, Stack, WarningCircle } from "@phosphor-icons/react";
import { aiProviders, providerIds, providerName, saveCustomAiProvider, type AiCustomProvider, aiTaskLabels, aiTasks, aiUpdate, taskIssues, authenticateAiProvider, getAiSettings, saveAiSettings, saveAiCredential, testAiConnection, type AiSettings, type AiProvider, type AiTask, type AiRoute, type AiProbe, type AiHistory } from "../lib/aiSettings";
import { ProviderMark } from "../components/settings/AiSettingsDialogs";
import { CredentialDialog, CatalogDialog, TaskDrawer, ProbeDialog, AuditDialog, aiMessage } from "../components/settings/AiConfigurationPanels";
import { AiProviderCard, AiProviderDetails, AiProviderPicker } from "../components/settings/AiProviderCards";
import { AiCustomProviderDialog } from "../components/settings/AiCustomProviderDialog";
import { AiOperationsPanel, policyIssues } from "../components/settings/AiOperationsPanel";
import "./SettingsPage.css";
import { AiHybridAccessPanel } from "../components/settings/AiHybridAccessPanel";
import "../components/settings/AiHybridAccessPanel.css";

const descriptions: Record<AiTask, string> = { IMPORT: "Phân tích nội dung và tạo cấu trúc đề", CHAT: "Hội thoại, giải thích và hỗ trợ học tập", QUIZ: "Tạo câu hỏi", WRITING: "Chấm bài viết, có thể kèm ảnh Task 1", SPEAKING: "Đánh giá bài nói từ audio và transcript", DICTIONARY: "Tra nghĩa, ví dụ và gợi ý từ vựng", SPEAKING_FOLLOW_UP: "Đặt câu hỏi tiếp nối theo câu trả lời" };
const icons = { IMPORT: FileArrowUp, CHAT: ChatCircle, QUIZ: Robot, WRITING: NotePencil, SPEAKING: Microphone, DICTIONARY: Translate, SPEAKING_FOLLOW_UP: ChatCircle };
const tabs = [{ id: "providers", name: "Nhà cung cấp", icon: Stack }, { id: "models", name: "Model theo chức năng", icon: SlidersHorizontal }, { id: "operations", name: "Vận hành & lịch sử", icon: ClockCounterClockwise }, { id: "hybrid", name: "Truy cập cá nhân & hạn mức", icon: SlidersHorizontal }] as const;
type Tab = typeof tabs[number]["id"];
type Editor = { kind: "credential" | "catalog" | "probe" | "details"; provider: AiProvider } | { kind: "task"; task: AiTask } | { kind: "audit"; item: AiHistory } | { kind: "add" } | { kind: "custom"; provider?: AiProvider };

export function AiSettingsPage() {
  const [active, setActive] = useState<AiSettings | null>(null);
  const [draft, setDraft] = useState<AiSettings | null>(null);
  const [tab, setTab] = useState<Tab>("providers");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState<AiProvider | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [providerFilter, setProviderFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const fingerprint = (value: AiSettings) => JSON.stringify(aiUpdate(value), (_key, item: unknown) => typeof item === "number" && !Number.isFinite(item) ? "INVALID_NUMBER" : item);
  const dirty = !!active && !!draft && fingerprint(active) !== fingerprint(draft);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => { if (blocker.state === "blocked") { if (window.confirm("Có thay đổi cấu hình chưa lưu. Bỏ bản nháp và rời trang?")) blocker.proceed(); else blocker.reset(); } }, [blocker]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function accept(data: AiSettings) { setActive(data); setDraft(structuredClone(data)); }
  async function load() {
    if (dirty && !window.confirm("Bỏ bản nháp chưa lưu và tải cấu hình đang hoạt động?")) return;
    setLoading(true); setError(""); setNotice("");
    try { accept(await getAiSettings()); } catch (e) { setError(aiMessage(e)); } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  function apply(data: AiSettings) { setDraft(data); setEditor(null); setNotice("Đã cập nhật bản nháp. Nhấn Lưu thay đổi để kích hoạt."); }
  function validation(): string[] {
    if (!draft || !active) return [];
    const errors = policyIssues(draft.policy);
    for (const provider of providerIds(draft)) {
      const models = draft.providers[provider].models;
      if (models.length > 100 || new Set(models).size !== models.length || models.some(model => !/^[A-Za-z0-9][A-Za-z0-9._/:-]{0,159}$/.test(model))) errors.push(`${providerName(provider, draft)}: danh sách cần tối đa 100 mã model hợp lệ, không trùng nhau.`);
    }
    for (const task of aiTasks) {
      const changed = JSON.stringify(draft.tasks[task]) !== JSON.stringify(active.tasks[task]) || draft.taskEnabled[task] !== active.taskEnabled[task];
      const disabledProvider = active.tasks[task].some(r => active.providers[r.provider].enabled && !draft.providers[r.provider].enabled);
      if (changed || disabledProvider) errors.push(...taskIssues(draft, task).map(v => `${aiTaskLabels[task]}: ${v}`));
    }
    return errors;
  }
  const errors = validation();
  async function save() {
    if (!draft || errors.length) return;
    setBusy(true); setError(""); setNotice("");
    try { accept(await saveAiSettings(aiUpdate(draft))); setNotice("Đã lưu và kích hoạt cấu hình. Các yêu cầu AI tiếp theo sử dụng cấu hình mới."); }
    catch (e) { setError(aiMessage(e)); } finally { setBusy(false); }
  }
  async function credential(provider: AiProvider, action: "REPLACE" | "CLEAR", key?: string) {
    if (!active) return;
    setBusy(true);
    try {
      const next = await saveAiCredential(provider, active.revision, action, key);
      setActive(next);
      setDraft(old => old ? { ...old, revision: next.revision, encryptionReady: next.encryptionReady, providerDetails: next.providerDetails,
        providers: { ...old.providers, [provider]: { ...old.providers[provider], registered: next.providers[provider].registered, keyConfigured: next.providers[provider].keyConfigured, keySource: next.providers[provider].keySource } } } : structuredClone(next));
      setEditor(null); setNotice("API key đã được cập nhật và có hiệu lực ngay. Các thay đổi khác vẫn nằm trong bản nháp.");
    } finally { setBusy(false); }
  }
  async function customProvider(input: AiCustomProvider, provider?: AiProvider) {
    setBusy(true);
    try {
      const next = await saveCustomAiProvider(input, provider);
      setActive(next);
      setDraft(old => {
        if (!old) return structuredClone(next);
        const providers = { ...next.providers, ...old.providers };
        for (const id of providerIds(next)) if (id === provider || !old.providers[id]) providers[id] = { ...next.providers[id], enabled: old.providers[id]?.enabled ?? next.providers[id].enabled };
        return { ...old, revision: next.revision, encryptionReady: next.encryptionReady, providers, providerDetails: next.providerDetails, capabilities: next.capabilities };
      });
      setEditor(null); setNotice("Nhà cung cấp tùy chỉnh đã được lưu. Các thay đổi khác vẫn nằm trong bản nháp.");
    } finally { setBusy(false); }
  }
  async function check(provider: AiProvider, inference = false, model = ""): Promise<AiProbe> {
    setChecking(provider); setError("");
    try {
      const result = inference ? await testAiConnection({ provider, model }) : await authenticateAiProvider(provider);
      const patch = (old: AiSettings | null): AiSettings | null => old ? { ...old, providerDetails: { ...old.providerDetails, [provider]: { updatedAt: old.providerDetails[provider]?.updatedAt ?? null, updatedBy: old.providerDetails[provider]?.updatedBy ?? null, updatedByName: old.providerDetails[provider]?.updatedByName ?? null, authentication: old.providerDetails[provider]?.authentication ?? null, inference: old.providerDetails[provider]?.inference ?? null, [inference ? "inference" : "authentication"]: result } } } : null;
      setActive(patch); setDraft(patch); return result;
    } finally { setChecking(null); }
  }
  function toggle(provider: AiProvider) {
    if (!draft) return;
    const impacted = aiTasks.filter(t => draft.taskEnabled[t] && draft.tasks[t].some(r => r.provider === provider));
    if (draft.providers[provider].enabled && impacted.length && !window.confirm(`Tắt ${providerName(provider, draft)} trong bản nháp? Các chức năng bị ảnh hưởng: ${impacted.map(t => aiTaskLabels[t]).join(", ")}. Hệ thống sẽ kiểm tra tuyến thay thế trước khi lưu.`)) return;
    setDraft({ ...draft, providers: { ...draft.providers, [provider]: { ...draft.providers[provider], enabled: !draft.providers[provider].enabled, registered: true } } }); setNotice("");
  }
  function status(task: AiTask): string {
    if (!draft?.taskEnabled[task]) return "disabled";
    if (!draft.tasks[task].length) return "empty";
    return taskIssues(draft, task).length ? "invalid" : "configured";
  }
  const matches = draft ? aiTasks.filter(t => `${aiTaskLabels[t]} ${descriptions[t]}`.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi")) && (!providerFilter || draft.tasks[t].some(r => r.provider === providerFilter)) && (!statusFilter || status(t) === statusFilter)) : [];
  const visibleProviders = draft ? providerIds(draft).filter(p => p === "GEMINI" || p === "NVIDIA" || draft.providers[p].registered) : [];
  const availableProviders = aiProviders.filter(provider => draft?.providers[provider] && !visibleProviders.includes(provider));
  function addProvider(provider: AiProvider) {
    if (!draft) return;
    setDraft({ ...draft, providers: { ...draft.providers, [provider]: { ...draft.providers[provider], registered: true } } });
    setEditor(null); setNotice(`Đã thêm ${providerName(provider, draft)} vào bản nháp. Thiết lập API key hoặc lưu thay đổi để hoàn tất.`);
  }
  const disabledImpact = draft ? aiTasks.filter(t => draft.taskEnabled[t] && draft.tasks[t].some(r => active?.providers[r.provider].enabled && !draft.providers[r.provider].enabled)) : [];
  return <div className="ai-settings ai-center">
    <Link to="/settings" className="ai-back"><ArrowLeft size={16} />Cấu hình</Link>
    <header className="ai-settings-heading"><div><h1>Quản lý kết nối AI</h1><p>Quản lý nhà cung cấp, model và chính sách vận hành AI theo từng chức năng.</p></div><div className="ai-page-actions"><span className={`ai-save-status ${dirty ? "ai-warning" : "ai-probe-ok"}`}>{active ? dirty ? "Có thay đổi chưa lưu" : "Đã lưu" : "Chưa tải cấu hình"}</span><button disabled={busy || loading || !!checking} onClick={() => void load()}><ArrowClockwise size={17} />Tải lại</button><button className="ai-primary" disabled={!dirty || busy || loading || !!checking || errors.length > 0} onClick={() => void save()}>{busy ? "Đang lưu…" : "Lưu thay đổi"}</button></div></header>
    <div className="ai-settings-tabs" role="tablist" aria-label="Cấu hình AI" onKeyDown={e => { if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return; e.preventDefault(); const i = tabs.findIndex(t => t.id === tab); const next = tabs[e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; setTab(next.id); document.getElementById(`ai-tab-${next.id}`)?.focus(); }}>
      {tabs.map(t => <button role="tab" id={`ai-tab-${t.id}`} key={t.id} aria-controls={`ai-panel-${t.id}`} aria-selected={tab === t.id} tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)}><t.icon size={17} />{t.name}</button>)}
    </div>
    {error && <div role="alert" className="ai-notice ai-error"><WarningCircle size={20} /><span>{error}</span><button disabled={busy} onClick={() => void load()}>Tải lại</button></div>}
    {notice && <div role="status" className="ai-notice"><CheckCircle size={20} /><span>{notice}</span></div>}
    {errors.length > 0 && <div role="alert" className="ai-notice ai-error"><div><strong>Chưa thể kích hoạt bản nháp</strong><ul>{errors.map(issue => <li key={issue}>{issue}</li>)}</ul></div></div>}
    {disabledImpact.length > 0 && <div className="ai-notice ai-impact"><div><strong>Ảnh hưởng khi tắt nhà cung cấp</strong><ul>{disabledImpact.map(t => <li key={t}>{aiTaskLabels[t]}: {taskIssues(draft!, t).some(v => v.includes("Không có tuyến")) ? "không còn tuyến phục vụ" : "sử dụng tuyến dự phòng phù hợp"}</li>)}</ul></div><button onClick={() => setTab("models")}>Kiểm tra định tuyến</button></div>}
    {loading ? <div className="ai-skeleton" role="status" aria-label="Đang tải cấu hình"><span /><span /><span /></div> : draft && active && <div role="tabpanel" id={`ai-panel-${tab}`} aria-labelledby={`ai-tab-${tab}`}>
      {tab === "providers" && <><div className="ai-section-heading"><div><h2>Nhà cung cấp <small>({visibleProviders.length})</small></h2><p>Quản lý key và kết nối của các dịch vụ AI.</p></div><button className="ai-outline" disabled={busy || !!checking} onClick={() => setEditor({ kind: "add" })}><Plus size={17} />Thêm nhà cung cấp</button></div>
        {!draft.encryptionReady && <div className="ai-notice ai-error">Máy chủ chưa có khóa mã hóa hợp lệ để lưu key mới.</div>}
        <div className="ai-provider-grid">{visibleProviders.map(provider => <AiProviderCard key={provider} provider={provider} data={draft} busy={busy || !!checking} onToggle={() => toggle(provider)} onCredential={() => setEditor({ kind: "credential", provider })} onDetails={() => setEditor({ kind: "details", provider })} onCatalog={() => setEditor({ kind: "catalog", provider })} onProbe={() => setEditor({ kind: "probe", provider })} onAuthenticate={() => check(provider)} onEdit={() => setEditor({ kind: "custom", provider })} />)}</div></>}
      {tab === "models" && <><div className="ai-model-toolbar"><label className="ai-search"><MagnifyingGlass size={18} /><span className="sr-only">Tìm kiếm chức năng AI</span><input type="search" placeholder="Tìm kiếm chức năng…" value={query} onChange={e => setQuery(e.target.value)} /></label><label className="ai-field"><span className="sr-only">Lọc nhà cung cấp</span><select aria-label="Lọc nhà cung cấp" value={providerFilter} onChange={e => setProviderFilter(e.target.value)}><option value="">Tất cả nhà cung cấp</option>{providerIds(draft).map(p => <option key={p} value={p}>{providerName(p, draft)}</option>)}</select></label><label className="ai-field"><span className="sr-only">Lọc trạng thái cấu hình</span><select aria-label="Lọc trạng thái cấu hình" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">Tất cả trạng thái</option><option value="configured">Đã cấu hình</option><option value="invalid">Không hợp lệ</option><option value="empty">Chưa cấu hình</option><option value="disabled">Đang tắt</option></select></label></div>
        <div className="ai-table-scroll"><table className="ai-model-table ai-center-models"><thead><tr><th>Chức năng</th><th>Model chính</th><th>Model dự phòng</th><th>Trạng thái</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>{matches.map(task => { const Icon = icons[task], chain = draft.tasks[task], state = status(task); return <tr key={task}><td><div className="ai-function"><span className="ai-feature-icon"><Icon size={19} /></span><div><strong>{aiTaskLabels[task]}</strong><small>{descriptions[task]}</small></div></div></td><td><RouteNode data={draft} route={chain[0]} /></td><td>{chain[1] ? <div className="ai-fallback-brief"><RouteNode data={draft} route={chain[1]} priority={2} />{chain.length > 2 && <button className="ai-fallback-more" aria-label={`Xem ${chain.length - 2} model dự phòng khác của ${aiTaskLabels[task]}`} title={chain.slice(2).map(r => `${providerName(r.provider, draft)}: ${r.model}`).join("; ")} onClick={() => setEditor({ kind: "task", task })}>+{chain.length - 2}</button>}</div> : <span className="ai-muted">Chưa có dự phòng</span>}</td><td><span title={taskIssues(draft, task).join(" ")} className={`ai-badge ${state === "configured" ? "ai-badge-ok" : state === "invalid" ? "ai-badge-error" : ""}`}><i />{{ configured: "Đã cấu hình", invalid: "Không hợp lệ", empty: "Chưa cấu hình", disabled: "Đang tắt" }[state]}</span></td><td><button className="ai-icon-button" aria-label={`Cấu hình ${aiTaskLabels[task]}`} onClick={() => setEditor({ kind: "task", task })}><SlidersHorizontal size={18} /></button></td></tr>; })}</tbody></table></div>{matches.length === 0 && <p className="ai-empty">Không có chức năng phù hợp.</p>}<small className="ai-result-count">Hiển thị {matches.length} / {aiTasks.length} chức năng</small></>}
      {tab === "hybrid" && <AiHybridAccessPanel />}
      {tab === "operations" && <AiOperationsPanel data={draft} busy={busy} onChange={setDraft} onDetails={item => setEditor({ kind: "audit", item })} />}
      {editor?.kind === "credential" && <CredentialDialog provider={editor.provider} data={active} busy={busy} onClose={() => setEditor(null)} onSave={credential} />}
      {editor?.kind === "custom" && <AiCustomProviderDialog provider={editor.provider} data={draft} busy={busy} onClose={() => setEditor(null)} onSave={customProvider} />}
      {editor?.kind === "add" && <AiProviderPicker onCustom={() => setEditor({ kind: "custom" })} providers={availableProviders} onClose={() => setEditor(null)} onSelect={addProvider} />}
      {editor?.kind === "details" && <AiProviderDetails key={editor.provider} provider={editor.provider} data={draft} active={active} busy={busy} checking={!!checking} onClose={() => setEditor(null)} onCredential={() => setEditor({ kind: "credential", provider: editor.provider })} onCatalog={() => setEditor({ kind: "catalog", provider: editor.provider })} onProbe={() => setEditor({ kind: "probe", provider: editor.provider })} onAuthenticate={() => check(editor.provider)} />}
      {editor?.kind === "catalog" && <CatalogDialog provider={editor.provider} data={draft} onClose={() => setEditor(null)} onApply={apply} />}
      {editor?.kind === "task" && <TaskDrawer data={draft} task={editor.task} onClose={() => setEditor(null)} onApply={apply} />}
      {editor?.kind === "probe" && <ProbeDialog provider={editor.provider} data={active} busy={!!checking} onClose={() => setEditor(null)} onProbe={(p, model) => check(p, true, model)} />}
      {editor?.kind === "audit" && <AuditDialog item={editor.item} onClose={() => setEditor(null)} />}
    </div>}
  </div>;
}
function RouteNode({ route, priority, data }: { route?: AiRoute; priority?: number; data: AiSettings }) {
  return route ? <div className="ai-center-route" title={`${providerName(route.provider, data)} / ${route.model}`}><ProviderMark provider={route.provider} size="sm" /><div><strong>{priority ? `${priority}. ` : ""}{providerName(route.provider, data)}</strong><code>{route.model}</code></div></div> : <span className="ai-muted">Chưa cấu hình</span>;
}
