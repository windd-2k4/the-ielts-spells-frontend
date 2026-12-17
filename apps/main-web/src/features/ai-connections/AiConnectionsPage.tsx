"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowClockwise, Key, ShieldCheck, Plug } from "@phosphor-icons/react";
import { aiAccessFeatureLabels, aiAccessPolicyLabels, type AiAccessUsage, type AiStudentAccess, type PersonalAiProvider } from "@ielts/contracts";
import * as api from "./aiConnectionsApi";
import styles from "./AiConnectionsPage.module.css";
import type { AiMigrationRollout, AiLearningDataConsent, AiAccessFeature, AiLearningDataClass } from "@ielts/contracts";

const states = { UNTESTED: "Chưa kiểm tra", CONNECTED: "Đã kết nối", INVALID_CREDENTIAL: "Khóa không hợp lệ", DISABLED: "Đang tắt", ERROR: "Cần kiểm tra lại" };
const date = (value: string | null) => value ? new Date(value).toLocaleString("vi-VN") : "Chưa có";

export function AiConnectionsPage() {
  const [data, setData] = useState<AiStudentAccess | null>(null);
  const [usage, setUsage] = useState<AiAccessUsage | null>(null);
  const [rollouts, setRollouts] = useState<AiMigrationRollout[]>([]);
  const [dataConsents, setDataConsents] = useState<AiLearningDataConsent[]>([]);
  const [imageConsent, setImageConsent] = useState(false);
  const [quickAudioConsent, setQuickAudioConsent] = useState(false);
  const [learningConsent, setLearningConsent] = useState<Partial<Record<AiAccessFeature, boolean>>>({});
  const [provider, setProvider] = useState<PersonalAiProvider>("OPENAI");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const load = useCallback(async () => {
    const [connections, statistics, migration, consents] = await Promise.all([api.getAiConnections(), api.getAiAccessUsage(), api.getAiMigration(), api.getAiDataConsents()]);
    setData(connections); setUsage(statistics); setRollouts(migration); setDataConsents(consents);
  }, []);
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Không thể tải kết nối AI.")).finally(() => setLoading(false)); }, [load]);
  const approval = data?.providers.find(p => p.provider === provider);
  const connection = data?.connections.find(c => c.provider === provider);
  const available = !!data?.configuration.enabled && !!data.configuration.encryptionReady && !!approval?.enabled;
  const chosenModel = approval?.models.includes(model) ? model : approval?.models[0] ?? "";
  async function perform(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(""); setNotice("");
    try { await action(); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Không thể hoàn tất. Vui lòng thử lại."); }
    finally { pending.current = false; setBusy(false); }
  }
  return <div className={styles.page}>
    <Link href="/student/settings" className={styles.back}><ArrowLeft size={17} />Cài đặt tài khoản</Link>
    <header className={styles.heading}><div><h1>Kết nối AI</h1><p>Quản lý khóa cá nhân và lựa chọn nguồn AI cho hoạt động tự học.</p></div><button disabled={busy || loading} onClick={() => void perform(async () => { setApiKey(""); })}><ArrowClockwise size={17} />Tải lại</button></header>
    {error && <div role="alert" className={styles.error}>{error}</div>}
    {notice && <div role="status" className={styles.notice}>{notice}</div>}
    {loading ? <p role="status">Đang tải kết nối AI…</p> : data && <>
      {!data.configuration.enabled && <div className={styles.notice}>Kết nối AI cá nhân chưa được quản trị viên bật. Các chức năng AI hiện tại tiếp tục dùng khóa hệ thống.</div>}
      <div className={styles.layout}>
        <section className={styles.editor} aria-labelledby="connection-title">
          <h2 id="connection-title"><Key size={21} />Khóa API cá nhân</h2>
          <label>Nhà cung cấp<select value={provider} disabled={busy} onChange={e => { setProvider(e.target.value as PersonalAiProvider); setApiKey(""); setConsent(false); setImageConsent(false); setQuickAudioConsent(false); setLearningConsent({}); setModel(""); }}>{data.providers.map(p => <option key={p.provider} value={p.provider}>{p.provider}{p.enabled ? "" : " · chưa được duyệt"}</option>)}</select></label>
          <p className={styles.muted}>Chỉ sử dụng các nhà cung cấp đã được duyệt cho môi trường vận hành.</p>
          {connection ? <div className={styles.metadata}><strong>{connection.maskedKey} <small>{states[connection.state]}</small></strong><p>Kiểm tra gần nhất: {date(connection.checkedAt)}</p><p>Sử dụng gần nhất: {date(connection.lastUsedAt)}</p></div> : <p className={styles.empty}>Chưa có kết nối cá nhân với nhà cung cấp này.</p>}
          <form onSubmit={e => { e.preventDefault(); void perform(async () => { await api.savePersonalAiConnection(provider, apiKey, connection?.revision ?? 0); setApiKey(""); setNotice("Đã lưu khóa mã hóa. Kiểm tra kết nối trước khi sử dụng."); }); }}>
            <label>{connection ? "Thay thế API key" : "API key"}<input type="password" autoComplete="off" name="personal-ai-credential" maxLength={4096} minLength={8} required value={apiKey} disabled={!available || busy} onChange={e => setApiKey(e.target.value)} /></label>
            <p className={styles.muted}>Khóa được mã hóa trên máy chủ. Trang chỉ hiển thị phần cuối đã che; quản trị viên không có chức năng xem khóa đầy đủ.</p>
            <button className={styles.primary} disabled={!available || busy || apiKey.trim().length < 8}>{busy ? "Đang xử lý…" : connection ? "Thay khóa" : "Lưu kết nối"}</button>
          </form>
          <hr />
          <label>Model kiểm tra<select disabled={!available || busy || !approval?.models.length} value={chosenModel} onChange={e => setModel(e.target.value)}><option value="" disabled>Chưa có model được duyệt</option>{approval?.models.map(m => <option key={m}>{m}</option>)}</select></label>
          <label className={styles.check}><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} /><span>Tôi đồng ý gửi nội dung kiểm tra tổng hợp tới nhà cung cấp bằng khóa cá nhân. Lệnh kiểm tra có thể phát sinh phí theo tài khoản API của tôi.</span></label>
          <div className={styles.actions}>
            <button disabled={!available || !connection?.enabled || !chosenModel || !consent || busy} onClick={() => void perform(async () => { const r = await api.testPersonalAiConnection(connection!.id, chosenModel, data.configuration.consentVersion); setNotice(`Đã kiểm tra suy luận thực tế với ${r.provider} / ${r.model}, dùng khóa cá nhân.${r.usageKnown ? "" : " Nhà cung cấp không trả đủ số liệu token."}`); })}><Plug size={17} />Kiểm tra kết nối & model</button>
            {connection && <><button disabled={busy} onClick={() => void perform(async () => { await api.togglePersonalAiConnection(connection); setNotice(connection.enabled ? "Đã tắt kết nối và thu hồi lựa chọn cá nhân liên quan." : "Đã bật lại kết nối. Vui lòng kiểm tra lại."); })}>{connection.enabled ? "Vô hiệu hóa" : "Bật lại"}</button><button disabled={busy || !data.configuration.encryptionReady} onClick={() => void perform(async () => { await api.rotatePersonalAiEncryption(connection.id); setNotice("Đã mã hóa lại bằng phiên bản khóa máy chủ đang hoạt động."); })}>Cập nhật mã hóa</button><button className={styles.danger} disabled={busy} onClick={() => { if (window.confirm("Xóa khóa cá nhân khỏi Smart IELTS và thu hồi lựa chọn liên quan?")) void perform(async () => { await api.deletePersonalAiConnection(connection.id); setNotice("Đã xóa kết nối cá nhân."); }); }}>Xóa kết nối</button></>}
          </div>
          {approval?.termsUrl && <p className={styles.muted}><a href={approval.termsUrl} target="_blank" rel="noreferrer">Điều khoản nhà cung cấp</a> · {approval.dataPolicy}</p>}
        </section>
        <aside className={styles.aside}>
          <section><h2><ShieldCheck size={21} />Hạn mức Smart IELTS</h2>{usage && <><p><strong>{usage.requestsToday} / {usage.dailyRequestLimit}</strong> yêu cầu hôm nay ({usage.dayTimezone})</p><p>{usage.reservedTokensToday.toLocaleString("vi-VN")} / {usage.dailyTokenLimit.toLocaleString("vi-VN")} token đã dành</p><p>{usage.activeRequests} / {usage.concurrencyLimit} yêu cầu đang xử lý</p></>}<p className={styles.muted}>Đây là giới hạn nội bộ, tách biệt hạn mức và phí tại nhà cung cấp. Token dành được tính bảo thủ cho chuỗi retry; không phải số dư tài khoản API.</p></section>
          <section><h2>Nguồn AI theo chức năng</h2><p className={styles.muted}>Spellie AI Tutor dùng lựa chọn và quyền truy cập hiện tại cho mỗi lượt trả lời. Các chức năng chưa tích hợp tiếp tục dùng khóa hệ thống.</p>
            {data.policies.filter(p => !p.official && p.feature !== "CONNECTION_TEST").map(policy => {
              const preference = data.preferences.find(p => p.feature === policy.feature);
              const personalAllowed = policy.enabled && policy.policy !== "SYSTEM_ONLY";
              const rollout = rollouts.find(r => r.feature === policy.feature);
              const active = policy.integrated && (!rollout || rollout.enabled);
              const learningClasses: AiLearningDataClass[] = policy.feature === "DICTIONARY_SELF" ? ["LEARNING_TEXT"]
                : policy.feature === "WRITING_SELF" ? imageConsent ? ["ESSAY", "IMAGE"] : ["ESSAY"]
                : policy.feature === "SPEAKING_SELF" ? ["TRANSCRIPT", "AUDIO"] : policy.feature === "QUICK_SPEAKING" ? quickAudioConsent ? ["TRANSCRIPT", "AUDIO"] : ["TRANSCRIPT"] : policy.feature === "EXAMINER_SELF" ? ["TRANSCRIPT"] : ["CHAT"];
              const disclosure = policy.feature === "WRITING_SELF" ? imageConsent ? "bài luận và hình ảnh đề bài" : "bài luận"
                : policy.feature === "SPEAKING_SELF" ? "bản ghi nói và âm thanh" : policy.feature === "QUICK_SPEAKING" ? quickAudioConsent ? "bản ghi nói và âm thanh" : "bản ghi nói dạng văn bản" : policy.feature === "EXAMINER_SELF" ? "bản ghi nói để tạo câu hỏi tiếp nối" : policy.feature === "DICTIONARY_SELF" ? "nội dung tra từ riêng" : "hội thoại học tập";
              const matchedConsents = learningClasses.map(kind => dataConsents.find(c => c.feature === policy.feature && c.provider === provider && c.data_class === kind && new Date(c.expires_at).getTime() > Date.now()));
              const savedConsent = matchedConsents.every(Boolean) ? matchedConsents[0] : undefined;
              if (!personalAllowed || !policy.integrated) return <div className={styles.preference} key={policy.feature}><strong>{aiAccessFeatureLabels[policy.feature]}</strong>{preference?.source === "PERSONAL" ? <><small>Đang lưu lựa chọn cá nhân · {preference.provider}; nguồn này hiện bị chính sách chặn.</small><button disabled={busy} onClick={() => void perform(async () => { await api.saveAiPreference({ feature: policy.feature, source: "SYSTEM", provider: null, consentVersion: null }); setNotice("Đã chọn khóa hệ thống theo yêu cầu của bạn."); })}>Chọn dùng khóa hệ thống</button></> : <small>Khóa hệ thống{policy.integrated ? " · theo chính sách hiện tại" : " · chưa chuyển sang Hybrid Access"}.</small>}</div>;
              return <div className={styles.preference} key={policy.feature}><strong>{aiAccessFeatureLabels[policy.feature]}</strong><span>{aiAccessPolicyLabels[policy.policy]}</span><label className="sr-only" htmlFor={`source-${policy.feature}`}>Nguồn AI của {aiAccessFeatureLabels[policy.feature]}</label><select id={`source-${policy.feature}`} value={preference?.source ?? "SYSTEM"} disabled={busy} onChange={e => { const source = e.target.value as "SYSTEM" | "PERSONAL"; void perform(async () => { await api.saveAiPreference({ feature: policy.feature, source, provider: source === "PERSONAL" ? provider : null, consentVersion: source === "PERSONAL" ? data.configuration.consentVersion : null }); setNotice("Đã lưu lựa chọn nguồn AI."); }); }}><option value="SYSTEM" disabled={policy.policy === "PERSONAL_ONLY"}>Khóa hệ thống</option><option value="PERSONAL" disabled={!active || !available || !connection?.enabled || !consent || !!rollout && !savedConsent}>Khóa cá nhân ({provider})</option></select>{preference?.source === "PERSONAL" && <small>Đã lưu: khóa cá nhân · {preference.provider}</small>}{rollout && <>
                {!active && <small>Tích hợp đang tạm dừng. Lựa chọn cá nhân được giữ lại và sẽ không tự chuyển sang hệ thống.</small>}
                {policy.feature === "WRITING_SELF" && <label className={styles.check}><input type="checkbox" checked={imageConsent} disabled={busy || !active} onChange={e => { setImageConsent(e.target.checked); setLearningConsent(v => ({ ...v, [policy.feature]: false })); }} /><span>Bao gồm hình ảnh đề Task 1. Chỉ chọn sau khi đã đọc chính sách dữ liệu của nhà cung cấp.</span></label>}
                {policy.feature === "QUICK_SPEAKING" && <label className={styles.check}><input type="checkbox" checked={quickAudioConsent} disabled={busy || !active} onChange={e => { setQuickAudioConsent(e.target.checked); setLearningConsent(v => ({ ...v, [policy.feature]: false })); }} /><span>Bao gồm âm thanh ghi trên Mobile. Chỉ đồng ý văn bản sẽ không cho phép gửi bản ghi âm.</span></label>}
                <label className={styles.check}><input type="checkbox" checked={!!learningConsent[policy.feature]} disabled={busy || !active} onChange={e => setLearningConsent(v => ({ ...v, [policy.feature]: e.target.checked }))} /><span>Tôi đồng ý gửi {disclosure} của chức năng này tới {provider} trong 30 ngày. Chỉ những loại dữ liệu nêu trên được phép gửi. Những loại dữ liệu khác cần được đồng ý riêng. Phí và hạn mức API do nhà cung cấp áp dụng.</span></label>
                <button disabled={busy || !active || !available || !connection?.enabled || !approval?.learningContextEnabled || !learningConsent[policy.feature]} onClick={() => void perform(async () => { await api.consentAiLearningData(policy.feature, provider, learningClasses); setLearningConsent(v => ({ ...v, [policy.feature]: false })); setNotice("Đã lưu đồng ý gửi dữ liệu cho chức năng và nhà cung cấp đã chọn."); })}>Đồng ý gửi dữ liệu · {provider}</button>
                {savedConsent && <><small>Đồng ý đến: {date(savedConsent.expires_at)}. Cần đồng ý lại khi thay khóa hoặc điều kiện nhà cung cấp thay đổi.</small><button disabled={busy} onClick={() => void perform(async () => { await api.revokeAiLearningData(policy.feature, provider); setNotice("Đã thu hồi quyền gửi dữ liệu. Lượt AI cá nhân tiếp theo sẽ bị chặn."); })}>Thu hồi đồng ý gửi dữ liệu</button></>}
              </>}{!personalAllowed && <small>Chức năng hiện chỉ cho phép khóa hệ thống.</small>}{personalAllowed && <small>Lựa chọn chỉ áp dụng cho chức năng đã tích hợp và được phép.</small>}</div>;
            })}
          </section>
        </aside>
      </div>
    </>}
  </div>;
}
