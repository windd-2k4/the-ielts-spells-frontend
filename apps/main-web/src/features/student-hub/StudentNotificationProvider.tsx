"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { apiFetch } from "@/lib/api";
import { useStudentSession } from "@/features/student-auth/StudentSessionProvider";
import {
  readCachedStudentPreferences,
  STUDENT_PREFERENCES_EVENT,
} from "./studentPortalPreferences";

export interface StudentNotice {
  id: string;
  type: string;
  title: string;
  body: string;
  attemptId?: string | null;
  skill?: "WRITING" | "SPEAKING" | "READING" | "LISTENING" | null;
  createdAt?: string | null;
  readAt?: string | null;
  link?: string | null;
}

interface StudentNotificationPreferences {
  upcomingClassReminder: boolean;
  assignmentDeadlineReminder: boolean;
  gradingCompletedAlert: boolean;
  weeklyProgressDigest: boolean;
  browserSoundAlert: boolean;
}

interface StudentNotificationContextValue {
  notifications: StudentNotice[];
  unreadCount: number;
  loading: boolean;
  activeToast: StudentNotice | null;
  refresh: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  dismissToast: (id: string) => void;
}

const StudentNotificationContext = createContext<StudentNotificationContextValue | undefined>(
  undefined
);

const REVIEW_REMINDERS_KEY = "student-progress-review-reminders";
const DISMISSED_TOASTS_KEY = "student_dismissed_toast_ids_v1";

type ScheduledReviewReminder = StudentNotice & { notifyAt: string };

function readDismissedToastIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.sessionStorage.getItem(DISMISSED_TOASTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : []);
  } catch {
    return new Set();
  }
}

function persistDismissedToastIds(ids: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(DISMISSED_TOASTS_KEY, JSON.stringify(Array.from(ids).slice(-100)));
  } catch {
    // Ignore storage errors
  }
}

function readDueReviewReminders() {
  try {
    const rows = JSON.parse(window.localStorage.getItem(REVIEW_REMINDERS_KEY) || "[]") as ScheduledReviewReminder[];
    const now = Date.now();
    return rows.filter((item) => Date.parse(item.notifyAt) <= now);
  } catch {
    return [];
  }
}

function markLocalReviewRemindersRead(ids: string[]) {
  try {
    const rows = JSON.parse(window.localStorage.getItem(REVIEW_REMINDERS_KEY) || "[]") as ScheduledReviewReminder[];
    const now = new Date().toISOString();
    window.localStorage.setItem(REVIEW_REMINDERS_KEY, JSON.stringify(rows.map((item) => ids.includes(item.id) ? { ...item, readAt: item.readAt || now } : item)));
  } catch {
    // Ignore malformed local reminders; server notifications still work.
  }
}

function playNotificationChime(enabled: boolean) {
  try {
    if (!enabled) return;

    const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Audio autoplay restrictions or unsupported context
  }
}

export function StudentNotificationProvider({ children }: { children: ReactNode }) {
  const { session } = useStudentSession();
  const userId = session?.user.id;

  const [notifications, setNotifications] = useState<StudentNotice[]>([]);
  const preferencesRef = useRef<StudentNotificationPreferences | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeToast, setActiveToast] = useState<StudentNotice | null>(null);

  // Track notices that have already shown a toast alert in this session
  const seenToastIdsRef = useRef<Set<string>>(new Set());
  const dismissedToastIdsRef = useRef<Set<string>>(new Set());
  const initialLoadDoneRef = useRef(false);

  const fetchNotices = useCallback(async () => {
    if (!userId) return;
    try {
      // Try full notifications endpoint first, fallback to writing
      let data: StudentNotice[] = [];
      try {
        data = await apiFetch<StudentNotice[]>("/student/notifications?unreadOnly=false");
      } catch {
        data = await apiFetch<StudentNotice[]>("/student/notifications/writing");
      }

      const localReminders = preferencesRef.current?.assignmentDeadlineReminder === false
        ? []
        : readDueReviewReminders();
      data = [...localReminders, ...data].sort((left, right) => Date.parse(right.createdAt || "") - Date.parse(left.createdAt || ""));
      setNotifications(data);

      const focusModeEnabled = readCachedStudentPreferences().focusMode;
      const unreadList = data.filter((n) => !n.readAt && !dismissedToastIdsRef.current.has(n.id));
      if (initialLoadDoneRef.current) {
        const brandNewNotice = unreadList.find((n) => !seenToastIdsRef.current.has(n.id));
        if (brandNewNotice) {
          seenToastIdsRef.current.add(brandNewNotice.id);
          if (!focusModeEnabled) {
            setActiveToast(brandNewNotice);
            playNotificationChime(Boolean(preferencesRef.current?.browserSoundAlert));
          }
        }
      } else {
        // On first load, record existing unread so they don't all spam as toasts
        unreadList.forEach((n) => seenToastIdsRef.current.add(n.id));
        if (unreadList.length > 0 && !focusModeEnabled) {
          setActiveToast(unreadList[0]);
        }
        initialLoadDoneRef.current = true;
      }
    } catch {
      // Keep existing notices on error
    }
  }, [userId]);

  const fetchPreferences = useCallback(async () => {
    if (!userId) return;
    try {
      preferencesRef.current = await apiFetch<StudentNotificationPreferences>("/student/notifications/preferences");
    } catch {
      preferencesRef.current = null;
    }
  }, [userId]);

  useEffect(() => {
    setNotifications([]);
    setActiveToast(null);
    initialLoadDoneRef.current = false;
    seenToastIdsRef.current.clear();
    dismissedToastIdsRef.current = readDismissedToastIds();
    preferencesRef.current = null;

    if (!userId) return;

    setLoading(true);
    void fetchPreferences().then(fetchNotices).finally(() => setLoading(false));

    // Polling interval every 15 seconds
    const interval = setInterval(() => {
      void fetchPreferences().then(fetchNotices);
    }, 15_000);

    return () => clearInterval(interval);
  }, [fetchNotices, fetchPreferences, userId]);

  useEffect(() => {
    if (!activeToast) return;
    const timer = window.setTimeout(() => {
      dismissedToastIdsRef.current.add(activeToast.id);
      persistDismissedToastIds(dismissedToastIdsRef.current);
      setActiveToast((current) => (current?.id === activeToast.id ? null : current));
    }, 10_000);
    return () => window.clearTimeout(timer);
  }, [activeToast]);

  useEffect(() => {
    const syncFocusMode = () => {
      if (readCachedStudentPreferences().focusMode) {
        setActiveToast(null);
      }
    };
    window.addEventListener(STUDENT_PREFERENCES_EVENT, syncFocusMode);
    return () => window.removeEventListener(STUDENT_PREFERENCES_EVENT, syncFocusMode);
  }, []);

  useEffect(() => {
    const refreshLocalReminders = () => void fetchNotices();
    window.addEventListener("student-review-reminders-changed", refreshLocalReminders);
    return () => window.removeEventListener("student-review-reminders-changed", refreshLocalReminders);
  }, [fetchNotices]);

  const markAsRead = useCallback(
    async (id: string) => {
      // Optimistic update
      setNotifications((current) =>
        current.map((n) => (n.id === id ? { ...n, readAt: n.readAt || new Date().toISOString() } : n))
      );
      dismissedToastIdsRef.current.add(id);
      persistDismissedToastIds(dismissedToastIdsRef.current);
      if (activeToast?.id === id) {
        setActiveToast(null);
      }

      try {
        if (id.startsWith("local-review-")) {
          markLocalReviewRemindersRead([id]);
          return;
        }
        await apiFetch(`/student/notifications/${id}/read`, { method: "POST" });
      } catch {
        // If failed, re-fetch to restore accurate state
        void fetchNotices();
      }
    },
    [activeToast?.id, fetchNotices]
  );

  const markAllAsRead = useCallback(async () => {
    const unreadIds = notifications.filter((n) => !n.readAt).map((n) => n.id);
    if (!unreadIds.length) return;

    const now = new Date().toISOString();
    setNotifications((current) => current.map((n) => ({ ...n, readAt: n.readAt || now })));
    setActiveToast(null);
    markLocalReviewRemindersRead(unreadIds.filter((id) => id.startsWith("local-review-")));

    try {
      try {
        await apiFetch("/student/notifications/read-all", { method: "POST" });
      } catch {
        await Promise.allSettled(
          unreadIds.map((id) =>
            apiFetch(`/student/notifications/writing/${id}/read`, { method: "POST" })
          )
        );
      }
    } catch {
      void fetchNotices();
    }
  }, [fetchNotices, notifications]);

  const dismissToast = useCallback((id: string) => {
    dismissedToastIdsRef.current.add(id);
    persistDismissedToastIds(dismissedToastIdsRef.current);
    setActiveToast((current) => (current?.id === id ? null : current));
  }, []);

  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.readAt).length;
  }, [notifications]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      activeToast,
      refresh: fetchNotices,
      markAsRead,
      markAllAsRead,
      dismissToast,
    }),
    [notifications, unreadCount, loading, activeToast, fetchNotices, markAsRead, markAllAsRead, dismissToast]
  );

  return (
    <StudentNotificationContext.Provider value={value}>
      {children}
    </StudentNotificationContext.Provider>
  );
}

export function useStudentNotifications() {
  const context = useContext(StudentNotificationContext);
  if (!context) {
    throw new Error("useStudentNotifications must be used within a StudentNotificationProvider");
  }
  return context;
}
