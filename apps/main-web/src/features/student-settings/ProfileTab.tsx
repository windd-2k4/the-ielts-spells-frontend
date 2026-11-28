"use client";

import {
  BookOpenText,
  CalendarBlank,
  Camera,
  Check,
  CheckCircle,
  Copy,
  Envelope,
  IdentificationCard,
  LockSimple,
  Phone,
  Target,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { StudentTargetBandControl } from "@/features/student-hub/StudentTargetBandControl";
import {
  updateStudentPortalPreferences,
  updateStudentProfile,
  uploadStudentAvatar,
  type StudentPortalOverview,
  type StudentPortalPreferences,
} from "@/features/student-hub/studentPortalApi";
import { formatBand } from "@/features/student-hub/studentPortalViewModel";
import { ApiMediaImage } from "@/components/ApiMediaImage";
import { supabase } from "@/lib/supabase";
import {
  SETTINGS_INPUT_CLS,
  SETTINGS_PRIMARY_BTN_CLS,
  SETTINGS_READONLY_CLS,
  SETTINGS_SECONDARY_BTN_CLS,
  SettingsBanner,
  SettingsSaveBar,
  SettingsSection,
} from "./SettingsPrimitives";
import type { SettingsTabId } from "./SettingsSidebar";

function splitVietnameseFullName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { lastName: "", firstName: parts[0] ?? "" };
  }
  return {
    lastName: parts.slice(0, -1).join(" "),
    firstName: parts[parts.length - 1] ?? "",
  };
}

interface ProfileTabProps {
  overview: StudentPortalOverview;
  preferences: StudentPortalPreferences;
  emailFallback?: string | null;
  initialOpenAvatar?: boolean;
  onRefreshOverview: () => Promise<void>;
  onPreferencesUpdated: (next: StudentPortalPreferences) => void;
  onSwitchTab: (tab: SettingsTabId) => void;
  onDirtyChange: (dirty: boolean) => void;
}

export function ProfileTab({
  overview,
  preferences,
  emailFallback,
  initialOpenAvatar = false,
  onRefreshOverview,
  onPreferencesUpdated,
  onSwitchTab,
  onDirtyChange,
}: ProfileTabProps) {
  const { profile, metrics, enrollments } = overview;
  const activeCourse = enrollments.find((item) => item.status === "ACTIVE") ?? enrollments[0];

  const initialForm = useMemo(() => {
    const { lastName, firstName } = splitVietnameseFullName(profile.fullName || "");
    return {
      firstName,
      lastName,
      phone: profile.phone ?? "",
      headline: preferences.headline ?? "",
      biography: preferences.biography ?? "",
      language: preferences.language,
    };
  }, [preferences.biography, preferences.headline, preferences.language, profile.fullName, profile.phone]);

  const [firstName, setFirstName] = useState(initialForm.firstName);
  const [lastName, setLastName] = useState(initialForm.lastName);
  const [phone, setPhone] = useState(initialForm.phone);
  const [headline, setHeadline] = useState(initialForm.headline);
  const [biography, setBiography] = useState(initialForm.biography);
  const [language, setLanguage] = useState<"vi" | "en">(initialForm.language);

  const [isSaving, setIsSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [showEmailNote, setShowEmailNote] = useState(false);

  // Avatar state
  const [avatarEditorOpen, setAvatarEditorOpen] = useState(initialOpenAvatar);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    setFirstName(initialForm.firstName);
    setLastName(initialForm.lastName);
    setPhone(initialForm.phone);
    setHeadline(initialForm.headline);
    setBiography(initialForm.biography);
    setLanguage(initialForm.language);
  }, [initialForm]);

  useEffect(() => {
    if (initialOpenAvatar) setAvatarEditorOpen(true);
  }, [initialOpenAvatar]);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  const isDirty = useMemo(
    () =>
      firstName !== initialForm.firstName
      || lastName !== initialForm.lastName
      || phone !== initialForm.phone
      || headline !== initialForm.headline
      || biography !== initialForm.biography
      || language !== initialForm.language,
    [biography, firstName, headline, initialForm, language, lastName, phone],
  );

  useEffect(() => {
    onDirtyChange(isDirty);
    return () => onDirtyChange(false);
  }, [isDirty, onDirtyChange]);

  const handleCopyCode = () => {
    if (!profile.studentCode) return;
    void navigator.clipboard.writeText(profile.studentCode);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleAvatarPick = (file: File | null) => {
    setAvatarNotice(null);
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
    if (!allowed.includes(file.type)) {
      setAvatarNotice({ tone: "error", text: "Chỉ hỗ trợ ảnh PNG, JPG, WebP hoặc GIF." });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarNotice({ tone: "error", text: "Kích thước ảnh tối đa là 5 MB." });
      return;
    }
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleAvatarSave = async () => {
    if (!avatarFile || avatarSaving) return;
    setAvatarSaving(true);
    setAvatarNotice(null);
    try {
      const updated = await uploadStudentAvatar(avatarFile);
      try {
        await supabase.auth.updateUser({ data: { avatar_url: updated.avatarPath } });
      } catch {
        // Non-blocking session metadata sync
      }
      await onRefreshOverview();
      setAvatarFile(null);
      setAvatarPreview(null);
      setAvatarEditorOpen(false);
      setAvatarNotice({ tone: "success", text: "Đã cập nhật ảnh đại diện." });
    } catch (error) {
      setAvatarNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Không thể tải ảnh lên lúc này.",
      });
    } finally {
      setAvatarSaving(false);
    }
  };

  const handleDiscard = () => {
    setFirstName(initialForm.firstName);
    setLastName(initialForm.lastName);
    setPhone(initialForm.phone);
    setHeadline(initialForm.headline);
    setBiography(initialForm.biography);
    setLanguage(initialForm.language);
    setSaveNotice(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isDirty || isSaving) return;
    setSaveNotice(null);

    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedPhone = phone.trim();
    const fullName = `${trimmedLast} ${trimmedFirst}`.trim();

    if (!trimmedFirst) {
      setSaveNotice({ tone: "error", text: "Vui lòng nhập tên học viên." });
      return;
    }
    if (trimmedPhone && !/^[0-9+\s().-]{8,20}$/.test(trimmedPhone)) {
      setSaveNotice({ tone: "error", text: "Số điện thoại chưa đúng định dạng hợp lệ (8–20 ký tự số)." });
      return;
    }

    setIsSaving(true);
    try {
      await updateStudentProfile(fullName, trimmedPhone);
      const savedPrefs = await updateStudentPortalPreferences({
        ...preferences,
        headline: headline.trim(),
        biography: biography.trim(),
        language,
      });
      onPreferencesUpdated(savedPrefs);
      try {
        await supabase.auth.updateUser({
          data: {
            full_name: fullName,
            phone: trimmedPhone,
            headline: savedPrefs.headline,
            biography: savedPrefs.biography,
            language: savedPrefs.language,
          },
        });
      } catch {
        // Non-blocking auth metadata sync
      }
      await onRefreshOverview();
      setSaveNotice({ tone: "success", text: "Đã lưu thay đổi hồ sơ cá nhân." });
    } catch (error) {
      setSaveNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Không thể lưu thay đổi. Vui lòng thử lại.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const displayEmail = profile.email || emailFallback || "Chưa có email";

  return (
    <div className="space-y-6">
      {/* ProfileHeader */}
      <section className="rounded-xl border border-slate-200/90 dark:border-[#3D333F] bg-white dark:bg-[#221E24] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="h-16 w-16 shrink-0 rounded-xl overflow-hidden bg-gradient-to-br from-[#894C5B] to-[#BE4F74] text-white flex items-center justify-center ring-1 ring-slate-200 dark:ring-[#3D333F]">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt={profile.fullName || "Ảnh đại diện"}
                  className="h-full w-full object-cover"
                />
              ) : profile.avatarPath ? (
                <ApiMediaImage
                  src={profile.avatarPath}
                  alt={profile.fullName || "Ảnh đại diện"}
                  className="h-full w-full object-cover"
                  fallback={<span className="text-xl font-bold">{profile.fullName ? profile.fullName.charAt(0).toUpperCase() : "U"}</span>}
                />
              ) : (
                <span className="text-xl font-bold">
                  {profile.fullName ? profile.fullName.charAt(0).toUpperCase() : "U"}
                </span>
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-[#F5F0F3] truncate">
                {profile.fullName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#A99CA5] truncate">{displayEmail}</p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-200/80 dark:border-[#523440] bg-[#FDF2F6] dark:bg-[#34242E] px-2 py-0.5 tabular-nums font-semibold text-[#9E355A] dark:text-[#F4A6BE] hover:opacity-85 transition-opacity"
                  title="Sao chép mã học viên"
                >
                  <IdentificationCard size={12} weight="bold" />
                  <span>{profile.studentCode}</span>
                  {copiedCode ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                </button>
                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-[#91858F] tabular-nums">
                  <CalendarBlank size={12} />
                  <span>Tham gia {new Date(profile.joinedAt).toLocaleDateString("vi-VN")}</span>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setAvatarEditorOpen((open) => !open);
              setAvatarNotice(null);
            }}
            className={SETTINGS_SECONDARY_BTN_CLS}
          >
            <Camera size={15} weight="bold" />
            <span>{avatarEditorOpen ? "Đóng" : "Thay đổi ảnh đại diện"}</span>
          </button>
        </div>

        {avatarNotice ? <SettingsBanner tone={avatarNotice.tone} message={avatarNotice.text} /> : null}

        {avatarEditorOpen ? (
          <div className="pt-4 border-t border-slate-100 dark:border-[#322934] flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-[#3D333F] bg-slate-50 dark:bg-[#19151B] px-3 flex items-center text-xs text-slate-600 dark:text-[#BEB2BC] truncate">
              {avatarFile ? avatarFile.name : "Chọn ảnh vuông PNG, JPG, WebP hoặc GIF (tối đa 5 MB)"}
            </div>
            <label
              htmlFor="profile-avatar-upload"
              className="h-9 px-3.5 rounded-lg border border-[#BE4F74]/50 text-[#9E355A] dark:text-[#F4A6BE] hover:bg-[#FDF2F6] dark:hover:bg-[#34242E] text-xs font-semibold flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              Chọn tệp
            </label>
            <input
              id="profile-avatar-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              onChange={(event) => {
                handleAvatarPick(event.target.files?.[0] ?? null);
                event.currentTarget.value = "";
              }}
            />
            {avatarFile ? (
              <button
                type="button"
                disabled={avatarSaving}
                onClick={() => {
                  if (avatarPreview) URL.revokeObjectURL(avatarPreview);
                  setAvatarFile(null);
                  setAvatarPreview(null);
                }}
                className={SETTINGS_SECONDARY_BTN_CLS}
              >
                Bỏ chọn
              </button>
            ) : null}
            <button
              type="button"
              disabled={!avatarFile || avatarSaving}
              onClick={() => void handleAvatarSave()}
              className={SETTINGS_PRIMARY_BTN_CLS}
            >
              {avatarSaving ? "Đang tải..." : "Lưu ảnh"}
            </button>
          </div>
        ) : null}
      </section>

      {/* LearningStats */}
      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200/90 dark:border-[#3D333F] bg-white dark:bg-[#221E24] px-4 py-3.5 flex items-center gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FDF2F6] dark:bg-[#34242E] text-[#BE4F74] dark:text-[#F4A6BE]">
            <Target size={18} weight="bold" />
          </span>
          <div>
            <dt className="text-[11px] font-medium text-slate-500 dark:text-[#91858F]">Band hiện tại</dt>
            <dd className="text-sm font-bold text-slate-900 dark:text-[#F5F0F3] tabular-nums">
              {formatBand(profile.currentBand)}
            </dd>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-[#3D333F] bg-white dark:bg-[#221E24] px-4 py-3.5 flex items-center gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FDF2F6] dark:bg-[#34242E] text-[#BE4F74] dark:text-[#F4A6BE]">
            <CheckCircle size={18} weight="bold" />
          </span>
          <div>
            <dt className="text-[11px] font-medium text-slate-500 dark:text-[#91858F]">Lượt làm đã nộp</dt>
            <dd className="text-sm font-bold text-slate-900 dark:text-[#F5F0F3] tabular-nums">
              {metrics.completedAttempts} lượt
            </dd>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSwitchTab("subscriptions")}
          className="rounded-xl border border-slate-200/90 dark:border-[#3D333F] bg-white dark:bg-[#221E24] hover:border-[#BE4F74]/60 px-4 py-3.5 flex items-center gap-3 text-left transition-colors"
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FDF2F6] dark:bg-[#34242E] text-[#BE4F74] dark:text-[#F4A6BE]">
            <BookOpenText size={18} weight="bold" />
          </span>
          <div className="min-w-0">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-[#91858F]">Lớp đang theo học</dt>
            <dd className="text-sm font-bold text-slate-900 dark:text-[#F5F0F3] truncate tabular-nums">
              {activeCourse ? activeCourse.courseCode : "Chưa ghi danh"}
            </dd>
          </div>
        </button>
      </dl>

      {/* ProfileForm */}
      <SettingsSection
        title="Thông tin cá nhân"
        description="Các trường có biểu tượng khóa được quản lý bởi trung tâm và chỉ hiển thị để đối chiếu."
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          {saveNotice ? <SettingsBanner tone={saveNotice.tone} message={saveNotice.text} /> : null}

          {/* Read-only System Identity Group */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-[#BEB2BC]">
                  <Envelope size={13} />
                  <span>Email đăng nhập</span>
                  <LockSimple size={12} className="text-slate-400" aria-label="Chỉ đọc" />
                </span>
                <button
                  type="button"
                  onClick={() => setShowEmailNote((open) => !open)}
                  className="text-xs font-medium text-[#9E355A] dark:text-[#F4A6BE] hover:underline"
                >
                  {showEmailNote ? "Ẩn" : "Yêu cầu đổi?"}
                </button>
              </div>
              <div className={SETTINGS_READONLY_CLS}>{displayEmail}</div>
            </div>

            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-[#BEB2BC] mb-1.5">
                <IdentificationCard size={13} />
                <span>Mã học viên</span>
                <LockSimple size={12} className="text-slate-400" aria-label="Chỉ đọc" />
              </span>
              <div className={`${SETTINGS_READONLY_CLS} tabular-nums`}>{profile.studentCode}</div>
            </div>
          </div>

          {showEmailNote ? (
            <SettingsBanner
              tone="info"
              message="Để bảo vệ học bạ và chứng chỉ, yêu cầu đổi email đăng nhập cần xác thực trực tiếp qua support@theieltsspells.vn."
            />
          ) : null}

          {/* Editable Personal Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-[#322934]">
            <div>
              <label htmlFor="profile-last-name" className="block text-xs font-semibold text-slate-700 dark:text-[#BEB2BC] mb-1.5">
                Họ và tên đệm
              </label>
              <input
                id="profile-last-name"
                type="text"
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value);
                  setSaveNotice(null);
                }}
                placeholder="Nguyễn Hoàng"
                className={SETTINGS_INPUT_CLS}
              />
            </div>

            <div>
              <label htmlFor="profile-first-name" className="block text-xs font-semibold text-slate-700 dark:text-[#BEB2BC] mb-1.5">
                Tên <span className="text-rose-600">*</span>
              </label>
              <input
                id="profile-first-name"
                type="text"
                required
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  setSaveNotice(null);
                }}
                placeholder="Phong"
                className={SETTINGS_INPUT_CLS}
              />
            </div>

            <div>
              <label htmlFor="profile-phone" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-[#BEB2BC] mb-1.5">
                <Phone size={13} />
                <span>Số điện thoại</span>
              </label>
              <input
                id="profile-phone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setSaveNotice(null);
                }}
                placeholder="0912 345 678"
                className={`${SETTINGS_INPUT_CLS} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="profile-language" className="block text-xs font-semibold text-slate-700 dark:text-[#BEB2BC] mb-1.5">
                Ngôn ngữ hiển thị
              </label>
              <select
                id="profile-language"
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value as "vi" | "en");
                  setSaveNotice(null);
                }}
                className={SETTINGS_INPUT_CLS}
              >
                <option value="vi">Tiếng Việt</option>
                <option value="en">English (US)</option>
              </select>
            </div>
          </div>

          {/* Bio & Headline Group */}
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-[#322934]">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="profile-headline" className="text-xs font-semibold text-slate-700 dark:text-[#BEB2BC]">
                  Tiêu đề hồ sơ
                </label>
                <span className="text-[11px] text-slate-400 dark:text-[#91858F] tabular-nums">
                  {headline.length}/60
                </span>
              </div>
              <input
                id="profile-headline"
                type="text"
                maxLength={60}
                value={headline}
                onChange={(e) => {
                  setHeadline(e.target.value);
                  setSaveNotice(null);
                }}
                placeholder="Ví dụ: IELTS Scholar · Target Band 7.5"
                className={SETTINGS_INPUT_CLS}
              />
            </div>

            <div>
              <label htmlFor="profile-biography" className="block text-xs font-semibold text-slate-700 dark:text-[#BEB2BC] mb-1.5">
                Giới thiệu bản thân
              </label>
              <textarea
                id="profile-biography"
                rows={3}
                value={biography}
                onChange={(e) => {
                  setBiography(e.target.value);
                  setSaveNotice(null);
                }}
                placeholder="Chia sẻ ngắn gọn về mục tiêu IELTS và định hướng học tập của bạn..."
                className="w-full rounded-lg border border-slate-200 dark:border-[#3D333F] bg-white dark:bg-[#19151B] p-3 text-[13px] font-medium text-slate-900 dark:text-[#F5F0F3] placeholder:text-slate-400 outline-none focus:border-[#BE4F74] focus:ring-2 focus:ring-[#BE4F74]/15 transition-colors resize-y"
              />
            </div>
          </div>

          <SettingsSaveBar
            isDirty={isDirty}
            isSaving={isSaving}
            onDiscard={handleDiscard}
          />
        </form>
      </SettingsSection>

      {/* IELTS Target Section */}
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F0F3]">Mục tiêu IELTS</h2>
          <p className="text-xs text-slate-500 dark:text-[#A99CA5] mt-0.5">
            Cập nhật band điểm mục tiêu để điều chỉnh lộ trình và gợi ý khóa học.
          </p>
        </div>
        <StudentTargetBandControl />
      </section>
    </div>
  );
}
