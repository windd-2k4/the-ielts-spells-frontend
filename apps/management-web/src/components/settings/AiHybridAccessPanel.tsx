import { useCallback, useEffect, useRef, useState } from "react";
import { aiAccessFeatureLabels, aiAccessPolicyLabels, type AiAccessAdministration, type AiAccessConfiguration, type AiFeaturePolicy, type AiProviderApproval, type AiUsageGroup } from "@ielts/contracts";
import { apiFetch } from "../../lib/api";
import styles from "./AiHybridAccessPanel.module.css";
import type { AiMigrationRollout, AiModelDataCapability, AiLearningDataClass, PersonalAiProvider, AiSystemPool } from "@ielts/contracts";

const path = "/admin/settings/ai/access";
type Statistics = { provider: string; state: string; connections: number };
type Audit = { id: number; actor_id: string; action: string; object_id: string; created_at: string };
type InferenceStatistic = { feature: keyof typeof aiAccessFeatureLabels; source: string; provider: string; model: string; outcome: string; inferences: number; business_requests: number; unknown_usage: number; retries: number; unknown_retry_metadata: number };
type PoolUsage = { feature: keyof typeof aiAccessFeatureLabels; requests: number; tokens: number; active: number };
type Snapshot = { access: AiAccessAdministration; usage: AiUsageGroup[]; statistics: Statistics[]; audit: Audit[]; rollouts: AiMigrationRollout[]; capabilities: AiModelDataCapability[]; inferences: InferenceStatistic[]; pool: AiSystemPool; poolUsage: PoolUsage[] };

export function AiHybridAccessPanel() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const load = useCallback(async () => {
    const [access, usage, statistics, audit, rollouts, capabilities, inferences, pool, poolUsage] = await Promise.all([
      apiFetch<AiAccessAdministration>(path), apiFetch<AiUsageGroup[]>(`${path}/usage?days=7`),
      apiFetch<Statistics[]>(`${path}/personal-connection-statistics`), apiFetch<Audit[]>(`${path}/audit`),
      apiFetch<AiMigrationRollout[]>(`${path}/migration`), apiFetch<AiModelDataCapability[]>(`${path}/data-capabilities`),
      apiFetch<InferenceStatistic[]>(`${path}/inference-statistics`),
      apiFetch<AiSystemPool>(`${path}/system-pool`), apiFetch<PoolUsage[]>(`${path}/system-pool/usage`),
    ]);
    setData({ access, usage, statistics, audit, rollouts, capabilities, inferences, pool, poolUsage });
  }, []);
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Không thể tải chính sách AI.")); }, [load]);
  async function save(suffix: string, value: unknown) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(""); setNotice("");
    try { await apiFetch(`${path}${suffix}`, { method: "PUT", body: JSON.stringify(value) }); await load(); setNotice("Đã lưu chính sách truy cập AI."); }
    catch (e) { setError(e instanceof Error ? e.message : "Không thể lưu chính sách AI."); }
    finally { pending.current = false; setBusy(false); }
  }
  return <div className="ai-hybrid">
    <div className="ai-section-heading"><div><h2>Truy cập AI cá nhân</h2><p>Cấu hình quyền, hạn mức nội bộ và điều kiện nhà cung cấp.</p></div><button disabled={busy} onClick={() => void load().then(() => setError("")).catch(e => setError(e instanceof Error ? e.message : "Không thể tải lại."))}>Tải lại chính sách</button></div>
    {error && <div role="alert" className="ai-notice ai-error">{error}</div>}{notice && <div role="status" className="ai-notice">{notice}</div>}
    {!data ? <p role="status">{error ? "Chưa tải được dữ liệu." : "Đang tải chính sách…"}</p> : <>
      <ConfigurationForm key={data.access.configuration.revision} value={data.access.configuration} busy={busy} save={value => save("", value)} />
      <h3>Hạn mức dùng chung của System</h3><p>Phần dành riêng bảo vệ lượt chấm bài được giao và đầu vào chính thức. Giới hạn này áp dụng cho các lượt đi qua Hybrid Access; không bảo đảm dung lượng hoặc quota tại nhà cung cấp.</p>
      <SystemPoolForm key={data.pool.revision} value={data.pool} busy={busy} save={value => save("/system-pool", value)} />
      <div className="ai-table-scroll"><table className={`ai-model-table ${styles.table}`}><thead><tr><th>Chức năng</th><th>Lượt hôm nay (UTC)</th><th>Token</th><th>Đang xử lý</th></tr></thead><tbody>{data.poolUsage.map(u => <tr key={u.feature}><td>{aiAccessFeatureLabels[u.feature]}</td><td>{u.requests}</td><td>{u.tokens}</td><td>{u.active}</td></tr>)}</tbody></table></div>{!data.poolUsage.length && <p className="ai-empty">Chưa ghi nhận sử dụng System hôm nay.</p>}
      <h3>Triển khai từng chức năng</h3><p>Bật tích hợp chỉ sau khi đã kiểm thử và duyệt model, loại dữ liệu. Khi tạm dừng, lựa chọn cá nhân được giữ lại và không tự chuyển sang khóa hệ thống. Luồng hệ thống cũ chưa chuyển đổi chưa được thống kê đầy đủ ở đây.</p>
      <div className="ai-hybrid-policies" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 12, marginBlock: 16 }}>{data.rollouts.map(r => <label className="ai-hybrid-check" key={r.feature} style={{ display: "flex", alignItems: "flex-start", gap: 8 }}><input type="checkbox" checked={r.enabled} disabled={busy || !r.implemented} onChange={e => void save(`/migration/${r.feature}`, { enabled: e.target.checked, revision: r.revision })} />{aiAccessFeatureLabels[r.feature]} · {r.implemented ? r.enabled ? "Đang áp dụng Hybrid Access" : "Đang tắt tích hợp" : "Chưa chuyển đổi"}</label>)}</div>
      <h3>Khả năng model theo loại dữ liệu</h3><p>Mặc định chưa duyệt. Đường dẫn bằng chứng phải mô tả model, định dạng và phạm vi đã kiểm chứng. Thay đổi rà soát sẽ thu hồi consent tương ứng. Không gửi âm thanh hoặc hình ảnh khi chưa xác minh adapter và model.</p>
      <DataCapabilityForm busy={busy} providers={data.access.providers} save={value => save("/data-capabilities", value)} />
      <div className="ai-table-scroll"><table className={`ai-model-table ${styles.table}`}><thead><tr><th>Model / tác vụ</th><th>Dữ liệu</th><th>Trạng thái</th><th>Bằng chứng</th></tr></thead><tbody>{data.capabilities.map(c => <tr key={`${c.provider}-${c.model}-${c.task}-${c.data_class}`}><td>{c.provider} / {c.model}<small>{c.task}</small></td><td>{c.data_class}</td><td>{c.enabled ? "Đã duyệt" : "Đã thu hồi"}</td><td><a href={c.evidence_url} target="_blank" rel="noreferrer">Tài liệu rà soát</a></td></tr>)}</tbody></table></div>{!data.capabilities.length && <p className="ai-empty">Chưa duyệt khả năng dữ liệu của model nào.</p>}
      <h3>Inference và lỗi · 7 ngày</h3><p>Một tác vụ có thể gọi AI nhiều lần. Số tác vụ trong từng dòng không cộng dồn khi một tác vụ đi qua nhiều dòng. Đây là dữ liệu đã ghi nhận, không đại diện các caller legacy chưa tích hợp.</p><div className="ai-table-scroll"><table className={`ai-model-table ${styles.table}`}><thead><tr><th>Chức năng / model</th><th>Nguồn</th><th>Kết quả</th><th>Inference</th><th>Tác vụ</th><th>Retry</th><th>Thiếu metadata retry</th><th>Thiếu token</th></tr></thead><tbody>{data.inferences.map(i => <tr key={`${i.feature}-${i.source}-${i.provider}-${i.model}-${i.outcome}`}><td>{aiAccessFeatureLabels[i.feature]}<small>{i.provider} / {i.model}</small></td><td>{i.source}</td><td>{i.outcome === "COMPLETED" ? "Hoàn tất" : i.outcome === "INVALID_RESPONSE" ? "Kết quả không hợp lệ" : i.outcome === "PROVIDER_RATE_LIMITED" ? "Hạn mức nhà cung cấp" : i.outcome === "INVALID_CREDENTIAL" ? "Khóa không hợp lệ" : "Chưa hoàn tất"}</td><td>{i.inferences}</td><td>{i.business_requests}</td><td>{i.retries}</td><td>{i.unknown_retry_metadata}</td><td>{i.unknown_usage}</td></tr>)}</tbody></table></div>{!data.inferences.length && <p className="ai-empty">Chưa ghi nhận inference trong khoảng này.</p>}
      <h3>Nhà cung cấp được phép dùng khóa cá nhân</h3><p>Chỉ bật sau khi đã kiểm tra hợp đồng production, vùng phục vụ, độ tuổi, chính sách dữ liệu và quyền sử dụng API. Danh sách model là allowlist đã kiểm chứng, không lấy tên model làm bằng chứng kết nối.</p>
      <div className="ai-hybrid-providers">{data.access.providers.map(p => <ProviderForm key={`${p.provider}-${p.revision}`} value={p} busy={busy} save={value => save(`/providers/${p.provider}`, value)} />)}</div>
      <h3>Chính sách theo chức năng</h3><p>Các nghiệp vụ chính thức luôn dùng khóa hệ thống. Tutor và giải thích lỗi sai đã tích hợp Hybrid Access; gửi dữ liệu học tập cần phê duyệt riêng. Các chức năng hiện hữu khác tiếp tục dùng khóa hệ thống.</p>
      <div className="ai-table-scroll"><table className={`ai-model-table ${styles.table}`}><thead><tr><th>Chức năng</th><th>Nguồn được phép</th><th>Giới hạn/ngày</th><th>Tích hợp</th></tr></thead><tbody>{data.access.policies.map(p => <tr key={p.feature}><td>{aiAccessFeatureLabels[p.feature]}{p.official && <small> · nghiệp vụ chính thức</small>}</td><td>{aiAccessPolicyLabels[p.policy]}</td><td>{p.dailyRequests}</td><td>{p.integrated ? "Đã tích hợp" : "Giữ luồng hiện tại / chuẩn bị"}</td></tr>)}</tbody></table></div>
      <div className="ai-hybrid-policies">{data.access.policies.map(p => <PolicyForm key={`${p.feature}-${p.revision}`} value={p} busy={busy} save={value => save(`/policies/${p.feature}`, value)} />)}</div>
      <h3>Sử dụng AI · 7 ngày gần nhất</h3><p>Phần dành cho nghiệp vụ chính thức là phân bổ nội bộ của Hybrid Access, không bảo đảm quota provider. Chỉ các yêu cầu đi qua Hybrid Access được thống kê tại đây. Token không được nhà cung cấp trả về hiển thị “Chưa biết”.</p>
      <div className="ai-table-scroll"><table className={`ai-model-table ${styles.table}`}><thead><tr><th>Chức năng / model</th><th>Nguồn</th><th>Lượt thử</th><th>Token vào / ra</th><th>Thiếu usage</th></tr></thead><tbody>{data.usage.map(u => <tr key={`${u.feature}-${u.provider}-${u.model}-${u.source}`}><td>{aiAccessFeatureLabels[u.feature]}<small>{u.provider} / {u.model}</small></td><td>{u.source === "PERSONAL" ? "Cá nhân" : "Hệ thống"}</td><td>{u.attempts}</td><td>{u.inputTokens ?? "Chưa biết"} / {u.outputTokens ?? "Chưa biết"}</td><td>{u.unknownUsageAttempts}</td></tr>)}</tbody></table></div>{!data.usage.length && <p className="ai-empty">Chưa có lượt sử dụng Hybrid AI Access trong khoảng này.</p>}
      <h3>Thống kê kết nối cá nhân</h3><p>Chỉ metadata tổng hợp, không có thao tác đọc API key cá nhân.</p><div className="ai-table-scroll"><table className={`ai-model-table ${styles.table}`}><thead><tr><th>Nhà cung cấp</th><th>Trạng thái</th><th>Số kết nối</th></tr></thead><tbody>{data.statistics.map(s => <tr key={`${s.provider}-${s.state}`}><td>{s.provider}</td><td>{s.state === "CONNECTED" ? "Đã kết nối" : s.state === "DISABLED" ? "Đang tắt" : "Chưa kết nối / cần kiểm tra"}</td><td>{s.connections}</td></tr>)}</tbody></table></div>{!data.statistics.length && <p className="ai-empty">Chưa có kết nối cá nhân.</p>}
      <h3>Nhật ký truy cập AI · 100 mục gần nhất</h3><div className="ai-table-scroll"><table className={`ai-model-table ${styles.table}`}><thead><tr><th>Thời gian</th><th>Thao tác</th><th>Đối tượng</th></tr></thead><tbody>{data.audit.map(a => <tr key={a.id}><td>{new Date(a.created_at).toLocaleString("vi-VN")}</td><td>{a.action}</td><td>{a.object_id}</td></tr>)}</tbody></table></div>{!data.audit.length && <p className="ai-empty">Chưa có sự kiện.</p>}
    </>}
  </div>;
}

function ConfigurationForm({ value, busy, save }: { value: AiAccessConfiguration; busy: boolean; save: (value: unknown) => Promise<void> }) {
  const [draft, setDraft] = useState(value);
  return <form onSubmit={e => { e.preventDefault(); void save(draft); }}><fieldset disabled={busy} className="ai-hybrid-form"><label className="ai-hybrid-check"><input type="checkbox" checked={draft.enabled} disabled={!value.encryptionReady} onChange={e => setDraft({ ...draft, enabled: e.target.checked })} />Cho phép kết nối cá nhân</label><label>Yêu cầu / tài khoản / ngày<input type="number" required min={1} max={10000} value={draft.dailyRequests} onChange={e => setDraft({ ...draft, dailyRequests: Number(e.target.value) })} /></label><label>Token dành / tài khoản / ngày<input type="number" required min={128} max={100000000} value={draft.dailyTokens} onChange={e => setDraft({ ...draft, dailyTokens: Number(e.target.value) })} /></label><label>Số yêu cầu đồng thời<input type="number" required min={1} max={10} value={draft.concurrentRequests} onChange={e => setDraft({ ...draft, concurrentRequests: Number(e.target.value) })} /></label><label>Lượt dành cho nghiệp vụ chính thức<input type="number" required min={0} max={draft.dailyRequests - 1} value={draft.officialReservedRequests} onChange={e => setDraft({ ...draft, officialReservedRequests: Number(e.target.value) })} /></label><label>Token dành cho nghiệp vụ chính thức<input type="number" required min={0} max={draft.dailyTokens - 1} value={draft.officialReservedTokens} onChange={e => setDraft({ ...draft, officialReservedTokens: Number(e.target.value) })} /></label><button className="ai-primary">{busy ? "Đang lưu…" : "Lưu quyền & hạn mức"}</button></fieldset>{!value.encryptionReady && <p className="ai-notice">Máy chủ chưa sẵn sàng mã hóa khóa cá nhân; chưa thể bật kết nối.</p>}</form>;
}
function DataCapabilityForm({ busy, providers, save }: { busy: boolean; providers: AiProviderApproval[]; save: (value: unknown) => Promise<void> }) {
  const [provider, setProvider] = useState<PersonalAiProvider>("OPENAI");
  const [model, setModel] = useState("");
  const [task, setTask] = useState("CHAT");
  const [dataClass, setDataClass] = useState<AiLearningDataClass>("CHAT");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [enabled, setEnabled] = useState(false);
  return <form onSubmit={e => { e.preventDefault(); void save({ provider, model, task, dataClass, evidenceUrl, enabled }); }}><fieldset disabled={busy} className="ai-hybrid-form">
    <label>Nhà cung cấp<select value={provider} onChange={e => { setProvider(e.target.value as PersonalAiProvider); setModel(""); }}>{providers.map(p => <option key={p.provider}>{p.provider}</option>)}</select></label>
    <label>Model đã rà soát<input required maxLength={160} value={model} onChange={e => setModel(e.target.value)} /></label>
    <label>Tác vụ<select value={task} onChange={e => setTask(e.target.value)}>{["CHAT", "DICTIONARY", "WRITING", "SPEAKING", "QUIZ", "SPEAKING_FOLLOW_UP", "IMPORT"].map(t => <option key={t}>{t}</option>)}</select></label>
    <label>Loại dữ liệu<select value={dataClass} onChange={e => setDataClass(e.target.value as AiLearningDataClass)}>{(["CHAT", "LEARNING_TEXT", "ESSAY", "TRANSCRIPT", "AUDIO", "IMAGE"] as const).map(t => <option key={t}>{t}</option>)}</select></label>
    <label>Tài liệu kiểm chứng<input required type="url" maxLength={500} value={evidenceUrl} onChange={e => setEvidenceUrl(e.target.value)} /></label>
    <label className="ai-hybrid-check"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />Đã kiểm chứng và cho phép loại dữ liệu này</label><button>Lưu rà soát khả năng model</button>
  </fieldset></form>;
}
function SystemPoolForm({ value, busy, save }: { value: AiSystemPool; busy: boolean; save: (value: unknown) => Promise<void> }) {
  const [draft, setDraft] = useState(value);
  return <form onSubmit={e => { e.preventDefault(); void save(draft); }}><fieldset disabled={busy} className="ai-hybrid-form">
    <label className="ai-hybrid-check"><input type="checkbox" checked={draft.enabled} onChange={e => setDraft({ ...draft, enabled: e.target.checked })} />Áp dụng giới hạn System dùng chung</label>
    <label>Inference / ngày<input type="number" required min={1} max={1000000} value={draft.dailyRequests} onChange={e => setDraft({ ...draft, dailyRequests: Number(e.target.value) })} /></label>
    <label>Token / ngày<input type="number" required min={128} max={1000000000} value={draft.dailyTokens} onChange={e => setDraft({ ...draft, dailyTokens: Number(e.target.value) })} /></label>
    <label>Inference đồng thời<input type="number" required min={1} max={100} value={draft.concurrentRequests} onChange={e => setDraft({ ...draft, concurrentRequests: Number(e.target.value) })} /></label>
    <label>Lượt dành cho đánh giá chính thức<input type="number" required min={0} max={draft.dailyRequests - 1} value={draft.assessmentReservedRequests} onChange={e => setDraft({ ...draft, assessmentReservedRequests: Number(e.target.value) })} /></label>
    <label>Token dành cho đánh giá chính thức<input type="number" required min={0} max={draft.dailyTokens - 1} value={draft.assessmentReservedTokens} onChange={e => setDraft({ ...draft, assessmentReservedTokens: Number(e.target.value) })} /></label>
    <button>Lưu giới hạn System</button>
  </fieldset></form>;
}
function ProviderForm({ value, busy, save }: { value: AiProviderApproval; busy: boolean; save: (value: unknown) => Promise<void> }) {
  const [draft, setDraft] = useState(value);
  const [models, setModels] = useState(value.models.join("\n"));
  return <details><summary>{value.provider} · {value.enabled ? "Đã cho phép" : "Đang tắt"}</summary><form onSubmit={e => { e.preventDefault(); void save({ ...draft, models: models.split(/\s+/).filter(Boolean) }); }}><fieldset disabled={busy} className="ai-hybrid-form"><label className="ai-hybrid-check"><input type="checkbox" checked={draft.enabled} onChange={e => setDraft({ ...draft, enabled: e.target.checked })} />Đã rà soát và cho phép production</label><label className="ai-hybrid-check"><input type="checkbox" checked={draft.learningContextEnabled} onChange={e => setDraft({ ...draft, learningContextEnabled: e.target.checked })} />Đã rà soát riêng việc gửi bài làm và dữ liệu học tập</label><label>Điều khoản đã rà soát<input type="url" required={draft.enabled} placeholder="https://…" value={draft.termsUrl} onChange={e => setDraft({ ...draft, termsUrl: e.target.value })} maxLength={500} /></label><label>Chính sách dữ liệu / phiên bản / phạm vi cho phép<textarea required={draft.enabled} maxLength={2000} value={draft.dataPolicy} onChange={e => setDraft({ ...draft, dataPolicy: e.target.value })} /></label><label>Model đã kiểm chứng (mỗi dòng một mã)<textarea value={models} onChange={e => setModels(e.target.value)} required={draft.enabled} /></label><button>Lưu điều kiện nhà cung cấp</button></fieldset></form></details>;
}
function PolicyForm({ value, busy, save }: { value: AiFeaturePolicy; busy: boolean; save: (value: unknown) => Promise<void> }) {
  const [draft, setDraft] = useState(value);
  const configurable = !value.official && value.integrated && value.feature !== "CONNECTION_TEST";
  return <details><summary>{aiAccessFeatureLabels[value.feature]}</summary><form onSubmit={e => { e.preventDefault(); void save(draft); }}><fieldset disabled={busy} className="ai-hybrid-form"><label className="ai-hybrid-check"><input type="checkbox" checked={draft.enabled} onChange={e => setDraft({ ...draft, enabled: e.target.checked })} />Bật trong Hybrid Access</label><label>Chính sách<select value={draft.policy} disabled={!configurable} onChange={e => setDraft({ ...draft, policy: e.target.value as AiFeaturePolicy["policy"] })}>{Object.entries(aiAccessPolicyLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>Yêu cầu / học viên / ngày<input type="number" required min={1} max={10000} value={draft.dailyRequests} onChange={e => setDraft({ ...draft, dailyRequests: Number(e.target.value) })} /></label><label>Ký tự đầu vào tối đa<input type="number" required min={1} max={100000} value={draft.maxInputChars} onChange={e => setDraft({ ...draft, maxInputChars: Number(e.target.value) })} /></label><label>Token đầu ra tối đa<input type="number" required min={1} max={32000} value={draft.maxOutputTokens} onChange={e => setDraft({ ...draft, maxOutputTokens: Number(e.target.value) })} /></label><button>Lưu chính sách chức năng</button></fieldset></form></details>;
}
