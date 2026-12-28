import { useState } from "react";
import { Key, Play, Plus, ShieldCheck, SlidersHorizontal, Stack, PlugsConnected } from "@phosphor-icons/react";
import { providerName, type AiProvider, type AiSettings, type AiProbe } from "../../lib/aiSettings";
import { ProviderMark, SettingsDialog } from "./AiSettingsDialogs";
import { aiDate } from "./AiConfigurationPanels";

export function AiProviderCard({ provider, data, busy, onToggle, onCredential, onDetails, onCatalog, onProbe, onAuthenticate, onEdit }: {
  provider: AiProvider; data: AiSettings; busy: boolean; onToggle: () => void; onCredential: () => void; onDetails: () => void;
  onCatalog: () => void; onProbe: () => void; onAuthenticate: () => Promise<AiProbe>; onEdit: () => void;
}) {
  const [error, setError] = useState("");
  const [testing, setTesting] = useState(false);
  const p = data.providers[provider], meta = data.providerDetails[provider];
  const descriptions: Partial<Record<AiProvider, string>> = { GEMINI: "Mô hình đa phương thức của Google", NVIDIA: "NVIDIA API Catalog", OPENAI: "Mô hình của OpenAI", ANTHROPIC: "Mô hình Claude của Anthropic", BEEKNOEE: "Chat Completions · DeepSeek và các model Bee-Tok", OPENROUTER: "Kết nối nhiều mô hình AI" };
  async function authenticate() {
    setError(""); setTesting(true);
    try { await onAuthenticate(); } catch (e) { setError(e instanceof Error ? e.message : "Không thể kiểm tra kết nối."); } finally { setTesting(false); }
  }
  return <section className="ai-provider-card ai-provider-compact" aria-label={providerName(provider, data)}>
    <div className="ai-provider-heading"><ProviderMark provider={provider} size="sm" /><div><h3>{providerName(provider, data)}</h3><small>{descriptions[provider] ?? "API tùy chỉnh tương thích OpenAI"}</small></div>
      <label className="ai-toggle ai-provider-switch"><input type="checkbox" aria-label={`Bật ${providerName(provider, data)}`} disabled={busy} checked={p.enabled} onChange={onToggle} /><span>{p.enabled ? "Bật" : "Tắt"}</span></label>
      <button className="ai-icon-button ai-provider-configure" aria-label={p.custom ? "Chỉnh sửa" : "Chi tiết"} title={p.custom ? "Chỉnh sửa nhà cung cấp" : "Chi tiết nhà cung cấp"} disabled={busy} onClick={p.custom ? onEdit : onDetails}><SlidersHorizontal size={17} /></button>
    </div>
    <dl className="ai-center-specs ai-card-specs">
      <dt>API key</dt><dd>{p.keyConfigured ? <><code className="ai-masked">••••••••••</code><span className="ai-badge ai-badge-ok">Đã cấu hình</span></> : <span className="ai-badge">Chưa thiết lập</span>}</dd>
      <dt>Cập nhật</dt><dd title={meta?.updatedByName ?? undefined}>{aiDate(meta?.updatedAt)}{meta?.updatedAt && <small> · {meta.updatedByName}</small>}</dd>
      <dt>Xác thực</dt><dd><CheckStatus value={meta?.authentication} /></dd>
      <dt>Chạy thử</dt><dd><CheckStatus value={meta?.inference} /></dd>
      <dt>Endpoint</dt><dd className="ai-card-endpoint"><code title={p.baseUrl}>{p.baseUrl}</code></dd>
    </dl>
    <div className="ai-model-chips ai-card-models"><span>{p.models.length} model</span>{p.models.slice(0, 2).map(model => <code className="ai-model-chip" key={model} title={model}>{model}</code>)}{p.models.length > 2 && <button className="ai-model-more" aria-label={`Xem toàn bộ model của ${providerName(provider, data)}`} onClick={onCatalog}>+{p.models.length - 2}</button>}</div>
    {error && <p role="alert" className="ai-error">{error}</p>}
    <div className="ai-card-actions">
      <button disabled={busy} onClick={onCredential}><Key size={16} />{p.keyConfigured ? "Thay API key" : "Thiết lập key"}</button>
      <button className="ai-outline" disabled={busy || !p.keyConfigured} onClick={() => void authenticate()}><ShieldCheck size={16} />{testing ? "Đang kiểm tra…" : "Kiểm tra xác thực"}</button>
      <button disabled={busy || !p.keyConfigured || !p.enabled} onClick={onProbe}><Play size={16} />Chạy thử model</button>
      <button disabled={busy} onClick={onCatalog}><Stack size={16} />Quản lý model</button>
    </div>
  </section>;
}

export function AiProviderDetails({ provider, data, active, busy, checking, onClose, onCredential, onCatalog, onProbe, onAuthenticate }: {
  provider: AiProvider; data: AiSettings; active: AiSettings; busy: boolean; checking: boolean; onClose: () => void;
  onCredential: () => void; onCatalog: () => void; onProbe: () => void; onAuthenticate: () => Promise<AiProbe>;
}) {
  const [error, setError] = useState("");
  const p = data.providers[provider], meta = data.providerDetails[provider], auth = meta?.authentication, inference = meta?.inference;
  return <SettingsDialog title={providerName(provider, data)} icon={<ProviderMark provider={provider} size="sm" />} onClose={onClose} busy={busy || checking}>
    {error && <div className="ai-notice ai-error" role="alert">{error}</div>}
    <dl className="ai-center-specs"><dt>Sử dụng</dt><dd>{p.enabled ? "Đang bật" : "Đang tắt"}</dd><dt>API key</dt><dd>{p.keyConfigured ? <><code className="ai-masked">••••••••••••</code> <span className="ai-badge ai-badge-ok">Đã cấu hình</span></> : "Chưa cấu hình"}</dd><dt>Cập nhật cuối</dt><dd>{aiDate(meta?.updatedAt)}{meta?.updatedAt && <small> · {meta.updatedByName}</small>}</dd><dt>Xác thực</dt><dd><CheckStatus value={auth} /></dd><dt>Chạy thử model</dt><dd><CheckStatus value={inference} /></dd><dt>Endpoint</dt><dd><code title={p.baseUrl}>{p.baseUrl}</code></dd></dl>
    <div className="ai-model-chips"><span className="ai-muted">{p.models.length} model khai báo</span>{p.models.map(model => <code className="ai-model-chip" key={model} title={model}>{model}</code>)}</div>
    <div className="ai-provider-detail-actions"><button disabled={busy || checking} onClick={onCredential}>{p.keyConfigured ? "Thay API key" : "Thiết lập API key"}</button><button className="ai-outline" disabled={busy || checking || !active.providers[provider].keyConfigured} onClick={() => { setError(""); void onAuthenticate().catch(e => setError(e instanceof Error ? e.message : "Không thể kiểm tra kết nối.")); }}>{checking ? "Đang kiểm tra…" : "Kiểm tra xác thực"}</button><button disabled={busy || checking || !active.providers[provider].keyConfigured || !active.providers[provider].enabled} onClick={onProbe}><Play size={15} />Chạy thử model</button><button disabled={busy || checking} onClick={onCatalog}>Quản lý model</button></div>
  </SettingsDialog>;
}

export function AiProviderPicker({ providers, onClose, onSelect, onCustom }: { providers: AiProvider[]; onClose: () => void; onSelect: (provider: AiProvider) => void; onCustom: () => void }) {
  return <SettingsDialog title="Thêm nhà cung cấp" onClose={onClose}><p className="ai-muted">Chọn dịch vụ có sẵn hoặc nhập tên, base URL, API key và model của dịch vụ khác.</p>
    <button className="ai-custom-provider-entry" onClick={onCustom}><PlugsConnected size={24} /><span><strong>Nhà cung cấp tùy chỉnh</strong><small>Kết nối API tương thích OpenAI</small></span><Plus size={20} /></button><div className="ai-provider-picker">{providers.map(provider => <button key={provider} onClick={() => onSelect(provider)}><ProviderMark provider={provider} size="sm" /><span>{providerName(provider)}</span><Plus size={18} /></button>)}</div>
  </SettingsDialog>;
}

function CheckStatus({ value }: { value?: AiProbe | null }) {
  const publicCatalog = value?.scope === "PUBLIC_CATALOG";
  return value ? <div title={value.message}><span className={`ai-badge ${publicCatalog ? "" : value.success ? "ai-badge-ok" : "ai-badge-error"}`}>{publicCatalog ? "Chưa xác minh key" : value.success ? "Thành công" : "Thất bại"}</span><small> {value.latencyMs} ms · {aiDate(value.checkedAt)}</small>{publicCatalog && <small className="ai-warning">Danh mục công khai; cần chạy thử để kiểm tra quyền gọi model.</small>}{value.model && <code className="ai-last-model">{value.model}</code>}{!value.success && <small className="ai-check-message ai-error">{value.message}</small>}</div> : <span className="ai-muted">Chưa kiểm tra</span>;
}
