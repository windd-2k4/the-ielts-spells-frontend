import { useEffect, useState } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { aiProviderLabels, aiTaskLabels, getAiAuditActors, getAiSettingsHistory, type AiSettings, type AiHistory, type AiHistoryPage, type AiOperatingPolicy, type AiProvider, type AiTask } from "../../lib/aiSettings";
import { aiDate, aiMessage } from "./AiConfigurationPanels";

export function policyIssues(p: AiOperatingPolicy) {
  const valid = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;
  const issues = [];
  if (p.requestTimeoutSeconds !== null && !valid(p.requestTimeoutSeconds, 1, 600)) issues.push("Timeout phải từ 1 đến 600 giây.");
  if (!valid(p.totalBudgetSeconds, 1, 3600) || (p.requestTimeoutSeconds !== null && p.totalBudgetSeconds < p.requestTimeoutSeconds)) issues.push("Ngân sách chuỗi phải từ 1 đến 3600 giây và không nhỏ hơn timeout.");
  if (!valid(p.maxRetries, 0, 3)) issues.push("Số lần thử lại phải từ 0 đến 3.");
  if (!valid(p.initialBackoffMs, 0, 30000) || !valid(p.maxBackoffMs, p.initialBackoffMs, 60000)) issues.push("Backoff ban đầu từ 0 đến 30000 ms; backoff tối đa không nhỏ hơn ban đầu và không quá 60000 ms.");
  return issues;
}
const actions: Record<string, string> = { CREATE: "Tạo", UPDATE: "Cập nhật", ENABLE: "Bật", DISABLE: "Tắt", KEY_CHANGED: "Thay key" };
const types: Record<string, string> = { PROVIDER: "Nhà cung cấp", TASK: "Chức năng", POLICY: "Chính sách" };
export function AiOperationsPanel({ data, busy, onChange, onDetails }: { data: AiSettings; busy: boolean; onChange: (data: AiSettings) => void; onDetails: (item: AiHistory) => void }) {
  const [history, setHistory] = useState<AiHistoryPage | null>(null);
  const [actors, setActors] = useState<{ id: string; name: string }[]>([]);
  const [actorError, setActorError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ query: "", from: "", to: "", actor: "", type: "", action: "" });
  const [applied, setApplied] = useState<Record<string, string>>({});
  const p = data.policy;
  const set = (patch: Partial<AiOperatingPolicy>) => onChange({ ...data, policy: { ...p, ...patch } });
  async function load(page: number, query = applied) {
    setLoading(true); setError("");
    try { setHistory(await getAiSettingsHistory(page, query)); } catch (e) { setError(aiMessage(e)); } finally { setLoading(false); }
  }
  async function loadActors() {
    setActorError(""); try { setActors(await getAiAuditActors()); } catch (e) { setActorError(aiMessage(e)); }
  }
  useEffect(() => { void load(0, applied); void loadActors(); }, [data.revision]);
  const dateIso = (v: string, end = false) => { if (!v) return ""; const date = new Date(`${v}T00:00:00`); if (end) date.setDate(date.getDate() + 1); return date.toISOString(); };
  function applyFilters() {
    if (filters.from && filters.to && filters.from > filters.to) { setError("Ngày kết thúc phải từ ngày bắt đầu trở đi."); return; }
    const query = { ...filters, from: dateIso(filters.from), to: dateIso(filters.to, true) };
    setApplied(query); void load(0, query);
  }
  return <div className="ai-operations">
    <section className="ai-policy-section" aria-labelledby="ai-policy-title"><div className="ai-section-heading"><div><h2 id="ai-policy-title">Chính sách vận hành</h2><p>Áp dụng cho yêu cầu AI tiếp theo sau khi lưu toàn trang.</p></div></div>
      <fieldset disabled={busy}><div className="ai-policy-grid">
        <div><label className="ai-toggle"><input type="checkbox" checked={p.requestTimeoutSeconds === null} onChange={e => set({ requestTimeoutSeconds: e.target.checked ? null : 30 })} />Dùng timeout mặc định theo chức năng</label>{p.requestTimeoutSeconds !== null && <label className="ai-field">Timeout mỗi lần gọi (giây)<input aria-label="Timeout mỗi lần gọi (giây)" type="number" min={1} max={600} value={Number.isNaN(p.requestTimeoutSeconds) ? "" : p.requestTimeoutSeconds} onChange={e => set({ requestTimeoutSeconds: e.target.valueAsNumber })} /></label>}<small>Giới hạn một lần gọi model. Mặc định giữ các timeout riêng đang có trên máy chủ.</small></div>
        <label className="ai-field">Tổng ngân sách chuỗi (giây)<input aria-label="Tổng ngân sách chuỗi (giây)" type="number" min={1} max={3600} value={Number.isNaN(p.totalBudgetSeconds) ? "" : p.totalBudgetSeconds} onChange={e => set({ totalBudgetSeconds: e.target.valueAsNumber })} /><small>Bao gồm tất cả lần gọi, thử lại và thời gian chờ. Hết ngân sách thì dừng chuỗi.</small></label>
        <label className="ai-field">Số lần thử lại mỗi model<input aria-label="Số lần thử lại mỗi model" type="number" min={0} max={3} value={Number.isNaN(p.maxRetries) ? "" : p.maxRetries} onChange={e => set({ maxRetries: e.target.valueAsNumber })} /><small>Chỉ thử lại lỗi tạm thời. Giá trị 0 nghĩa là mỗi model được gọi một lần.</small></label>
      </div><details className="ai-advanced"><summary>Cấu hình nâng cao</summary><div className="ai-policy-grid"><label className="ai-field">Backoff ban đầu (ms)<input type="number" min={0} max={30000} value={Number.isNaN(p.initialBackoffMs) ? "" : p.initialBackoffMs} onChange={e => set({ initialBackoffMs: e.target.valueAsNumber })} /></label><label className="ai-field">Backoff tối đa (ms)<input type="number" min={0} max={60000} value={Number.isNaN(p.maxBackoffMs) ? "" : p.maxBackoffMs} onChange={e => set({ maxBackoffMs: e.target.valueAsNumber })} /></label></div><p>Thời gian chờ tăng theo cấp số nhân, có độ lệch nhỏ và luôn bị giới hạn bởi ngân sách chuỗi.</p></details>
        <h3>Chuyển sang model tiếp theo khi</h3><div className="ai-fallback-options">{([
          ["fallbackTransient", "Lỗi tạm thời, quá tải hoặc timeout sau khi thử lại"], ["fallbackUnavailable", "Model không tồn tại hoặc không khả dụng"], ["fallbackAuth", "API key hoặc quyền truy cập không hợp lệ"], ["fallbackInvalidResponse", "Phản hồi rỗng, bị cắt hoặc không đúng định dạng"],
        ] as const).map(([key, label]) => <label className="ai-toggle" key={key}><input type="checkbox" checked={p[key]} onChange={e => set({ [key]: e.target.checked })} />{label}</label>)}</div><small>Lỗi đầu vào không hợp lệ luôn dừng. Nhà cung cấp đang tắt, chưa có key hoặc không hỗ trợ đầu vào được bỏ qua.</small>
      </fieldset>{policyIssues(p).length > 0 && <ul className="ai-error">{policyIssues(p).map(issue => <li key={issue}>{issue}</li>)}</ul>}
    </section>
    <section className="ai-history-section" aria-labelledby="ai-history-title"><div className="ai-section-heading"><div><h2 id="ai-history-title">Lịch sử thay đổi</h2><p>Nhật ký chỉ đọc, không chứa giá trị API key.</p></div></div>
      <form className="ai-audit-filters" onSubmit={e => { e.preventDefault(); applyFilters(); }}><label className="ai-field"><span>Tìm kiếm</span><div className="ai-search"><MagnifyingGlass size={17} /><input type="search" maxLength={200} placeholder="Nội dung hoặc người thực hiện" value={filters.query} onChange={e => setFilters({ ...filters, query: e.target.value })} /></div></label><label className="ai-field">Từ ngày<input type="date" value={filters.from} onChange={e => setFilters({ ...filters, from: e.target.value })} /></label><label className="ai-field">Đến ngày<input type="date" value={filters.to} onChange={e => setFilters({ ...filters, to: e.target.value })} /></label>
        <label className="ai-field">Người thực hiện<select aria-label="Người thực hiện" value={filters.actor} onChange={e => setFilters({ ...filters, actor: e.target.value })}><option value="">Tất cả Admin</option>{actors.map(actor => <option key={actor.id} value={actor.id}>{actor.name}</option>)}</select></label><label className="ai-field">Loại cấu hình<select aria-label="Loại cấu hình" value={filters.type} onChange={e => setFilters({ ...filters, type: e.target.value })}><option value="">Tất cả loại</option>{Object.entries(types).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label className="ai-field">Hành động<select aria-label="Hành động" value={filters.action} onChange={e => setFilters({ ...filters, action: e.target.value })}><option value="">Tất cả hành động</option>{Object.entries(actions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <button className="ai-outline" disabled={loading}>Lọc lịch sử</button><button type="button" disabled={loading} onClick={() => { setFilters({ query: "", from: "", to: "", actor: "", type: "", action: "" }); setApplied({}); void load(0, {}); }}>Đặt lại</button>
      </form>
      {actorError && <p role="alert" className="ai-error">Không tải được danh sách Admin. <button onClick={() => void loadActors()}>Thử lại</button></p>}
      {error && <div role="alert" className="ai-notice ai-error">{error}<button onClick={() => void load(history?.page ?? 0)}>Thử lại</button></div>}
      {loading ? <div className="ai-skeleton" role="status" aria-label="Đang tải lịch sử"><span /><span /><span /></div> : history && <><div className="ai-table-scroll"><table className="ai-audit-table"><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Đối tượng</th><th>Hành động</th><th>Nội dung</th><th>Thao tác</th></tr></thead><tbody>{history.content.map(item => <tr key={item.id}><td>{aiDate(item.createdAt)}<small>Phiên bản {item.revision}</small></td><td>{item.actorName}</td><td>{[...new Set(item.details.map(d => aiTaskLabels[d.objectId as AiTask] ?? aiProviderLabels[d.objectId as AiProvider] ?? types[d.objectType]))].join(", ") || "Cấu hình AI"}</td><td>{[...new Set(item.details.map(d => actions[d.action] ?? d.action))].join(", ") || "Cập nhật"}</td><td><ul>{item.changes.map((c, i) => <li key={i}>{Object.entries(aiTaskLabels).sort(([a], [b]) => b.length - a.length).reduce((v, [key, label]) => v.replaceAll(key, label), c)}</li>)}</ul></td><td><button onClick={() => onDetails(item)}>Xem chi tiết</button></td></tr>)}</tbody></table></div>{history.content.length === 0 && <p className="ai-empty">Không có lịch sử phù hợp.</p>}<div className="ai-pagination"><button disabled={history.first} onClick={() => void load(history.page - 1)}>Trước</button><span>Trang {history.page + 1} / {Math.max(1, history.totalPages)} · {history.totalElements} bản ghi</span><button disabled={history.last} onClick={() => void load(history.page + 1)}>Sau</button></div></>}
    </section>
  </div>;
}
