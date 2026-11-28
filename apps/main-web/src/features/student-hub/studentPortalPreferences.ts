"use client";

import {
  READING_FONT_SCALE_STORAGE_KEY,
  settingsFontSizeToReadingScale,
} from "@/features/reading/readingFontScale";
import type { StudentPortalPreferences } from "./studentPortalApi";

const PREFERENCES_CACHE_KEY = "student_portal_preferences_v1";
export const STUDENT_PREFERENCES_EVENT = "student-portal-preferences-changed";

export const DEFAULT_STUDENT_PREFERENCES: StudentPortalPreferences = {
  headline: "",
  biography: "",
  language: "vi",
  showProfileToClass: true,
  showLeaderboardScore: true,
  allowTeacherFeedbackShare: true,
  defaultPracticeSkill: "READING",
  examFontSize: "md",
  autoSaveAnswers: true,
  countdownWarning: true,
  focusMode: false,
};

export function readCachedStudentPreferences(): StudentPortalPreferences {
  if (typeof window === "undefined") return DEFAULT_STUDENT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(PREFERENCES_CACHE_KEY);
    if (!raw) return DEFAULT_STUDENT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<StudentPortalPreferences>;
    return { ...DEFAULT_STUDENT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_STUDENT_PREFERENCES;
  }
}

export function syncCachedStudentPreferences(preferences: StudentPortalPreferences) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFERENCES_CACHE_KEY, JSON.stringify(preferences));
    window.localStorage.setItem(
      READING_FONT_SCALE_STORAGE_KEY,
      settingsFontSizeToReadingScale(preferences.examFontSize),
    );
    window.dispatchEvent(new CustomEvent(STUDENT_PREFERENCES_EVENT, { detail: preferences }));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
