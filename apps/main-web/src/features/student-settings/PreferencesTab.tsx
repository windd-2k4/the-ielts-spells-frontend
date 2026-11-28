"use client";

import {
  BookOpenText,
  ClockCountdown,
  EyeSlash,
  FloppyDisk,
  Headphones,
  Microphone,
  PencilSimpleLine,
  TextAa,
} from "@phosphor-icons/react";
import {
  READING_FONT_SCALE_OPTIONS,
  settingsFontSizeToReadingScale,
} from "@/features/reading/readingFontScale";
import type { StudentPortalPreferences } from "@/features/student-hub/studentPortalApi";
import {
  SettingsBanner,
  SettingsRow,
  SettingsSection,
  SettingsSwitch,
} from "./SettingsPrimitives";

const PRACTICE_SKILLS: Array<{
  id: StudentPortalPreferences["defaultPracticeSkill"];
  label: string;
  hint: string;
  icon: typeof BookOpenText;
}> = [
  { id: "READING", label: "Reading", hint: "Đọc hiểu học thuật", icon: BookOpenText },
  { id: "LISTENING", label: "Listening", hint: "Nghe hiểu 4 Part", icon: Headphones },
  { id: "WRITING", label: "Writing", hint: "Task 1 & Task 2", icon: PencilSimpleLine },
  { id: "SPEAKING", label: "Speaking", hint: "Phỏng vấn 3 Part", icon: Microphone },
];

function SkillSelector({
  value,
  disabled,
  onChange,
}: {
  value: StudentPortalPreferences["defaultPracticeSkill"];
  disabled: boolean;
  onChange: (skill: StudentPortalPreferences["defaultPracticeSkill"]) => void;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="radiogroup" aria-label="Kỹ năng mặc định">
      {PRACTICE_SKILLS.map((item) => {
        const Icon = item.icon;
        const selected = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(item.id)}
            className={`flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BE4F74]/40 disabled:opacity-50 ${
              selected
                ? "border-[#BE4F74] bg-[#FDF2F6] text-[#9E355A] dark:border-[#BE4F74] dark:bg-[#BE4F74]/20 dark:text-[#F4A6BE]"
                : "border-slate-200 dark:border-[#3D333F] bg-white dark:bg-[#19151B] text-slate-700 dark:text-[#E5DCE1] hover:bg-slate-50 dark:hover:bg-[#26202A]"
            }`}
          >
            <Icon size={18} weight={selected ? "fill" : "regular"} />
            <div>
              <p className="text-[13px] font-semibold leading-tight">{item.label}</p>
              <p className="text-[11px] opacity-75 mt-0.5">{item.hint}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function ReadingFontPreview({ examFontSize }: { examFontSize: StudentPortalPreferences["examFontSize"] }) {
  const scale = settingsFontSizeToReadingScale(examFontSize);
  const option =
    READING_FONT_SCALE_OPTIONS.find((item) => item.value === scale) ?? READING_FONT_SCALE_OPTIONS[1];

  return (
    <div className="rounded-lg border border-slate-200/90 dark:border-[#3D333F] bg-slate-50/70 dark:bg-[#19151B] p-4 space-y-2">
      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-[#91858F]">
        <span className="inline-flex items-center gap-1.5">
          <TextAa size={14} weight="bold" />
          <span>Xem trước đoạn văn phòng thi Reading</span>
        </span>
        <span className="tabular-nums">
          {option.label} · {option.pixels}px ({option.points}pt)
        </span>
      </div>
      <p
        className="text-slate-800 dark:text-[#EFE8EC] font-serif transition-all duration-150"
        style={{ fontSize: `${option.pixels}px`, lineHeight: option.lineHeight }}
      >
        Urban vertical farming reduces water usage by up to 95% compared with conventional open-field agriculture while shortening supply chains to dense city centres.
      </p>
    </div>
  );
}

interface PreferencesTabProps {
  preferences: StudentPortalPreferences;
  saving: boolean;
  saved: boolean;
  error: string;
  onUpdate: (overrides: Partial<StudentPortalPreferences>) => void;
}

export function PreferencesTab({
  preferences,
  saving,
  saved,
  error,
  onUpdate,
}: PreferencesTabProps) {
  return (
    <div className="space-y-6">
      {error ? <SettingsBanner tone="error" message={error} /> : null}
      {saved ? <SettingsBanner tone="success" message="Đã lưu và đồng bộ tùy chọn luyện thi." /> : null}

      <SettingsSection
        title="Kỹ năng ưu tiên khi vào Luyện đề"
        description="Hệ thống đánh dấu ưu tiên kỹ năng này ở trang Thư viện luyện đề và đồng bộ khi mở phiên mới."
      >
        <SkillSelector
          value={preferences.defaultPracticeSkill}
          disabled={saving}
          onChange={(defaultPracticeSkill) => onUpdate({ defaultPracticeSkill })}
        />
      </SettingsSection>

      <SettingsSection
        title="Hiển thị phòng thi Reading & Listening"
        description="Cỡ chữ được đồng bộ trực tiếp với thanh công cụ trong phòng làm bài Reading, Listening và Writing."
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">
                Cỡ chữ nội dung bài thi
              </p>
              <p className="text-xs text-slate-500 dark:text-[#A99CA5] mt-0.5">
                Chọn kích thước chữ dễ đọc nhất cho bài đọc và đề bài.
              </p>
            </div>

            <div
              role="group"
              aria-label="Cỡ chữ bài đọc"
              className="inline-flex rounded-lg border border-slate-200 dark:border-[#3D333F] bg-slate-100/70 dark:bg-[#19151B] p-1 self-start sm:self-auto"
            >
              {READING_FONT_SCALE_OPTIONS.map((item) => {
                const selected = preferences.examFontSize === item.settingsValue;
                return (
                  <button
                    key={item.settingsValue}
                    type="button"
                    aria-pressed={selected}
                    disabled={saving}
                    onClick={() => onUpdate({ examFontSize: item.settingsValue })}
                    className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors tabular-nums ${
                      selected
                        ? "bg-white dark:bg-[#2C2630] text-[#9E355A] dark:text-[#F4A6BE] shadow-sm"
                        : "text-slate-600 dark:text-[#A99CA5] hover:text-slate-900 dark:hover:text-[#F5F0F3]"
                    }`}
                  >
                    {item.label} ({item.pixels}px)
                  </button>
                );
              })}
            </div>
          </div>

          <ReadingFontPreview examFontSize={preferences.examFontSize} />
        </div>
      </SettingsSection>

      <SettingsSection
        title="Hành vi làm bài & Tập trung"
        description="Áp dụng trong trình làm bài thi và thông báo nổi trên không gian học tập."
        divided
      >
        <SettingsRow
          icon={<FloppyDisk size={16} weight="bold" />}
          htmlFor="pref-autosave"
          title="Tự động lưu câu trả lời"
          description="Tự động đồng bộ đáp án lên máy chủ sau mỗi thao tác chọn trong bài Reading."
          control={
            <SettingsSwitch
              id="pref-autosave"
              label="Tự động lưu câu trả lời"
              checked={preferences.autoSaveAnswers}
              disabled={saving}
              onChange={(autoSaveAnswers) => onUpdate({ autoSaveAnswers })}
            />
          }
        />

        <SettingsRow
          icon={<ClockCountdown size={16} weight="bold" />}
          htmlFor="pref-countdown-warning"
          title="Cảnh báo 5 phút cuối"
          description="Làm nổi bật đồng hồ đếm ngược ở phòng thi Reading và Listening khi còn dưới 5 phút."
          control={
            <SettingsSwitch
              id="pref-countdown-warning"
              label="Cảnh báo 5 phút cuối"
              checked={preferences.countdownWarning}
              disabled={saving}
              onChange={(countdownWarning) => onUpdate({ countdownWarning })}
            />
          }
        />

        <SettingsRow
          icon={<EyeSlash size={16} weight="bold" />}
          htmlFor="pref-focus-mode"
          title="Chế độ tập trung (Focus Mode)"
          description="Tạm ẩn thông báo nổi ở góc màn hình trong lúc bạn đang làm việc hoặc ôn tập."
          control={
            <SettingsSwitch
              id="pref-focus-mode"
              label="Chế độ tập trung"
              checked={preferences.focusMode}
              disabled={saving}
              onChange={(focusMode) => onUpdate({ focusMode })}
            />
          }
        />
      </SettingsSection>
    </div>
  );
}
