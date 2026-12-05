"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useStudentSession } from "@/features/student-auth/StudentSessionProvider";
import { useStudentPortal } from "@/features/student-hub/StudentPortalProvider";
import {
  getStudentPortalPreferences,
  updateStudentPortalPreferences,
  type StudentPortalPreferences,
} from "@/features/student-hub/studentPortalApi";
import { DEFAULT_STUDENT_PREFERENCES } from "@/features/student-hub/studentPortalPreferences";
import { AccessPlanCard } from "@/features/student-settings/AccessPlanCard";
import { CoursesTab } from "@/features/student-settings/CoursesTab";
import {
  NotificationsTab,
  type NotificationConfig,
} from "@/features/student-settings/NotificationsTab";
import { PreferencesTab } from "@/features/student-settings/PreferencesTab";
import { PrivacyTab } from "@/features/student-settings/PrivacyTab";
import { ProfileTab } from "@/features/student-settings/ProfileTab";
import {
  SettingsLayout,
  SettingsLoadingSkeleton,
} from "@/features/student-settings/SettingsLayout";
import { SettingsBanner } from "@/features/student-settings/SettingsPrimitives";
import { SecurityTab } from "@/features/student-settings/SecurityTab";
import {
  ALL_SETTINGS_TAB_IDS,
  type SettingsTabId,
} from "@/features/student-settings/SettingsSidebar";
import { apiFetch } from "@/lib/api";

const DEFAULT_NOTIFICATIONS: NotificationConfig = {
  upcomingClassReminder: true,
  assignmentDeadlineReminder: true,
  gradingCompletedAlert: true,
  weeklyProgressDigest: true,
  browserSoundAlert: false,
};

export default function StudentSettingsPage() {
  return (
    <Suspense fallback={<SettingsLoadingSkeleton />}>
      <StudentSettingsContent />
    </Suspense>
  );
}

function StudentSettingsContent() {
  const searchParams = useSearchParams();
  const { data, loading, error: portalError, refresh } = useStudentPortal();
  const { session, signOut } = useStudentSession();

  const [activeTab, setActiveTab] = useState<SettingsTabId>("profile");
  const [openAvatarOnProfile, setOpenAvatarOnProfile] = useState(false);
  const [profileDirty, setProfileDirty] = useState(false);

  const [preferences, setPreferences] = useState<StudentPortalPreferences>(DEFAULT_STUDENT_PREFERENCES);
  const [preferencesLoading, setPreferencesLoading] = useState(true);
  const [preferencesError, setPreferencesError] = useState("");
  const [preferencesSaving, setPreferencesSaving] = useState(false);
  const [preferencesReloadKey, setPreferencesReloadKey] = useState(0);
  const [practiceSaved, setPracticeSaved] = useState(false);
  const [privacySaved, setPrivacySaved] = useState(false);

  const [notifications, setNotifications] = useState<NotificationConfig>(DEFAULT_NOTIFICATIONS);
  const [notificationSaving, setNotificationSaving] = useState(false);
  const [notificationSaved, setNotificationSaved] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [notificationReloadKey, setNotificationReloadKey] = useState(0);

  // Sync URL query param (?tab=...)
  useEffect(() => {
    const requestedTab = searchParams.get("tab");
    if (requestedTab === "photo") {
      setActiveTab("profile");
      setOpenAvatarOnProfile(true);
      return;
    }
    if (requestedTab && ALL_SETTINGS_TAB_IDS.includes(requestedTab as SettingsTabId)) {
      setActiveTab(requestedTab as SettingsTabId);
    }
  }, [searchParams]);

  // Warn before unloading tab/browser with unsaved profile edits
  useEffect(() => {
    if (!profileDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [profileDirty]);

  // Fetch synced portal preferences
  useEffect(() => {
    let active = true;
    setPreferencesLoading(true);
    setPreferencesError("");
    void getStudentPortalPreferences()
      .then((value) => {
        if (active) setPreferences(value);
      })
      .catch((reason) => {
        if (active) {
          setPreferencesError(
            reason instanceof Error ? reason.message : "Không thể tải cài đặt tài khoản.",
          );
        }
      })
      .finally(() => {
        if (active) setPreferencesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [preferencesReloadKey]);

  // Fetch notification preferences
  useEffect(() => {
    let active = true;
    setNotificationSaving(true);
    setNotificationError("");
    void apiFetch<NotificationConfig>("/student/notifications/preferences")
      .then((value) => {
        if (active) setNotifications((curr) => ({ ...curr, ...value }));
      })
      .catch((reason) => {
        if (active) {
          setNotificationError(
            reason instanceof Error ? reason.message : "Không thể tải tùy chọn thông báo.",
          );
        }
      })
      .finally(() => {
        if (active) setNotificationSaving(false);
      });
    return () => {
      active = false;
    };
  }, [notificationReloadKey]);

  const handleSelectTab = useCallback(
    (nextTab: SettingsTabId) => {
      if (nextTab === activeTab) return;
      if (activeTab === "profile" && profileDirty) {
        const proceed = window.confirm(
          "Bạn có thay đổi chưa lưu trong Hồ sơ cá nhân. Rời khỏi tab này sẽ bỏ qua các thay đổi đó?",
        );
        if (!proceed) return;
      }
      setOpenAvatarOnProfile(false);
      setActiveTab(nextTab);
      const url = new URL(window.location.href);
      url.searchParams.set("tab", nextTab);
      window.history.replaceState(null, "", url.toString());
    },
    [activeTab, profileDirty],
  );

  const handleSavePreferencesSection = useCallback(
    async (
      overrides: Partial<StudentPortalPreferences>,
      section: "practice" | "privacy",
    ) => {
      if (preferencesSaving) return;
      const previous = preferences;
      const next = { ...previous, ...overrides };
      setPreferences(next);
      setPreferencesSaving(true);
      setPreferencesError("");
      setPracticeSaved(false);
      setPrivacySaved(false);
      try {
        const saved = await updateStudentPortalPreferences(next);
        setPreferences(saved);
        if (section === "practice") setPracticeSaved(true);
        else setPrivacySaved(true);
        window.setTimeout(() => {
          if (section === "practice") setPracticeSaved(false);
          else setPrivacySaved(false);
        }, 2500);
      } catch (reason) {
        setPreferences(previous);
        setPreferencesError(
          reason instanceof Error ? reason.message : "Không thể lưu thiết lập. Đã khôi phục giá trị trước đó.",
        );
      } finally {
        setPreferencesSaving(false);
      }
    },
    [preferences, preferencesSaving],
  );

  const handleToggleNotification = useCallback(
    async (key: keyof NotificationConfig) => {
      if (notificationSaving) return;
      const previous = notifications;
      const next = { ...previous, [key]: !previous[key] };
      setNotifications(next);
      setNotificationSaving(true);
      setNotificationError("");
      setNotificationSaved(false);
      try {
        const saved = await apiFetch<NotificationConfig>("/student/notifications/preferences", {
          method: "PATCH",
          body: JSON.stringify(next),
        });
        setNotifications((curr) => ({ ...curr, ...saved }));
        setNotificationSaved(true);
        window.setTimeout(() => setNotificationSaved(false), 2500);
      } catch (reason) {
        setNotifications(previous);
        setNotificationError(
          reason instanceof Error ? reason.message : "Không thể lưu tùy chọn thông báo.",
        );
      } finally {
        setNotificationSaving(false);
      }
    },
    [notificationSaving, notifications],
  );

  if (loading || !data || preferencesLoading) {
    return <SettingsLoadingSkeleton />;
  }

  return (
    <SettingsLayout
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      hasUnsavedProfileChanges={profileDirty}
    >
      {preferencesError && activeTab !== "preferences" && activeTab !== "privacy" ? (
        <SettingsBanner
          tone="error"
          message={preferencesError}
          actionLabel="Tải lại"
          onAction={() => setPreferencesReloadKey((v) => v + 1)}
        />
      ) : null}

      {activeTab === "profile" ? (
        <ProfileTab
          overview={data}
          preferences={preferences}
          emailFallback={session?.user?.email}
          initialOpenAvatar={openAvatarOnProfile}
          onRefreshOverview={refresh}
          onPreferencesUpdated={setPreferences}
          onSwitchTab={handleSelectTab}
          onDirtyChange={setProfileDirty}
        />
      ) : null}

      {activeTab === "subscriptions" ? (
        <><AccessPlanCard /><CoursesTab
          enrollments={data.enrollments}
          error={portalError}
          onRetry={refresh}
        /></>
      ) : null}

      {activeTab === "security" ? (
        <SecurityTab
          session={session}
          profileEmail={data.profile.email}
          onSignOut={signOut}
        />
      ) : null}

      {activeTab === "preferences" ? (
        <PreferencesTab
          preferences={preferences}
          saving={preferencesSaving}
          saved={practiceSaved}
          error={preferencesError}
          onUpdate={(overrides) => void handleSavePreferencesSection(overrides, "practice")}
        />
      ) : null}

      {activeTab === "notifications" ? (
        <NotificationsTab
          notifications={notifications}
          saving={notificationSaving}
          saved={notificationSaved}
          error={notificationError}
          onToggle={(key) => void handleToggleNotification(key)}
          onRetryLoad={() => setNotificationReloadKey((v) => v + 1)}
        />
      ) : null}

      {activeTab === "privacy" ? (
        <PrivacyTab
          preferences={preferences}
          saving={preferencesSaving}
          saved={privacySaved}
          error={preferencesError}
          onUpdate={(overrides) => void handleSavePreferencesSection(overrides, "privacy")}
        />
      ) : null}
    </SettingsLayout>
  );
}
