"use client";

import { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import {
  Bell,
  CalendarBlank,
  Check,
  CheckCircle,
  Copy,
  Envelope,
  Eye,
  EyeSlash,
  Headphones,
  IdentificationCard,
  Laptop,
  Lock,
  Microphone,
  PencilSimpleLine,
  Phone,
  ShieldCheck,
  Sliders,
  Target,
  User,
  WarningCircle,
  ArrowRight,
  BookOpenText,
  Camera,
  Info,
} from "@phosphor-icons/react";
import { useStudentPortal } from "@/features/student-hub/StudentPortalProvider";
import { StudentTargetBandControl } from "@/features/student-hub/StudentTargetBandControl";
import { formatBand } from "@/features/student-hub/studentPortalViewModel";
import { useStudentSession } from "@/features/student-auth/StudentSessionProvider";
import { supabase } from "@/lib/supabase";
import { apiAssetUrl, apiFetch } from "@/lib/api";
import {
  getStudentPortalPreferences,
  updateStudentPortalPreferences,
  updateStudentProfile,
  uploadStudentAvatar,
  type StudentPortalPreferences,
} from "@/features/student-hub/studentPortalApi";

type TabId =
  | "profile"
  | "subscriptions"
  | "security"
  | "preferences"
  | "notifications"
  | "privacy";

interface NotificationConfig {
  upcomingClassReminder: boolean;
  assignmentDeadlineReminder: boolean;
  gradingCompletedAlert: boolean;
  weeklyProgressDigest: boolean;
  browserSoundAlert: boolean;
}

const DEFAULT_NOTIFICATIONS: NotificationConfig = {
  upcomingClassReminder: true,
  assignmentDeadlineReminder: true,
  gradingCompletedAlert: true,
  weeklyProgressDigest: true,
  browserSoundAlert: false,
};

const INPUT_CLS =
  "w-full h-10 rounded-lg border border-slate-200 dark:border-[#403640] bg-slate-50/60 dark:bg-[#1A161C] px-3.5 text-[13px] font-medium text-slate-900 dark:text-[#F5F0F3] placeholder:text-slate-400 outline-none focus:border-[#BE4F74] focus:bg-white dark:focus:bg-[#221E24] focus:ring-2 focus:ring-[#BE4F74]/15 transition-all";
const LABEL_CLS = "block text-xs font-semibold text-slate-700 dark:text-[#BEB2BC] mb-1.5";
const PRIMARY_BTN_CLS =
  "h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#BE4F74] hover:bg-[#A83E5E] px-5 text-[13px] font-semibold text-white shadow-xs active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed";
const SECTION_CARD_CLS = "rounded-lg border border-slate-200 dark:border-[#403640] bg-slate-50/50 dark:bg-[#1E1821]";

export default function StudentSettingsPage() {
  const { data, loading, refresh } = useStudentPortal();
  const { session, signOut } = useStudentSession();

  const [activeTab, setActiveTab] = useState<TabId>("profile");

  // Profile form state (Udemy style: First Name, Last Name, Headline, Biography, Language)
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [headline, setHeadline] = useState("");
  const [biography, setBiography] = useState("");
  const [language, setLanguage] = useState<"vi" | "en">("vi");
  const [phone, setPhone] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSuccessMsg, setProfileSuccessMsg] = useState<string | null>(null);
  const [profileErrorMsg, setProfileErrorMsg] = useState<string | null>(null);

  // Photo & summary state
  const [showAvatarPanel, setShowAvatarPanel] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [avatarSuccessMsg, setAvatarSuccessMsg] = useState<string | null>(null);
  const [avatarErrorMsg, setAvatarErrorMsg] = useState<string | null>(null);

  // Password state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordSuccessMsg, setPasswordSuccessMsg] = useState<string | null>(null);
  const [passwordErrorMsg, setPasswordErrorMsg] = useState<string | null>(null);

  // Forgot password request state
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotSuccess, setForgotSuccess] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);

  // Email edit info modal state
  const [showEmailEditNotice, setShowEmailEditNotice] = useState(false);

  // Notification state
  const [notifications, setNotifications] = useState<NotificationConfig>(DEFAULT_NOTIFICATIONS);
  const [notificationSaved, setNotificationSaved] = useState(false);
  const [notificationSaving, setNotificationSaving] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [notificationReloadKey, setNotificationReloadKey] = useState(0);

  // Exam preference state
  const [defaultPracticeSkill, setDefaultPracticeSkill] = useState<"READING" | "LISTENING" | "WRITING" | "SPEAKING">("READING");
  const [examFontSize, setExamFontSize] = useState<"sm" | "md" | "lg">("md");
  const [autoSaveAnswers, setAutoSaveAnswers] = useState(true);
  const [countdownWarning, setCountdownWarning] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [prefSaved, setPrefSaved] = useState(false);

  // Privacy toggles
  const [showProfileToClass, setShowProfileToClass] = useState(true);
  const [showLeaderboardScore, setShowLeaderboardScore] = useState(true);
  const [allowTeacherFeedbackShare, setAllowTeacherFeedbackShare] = useState(true);
  const [privacySaved, setPrivacySaved] = useState(false);
  const [preferencesLoading, setPreferencesLoading] = useState(true);
  const [preferencesSaving, setPreferencesSaving] = useState(false);
  const [preferencesError, setPreferencesError] = useState("");
  const [preferencesReloadKey, setPreferencesReloadKey] = useState(0);

  // Sync initial profile values
  useEffect(() => {
    if (data?.profile) {
      const full = (data.profile.fullName || "").trim();
      const parts = full.split(" ");
      if (parts.length > 1) {
        setFirstName(parts[parts.length - 1]);
        setLastName(parts.slice(0, -1).join(" "));
      } else {
        setFirstName(full);
        setLastName("");
      }
      setPhone(data.profile.phone || "");
    }
  }, [data?.profile]);

  useEffect(() => {
    let active = true;
    setPreferencesLoading(true);
    setPreferencesError("");
    void getStudentPortalPreferences()
      .then((value) => { if (active) applyPreferences(value); })
      .catch((reason) => { if (active) setPreferencesError(reason instanceof Error ? reason.message : "Không tải được cài đặt đồng bộ."); })
      .finally(() => { if (active) setPreferencesLoading(false); });
    return () => { active = false; };
  }, [preferencesReloadKey]);

  useEffect(() => {
    const requestedTab = new URLSearchParams(window.location.search).get("tab");
    if (requestedTab === "photo") {
      setActiveTab("profile");
      setShowAvatarPanel(true);
      return;
    }
    if (
      requestedTab &&
      [
        "profile",
        "security",
        "subscriptions",
        "privacy",
        "notifications",
        "preferences",
      ].includes(requestedTab)
    ) {
      setActiveTab(requestedTab as TabId);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  useEffect(() => {
    let active = true;
    setNotificationSaving(true);
    setNotificationError("");
    void apiFetch<NotificationConfig>("/student/notifications/preferences")
      .then((value) => {
        if (active) {
          setNotifications((curr) => ({ ...curr, ...value }));
        }
      })
      .catch((reason) => { if (active) setNotificationError(reason instanceof Error ? reason.message : "Không tải được cài đặt thông báo."); })
      .finally(() => { if (active) setNotificationSaving(false); });
    return () => {
      active = false;
    };
  }, [notificationReloadKey]);

  const profile = data?.profile;
  const activeCourse = data?.enrollments?.find((e) => e.status === "ACTIVE") ?? data?.enrollments?.[0];

  const handleCopyCode = () => {
    if (profile?.studentCode) {
      void navigator.clipboard.writeText(profile.studentCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  function switchTab(id: TabId) {
    setActiveTab(id);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", id);
    window.history.replaceState(null, "", url.toString());
  }

  function preferenceSnapshot(overrides: Partial<StudentPortalPreferences> = {}): StudentPortalPreferences {
    return {
      headline, biography, language, showProfileToClass, showLeaderboardScore,
      allowTeacherFeedbackShare, defaultPracticeSkill, examFontSize, autoSaveAnswers,
      countdownWarning, focusMode, ...overrides,
    };
  }

  function applyPreferences(value: StudentPortalPreferences) {
    setHeadline(value.headline);
    setBiography(value.biography);
    setLanguage(value.language);
    setShowProfileToClass(value.showProfileToClass);
    setShowLeaderboardScore(value.showLeaderboardScore);
    setAllowTeacherFeedbackShare(value.allowTeacherFeedbackShare);
    setDefaultPracticeSkill(value.defaultPracticeSkill);
    setExamFontSize(value.examFontSize);
    setAutoSaveAnswers(value.autoSaveAnswers);
    setCountdownWarning(value.countdownWarning);
    setFocusMode(value.focusMode);
  }

  async function savePreferences(next: StudentPortalPreferences, section: "privacy" | "practice") {
    if (preferencesSaving) return;
    const previous = preferenceSnapshot();
    applyPreferences(next);
    setPreferencesSaving(true);
    setPreferencesError("");
    try {
      applyPreferences(await updateStudentPortalPreferences(next));
      if (section === "privacy") setPrivacySaved(true);
      else setPrefSaved(true);
      setTimeout(() => section === "privacy" ? setPrivacySaved(false) : setPrefSaved(false), 2000);
    } catch (reason) {
      applyPreferences(previous);
      setPreferencesError(reason instanceof Error ? reason.message : "Không thể lưu cài đặt đồng bộ.");
    } finally {
      setPreferencesSaving(false);
    }
  }

  // Handle Save Profile
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSuccessMsg(null);
    setProfileErrorMsg(null);

    const combinedName = `${lastName} ${firstName}`.trim();
    if (!combinedName) {
      setProfileErrorMsg("Vui lòng nhập họ và tên của bạn.");
      return;
    }

    setIsSavingProfile(true);
    setPreferencesSaving(true);
    try {
      await updateStudentProfile(combinedName, phone.trim());
      applyPreferences(await updateStudentPortalPreferences(preferenceSnapshot({
        headline: headline.trim(), biography: biography.trim(), language,
      })));

      try {
        await supabase.auth.updateUser({
          data: {
            full_name: combinedName,
            phone: phone.trim(),
            headline: headline.trim(),
            biography: biography.trim(),
            language,
          },
        });
      } catch {
        // Suppress session error
      }

      await refresh();
      setProfileSuccessMsg("Thông tin hồ sơ cá nhân đã được lưu thành công.");
      setTimeout(() => setProfileSuccessMsg(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Không thể cập nhật hồ sơ. Vui lòng thử lại.";
      setProfileErrorMsg(msg);
    } finally {
      setIsSavingProfile(false);
      setPreferencesSaving(false);
    }
  };

  const handleAvatarSelection = (file: File | null) => {
    setAvatarSuccessMsg(null);
    setAvatarErrorMsg(null);
    if (!file) return;
    setAvatarFile(null);
    setAvatarPreview(null);

    const supportedTypes = ["image/png", "image/jpeg", "image/webp", "image/gif"];
    if (!supportedTypes.includes(file.type)) {
      setAvatarErrorMsg("Vui lòng chọn ảnh PNG, JPG, WebP hoặc GIF.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarErrorMsg("Ảnh đại diện không được vượt quá 5 MB.");
      return;
    }

    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSaveAvatar = async () => {
    if (!avatarFile) return;
    setIsSavingAvatar(true);
    setAvatarSuccessMsg(null);
    setAvatarErrorMsg(null);
    try {
      const updated = await uploadStudentAvatar(avatarFile);
      try {
        await supabase.auth.updateUser({ data: { avatar_url: updated.avatarPath } });
      } catch {
        // Suppress
      }
      await refresh();
      setAvatarFile(null);
      setAvatarPreview(null);
      setShowAvatarPanel(false);
      setAvatarSuccessMsg("Ảnh đại diện đã được cập nhật thành công.");
      setTimeout(() => setAvatarSuccessMsg(null), 4000);
    } catch (err: unknown) {
      setAvatarErrorMsg(err instanceof Error ? err.message : "Không thể cập nhật ảnh đại diện. Vui lòng thử lại.");
    } finally {
      setIsSavingAvatar(false);
    }
  };

  // Password strength calculation
  const passwordCriteria = useMemo(() => {
    return {
      length: newPassword.length >= 8,
      caseMix: /[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword),
      number: /[0-9]/.test(newPassword),
      special: /[^A-Za-z0-9]/.test(newPassword),
    };
  }, [newPassword]);

  const passwordStrengthScore = useMemo(() => {
    if (!newPassword) return 0;
    let score = 0;
    if (passwordCriteria.length) score++;
    if (passwordCriteria.caseMix) score++;
    if (passwordCriteria.number) score++;
    if (passwordCriteria.special) score++;
    return score;
  }, [newPassword, passwordCriteria]);

  // Handle Change Password
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordSuccessMsg(null);
    setPasswordErrorMsg(null);

    if (newPassword.length < 8) {
      setPasswordErrorMsg("Mật khẩu mới phải có ít nhất 8 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordErrorMsg("Mật khẩu xác nhận không khớp với mật khẩu mới.");
      return;
    }

    setIsChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setPasswordErrorMsg(error.message || "Không thể cập nhật mật khẩu. Vui lòng thử lại.");
      } else {
        setPasswordSuccessMsg("Mật khẩu đã được thay đổi thành công! Vui lòng ghi nhớ mật khẩu mới.");
        setNewPassword("");
        setConfirmPassword("");
        setTimeout(() => setPasswordSuccessMsg(null), 5000);
      }
    } catch {
      setPasswordErrorMsg("Đã xảy ra sự cố khi đổi mật khẩu. Vui lòng kiểm tra lại kết nối.");
    } finally {
      setIsChangingPassword(false);
    }
  };

  // Handle Forgot Password Email Send
  const handleSendForgotPassword = async () => {
    const userEmail = profile?.email || session?.user?.email;
    if (!userEmail) {
      setForgotError("Không tìm thấy địa chỉ email của tài khoản.");
      return;
    }

    setForgotSending(true);
    setForgotSuccess(false);
    setForgotError(null);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(userEmail, {
        redirectTo: typeof window !== "undefined" ? `${window.location.origin}/auth/reset-password` : undefined,
      });
      if (error) throw error;
      setForgotSuccess(true);
      setTimeout(() => setForgotSuccess(false), 8000);
    } catch (err: unknown) {
      setForgotError(err instanceof Error ? err.message : "Không thể gửi email khôi phục lúc này.");
    } finally {
      setForgotSending(false);
    }
  };

  // Toggle Notification setting
  const handleToggleNotif = async (key: keyof NotificationConfig) => {
    if (notificationSaving) return;
    const previous = notifications;
    const next = { ...previous, [key]: !previous[key] };
    setNotifications(next);
    setNotificationSaving(true);
    setNotificationError("");
    try {
      const saved = await apiFetch<NotificationConfig>("/student/notifications/preferences", {
        method: "PATCH",
        body: JSON.stringify(next),
      });
      setNotifications((curr) => ({ ...curr, ...saved }));
      setNotificationSaved(true);
      setTimeout(() => setNotificationSaved(false), 2000);
    } catch (reason) {
      setNotifications(previous);
      setNotificationError(reason instanceof Error ? reason.message : "Không thể lưu cài đặt thông báo.");
    } finally {
      setNotificationSaving(false);
    }
  };

  if (loading || !data || preferencesLoading) {
    return (
      <div className="mx-auto w-full max-w-[1140px] px-4 pt-1 pb-10 sm:px-6 sm:pt-2 animate-pulse [font-family:var(--font-body)]" role="status" aria-label="Đang tải hồ sơ của tôi">
        <div className="border border-slate-200 dark:border-[#403640] bg-white dark:bg-[#221E24] rounded-xl shadow-xs flex flex-col md:flex-row min-h-[600px] overflow-hidden">
          <div className="w-full md:w-[248px] border-r border-slate-200 dark:border-[#403640] p-6 space-y-4">
            <div className="w-16 h-16 rounded-lg bg-slate-200 dark:bg-slate-800 mx-auto" />
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-md w-3/4 mx-auto" />
            <div className="space-y-2 pt-4">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-9 bg-slate-100 dark:bg-slate-800/60 rounded-lg" />
              ))}
            </div>
          </div>
          <div className="flex-1 p-7 space-y-4">
            <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded-md w-1/3" />
            <div className="h-24 bg-slate-100 dark:bg-slate-800/60 rounded-lg" />
            <div className="h-10 bg-slate-100 dark:bg-slate-800/60 rounded-lg" />
            <div className="h-10 bg-slate-100 dark:bg-slate-800/60 rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  // Sidebar navigation menu items
  const SIDEBAR_TABS = [
    { id: "profile" as const, label: "Hồ sơ của tôi", en: "My Profile", icon: User },
    { id: "subscriptions" as const, label: "Khóa học & Gói học", en: "Subscriptions", icon: BookOpenText },
    { id: "security" as const, label: "Bảo mật tài khoản", en: "Account Security", icon: Lock },
    { id: "preferences" as const, label: "Tùy chọn luyện thi", en: "Practice Settings", icon: Sliders },
    { id: "notifications" as const, label: "Tùy chọn thông báo", en: "Notification Preferences", icon: Bell },
    { id: "privacy" as const, label: "Quyền riêng tư", en: "Privacy", icon: ShieldCheck },
  ];

  return (
    <div className="w-full [font-family:var(--font-body)] text-slate-900 dark:text-[#F5F0F3] pt-0.5 pb-10 sm:pt-1 sm:pb-12">
      <div className="mx-auto w-full max-w-[1140px] px-4 sm:px-6">
        {/* Main Clean 2-Column Settings Shell */}
        <div className="border border-slate-200 dark:border-[#403640] bg-white dark:bg-[#221E24] rounded-xl shadow-xs flex flex-col md:flex-row overflow-hidden min-h-[640px]">
          
          {/* ===================================================================
              LEFT SIDEBAR: SQUARE & CRISP
          =================================================================== */}
          <aside className="w-full md:w-[248px] shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-[#403640] bg-slate-50/70 dark:bg-[#1E1921] flex flex-col justify-between">
            <div>
              {/* User Avatar & Info */}
              <div className="pt-6 pb-4 px-5 text-center border-b border-slate-200/80 dark:border-[#403640]">
                <div className="relative mx-auto w-16 h-16 rounded-lg overflow-hidden bg-gradient-to-br from-[#894C5B] to-[#BE4F74] text-white flex items-center justify-center ring-1 ring-slate-200 dark:ring-[#403640] shadow-xs">
                  {profile?.avatarPath ? (
                    <img
                      src={apiAssetUrl(profile.avatarPath)}
                      alt={profile?.fullName || "Avatar"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xl font-bold">
                      {profile?.fullName
                        ? profile.fullName
                            .split(" ")
                            .map((n) => n[0])
                            .slice(-2)
                            .join("")
                            .toUpperCase()
                        : "U"}
                    </span>
                  )}
                </div>

                <h2 className="mt-3 text-sm font-bold text-slate-900 dark:text-[#F5F0F3] truncate">
                  {profile?.fullName || "Học viên The IELTS Spells"}
                </h2>

                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#BEB2BC] truncate">
                  {profile?.email || session?.user?.email || "Chưa có email"}
                </p>
              </div>

              {/* Navigation Tabs */}
              <nav className="p-2.5" aria-label="Danh mục hồ sơ của tôi">
                <ul className="space-y-1">
                  {SIDEBAR_TABS.map((item) => {
                    const isActive = activeTab === item.id;
                    const IconComp = item.icon;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => switchTab(item.id)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 text-[13px] rounded-lg transition-colors text-left ${
                            isActive
                              ? "bg-[#BE4F74] text-white font-semibold shadow-2xs"
                              : "text-slate-600 dark:text-[#BEB2BC] hover:bg-slate-200/60 dark:hover:bg-[#2C2630] hover:text-slate-900 dark:hover:text-[#F5F0F3] font-medium"
                          }`}
                        >
                          <IconComp size={16} weight={isActive ? "fill" : "regular"} className="shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </div>

            {/* Quick Support */}
            <div className="p-4 border-t border-slate-200/80 dark:border-[#403640] text-center text-xs text-slate-500 dark:text-[#91858F]">
              <span>Cần trợ giúp? </span>
              <a href="mailto:support@theieltsspells.vn" className="font-semibold text-[#BE4F74] dark:text-[#E17A9B] hover:underline">
                Liên hệ hỗ trợ
              </a>
            </div>
          </aside>

          {/* ===================================================================
              RIGHT CONTENT AREA
          =================================================================== */}
          <section className="flex-1 p-6 sm:p-9 bg-white dark:bg-[#221E24] overflow-y-auto">
            {preferencesError && (
              <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-semibold text-red-800">
                <span>{preferencesError}</span>
                <button type="button" onClick={() => setPreferencesReloadKey((value) => value + 1)} className="min-h-11 rounded-lg px-3 font-bold hover:bg-red-100">Thử lại</button>
              </div>
            )}
            
            {/* ===================================================================
                TAB 1: HỒ SƠ CỦA TÔI
            =================================================================== */}
            {activeTab === "profile" && (
              <div className="max-w-3xl space-y-6 animate-in fade-in duration-150">
                <header className="border-b border-slate-200 dark:border-[#403640] pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200/80 dark:border-[#523440] bg-rose-50 dark:bg-[#34242E] text-[#BE4F74] dark:text-[#E17A9B]">
                      <User size={17} weight="bold" />
                    </span>
                    <div>
                      <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-[#F5F0F3]">
                        Hồ sơ của tôi
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC]">
                        Quản lý thông tin cá nhân, ảnh đại diện và mục tiêu IELTS của bạn.
                      </p>
                    </div>
                  </div>
                </header>

                {/* Top Summary Card (Square & Crisp) */}
                <div className={`${SECTION_CARD_CLS} p-4 sm:p-5 space-y-4`}>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="relative h-14 w-14 shrink-0 rounded-lg overflow-hidden bg-gradient-to-br from-[#894C5B] to-[#BE4F74] text-white flex items-center justify-center ring-1 ring-slate-200 dark:ring-[#403640] shadow-xs">
                        {avatarPreview || profile?.avatarPath ? (
                          <img
                            src={avatarPreview || apiAssetUrl(profile?.avatarPath || "")}
                            alt={profile?.fullName || "Ảnh đại diện"}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-lg font-bold">
                            {profile?.fullName ? profile.fullName.charAt(0).toUpperCase() : "U"}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <h2 className="text-base font-bold text-slate-900 dark:text-[#F5F0F3] truncate">
                          {profile?.fullName || "Học viên The IELTS Spells"}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-[#BEB2BC] truncate">
                          {profile?.email || session?.user?.email || "Chưa có email"}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                          {profile?.studentCode && (
                            <button
                              type="button"
                              onClick={handleCopyCode}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-[#523440] bg-rose-50 dark:bg-[#34242E] px-2 py-0.5 tabular-nums font-semibold text-[#894C5B] dark:text-[#E17A9B] hover:opacity-85 transition"
                              title="Sao chép mã học viên"
                            >
                              <IdentificationCard size={12} weight="bold" />
                              <span>{profile.studentCode}</span>
                              {copiedCode ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                            </button>
                          )}
                          {profile?.phone && (
                            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-[#BEB2BC] font-medium tabular-nums">
                              <span>{profile.phone}</span>
                              <CheckCircle size={13} weight="fill" className="text-emerald-500" />
                            </span>
                          )}
                          {profile?.joinedAt && (
                            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-[#91858F] tabular-nums">
                              <CalendarBlank size={12} />
                              <span>Tham gia {new Date(profile.joinedAt).toLocaleDateString("vi-VN")}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowAvatarPanel((prev) => !prev);
                        setAvatarErrorMsg(null);
                      }}
                      className="inline-flex items-center justify-center gap-2 self-start sm:self-center h-9 px-3.5 rounded-lg border border-slate-200 dark:border-[#403640] bg-white dark:bg-[#221E24] hover:border-[#BE4F74] hover:text-[#BE4F74] text-xs font-semibold text-slate-800 dark:text-[#F5F0F3] transition-all shrink-0 shadow-2xs"
                    >
                      <Camera size={15} weight="bold" />
                      <span>{showAvatarPanel ? "Đóng chỉnh ảnh" : "Thay đổi ảnh đại diện"}</span>
                    </button>
                  </div>

                  {avatarSuccessMsg && (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/90 dark:bg-emerald-950/40 dark:border-emerald-800 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                      <CheckCircle size={16} weight="fill" className="text-emerald-600 shrink-0" />
                      <span>{avatarSuccessMsg}</span>
                    </div>
                  )}

                  {avatarErrorMsg && (
                    <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/90 dark:bg-rose-950/40 dark:border-rose-800 px-3.5 py-2 text-xs font-semibold text-rose-900 dark:text-rose-300">
                      <WarningCircle size={16} weight="fill" className="text-rose-600 shrink-0" />
                      <span>{avatarErrorMsg}</span>
                    </div>
                  )}

                  {showAvatarPanel && (
                    <div className="pt-3 border-t border-slate-200 dark:border-[#403640] flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <div className="flex-1 h-9 border border-slate-200 dark:border-[#403640] bg-white dark:bg-[#221E24] px-3 flex items-center text-xs text-slate-700 dark:text-[#F5F0F3] rounded-lg truncate">
                        {avatarFile ? avatarFile.name : "Chọn ảnh PNG, JPG, WebP hoặc GIF (tối đa 5 MB)"}
                      </div>
                      <label
                        htmlFor="photo-file-input"
                        className="h-9 px-3.5 border border-[#BE4F74] text-[#BE4F74] dark:border-[#E17A9B] dark:text-[#E17A9B] font-semibold text-xs flex items-center justify-center cursor-pointer hover:bg-rose-50 dark:hover:bg-[#34242E] rounded-lg transition-all shrink-0"
                      >
                        Chọn tệp ảnh
                      </label>
                      <input
                        id="photo-file-input"
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        onChange={(e) => {
                          handleAvatarSelection(e.target.files?.[0] || null);
                          e.currentTarget.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={handleSaveAvatar}
                        disabled={!avatarFile || isSavingAvatar}
                        className="h-9 px-4 rounded-lg bg-[#BE4F74] hover:bg-[#A83E5E] text-white text-xs font-semibold shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                      >
                        {isSavingAvatar ? "Đang lưu..." : "Lưu ảnh"}
                      </button>
                    </div>
                  )}
                </div>

                {/* Compact Academic Metrics Strip */}
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className={`${SECTION_CARD_CLS} px-4 py-3 flex items-center gap-3`}>
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200/70 dark:border-[#523440] bg-rose-50 dark:bg-[#34242E] text-[#BE4F74] dark:text-[#E17A9B]">
                      <Target size={17} weight="bold" />
                    </span>
                    <div>
                      <dt className="text-[11px] font-semibold text-slate-500 dark:text-[#91858F]">Band hiện tại</dt>
                      <dd className="text-sm font-bold text-slate-900 dark:text-[#F5F0F3] tabular-nums">
                        {formatBand(profile?.currentBand ?? null)}
                      </dd>
                    </div>
                  </div>

                  <div className={`${SECTION_CARD_CLS} px-4 py-3 flex items-center gap-3`}>
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200/70 dark:border-[#523440] bg-rose-50 dark:bg-[#34242E] text-[#BE4F74] dark:text-[#E17A9B]">
                      <CheckCircle size={17} weight="bold" />
                    </span>
                    <div>
                      <dt className="text-[11px] font-semibold text-slate-500 dark:text-[#91858F]">Lượt làm đã nộp</dt>
                      <dd className="text-sm font-bold text-slate-900 dark:text-[#F5F0F3] tabular-nums">
                        {data.metrics.completedAttempts} lượt
                      </dd>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => switchTab("subscriptions")}
                    className={`${SECTION_CARD_CLS} hover:border-[#BE4F74] px-4 py-3 flex items-center gap-3 text-left transition-colors`}
                  >
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200/70 dark:border-[#523440] bg-rose-50 dark:bg-[#34242E] text-[#BE4F74] dark:text-[#E17A9B]">
                      <BookOpenText size={17} weight="bold" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold text-slate-500 dark:text-[#91858F]">Lớp đang theo học</dt>
                      <dd className="text-sm font-bold text-slate-900 dark:text-[#F5F0F3] truncate tabular-nums">
                        {activeCourse ? activeCourse.courseCode : "Chưa ghi danh"}
                      </dd>
                    </div>
                  </button>
                </dl>

                {profileSuccessMsg && (
                  <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/90 dark:bg-emerald-950/40 dark:border-emerald-800 px-4 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                    <CheckCircle size={17} weight="fill" className="text-emerald-600 shrink-0" />
                    <span>{profileSuccessMsg}</span>
                  </div>
                )}

                {profileErrorMsg && (
                  <div className="flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50/90 dark:bg-rose-950/40 dark:border-rose-800 px-4 py-2.5 text-xs font-semibold text-rose-900 dark:text-rose-300">
                    <WarningCircle size={17} weight="fill" className="text-rose-600 shrink-0" />
                    <span>{profileErrorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  {/* First Name & Last Name */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="student-last-name" className={LABEL_CLS}>
                        Họ và tên đệm
                      </label>
                      <input
                        id="student-last-name"
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Nguyễn Văn"
                        className={INPUT_CLS}
                      />
                    </div>

                    <div>
                      <label htmlFor="student-first-name" className={LABEL_CLS}>
                        Tên <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="student-first-name"
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="Phong"
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>

                  {/* Email (read-only) & Phone (editable) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-[#BEB2BC]">
                          <Envelope size={14} weight="bold" />
                          <span>Email</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowEmailEditNotice((prev) => !prev)}
                          className="text-xs font-semibold text-[#BE4F74] dark:text-[#E17A9B] hover:underline"
                        >
                          {showEmailEditNotice ? "Ẩn lưu ý" : "Đổi email?"}
                        </button>
                      </div>
                      <div className="h-10 border border-slate-200 dark:border-[#403640] bg-slate-100/80 dark:bg-[#19151C] px-3.5 flex items-center text-[13px] font-medium text-slate-600 dark:text-[#BEB2BC] rounded-lg truncate">
                        {profile?.email || session?.user?.email || "Chưa có email"}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="student-phone" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-[#BEB2BC] mb-1.5">
                        <Phone size={14} weight="bold" />
                        <span>Số điện thoại</span>
                      </label>
                      <input
                        id="student-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0912 345 678"
                        className={`${INPUT_CLS} tabular-nums`}
                      />
                    </div>
                  </div>

                  {showEmailEditNotice && (
                    <div className="p-3 border border-rose-200 bg-rose-50/70 dark:bg-rose-950/30 dark:border-rose-900 text-xs text-rose-950 dark:text-rose-200 rounded-lg flex items-start gap-2.5">
                      <Info size={16} weight="fill" className="text-rose-600 shrink-0 mt-0.5" />
                      <p className="leading-relaxed">
                        Để bảo vệ học bạ và chứng chỉ, việc đổi email cần xác thực qua trung tâm. Vui lòng liên hệ <a href="mailto:support@theieltsspells.vn" className="underline font-bold">support@theieltsspells.vn</a>.
                      </p>
                    </div>
                  )}

                  {/* Headline & Language */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="student-headline" className="text-xs font-semibold text-slate-700 dark:text-[#BEB2BC]">
                          Tiêu đề hồ sơ
                        </label>
                        <span className="text-[11px] text-slate-400 dark:text-[#91858F] tabular-nums">
                          {headline.length}/60
                        </span>
                      </div>
                      <input
                        id="student-headline"
                        type="text"
                        maxLength={60}
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        placeholder="IELTS Scholar · Target Band 7.5+"
                        className={INPUT_CLS}
                      />
                    </div>

                    <div>
                      <label htmlFor="student-language" className={LABEL_CLS}>
                        Ngôn ngữ hiển thị
                      </label>
                      <select
                        id="student-language"
                        value={language}
                        onChange={(e) => setLanguage(e.target.value as "vi" | "en")}
                        className={INPUT_CLS}
                      >
                        <option value="vi">Tiếng Việt</option>
                        <option value="en">English (US)</option>
                      </select>
                    </div>
                  </div>

                  {/* Biography */}
                  <div>
                    <label htmlFor="student-biography" className={LABEL_CLS}>
                      Giới thiệu bản thân
                    </label>

                    <div className="border border-slate-200 dark:border-[#403640] rounded-lg bg-slate-50/60 dark:bg-[#1A161C] overflow-hidden focus-within:border-[#BE4F74] focus-within:bg-white dark:focus-within:bg-[#221E24] focus-within:ring-2 focus-within:ring-[#BE4F74]/15 transition-all">
                      <div className="flex items-center gap-1 border-b border-slate-200/80 dark:border-[#403640] bg-slate-100/70 dark:bg-[#221E24] px-2.5 py-1">
                        <button
                          type="button"
                          onClick={() => setBiography((prev) => prev ? `**${prev}**` : "**Văn bản in đậm**")}
                          title="In đậm (Bold)"
                          className="w-6 h-6 flex items-center justify-center font-bold text-xs text-[#BE4F74] dark:text-[#E17A9B] hover:bg-white dark:hover:bg-[#2C2630] rounded"
                        >
                          B
                        </button>
                        <button
                          type="button"
                          onClick={() => setBiography((prev) => prev ? `*${prev}*` : "*Văn bản in nghiêng*")}
                          title="In nghiêng (Italic)"
                          className="w-6 h-6 flex items-center justify-center italic text-xs text-[#BE4F74] dark:text-[#E17A9B] hover:bg-white dark:hover:bg-[#2C2630] rounded"
                        >
                          I
                        </button>
                      </div>

                      <textarea
                        id="student-biography"
                        rows={3}
                        value={biography}
                        onChange={(e) => setBiography(e.target.value)}
                        placeholder="Chia sẻ ngắn gọn về mục tiêu và định hướng học tập của bạn..."
                        className="w-full p-3 text-[13px] font-medium text-slate-900 dark:text-[#F5F0F3] placeholder:text-slate-400 bg-transparent outline-none resize-y"
                      />
                    </div>
                  </div>

                  {/* Submit Button */}
                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={isSavingProfile}
                      className={PRIMARY_BTN_CLS}
                    >
                      <Check size={15} weight="bold" />
                      <span>{isSavingProfile ? "Đang cập nhật..." : "Cập nhật thông tin"}</span>
                    </button>
                  </div>
                </form>

                {/* Target Band Control integrated directly inside Hồ sơ của tôi */}
                <div className="pt-4 border-t border-slate-200 dark:border-[#403640]">
                  <StudentTargetBandControl />
                </div>
              </div>
            )}

            {/* ===================================================================
                TAB 3: BẢO MẬT TÀI KHOẢN
            =================================================================== */}
            {activeTab === "security" && (
              <div className="max-w-3xl space-y-6 animate-in fade-in duration-150">
                <header className="border-b border-slate-200 dark:border-[#403640] pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200/80 dark:border-[#523440] bg-rose-50 dark:bg-[#34242E] text-[#BE4F74] dark:text-[#E17A9B]">
                      <Lock size={17} weight="bold" />
                    </span>
                    <div>
                      <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-[#F5F0F3]">
                        Bảo mật tài khoản
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC]">
                        Đổi mật khẩu, xác thực đa yếu tố và quản lý phiên đăng nhập.
                      </p>
                    </div>
                  </div>
                </header>

                <div className="space-y-6">
                  {/* Password Change Form */}
                  <form onSubmit={handleChangePassword} className="space-y-4 max-w-xl">
                    <h2 className="text-xs font-semibold text-slate-700 dark:text-[#BEB2BC]">
                      Đổi mật khẩu
                    </h2>

                    {passwordSuccessMsg && (
                      <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/90 dark:bg-emerald-950/40 dark:border-emerald-800 px-4 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                        <CheckCircle size={17} weight="fill" className="text-emerald-600 shrink-0" />
                        <span>{passwordSuccessMsg}</span>
                      </div>
                    )}

                    {passwordErrorMsg && (
                      <div className="flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50/90 dark:bg-rose-950/40 dark:border-rose-800 px-4 py-2.5 text-xs font-semibold text-rose-900 dark:text-rose-300">
                        <WarningCircle size={17} weight="fill" className="text-rose-600 shrink-0" />
                        <span>{passwordErrorMsg}</span>
                      </div>
                    )}

                    {/* New Password */}
                    <div>
                      <div className="relative">
                        <input
                          id="udemy-new-password"
                          type={showNewPassword ? "text" : "password"}
                          required
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Mật khẩu mới (tối thiểu 8 ký tự)"
                          className={`${INPUT_CLS} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(!showNewPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          aria-label={showNewPassword ? "Ẩn" : "Hiện"}
                        >
                          {showNewPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                        </button>
                      </div>

                      {newPassword && (
                        <div className="mt-2 p-2.5 bg-slate-50 dark:bg-[#1E1821] border border-slate-200 dark:border-[#403640] rounded-lg text-xs space-y-1.5">
                          <div className="flex items-center justify-between font-semibold text-[11px]">
                            <span className="text-slate-500 dark:text-[#91858F]">Độ mạnh:</span>
                            <span className={passwordStrengthScore <= 1 ? "text-rose-600" : passwordStrengthScore <= 3 ? "text-amber-600" : "text-emerald-600"}>
                              {passwordStrengthScore <= 1 ? "Yếu" : passwordStrengthScore <= 3 ? "Trung bình" : "Rất tốt"}
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-1 h-1">
                            <div className={`rounded-sm ${passwordStrengthScore >= 1 ? (passwordStrengthScore <= 1 ? "bg-rose-500" : "bg-amber-500") : "bg-slate-200 dark:bg-slate-700"}`} />
                            <div className={`rounded-sm ${passwordStrengthScore >= 2 ? (passwordStrengthScore <= 3 ? "bg-amber-500" : "bg-emerald-500") : "bg-slate-200 dark:bg-slate-700"}`} />
                            <div className={`rounded-sm ${passwordStrengthScore >= 3 ? "bg-emerald-500" : "bg-slate-200 dark:bg-slate-700"}`} />
                            <div className={`rounded-sm ${passwordStrengthScore >= 4 ? "bg-emerald-500" : "bg-slate-200 dark:bg-slate-700"}`} />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Confirm Password */}
                    <div>
                      <div className="relative">
                        <input
                          id="udemy-confirm-password"
                          type={showConfirmPassword ? "text" : "password"}
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Nhập lại mật khẩu mới"
                          className={`${INPUT_CLS} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          aria-label={showConfirmPassword ? "Ẩn" : "Hiện"}
                        >
                          {showConfirmPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isChangingPassword}
                      className={PRIMARY_BTN_CLS}
                    >
                      {isChangingPassword ? "Đang đổi..." : "Cập nhật mật khẩu"}
                    </button>
                  </form>

                  {/* Multi-factor Authentication (MFA) */}
                  <div className="pt-4 border-t border-slate-200 dark:border-[#403640] space-y-3 max-w-xl">
                    <div className={`${SECTION_CARD_CLS} p-4 flex items-center justify-between gap-3`}>
                      <div>
                        <h4 className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">
                          Xác thực đa yếu tố (2FA)
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-[#91858F] mt-0.5">
                          Bảo vệ tài khoản bằng mã gửi về email khi đăng nhập trên thiết bị lạ.
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300 rounded-md shrink-0">
                        <Check size={11} weight="bold" /> Đang bật
                      </span>
                    </div>

                    {/* Active Sessions */}
                    <div className="border border-slate-200 dark:border-[#403640] p-4 rounded-lg bg-white dark:bg-[#221E24] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-rose-50 dark:bg-[#2C2430] border border-rose-200/70 dark:border-[#523440] rounded-lg flex items-center justify-center text-[#BE4F74] dark:text-[#E17A9B]">
                          <Laptop size={17} weight="bold" />
                        </div>
                        <div>
                          <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Thiết bị này</p>
                          <p className="text-xs text-slate-500 dark:text-[#91858F]">Đang hoạt động · SSL Encrypted</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void signOut()}
                        className="px-3.5 py-1.5 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg text-xs font-semibold transition-colors"
                      >
                        Đăng xuất
                      </button>
                    </div>

                    <div className={`${SECTION_CARD_CLS} flex items-center justify-between p-4 text-xs`}>
                      <span className="font-medium text-slate-600 dark:text-[#BEB2BC]">Quên mật khẩu?</span>
                      <button
                        type="button"
                        onClick={handleSendForgotPassword}
                        disabled={forgotSending}
                        className="font-semibold text-[#BE4F74] dark:text-[#E17A9B] hover:underline disabled:opacity-50"
                      >
                        {forgotSending ? "Đang gửi..." : "Gửi email khôi phục"}
                      </button>
                    </div>

                    {forgotError && (
                      <div className="p-3 border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-800 rounded-lg">
                        {forgotError}
                      </div>
                    )}

                    {forgotSuccess && (
                      <div className="p-3 border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 rounded-lg">
                        Đã gửi email khôi phục mật khẩu. Vui lòng kiểm tra hộp thư đến.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ===================================================================
                TAB 4: KHÓA HỌC & GÓI HỌC
            =================================================================== */}
            {activeTab === "subscriptions" && (
              <div className="max-w-3xl space-y-6 animate-in fade-in duration-150">
                <header className="border-b border-slate-200 dark:border-[#403640] pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200/80 dark:border-[#523440] bg-rose-50 dark:bg-[#34242E] text-[#BE4F74] dark:text-[#E17A9B]">
                      <BookOpenText size={17} weight="bold" />
                    </span>
                    <div>
                      <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-[#F5F0F3]">
                        Khóa học của bạn
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC]">
                        Danh sách các lớp học IELTS bạn đang theo học.
                      </p>
                    </div>
                  </div>
                </header>

                <div className="space-y-3.5 max-w-2xl">
                  {data.enrollments && data.enrollments.length > 0 ? (
                    data.enrollments.map((enr) => (
                      <div key={enr.enrollmentId} className={`${SECTION_CARD_CLS} p-4 sm:p-5 space-y-3`}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span className="inline-block px-2 py-0.5 bg-rose-50 text-[#BE4F74] border border-rose-200/80 dark:bg-[#34242C] dark:border-[#523440] dark:text-[#E17A9B] text-[11px] font-semibold rounded-md mb-1.5">
                              {enr.status === "ACTIVE" ? "Đang học" : enr.status}
                            </span>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F5F0F3]">
                              {enr.courseCode} · {enr.courseName}
                            </h3>
                          </div>
                          <span className="text-[11px] font-semibold text-[#7957A2] dark:text-[#C4B5FD] px-2.5 py-0.5 bg-[#F5EEF9] dark:bg-[#342749] border border-purple-200/60 dark:border-purple-900/50 rounded-md tabular-nums">
                            Target {enr.courseTargetBand ? `Band ${enr.courseTargetBand}` : "IELTS"}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3 text-xs text-slate-500 dark:text-[#BEB2BC] border-t border-slate-200/80 dark:border-[#403640]">
                          <div className="tabular-nums">
                            <span>Tiến độ: </span>
                            <strong className="text-slate-900 dark:text-[#F5F0F3]">{enr.completedSessions} / {enr.totalSessions} buổi</strong>
                          </div>
                          <div className="truncate">
                            <span>Giảng viên: </span>
                            <strong className="text-slate-900 dark:text-[#F5F0F3]">{enr.primaryTeacherName || "The IELTS Spells"}</strong>
                          </div>
                        </div>

                        <div className="pt-1 flex justify-end">
                          <Link
                            href={`/student/courses/${enr.courseId}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#BE4F74] hover:bg-[#A83E5E] text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors"
                          >
                            <span>Vào lớp học</span>
                            <ArrowRight size={13} weight="bold" />
                          </Link>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className={`${SECTION_CARD_CLS} p-6 text-center text-xs text-slate-500 dark:text-[#BEB2BC]`}>
                      Bạn chưa đăng ký khóa học nào.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ===================================================================
                TAB 5: QUYỀN RIÊNG TƯ
            =================================================================== */}
            {activeTab === "privacy" && (
              <div className="max-w-3xl space-y-6 animate-in fade-in duration-150">
                <header className="border-b border-slate-200 dark:border-[#403640] pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200/80 dark:border-[#523440] bg-rose-50 dark:bg-[#34242E] text-[#BE4F74] dark:text-[#E17A9B]">
                      <ShieldCheck size={17} weight="bold" />
                    </span>
                    <div>
                      <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-[#F5F0F3]">
                        Quyền riêng tư
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC]">
                        Kiểm soát thông tin hiển thị với học viên trong lớp.
                      </p>
                    </div>
                  </div>
                </header>

                {privacySaved && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 max-w-2xl">
                    <CheckCircle size={15} weight="fill" className="text-emerald-600" />
                    <span>Đã lưu cài đặt.</span>
                  </div>
                )}

                <div className="space-y-3 max-w-2xl">
                  <div className={`${SECTION_CARD_CLS} flex items-center justify-between p-4`}>
                    <div className="pr-4">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Hiển thị hồ sơ công khai</p>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC] mt-0.5">
                        Cho phép các bạn học viên trong lớp nhìn thấy mục tiêu Band điểm của bạn.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={showProfileToClass}
                      disabled={preferencesSaving}
                      onChange={(e) => {
                        void savePreferences(preferenceSnapshot({ showProfileToClass: e.target.checked }), "privacy");
                      }}
                      className="w-4 h-4 rounded-[4px] accent-[#BE4F74] dark:accent-[#E17A9B] cursor-pointer shrink-0"
                    />
                  </div>

                  <div className={`${SECTION_CARD_CLS} flex items-center justify-between p-4`}>
                    <div className="pr-4">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Bảng vàng vinh danh (Leaderboard)</p>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC] mt-0.5">
                        Hiển thị điểm thi thử và chuỗi ngày học trên bảng thành tích chung.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={showLeaderboardScore}
                      disabled={preferencesSaving}
                      onChange={(e) => {
                        void savePreferences(preferenceSnapshot({ showLeaderboardScore: e.target.checked }), "privacy");
                      }}
                      className="w-4 h-4 rounded-[4px] accent-[#BE4F74] dark:accent-[#E17A9B] cursor-pointer shrink-0"
                    />
                  </div>

                  <div className={`${SECTION_CARD_CLS} flex items-center justify-between p-4`}>
                    <div className="pr-4">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Chia sẻ bài viết tham khảo</p>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC] mt-0.5">
                        Cho phép trích dẫn bài Writing đạt band cao làm tài liệu mẫu (đã ẩn danh).
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={allowTeacherFeedbackShare}
                      disabled={preferencesSaving}
                      onChange={(e) => {
                        void savePreferences(preferenceSnapshot({ allowTeacherFeedbackShare: e.target.checked }), "privacy");
                      }}
                      className="w-4 h-4 rounded-[4px] accent-[#BE4F74] dark:accent-[#E17A9B] cursor-pointer shrink-0"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ===================================================================
                TAB 6: TÙY CHỌN THÔNG BÁO
            =================================================================== */}
            {activeTab === "notifications" && (
              <div className="max-w-3xl space-y-6 animate-in fade-in duration-150">
                <header className="border-b border-slate-200 dark:border-[#403640] pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200/80 dark:border-[#523440] bg-rose-50 dark:bg-[#34242E] text-[#BE4F74] dark:text-[#E17A9B]">
                      <Bell size={17} weight="bold" />
                    </span>
                    <div>
                      <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-[#F5F0F3]">
                        Tùy chọn thông báo
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC]">
                        Cài đặt nhắc nhở lịch học và kết quả bài thi.
                      </p>
                    </div>
                  </div>
                </header>

                {notificationError && (
                  <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-semibold text-red-800 max-w-2xl">
                    <span>{notificationError}</span>
                    <button type="button" onClick={() => setNotificationReloadKey((value) => value + 1)} className="min-h-11 rounded-md px-3 font-bold hover:bg-red-100">Thử lại</button>
                  </div>
                )}

                {notificationSaved && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 max-w-2xl">
                    <CheckCircle size={15} weight="fill" className="text-emerald-600" />
                    <span>Đã lưu tùy chọn thông báo.</span>
                  </div>
                )}

                <div className="border border-slate-200 dark:border-[#403640] rounded-lg overflow-hidden divide-y divide-slate-200/80 dark:divide-[#3D3338] max-w-2xl">
                  <div className="p-4 flex items-center justify-between bg-white dark:bg-[#221E24]">
                    <div className="pr-4">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Bài tập và hạn nộp</p>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC] mt-0.5">Nhắc hạn nộp trước 24 giờ khi bài tập sắp hết hạn.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifications.assignmentDeadlineReminder}
                      disabled={notificationSaving}
                      onChange={() => handleToggleNotif("assignmentDeadlineReminder")}
                      className="w-4 h-4 rounded-[4px] accent-[#BE4F74] dark:accent-[#E17A9B] cursor-pointer shrink-0"
                    />
                  </div>

                  <div className="p-4 flex items-center justify-between bg-white dark:bg-[#221E24]">
                    <div className="pr-4">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Lớp học sắp bắt đầu</p>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC] mt-0.5">Thông báo trước giờ học 30 phút.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifications.upcomingClassReminder}
                      disabled={notificationSaving}
                      onChange={() => handleToggleNotif("upcomingClassReminder")}
                      className="w-4 h-4 rounded-[4px] accent-[#BE4F74] dark:accent-[#E17A9B] cursor-pointer shrink-0"
                    />
                  </div>

                  <div className="p-4 flex items-center justify-between bg-white dark:bg-[#221E24]">
                    <div className="pr-4">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Kết quả chấm bài</p>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC] mt-0.5">Thông báo khi bài thi của bạn được chấm xong.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifications.gradingCompletedAlert}
                      disabled={notificationSaving}
                      onChange={() => handleToggleNotif("gradingCompletedAlert")}
                      className="w-4 h-4 rounded-[4px] accent-[#BE4F74] dark:accent-[#E17A9B] cursor-pointer shrink-0"
                    />
                  </div>

                  <div className="p-4 flex items-center justify-between bg-white dark:bg-[#221E24]">
                    <div className="pr-4">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Báo cáo tuần</p>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC] mt-0.5">Tóm tắt tiến độ học tập gửi vào Chủ Nhật hàng tuần.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifications.weeklyProgressDigest}
                      disabled={notificationSaving}
                      onChange={() => handleToggleNotif("weeklyProgressDigest")}
                      className="w-4 h-4 rounded-[4px] accent-[#BE4F74] dark:accent-[#E17A9B] cursor-pointer shrink-0"
                    />
                  </div>

                  <div className="p-4 flex items-center justify-between bg-white dark:bg-[#221E24]">
                    <div className="pr-4">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Âm thanh thông báo</p>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC] mt-0.5">Phát âm thanh nhẹ khi có nhắc nhở mới.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifications.browserSoundAlert}
                      disabled={notificationSaving}
                      onChange={() => handleToggleNotif("browserSoundAlert")}
                      className="w-4 h-4 rounded-[4px] accent-[#BE4F74] dark:accent-[#E17A9B] cursor-pointer shrink-0"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ===================================================================
                TAB 7: TÙY CHỌN LUYỆN THI
            =================================================================== */}
            {activeTab === "preferences" && (
              <div className="max-w-3xl space-y-6 animate-in fade-in duration-150">
                <header className="border-b border-slate-200 dark:border-[#403640] pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200/80 dark:border-[#523440] bg-rose-50 dark:bg-[#34242E] text-[#BE4F74] dark:text-[#E17A9B]">
                      <Sliders size={17} weight="bold" />
                    </span>
                    <div>
                      <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-[#F5F0F3]">
                        Tùy chọn luyện thi
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-[#BEB2BC]">
                        Tùy chỉnh kỹ năng mặc định và chế độ làm bài thi.
                      </p>
                    </div>
                  </div>
                </header>

                {prefSaved && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 max-w-2xl">
                    <CheckCircle size={15} weight="fill" className="text-emerald-600" />
                    <span>Đã cập nhật tùy chọn.</span>
                  </div>
                )}

                <div className="space-y-5 max-w-2xl">
                  {/* Default Skill Selection */}
                  <div>
                    <label className={LABEL_CLS}>
                      Kỹ năng mở mặc định khi vào Luyện đề
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {[
                        { id: "READING", label: "Reading", icon: BookOpenText },
                        { id: "LISTENING", label: "Listening", icon: Headphones },
                        { id: "WRITING", label: "Writing", icon: PencilSimpleLine },
                        { id: "SPEAKING", label: "Speaking", icon: Microphone },
                      ].map((item) => {
                        const IconComp = item.icon;
                        const isSel = defaultPracticeSkill === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={preferencesSaving}
                            onClick={() => {
                              void savePreferences(preferenceSnapshot({ defaultPracticeSkill: item.id as StudentPortalPreferences["defaultPracticeSkill"] }), "practice");
                            }}
                            className={`h-10 border text-[13px] font-semibold flex items-center justify-center gap-2 rounded-lg transition-all ${
                              isSel
                                ? "border-[#BE4F74] bg-[#BE4F74] text-white shadow-2xs"
                                : "border-slate-200 dark:border-[#403640] bg-slate-50/50 dark:bg-[#1E1821] text-slate-700 dark:text-[#BEB2BC] hover:border-[#BE4F74] hover:text-[#BE4F74]"
                            }`}
                          >
                            <IconComp size={15} weight={isSel ? "bold" : "regular"} />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Reading Font Size */}
                  <div className="pt-4 border-t border-slate-200 dark:border-[#403640]">
                    <label className={LABEL_CLS}>
                      Cỡ chữ bài đọc (Reading)
                    </label>

                    <div className="grid grid-cols-3 gap-2.5">
                      {[
                        { size: "sm" as const, label: "Nhỏ (14px)" },
                        { size: "md" as const, label: "Chuẩn (16px)" },
                        { size: "lg" as const, label: "Lớn (18px)" },
                      ].map((item) => (
                        <button
                          key={item.size}
                          type="button"
                          disabled={preferencesSaving}
                          onClick={() => {
                            void savePreferences(preferenceSnapshot({ examFontSize: item.size }), "practice");
                          }}
                          className={`h-10 border text-[13px] font-semibold text-center rounded-lg transition-all ${
                            examFontSize === item.size
                              ? "border-[#BE4F74] bg-[#BE4F74] text-white shadow-2xs"
                              : "border-slate-200 dark:border-[#403640] bg-slate-50/50 dark:bg-[#1E1821] text-slate-700 dark:text-[#BEB2BC] hover:border-[#BE4F74] hover:text-[#BE4F74]"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Toggles */}
                  <div className="pt-4 border-t border-slate-200 dark:border-[#403640] space-y-3">
                    <div className={`${SECTION_CARD_CLS} flex items-center justify-between p-4`}>
                      <div className="pr-4">
                        <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Tự động lưu câu trả lời</p>
                        <p className="text-xs text-slate-500 dark:text-[#BEB2BC] mt-0.5">Đồng bộ đáp án liên tục để không bị gián đoạn.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={autoSaveAnswers}
                        disabled={preferencesSaving}
                        onChange={(e) => {
                          void savePreferences(preferenceSnapshot({ autoSaveAnswers: e.target.checked }), "practice");
                        }}
                        className="w-4 h-4 rounded-[4px] accent-[#BE4F74] dark:accent-[#E17A9B] cursor-pointer shrink-0"
                      />
                    </div>

                    <div className={`${SECTION_CARD_CLS} flex items-center justify-between p-4`}>
                      <div className="pr-4">
                        <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Cảnh báo 5 phút cuối</p>
                        <p className="text-xs text-slate-500 dark:text-[#BEB2BC] mt-0.5">Đổi màu đồng hồ nhắc rà soát bài trước khi nộp.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={countdownWarning}
                        disabled={preferencesSaving}
                        onChange={(e) => {
                          void savePreferences(preferenceSnapshot({ countdownWarning: e.target.checked }), "practice");
                        }}
                        className="w-4 h-4 rounded-[4px] accent-[#BE4F74] dark:accent-[#E17A9B] cursor-pointer shrink-0"
                      />
                    </div>

                    <div className={`${SECTION_CARD_CLS} flex items-center justify-between p-4`}>
                      <div className="pr-4">
                        <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">Chế độ tập trung (Focus Mode)</p>
                        <p className="text-xs text-slate-500 dark:text-[#BEB2BC] mt-0.5">Tạm ẩn các thông báo ngoài lề khi đang làm bài.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={focusMode}
                        disabled={preferencesSaving}
                        onChange={(e) => {
                          void savePreferences(preferenceSnapshot({ focusMode: e.target.checked }), "practice");
                        }}
                        className="w-4 h-4 rounded-[4px] accent-[#BE4F74] dark:accent-[#E17A9B] cursor-pointer shrink-0"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

          </section>
        </div>
      </div>
    </div>
  );
}
