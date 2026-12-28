"use client";

import Link from "next/link";
import { ApiClientError } from "@ielts/api-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowClockwise, Key, ShieldCheck, Plug, Eye, EyeSlash, CaretDown } from "@phosphor-icons/react";
import { aiAccessFeatureLabels, aiAccessPolicyLabels, type AiAccessUsage, type AiStudentAccess, type PersonalAiProvider } from "@ielts/contracts";
import { tutorOptions } from "../ai-tutor/tutorApi";
import { defaultTutorModel } from "../ai-tutor/tutorSelection";
import { DefaultSourceCard, providerNames as names } from "./DefaultSourceCard";
import * as api from "./aiConnectionsApi";
import styles from "./AiConnectionsPage.module.css";
import type { AiMigrationRollout, AiLearningDataConsent, AiAccessFeature, AiLearningDataClass } from "@ielts/contracts";

const states = { UNTESTED: "Chưa kiểm tra", CONNECTED: "Đã kết nối", INVALID_CREDENTIAL: "Bị từ chối truy cập", DISABLED: "Đang tắt", ERROR: "Cần kiểm tra lại" };
const date = (value: string | null) => value ? new Date(value).toLocaleString("vi-VN") : "Chưa có";

export function AiConnectionsPage() {
  const [data, setData] = useState<AiStudentAccess | null>(null);
  const [options, setOptions] = useState<Awaited<ReturnType<typeof tutorOptions>> | null>(null);
  const [usage, setUsage] = useState<AiAccessUsage | null>(null);
  const [rollouts, setRollouts] = useState<AiMigrationRollout[]>([]);
  const [dataConsents, setDataConsents] = useState<AiLearningDataConsent[]>([]);
  const [imageConsent, setImageConsent] = useState(false);
  const [quickAudioConsent, setQuickAudioConsent] = useState(false);
  const [learningConsent, setLearningConsent] = useState<Partial<Record<AiAccessFeature, boolean>>>({});
  const [selected, setProvider] = useState<PersonalAiProvider>();
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [testConsent, setTestConsent] = useState(false);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const load = useCallback(async () => {
    const [connections, statistics, migration, consents, tutor] = await Promise.all([api.getAiConnections(), api.getAiAccessUsage(), api.getAiMigration(), api.getAiDataConsents(), tutorOptions().catch(() => null)]);
    setOptions(tutor);
    setData(connections); setUsage(statistics); setRollouts(migration); setDataConsents(consents);
  }, []);
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Không thể tải kết nối AI.")).finally(() => setLoading(false)); }, [load]);
  const current = defaultTutorModel(options?.options ?? []);
  const provider = selected ?? current?.provider ?? data?.providers.find(p => p.enabled && data.connections.some(c => c.provider === p.provider))?.provider
    ?? data?.providers.find(p => p.enabled)?.provider ?? data?.providers[0]?.provider ?? "OPENAI";
  const approval = data?.providers.find(p => p.provider === provider);
  const connection = data?.connections.find(c => c.provider === provider);
  const blocked = !data?.configuration.enabled ? "Quản trị viên chưa bật kết nối cá nhân."
    : !data.configuration.encryptionReady ? "Máy chủ chưa sẵn sàng mã hóa khóa. Hãy liên hệ quản trị viên."
    : !approval?.enabled ? "Nhà cung cấp này chưa được duyệt." : "";
  const available = !blocked;
  const chosenModel = approval?.models[0] ?? "";
  const useForChat = options?.enabled && data?.policies.some(p =>
    p.feature === "TUTOR" && p.enabled && p.policy !== "SYSTEM_ONLY");
  const keyError = apiKey && (/\s/.test(apiKey.trim()) ? "API key không được chứa khoảng trắng."
    : apiKey.trim().length < 8 ? "API key phải có ít nhất 8 ký tự." : "");
  async function perform(action: () => Promise<void>, testing = false) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(""); setNotice("");
    try { await action(); await load(); }
    catch (e) {
      let message = e instanceof Error ? e.message : "Không thể hoàn tất. Vui lòng thử lại.";
      if (testing) {
        if (e instanceof ApiClientError) {
          switch (e.code) {
            case "INVALID_CREDENTIAL": message = names[provider] + " từ chối yêu cầu. Hãy kiểm tra API key và quyền sử dụng " + chosenModel + "."; break;
            case "MODEL_NOT_SUPPORTED": message = "Không thể kiểm tra với model " + chosenModel + ". Hãy tải lại danh sách kết nối."; break;
            case "PROVIDER_RATE_LIMITED": message = names[provider] + " đang giới hạn số yêu cầu. Vui lòng thử lại sau."; break;
            case "REQUEST_TIMEOUT": message = "Đã hết thời gian chờ " + names[provider] + ". Vui lòng thử lại sau."; break;
          }
        }
        try { setData(await api.getAiConnections()); }
        catch { message += " Chưa cập nhật được trạng thái mới. Hãy tải lại kết nối."; }
      }
      setError(message);
    }
    finally { pending.current = false; setBusy(false); }
  }
  return <div className={styles.page}>
    <Link href="/student/settings" className={styles.back}><ArrowLeft size={17} />Cài đặt tài khoản</Link>
    <header className={styles.heading}>
      <div><h1>Kết nối AI cá nhân</h1><p>Chọn nhà cung cấp và nhập API key để lưu kết nối.</p></div>
      <button aria-label="Tải lại kết nối" disabled={busy || loading} onClick={() => void perform(async () => { setApiKey(""); setVisible(false); })}><ArrowClockwise size={18} /></button>
    </header>
    {error && <div role="alert" className={styles.error}>{error}</div>}
    {notice && <div role="status" className={styles.notice}>{notice}</div>}
    {loading ? <p role="status">Đang tải kết nối AI…</p> : data && <>
      <div className={styles.layout}>
        <section className={styles.editor} aria-labelledby="connection-title">
          <h2 id="connection-title"><Key size={22} weight="duotone" />Khóa API cá nhân</h2>
          <label>Nhà cung cấp
            <select value={provider} disabled={busy || !data.providers.length} onChange={e => {
              setProvider(e.target.value as PersonalAiProvider); setApiKey(""); setVisible(false);
              setConsent(false); setTestConsent(false); setImageConsent(false); setQuickAudioConsent(false); setLearningConsent({});
              setError(""); setNotice("");
            }}>
              {data.providers.map(p => <option key={p.provider} value={p.provider}>{names[p.provider]}{p.enabled ? "" : " · chưa được duyệt"}</option>)}
              {!data.providers.length && <option>Chưa có nhà cung cấp</option>}
            </select>
          </label>
          {connection && <p className={styles.connection}>{connection.maskedKey} · {states[connection.state]}</p>}
          {connection?.state === "INVALID_CREDENTIAL" && !error && <p className={styles.blocked}>
            Kiểm tra xem khóa còn hiệu lực trên {names[provider]} và có quyền dùng {chosenModel || "model đã chọn"} hay không.
            {provider === "OPENROUTER" && <> <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">Quản lý khóa OpenRouter ↗</a></>}
          </p>}
          <form onSubmit={e => {
            e.preventDefault();
            if (!available || busy || !apiKey || !!keyError) return;
            if (connection && !window.confirm("Thay khóa hiện tại của " + names[provider] + "? Bạn sẽ cần chọn lại các chức năng dùng khóa này.")) return;
            setVisible(false); setSaving(true);
            void perform(async () => {
              const saved = await api.savePersonalAiConnection(provider, apiKey.trim(), connection?.revision ?? 0);
              setProvider(provider);
              setDataConsents(previous => previous.filter(c => c.provider !== provider));
              setData({ ...data, preferences: data.preferences.filter(p => p.provider !== provider), connections: [...data.connections.filter(c => c.provider !== provider), saved] });
              setApiKey(""); setVisible(false); setConsent(false); setTestConsent(false); setLearningConsent({}); setOptions(null);
              setNotice("Đã lưu khóa " + names[provider] + ". Hãy kiểm tra kết nối để xác nhận khóa hoạt động.");
            }).finally(() => setSaving(false));
          }}>
            <label htmlFor="personal-key">{connection ? "API key mới" : "API key"}</label>
            <div className={styles.secret}>
              <input id="personal-key" type={visible ? "text" : "password"} autoComplete="off" autoCapitalize="none" spellCheck={false}
                placeholder={connection ? connection.maskedKey : "Dán API key tại đây"} maxLength={4096} minLength={8} required
                value={apiKey} disabled={!available || busy} onChange={e => setApiKey(e.target.value)} />
              <button type="button" aria-label={visible ? "Ẩn API key" : "Hiện API key"} disabled={!available || busy}
                onClick={() => setVisible(v => !v)}>{visible ? <EyeSlash size={19} /> : <Eye size={19} />}</button>
            </div>
            <p className={styles.muted}><ShieldCheck size={16} /> Khóa được mã hóa trên máy chủ và chỉ hiện vài ký tự cuối sau khi lưu.</p>
            {keyError && <p role="status" className={styles.blocked}>{keyError}</p>}
            {blocked && <p role="status" className={styles.blocked}>{blocked}</p>}
            <button className={styles.primary} disabled={!available || busy || !apiKey || !!keyError}>
              <Plug size={19} />{saving ? "Đang lưu…" : connection ? "Thay API key" : "Lưu kết nối"}
            </button>
          </form>
          {approval?.termsUrl && <p className={styles.muted}><a href={approval.termsUrl} target="_blank" rel="noreferrer">Điều khoản của {names[provider]}</a></p>}
          {connection && <details className={styles.manage} key={provider}>
            <summary>Kiểm tra và quản lý khóa<CaretDown /></summary>
            <div className={styles.metadata}><strong>{connection.maskedKey} · {states[connection.state]}</strong>
              <p>Kiểm tra gần nhất · {date(connection.checkedAt)}</p><p>Sử dụng gần nhất · {date(connection.lastUsedAt)}</p>
              {approval?.dataPolicy && <p>{approval.dataPolicy}</p>}
            </div>
          <label className={styles.check}><input type="checkbox" checked={testConsent} disabled={busy} onChange={e => setTestConsent(e.target.checked)} /><span>Tôi đồng ý gửi yêu cầu kiểm tra đến {names[provider]}. {useForChat && "Nếu thành công, các tin nhắn tiếp theo sẽ mặc định dùng khóa cá nhân này. "}Nhà cung cấp có thể tính phí.</span></label>
          <div className={styles.actions}>
            <button disabled={!available || !connection?.enabled || !chosenModel || !testConsent || busy} onClick={() => void perform(async () => {
              const r = await api.testPersonalAiConnection(connection!.id, chosenModel, data.configuration.consentVersion);
              if (!r.success || r.source !== "PERSONAL" || r.provider !== provider) {
                throw new Error("Chưa xác nhận được kết nối với " + names[provider] + ".");
              }
              setTestConsent(false);
              if (useForChat) {
                try {
                  await api.saveAiPreference({ feature: "TUTOR", source: "PERSONAL",
                    provider, model: null, consentVersion: data.configuration.consentVersion });
                  window.dispatchEvent(new Event("tutor-default-changed"));
                } catch {
                  setError("Khóa hoạt động nhưng chưa lưu được nguồn mặc định. Hãy chọn lại trong mục Nguồn mặc định.");
                  return;
                }
              }
              setNotice(useForChat ? `Đã chọn khóa cá nhân ${names[provider]} làm mặc định cho trò chuyện.` : `Đã kết nối với ${names[provider]} qua ${r.model}.`);
            }, true)}><Plug size={17} />Kiểm tra kết nối</button>
            {connection && <><button disabled={busy} onClick={() => void perform(async () => { await api.togglePersonalAiConnection(connection); setNotice(connection.enabled ? "Đã tắt kết nối và thu hồi lựa chọn cá nhân liên quan." : "Đã bật lại kết nối. Vui lòng kiểm tra lại."); })}>{connection.enabled ? "Vô hiệu hóa" : "Bật lại"}</button><button disabled={busy || !data.configuration.encryptionReady} onClick={() => void perform(async () => { await api.rotatePersonalAiEncryption(connection.id); setNotice("Đã mã hóa lại bằng phiên bản khóa máy chủ đang hoạt động."); })}>Cập nhật mã hóa</button><button className={styles.danger} disabled={busy} onClick={() => { if (window.confirm("Xóa khóa cá nhân khỏi Smart IELTS và thu hồi lựa chọn liên quan?")) void perform(async () => { await api.deletePersonalAiConnection(connection.id); setNotice("Đã xóa kết nối cá nhân."); }); }}>Xóa kết nối</button></>}
          </div>
          </details>}
        </section>
        <DefaultSourceCard key={current ? `${current.source}:${current.provider}:${current.model}` : "unavailable"} preview={{ provider, model: (current?.provider === provider ? current.model : chosenModel) }}
          data={data} options={options} usage={usage} busy={busy}
          onSave={choice => perform(async () => {
            const personal = choice.source === "PERSONAL";
            await api.saveAiPreference({ feature: "TUTOR", source: choice.source,
              provider: personal ? choice.provider : null, model: null,
              consentVersion: personal ? data.configuration.consentVersion : null });
            setNotice(personal ? "Đã chọn khóa cá nhân. Model được chọn tự động." : "Đã chuyển sang API hệ thống.");
            window.dispatchEvent(new Event("tutor-default-changed"));
          })} />
      </div>
      <section className={styles.sources} aria-label="Chấm bài tự luyện">
        {data.policies.filter(p => p.feature === "WRITING_SELF" || p.feature === "SPEAKING_SELF").map(policy => {
          const feature = policy.feature;
          const writing = feature === "WRITING_SELF";
          const saved = data.preferences.find(p => p.feature === feature && p.source === "PERSONAL");
          const consentExpiry = dataConsents.find(c => c.feature === feature && c.provider === saved?.provider && c.data_class === (writing ? "ESSAY" : "AUDIO"))?.expires_at;
          const models = data.assessmentModels?.filter(m => m.provider === provider && m.task === (writing ? "WRITING" : "SPEAKING")) ?? [];
          const supportsImage = writing && models.some(m => m.images);
          const classes: AiLearningDataClass[] = writing ? supportsImage && imageConsent ? ["ESSAY", "IMAGE"] : ["ESSAY"] : ["TRANSCRIPT", "AUDIO"];
          const enabled = models.length > 0 && policy.enabled && policy.integrated && policy.policy !== "SYSTEM_ONLY"
            && rollouts.some(r => r.feature === feature && r.enabled) && approval?.learningContextEnabled;
          const disclosure = writing ? classes.includes("IMAGE") ? "bài viết và hình ảnh đề" : "bài viết" : "bản ghi âm và bản chép lời";
          return <div key={feature} className={styles.preference}>
            <strong>{writing ? "Writing Evaluation" : "AI Speaking"} · {saved?.provider ? "API cá nhân của " + names[saved.provider] : "API hệ thống"}</strong>
            <small>{saved ? "Không trừ lượt Pro. Model được chọn tự động theo nội dung bài." : "Bài tự luyện dùng chung hạn mức Pro hằng tuần."}</small>
            {saved && <small>{consentExpiry ? "Quyền gửi bài đến " + date(consentExpiry) : "Cần cấp lại quyền gửi bài trước khi chấm."}</small>}
            {enabled && connection?.enabled && supportsImage && <label className={styles.check}><input type="checkbox" checked={imageConsent} disabled={busy} onChange={e => setImageConsent(e.target.checked)} />Cho phép gửi cả hình ảnh đề Task 1</label>}
            <div className={styles.actions}>
              {enabled && connection?.enabled && <button disabled={busy || !available} onClick={() => {
                if (!window.confirm("Đồng ý gửi " + disclosure + " đến " + names[provider] + " trong 30 ngày để chấm bài tự luyện? Nhà cung cấp có thể tính phí API.")) return;
                void perform(async () => {
                  await api.consentAiLearningData(feature, provider, classes);
                  await api.saveAiPreference({ feature, source: "PERSONAL", provider, consentVersion: data.configuration.consentVersion });
                  setNotice("Đã chọn API cá nhân cho " + aiAccessFeatureLabels[feature] + ".");
                });
              }}>{saved?.provider === provider ? "Gia hạn quyền gửi bài" : "Dùng khóa " + names[provider]}</button>}
              {saved && policy.policy !== "PERSONAL_ONLY" && <button disabled={busy} onClick={() => void perform(async () => {
                await api.saveAiPreference({ feature, source: "SYSTEM", provider: null, consentVersion: null });
                setNotice("Đã chuyển về API hệ thống và thu hồi quyền gửi bài.");
              })}>Dùng API hệ thống</button>}
            </div>
            {enabled && models.map(m => <small key={m.model}>{m.model}{writing && (m.images ? " · Hỗ trợ đề có ảnh" : " · Chỉ văn bản")}</small>)}
            {!enabled && <small>Chưa mở chấm bài bằng khóa cá nhân với {names[provider]}.</small>}
          </div>;
        })}
      </section>
      <details className={styles.sources}>
        <summary>Các tính năng khác<CaretDown /></summary>
        <p className={styles.muted}>Chọn nguồn và cấp quyền gửi dữ liệu cho từng tính năng.</p>
        {connection && <label className={styles.check}><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} />
          <span>Tôi đồng ý dùng khóa {names[provider]} cho các chức năng tôi chọn và chịu phí API theo nhà cung cấp.</span></label>}
            {data.policies.filter(p => !p.official && p.feature !== "CONNECTION_TEST" && p.feature !== "TUTOR" && p.feature !== "WRITING_SELF" && p.feature !== "SPEAKING_SELF").map(policy => {
              const preference = data.preferences.find(p => p.feature === policy.feature);
              const personalAllowed = policy.enabled && policy.policy !== "SYSTEM_ONLY";
              const rollout = rollouts.find(r => r.feature === policy.feature);
              const active = policy.integrated && (!rollout || rollout.enabled);
              const learningClasses: AiLearningDataClass[] = policy.feature === "DICTIONARY_SELF" ? ["LEARNING_TEXT"]
                : policy.feature === "QUICK_SPEAKING" ? quickAudioConsent ? ["TRANSCRIPT", "AUDIO"] : ["TRANSCRIPT"] : policy.feature === "EXAMINER_SELF" ? ["TRANSCRIPT"] : ["CHAT"];
              const disclosure = policy.feature === "QUICK_SPEAKING" ? quickAudioConsent ? "bản ghi nói và âm thanh" : "bản ghi nói dạng văn bản" : policy.feature === "EXAMINER_SELF" ? "bản ghi nói để tạo câu hỏi tiếp nối" : policy.feature === "DICTIONARY_SELF" ? "nội dung tra từ riêng" : "hội thoại học tập";
              const matchedConsents = learningClasses.map(kind => dataConsents.find(c => c.feature === policy.feature && c.provider === provider && c.data_class === kind && new Date(c.expires_at).getTime() > Date.now()));
              const savedConsent = matchedConsents.every(Boolean) ? matchedConsents[0] : undefined;
              if (!personalAllowed || !policy.integrated) return <div className={styles.preference} key={policy.feature}><strong>{aiAccessFeatureLabels[policy.feature]}</strong>{preference?.source === "PERSONAL" ? <><small>Đang lưu lựa chọn cá nhân · {preference.provider}; nguồn này hiện bị chính sách chặn.</small><button disabled={busy} onClick={() => void perform(async () => { await api.saveAiPreference({ feature: policy.feature, source: "SYSTEM", provider: null, consentVersion: null }); setNotice("Đã chọn khóa hệ thống theo yêu cầu của bạn."); })}>Chọn dùng khóa hệ thống</button></> : <small>Khóa hệ thống{policy.integrated ? " · theo chính sách hiện tại" : " · chưa chuyển sang Hybrid Access"}.</small>}</div>;
              return <div className={styles.preference} key={policy.feature}><strong>{aiAccessFeatureLabels[policy.feature]}</strong><span>{aiAccessPolicyLabels[policy.policy]}</span><label className="sr-only" htmlFor={`source-${policy.feature}`}>Nguồn AI của {aiAccessFeatureLabels[policy.feature]}</label><select id={`source-${policy.feature}`} value={preference?.source ?? "SYSTEM"} disabled={busy} onChange={e => { const source = e.target.value as "SYSTEM" | "PERSONAL"; void perform(async () => { await api.saveAiPreference({ feature: policy.feature, source, provider: source === "PERSONAL" ? provider : null, consentVersion: source === "PERSONAL" ? data.configuration.consentVersion : null }); setNotice("Đã lưu lựa chọn nguồn AI."); }); }}><option value="SYSTEM" disabled={policy.policy === "PERSONAL_ONLY"}>Khóa hệ thống</option><option value="PERSONAL" disabled={!active || !available || !connection?.enabled || !consent || !!rollout && !savedConsent}>Khóa cá nhân ({provider})</option></select>{preference?.source === "PERSONAL" && <small>Đã lưu: khóa cá nhân · {preference.provider}</small>}{rollout && <>
                {!active && <small>Tích hợp đang tạm dừng. Lựa chọn cá nhân được giữ lại và sẽ không tự chuyển sang hệ thống.</small>}
                {policy.feature === "QUICK_SPEAKING" && <label className={styles.check}><input type="checkbox" checked={quickAudioConsent} disabled={busy || !active} onChange={e => { setQuickAudioConsent(e.target.checked); setLearningConsent(v => ({ ...v, [policy.feature]: false })); }} /><span>Bao gồm âm thanh ghi trên Mobile. Chỉ đồng ý văn bản sẽ không cho phép gửi bản ghi âm.</span></label>}
                <label className={styles.check}><input type="checkbox" checked={!!learningConsent[policy.feature]} disabled={busy || !active} onChange={e => setLearningConsent(v => ({ ...v, [policy.feature]: e.target.checked }))} /><span>Tôi đồng ý gửi {disclosure} của chức năng này tới {provider} trong 30 ngày. Chỉ những loại dữ liệu nêu trên được phép gửi. Những loại dữ liệu khác cần được đồng ý riêng. Phí và hạn mức API do nhà cung cấp áp dụng.</span></label>
                <button disabled={busy || !active || !available || !connection?.enabled || !approval?.learningContextEnabled || !learningConsent[policy.feature]} onClick={() => void perform(async () => { await api.consentAiLearningData(policy.feature, provider, learningClasses); setLearningConsent(v => ({ ...v, [policy.feature]: false })); setNotice("Đã lưu đồng ý gửi dữ liệu cho chức năng và nhà cung cấp đã chọn."); })}>Đồng ý gửi dữ liệu · {provider}</button>
                {savedConsent && <><small>Đồng ý đến: {date(savedConsent.expires_at)}. Cần đồng ý lại khi thay khóa hoặc điều kiện nhà cung cấp thay đổi.</small><button disabled={busy} onClick={() => void perform(async () => { await api.revokeAiLearningData(policy.feature, provider); setNotice("Đã thu hồi quyền gửi dữ liệu. Lượt AI cá nhân tiếp theo sẽ bị chặn."); })}>Thu hồi đồng ý gửi dữ liệu</button></>}
              </>}{!personalAllowed && <small>Chức năng hiện chỉ cho phép khóa hệ thống.</small>}{personalAllowed && <small>Lựa chọn chỉ áp dụng cho chức năng đã tích hợp và được phép.</small>}</div>;
            })}
      </details>
    </>}
  </div>;
}
