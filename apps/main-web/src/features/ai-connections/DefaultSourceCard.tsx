import { Cloud, Key } from "@phosphor-icons/react";
import { useState } from "react";
import type { AiAccessUsage, AiStudentAccess, TutorOptions } from "@ielts/contracts";
import { defaultTutorModel } from "../ai-tutor/tutorSelection";
import { ModelMark } from "./ModelMark";
import styles from "./AiConnectionsPage.module.css";

export const providerNames: Record<Choice["provider"], string> = {
  OPENAI: "OpenAI", GEMINI: "Google Gemini", NVIDIA: "NVIDIA", ANTHROPIC: "Anthropic", OPENROUTER: "OpenRouter", BEEKNOEE: "Beeknoee",
};

type Choice = TutorOptions["options"][number];
type Props = {
  preview: Pick<Choice, "provider"> & { model?: string };
  data: AiStudentAccess;
  options: TutorOptions | null;
  usage: AiAccessUsage | null;
  busy: boolean;
  onSave: (choice: Choice) => Promise<void>;
};

const id = (option: Choice) => [option.source, option.provider, option.model].join(":");

export function DefaultSourceCard({ preview, data, options, usage, busy, onSave }: Props) {
  const [draft, setDraft] = useState<Choice>();
  const saved = data.preferences.find(p => p.feature === "TUTOR");
  const policy = data.policies.find(p => p.feature === "TUTOR");
  const system = options?.options.filter(o => o.source === "SYSTEM") ?? [];
  const personal: Choice[] = [];
  if (options?.enabled && data.configuration.enabled && data.configuration.encryptionReady &&
      policy?.enabled && policy.policy !== "SYSTEM_ONLY") {
    for (const p of data.providers) {
      if (!p.enabled || !data.connections.some(c => c.enabled && c.provider === p.provider)) continue;
      if (p.models[0]) personal.push({ source: "PERSONAL", provider: p.provider, model: p.models[0] });
    }
  }
  const choices = [...system, ...personal];
  const current = defaultTutorModel(options?.options ?? []);
  const activePersonal = current?.source === "PERSONAL";
  const CurrentIcon = activePersonal ? Key : Cloud;
  const selected = choices.find(c => draft && id(c) === id(draft)) ?? current ?? choices[0];
  const isPersonal = selected?.source === "PERSONAL";
  const changed = !current || (!!selected && id(current) !== id(selected));
  const choose = (list: Choice[]) => setDraft(list.find(o => current && id(o) === id(current)) ?? list[0]);

  const artwork = draft && selected ? selected : current ?? preview;
  const previewing = !current || current.provider !== artwork.provider || current.model !== artwork.model;
  return <aside className={styles.monitor} aria-label="Nguồn mặc định">
    <div className={styles.circuit} aria-hidden="true">
      <svg viewBox="0 0 320 90" fill="none" stroke="currentColor">
        <path d="M0 24h55l21 21h63M24 74h56l15-15h44M320 66h-55l-21-21h-63M296 16h-56l-15 15h-44" />
        {[24,55,265,296].map((x,i) => <circle key={x} cx={x} cy={[74,24,66,16][i]} r="3" fill="currentColor" />)}
      </svg>
      <ModelMark provider={artwork.provider} model={artwork.model} />
    </div>
    <h2>{providerNames[artwork.provider]}{previewing && <small>Xem trước</small>}</h2>
    <div className={styles.activeSource} data-personal={activePersonal} role="status">
      {current ? <><CurrentIcon size={18} weight="duotone" />
        {activePersonal ? "Đang dùng API cá nhân" : "Đang dùng API hệ thống"}
      </> : options ? "Chưa có nguồn khả dụng" : "Không tải được nguồn AI"}
    </div>
    {activePersonal && current && <p>{current.model}</p>}
    {activePersonal ? <p>Không giới hạn số câu hỏi</p> : current && usage?.spellieSystemLimit != null && usage.spellieSystemUsed != null &&
      <p>Còn {Math.max(0, usage.spellieSystemLimit - usage.spellieSystemUsed)}/{usage.spellieSystemLimit} câu hôm nay</p>}
    {usage && <div className={styles.tokens}>
      <div><span>Token chung hôm nay</span><strong>{usage.reservedTokensToday.toLocaleString("vi-VN")} / {usage.dailyTokenLimit.toLocaleString("vi-VN")}</strong></div>
      <progress aria-label="Token chung đã dùng hôm nay" value={usage.reservedTokensToday} max={Math.max(1, usage.dailyTokenLimit)} />
    </div>}
    <h3>Nguồn mặc định</h3>
    <div className={styles.switcher} role="group" aria-label="Chọn nguồn">
      <button disabled={busy || !system.length} aria-pressed={selected?.source === "SYSTEM"} onClick={() => choose(system)}>Khóa hệ thống</button>
      <button disabled={busy || !personal.length} aria-pressed={isPersonal} onClick={() => choose(personal)}>Khóa cá nhân</button>
    </div>
    {isPersonal && selected && personal.length > 1 && <label>Nhà cung cấp
      <select disabled={busy} value={selected.provider} onChange={e => setDraft(personal.find(o => o.provider === e.target.value))}>
        {personal.map(o => <option key={o.provider} value={o.provider}>{providerNames[o.provider]}</option>)}
      </select>
    </label>}
    {selected && <p>{isPersonal ? "Tự chọn model của " + providerNames[selected.provider] + ". Khi quá thời gian chờ, chỉ thử lại trong cùng nhà cung cấp." : "Hệ thống tự chọn model và chuyển sang model khác nếu chờ quá lâu."}</p>}
    {selected && changed && <button className={styles.apply} disabled={busy} onClick={async () => {
      if (isPersonal && (saved?.source !== "PERSONAL" || saved.provider !== selected.provider) &&
        !window.confirm("Nội dung trò chuyện sẽ được gửi đến " + selected.provider + " bằng khóa cá nhân và có thể phát sinh phí. Dùng làm mặc định?")) return;
      await onSave(selected);
      setDraft(undefined);
    }}>{busy ? "Đang lưu…" : "Lưu mặc định"}</button>}
  </aside>;
}
