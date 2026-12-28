import { useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeSlash, Play, Plus, Trash } from "@phosphor-icons/react";
import { providerIds, providerName, aiProviderLabels, aiTaskLabels, aiTasks, aiUpdate, taskIssues, trialAiSettings, type AiSettings, type AiProvider, type AiTask, type AiRoute, type AiProbe, type AiTrial, type AiHistory } from "../../lib/aiSettings";
import { ProviderMark, SettingsDialog } from "./AiSettingsDialogs";

export const aiMessage = (e: unknown) => e instanceof Error ? e.message : "Không thể kết nối máy chủ. Vui lòng thử lại.";
export const aiDate = (v?: string | null) => v ? new Date(v).toLocaleString("vi-VN") : "Chưa có dữ liệu";
const validModel = (value: string) => /^[A-Za-z0-9][A-Za-z0-9._/:-]{0,159}$/.test(value);
export function CredentialDialog({ provider, data, busy, onClose, onSave }: { provider: AiProvider; data: AiSettings; busy: boolean; onClose: () => void; onSave: (p: AiProvider, action: "REPLACE" | "CLEAR", key?: string) => Promise<void> }) {
  const [key, setKey] = useState("");
  const [visible, setVisible] = useState(false);
  const [clear, setClear] = useState(false);
  const [error, setError] = useState("");
  const p = data.providers[provider];
  const affected = aiTasks.filter(t => data.taskEnabled[t] && data.tasks[t].some(r => r.provider === provider));
  async function submit() {
    if (!clear && (key.trim().length < 10 || /\s/.test(key.trim()))) { setError("API key phải có ít nhất 10 ký tự và không chứa khoảng trắng."); return; }
    if (clear && !window.confirm(`Xóa key có hiệu lực ngay. Các chức năng có thể bị ảnh hưởng: ${affected.map(t => aiTaskLabels[t]).join(", ") || "chưa có"}. Tiếp tục?`)) return;
    setError("");
    try { await onSave(provider, clear ? "CLEAR" : "REPLACE", clear ? undefined : key.trim()); setKey(""); }
    catch (e) { setError(aiMessage(e)); }
  }
  const instructions: Partial<Record<AiProvider, string>> = { GEMINI: "https://aistudio.google.com/apikey", NVIDIA: "https://build.nvidia.com/", OPENAI: "https://platform.openai.com/api-keys", ANTHROPIC: "https://platform.claude.com/settings/keys", BEEKNOEE: "https://platform.beeknoee.com/", OPENROUTER: "https://openrouter.ai/settings/keys" };
  return <SettingsDialog title={p.keyConfigured ? "Thay API key" : "Thiết lập API key"} icon={<ProviderMark provider={provider} size="sm" />} onClose={onClose} busy={busy} dirty={!!key || clear}>
    <form onSubmit={e => { e.preventDefault(); void submit(); }}>
      <p><strong>{providerName(provider, data)}</strong></p><p className="ai-muted">API key được mã hóa tại máy chủ. Thao tác này có hiệu lực ngay và độc lập với nút Lưu thay đổi của trang.</p>
      {error && <div role="alert" className="ai-notice ai-error">{error}</div>}
      <label className="ai-field">API key mới<div className="ai-secret-input"><input autoFocus type={visible ? "text" : "password"} autoComplete="new-password" spellCheck={false} maxLength={4096} value={key} disabled={busy || clear || !data.encryptionReady} onChange={e => setKey(e.target.value)} placeholder="Nhập key mới, key cũ không được hiển thị lại" /><button type="button" aria-label={visible ? "Ẩn API key mới" : "Hiện API key mới"} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeSlash /> : <Eye />}</button></div></label>
      {instructions[provider] && <a className="ai-help-link" href={instructions[provider]} target="_blank" rel="noreferrer">Hướng dẫn lấy API key tại nhà cung cấp ↗</a>}
      <small>Không chia sẻ key qua ảnh chụp hoặc tin nhắn. Key không được lưu trong trình duyệt hay lịch sử thay đổi.</small>
      {!data.encryptionReady && <p className="ai-error">Máy chủ chưa có khóa mã hóa hợp lệ để lưu key mới.</p>}
      {p.keyConfigured && <label className="ai-toggle"><input type="checkbox" disabled={busy} checked={clear} onChange={e => { setClear(e.target.checked); setKey(""); }} />Xóa key đang sử dụng</label>}
      <div className="ai-dialog-footer"><button type="button" disabled={busy} onClick={() => { if ((!key && !clear) || window.confirm("Bỏ key chưa lưu?")) { setKey(""); onClose(); } }}>Hủy</button><button className="ai-primary" disabled={busy || (!clear && (!key.trim() || !data.encryptionReady))}>{busy ? "Đang lưu…" : clear ? "Xóa API key" : "Lưu API key"}</button></div>
    </form>
  </SettingsDialog>;
}

export function CatalogDialog({ provider, data, onClose, onApply }: { provider: AiProvider; data: AiSettings; onClose: () => void; onApply: (next: AiSettings) => void }) {
  const [models, setModels] = useState(data.providers[provider].models.join("\n"));
  const [error, setError] = useState("");
  const discovered = data.providerDetails[provider]?.authentication;
  const dirty = models !== data.providers[provider].models.join("\n");
  function apply() {
    const list = models.split(/[\n,]/).map(v => v.trim()).filter(Boolean);
    if (list.length > 100 || list.some(m => !validModel(m)) || new Set(list).size !== list.length) { setError("Nhập tối đa 100 mã model hợp lệ, không trùng lặp."); return; }
    if (Object.values(data.tasks).flat().some(r => r.provider === provider && !list.includes(r.model))) { setError("Đổi các tuyến đang dùng model trước khi xóa model khỏi danh sách."); return; }
    onApply({ ...data, providers: { ...data.providers, [provider]: { ...data.providers[provider], models: list, registered: true } } });
  }
  return <SettingsDialog title={`Danh sách model ${providerName(provider, data)}`} onClose={onClose} dirty={dirty}>
    <form onSubmit={e => { e.preventDefault(); apply(); }}><p className="ai-muted">Danh sách gợi ý cho bộ chọn model. Thay đổi chỉ được kích hoạt sau khi lưu toàn trang.</p>
      {error && <p role="alert" className="ai-error">{error}</p>}
      {discovered?.success && <div className="ai-notice"><span>API đã trả {discovered.models.length} model lúc {aiDate(discovered.checkedAt)}.</span><button type="button" onClick={() => setModels([...new Set([...models.split(/\n/).filter(Boolean), ...discovered.models])].slice(0, 100).join("\n"))}>Thêm từ kết quả xác thực</button></div>}
      <label className="ai-field">Danh sách model<textarea rows={7} value={models} spellCheck={false} onChange={e => setModels(e.target.value)} /></label><small>Mỗi dòng một mã model. Danh sách khai báo thủ công chưa xác nhận quyền truy cập hoặc khả năng xử lý ảnh/audio.</small>
      <div className="ai-dialog-footer"><button type="button" onClick={() => { if (!dirty || window.confirm("Bỏ thay đổi danh sách model?")) onClose(); }}>Hủy</button><button className="ai-primary" disabled={!dirty}>Áp dụng vào bản nháp</button></div>
    </form>
  </SettingsDialog>;
}

export function TaskDrawer({ data, task, onClose, onApply }: { data: AiSettings; task: AiTask; onClose: () => void; onApply: (next: AiSettings) => void }) {
  const [routes, setRoutes] = useState<AiRoute[]>(structuredClone(data.tasks[task]));
  const [enabled, setEnabled] = useState(data.taskEnabled[task]);
  const [result, setResult] = useState<AiTrial | null>(null);
  const [error, setError] = useState("");
  const [testing, setTesting] = useState(false);
  const dirty = JSON.stringify(routes) !== JSON.stringify(data.tasks[task]) || enabled !== data.taskEnabled[task];
  const requirement = data.requirements[task];
  const next: AiSettings = { ...data, tasks: { ...data.tasks, [task]: routes }, taskEnabled: { ...data.taskEnabled, [task]: enabled } };
  const issues = taskIssues(next, task);
  function update(i: number, route: AiRoute) { setRoutes(current => current.map((r, n) => n === i ? route : r)); setResult(null); }
  function move(i: number, step: number) { const rows = [...routes]; [rows[i], rows[i + step]] = [rows[i + step], rows[i]]; setRoutes(rows); setResult(null); }
  function configuration() {
    const value = structuredClone(next);
    for (const r of routes) if (r.model && !value.providers[r.provider].models.includes(r.model)) value.providers[r.provider].models.push(r.model);
    return value;
  }
  async function trial() {
    setTesting(true); setError(""); setResult(null);
    try { setResult(await trialAiSettings(task, aiUpdate(configuration()))); } catch (e) { setError(aiMessage(e)); } finally { setTesting(false); }
  }
  return <SettingsDialog title={aiTaskLabels[task]} onClose={onClose} busy={testing} dirty={dirty} drawer>
    <form className="ai-drawer-form" onSubmit={e => { e.preventDefault(); if (!testing && issues.length === 0) onApply(configuration()); }}>
      <div className="ai-drawer-body"><label className="ai-toggle"><input type="checkbox" checked={enabled} disabled={testing} onChange={e => { setEnabled(e.target.checked); setResult(null); }} />Bật chức năng AI</label>
        <section className="ai-requirements"><h3>Yêu cầu của chức năng</h3><div className="ai-capabilities">{requirement.required.map(c => <span key={c}>{c}</span>)}{requirement.structuredOutput && <span>JSON output</span>}{requirement.optional.map(c => <span key={c}>{c} khi có đầu vào</span>)}</div><p>{requirement.note}</p></section>
        {routes.map((route, i) => {
          const p = data.providers[route.provider], cap = data.capabilities[route.provider];
          const incompatible = enabled && requirement.required.includes("AUDIO") && !cap.audio;
          const options = [...new Set([...p.models, ...(data.providerDetails[route.provider]?.authentication?.models ?? [])])];
          return <section key={i} className="ai-route-edit"><div className="ai-route-edit-heading"><div className="ai-route-label"><span className="ai-step-num">{i + 1}</span><h3>{i === 0 ? "Model chính" : `Dự phòng ${i}`}</h3></div><div className="ai-route-actions"><button type="button" aria-label={`Đưa model ${i + 1} lên`} disabled={testing || i === 0} onClick={() => move(i, -1)}><ArrowUp /></button><button type="button" aria-label={`Đưa model ${i + 1} xuống`} disabled={testing || i === routes.length - 1} onClick={() => move(i, 1)}><ArrowDown /></button><button type="button" aria-label={`Xóa model ${i + 1}`} disabled={testing || routes.length === 1} onClick={() => { setRoutes(routes.filter((_, n) => n !== i)); setResult(null); }}><Trash /></button></div></div>
            <div className="ai-route-fields"><label className="ai-field">Nhà cung cấp {i + 1}<select aria-label={`Nhà cung cấp ${i + 1}`} disabled={testing} value={route.provider} onChange={e => { const provider = e.target.value as AiProvider; update(i, { provider, model: data.providers[provider].models[0] ?? "" }); }}>{providerIds(data).map(provider => <option key={provider} value={provider}>{providerName(provider, data)}{!data.providers[provider].keyConfigured ? " (chưa có key)" : !data.providers[provider].enabled ? " (đang tắt)" : ""}</option>)}</select></label><label className="ai-field">Model {i + 1}<input value={route.model} list={`ai-route-options-${i}`} maxLength={160} disabled={testing} placeholder="Tìm hoặc nhập mã model" onChange={e => update(i, { ...route, model: e.target.value })} /><datalist id={`ai-route-options-${i}`}>{options.map(m => <option key={m} value={m} />)}</datalist></label></div>
            <div className="ai-capabilities"><ProviderMark provider={route.provider} size="sm" /><span>Text</span>{cap.image && <span>Adapter nhận ảnh</span>}{cap.audio && <span>Adapter nhận audio</span>}</div>
            <small>API chỉ trả danh mục model. Chạy thử để xác nhận quyền gọi model; khả năng ảnh/audio của từng model chưa được xác minh.</small>
            {incompatible && <p role="alert" className="ai-error">Nhà cung cấp này không hỗ trợ audio bắt buộc.</p>}{(!p.enabled || !p.keyConfigured) && <small className="ai-warning">Tuyến sẽ bị bỏ qua vì nhà cung cấp đang tắt hoặc chưa có key.</small>}
          </section>;
        })}
        <button type="button" className="ai-outline" disabled={testing || routes.length >= 8} onClick={() => { setRoutes([...routes, { provider: "GEMINI", model: "" }]); setResult(null); }}><Plus />Thêm model dự phòng</button>
        {routes.length === 1 && <p className="ai-muted">Chưa có model dự phòng. Yêu cầu sẽ thất bại nếu model chính không phản hồi.</p>}
        <details className="ai-advanced"><summary>Cấu hình nâng cao</summary><p>Timeout mỗi lần gọi: {data.policy.requestTimeoutSeconds ? `${data.policy.requestTimeoutSeconds} giây` : "mặc định theo chức năng"}. Tối đa {data.policy.maxRetries} lần thử lại mỗi model; tổng chuỗi tối đa {data.policy.totalBudgetSeconds} giây.</p><p>Chỉnh các giá trị dùng chung tại tab Vận hành & lịch sử. Tham số temperature và giới hạn token do từng nghiệp vụ quản lý.</p><p>Chuyển tuyến theo các nhóm lỗi đã bật: {[data.policy.fallbackTransient && "tạm thời/quá tải", data.policy.fallbackUnavailable && "model không khả dụng", data.policy.fallbackAuth && "xác thực", data.policy.fallbackInvalidResponse && "phản hồi sai định dạng"].filter(Boolean).join(", ") || "không chuyển tuyến khi lỗi"}. Yêu cầu đầu vào không hợp lệ luôn dừng.</p></details>
        <section className="ai-trial-section"><h3>Kiểm thử bản nháp</h3><p>Chạy thử văn bản tổng hợp và JSON, không dùng dữ liệu học viên. Tối đa 30 giây cho chuỗi; chưa xác minh ảnh, audio hoặc rubric chấm bài. Có thể phát sinh phí.</p><button type="button" className="ai-outline" disabled={testing || issues.length > 0 || !enabled} onClick={() => void trial()}><Play />{testing ? "Đang chạy thử…" : "Chạy thử cấu hình"}</button>
          {error && <p role="alert" className="ai-error">{error}</p>}{result && <div role="status" className={`ai-notice ${result.success ? "ai-probe-ok" : "ai-error"}`}><span>{result.message}</span>{result.model && <code>{result.provider} / {result.model}</code>}<span>{result.latencyMs} ms{result.fallbackUsed ? " · Đã dùng model dự phòng" : ""}</span></div>}
        </section>{issues.length > 0 && <ul className="ai-error ai-validation-list">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
      </div>
      <div className="ai-dialog-footer"><button type="button" disabled={testing} onClick={() => { if (!dirty || window.confirm("Bỏ thay đổi chưa áp dụng?")) onClose(); }}>Hủy bỏ</button><button className="ai-primary" disabled={testing || !dirty || issues.length > 0}>Áp dụng cấu hình</button></div>
    </form>
  </SettingsDialog>;
}

export function ProbeDialog({ provider, data, busy, onClose, onProbe }: { provider: AiProvider; data: AiSettings; busy: boolean; onClose: () => void; onProbe: (p: AiProvider, model: string) => Promise<AiProbe> }) {
  const [model, setModel] = useState(data.providers[provider].models[0] ?? "");
  const [result, setResult] = useState<AiProbe | null>(null);
  const [error, setError] = useState("");
  return <SettingsDialog title={`Chạy thử ${providerName(provider, data)}`} onClose={onClose} busy={busy}><form onSubmit={e => { e.preventDefault(); setError(""); setResult(null); void onProbe(provider, model.trim()).then(setResult).catch(e => setError(aiMessage(e))); }}>
    <p>Dùng API key đang hoạt động để gửi một yêu cầu văn bản ngắn. Không sử dụng bản nháp toàn trang. Nhà cung cấp có thể tính phí.</p><label className="ai-field">Model kiểm tra<input autoFocus value={model} list="ai-probe-options" maxLength={160} disabled={busy} onChange={e => { setModel(e.target.value); setResult(null); }} /><datalist id="ai-probe-options">{data.providers[provider].models.map(m => <option key={m} value={m} />)}</datalist></label>
    {error && <p role="alert" className="ai-error">{error}</p>}{result && <p role="status" className={result.success ? "ai-probe-ok" : "ai-error"}>{result.message} · {result.latencyMs} ms</p>}<div className="ai-dialog-footer"><button type="button" disabled={busy} onClick={onClose}>Đóng</button><button className="ai-primary" disabled={busy || !validModel(model.trim())}>{busy ? "Đang kiểm tra…" : "Chạy thử model"}</button></div>
  </form></SettingsDialog>;
}

export function AuditDialog({ item, onClose }: { item: AiHistory; onClose: () => void }) {
  const title = (type: string) => ({ PROVIDER: "Nhà cung cấp", TASK: "Chức năng", POLICY: "Chính sách" })[type] ?? type;
  return <SettingsDialog title={`Chi tiết phiên bản ${item.revision}`} onClose={onClose} drawer><div className="ai-drawer-body"><p>{item.actorName} · {aiDate(item.createdAt)}</p>
    {item.details.length === 0 ? <><p>Bản ghi cũ chưa có dữ liệu so sánh có cấu trúc.</p><ul>{item.changes.map((c, i) => <li key={i}>{c}</li>)}</ul></> : item.details.map((change, i) => <section className="ai-audit-change" key={i}><h3>{title(change.objectType)}: {aiTaskLabels[change.objectId as AiTask] ?? aiProviderLabels[change.objectId as AiProvider] ?? change.objectId}</h3>{change.action === "KEY_CHANGED" ? <p>Thông tin xác thực đã được cập nhật. Lịch sử không chứa giá trị key.</p> : <div className="ai-diff"><div><h4>Trước thay đổi</h4><pre>{JSON.stringify(change.before, null, 2) ?? "Chưa có"}</pre></div><div><h4>Sau thay đổi</h4><pre>{JSON.stringify(change.after, null, 2) ?? "Chưa có"}</pre></div></div>}</section>)}
  </div><div className="ai-dialog-footer"><button onClick={onClose}>Đóng chi tiết</button></div></SettingsDialog>;
}
