import { useState } from "react";
import { Eye, EyeSlash, PlugsConnected } from "@phosphor-icons/react";
import { type AiCustomProvider, type AiProvider, type AiSettings, providerName } from "../../lib/aiSettings";
import { SettingsDialog } from "./AiSettingsDialogs";
import { aiMessage } from "./AiConfigurationPanels";

export function AiCustomProviderDialog({ provider, data, busy, onClose, onSave }: {
  provider?: AiProvider; data: AiSettings; busy: boolean; onClose: () => void;
  onSave: (input: AiCustomProvider, provider?: AiProvider) => Promise<void>;
}) {
  const initial = provider ? data.providers[provider] : null;
  const [name, setName] = useState(provider ? providerName(provider, data) : "");
  const [url, setUrl] = useState(initial?.baseUrl ?? "");
  const [key, setKey] = useState("");
  const [visible, setVisible] = useState(false);
  const [models, setModels] = useState(initial?.models.join("\n") ?? "");
  const [error, setError] = useState("");
  const dirty = !!key || name !== (provider ? providerName(provider, data) : "") || url !== (initial?.baseUrl ?? "") || models !== (initial?.models.join("\n") ?? "");
  async function submit() {
    const list = models.split(/[\n,]/).map(v => v.trim()).filter(Boolean);
    if (!name.trim() || name.trim().length > 80 || /[\u0000-\u001f\u007f]/.test(name)) { setError("Nhập tên hợp lệ, tối đa 80 ký tự."); return; }
    try { const parsed = new URL(url.trim()); if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error(); }
    catch { setError("Nhập base URL hợp lệ, không chứa tài khoản, query hoặc fragment."); return; }
    if ((!provider || key) && (key.trim().length < 10 || /\s/.test(key.trim()))) { setError("API key phải có ít nhất 10 ký tự và không chứa khoảng trắng."); return; }
    if (!list.length || list.length > 100 || list.some(m => !/^[A-Za-z0-9][A-Za-z0-9._/:-]{0,159}$/.test(m)) || new Set(list).size !== list.length) { setError("Nhập từ 1 đến 100 mã model hợp lệ, không trùng lặp."); return; }
    setError("");
    try { await onSave({ revision: data.revision, name: name.trim(), baseUrl: url.trim(), models: list, keyAction: key ? "REPLACE" : "KEEP", ...(key ? { apiKey: key.trim() } : {}) }, provider); setKey(""); }
    catch (e) { setError(aiMessage(e)); }
  }
  return <SettingsDialog title={provider ? "Chỉnh sửa nhà cung cấp" : "Nhà cung cấp tùy chỉnh"} icon={<PlugsConnected size={22} />} onClose={onClose} busy={busy} dirty={dirty}>
    <form onSubmit={e => { e.preventDefault(); void submit(); }}>
      <p className="ai-muted">Dùng API tương thích OpenAI: /models và /chat/completions. Adapter nhận văn bản; chưa hỗ trợ ảnh hoặc audio.</p>
      <p className="ai-notice">Lưu có hiệu lực ngay. Các thay đổi khác của trang vẫn nằm trong bản nháp.</p>
      {error && <p className="ai-error" role="alert">{error}</p>}
      <label className="ai-field">Tên nhà cung cấp<input required autoFocus maxLength={80} disabled={busy} value={name} onChange={e => setName(e.target.value)} placeholder="Ví dụ: Together AI" /></label>
      <label className="ai-field">Base URL<input required type="url" maxLength={500} disabled={busy} value={url} onChange={e => setUrl(e.target.value)} placeholder="https://api.example.com/v1" /></label>
      <small>URL gốc trước /models và /chat/completions. Máy chủ mặc định chỉ chấp nhận HTTPS công khai.</small>
      <label className="ai-field">{provider ? "API key mới (để trống để giữ key)" : "API key"}<div className="ai-secret-input"><input type={visible ? "text" : "password"} autoComplete="new-password" spellCheck={false} maxLength={4096} required={!provider} disabled={busy || !data.encryptionReady} value={key} onChange={e => setKey(e.target.value)} /><button type="button" aria-label={visible ? "Ẩn API key" : "Hiện API key"} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeSlash /> : <Eye />}</button></div></label>
      <small>Key được mã hóa ở máy chủ, không hiển thị lại hoặc ghi vào lịch sử.</small>
      <label className="ai-field">Danh sách model<textarea required rows={4} disabled={busy} value={models} spellCheck={false} onChange={e => setModels(e.target.value)} placeholder="Mỗi dòng một mã model" /></label>
      {!data.encryptionReady && <p className="ai-error">Máy chủ chưa có khóa mã hóa hợp lệ để lưu key mới.</p>}
      <div className="ai-dialog-footer"><button type="button" disabled={busy} onClick={() => { if (!dirty || window.confirm("Bỏ các thay đổi chưa lưu?")) onClose(); }}>Hủy</button><button className="ai-primary" disabled={busy || !dirty || (!provider && !data.encryptionReady)}>{busy ? "Đang lưu…" : "Lưu nhà cung cấp"}</button></div>
    </form>
  </SettingsDialog>;
}
