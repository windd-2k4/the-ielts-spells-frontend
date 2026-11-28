export type ReadingFontScale = "standard" | "large" | "extra-large";
export type SettingsExamFontSize = "sm" | "md" | "lg";

export const READING_FONT_SCALE_STORAGE_KEY = "ielts_exam_text_size_v2";

export const READING_FONT_SCALE_OPTIONS: Array<{
  value: ReadingFontScale;
  settingsValue: SettingsExamFontSize;
  label: string;
  settingsLabel: string;
  glyph: string;
  pixels: number;
  points: number;
  lineHeight: number;
}> = [
  { value: "standard", settingsValue: "sm", label: "Nhỏ", settingsLabel: "Nhỏ (12px)", glyph: "S", pixels: 12, points: 9, lineHeight: 4 / 3 },
  { value: "large", settingsValue: "md", label: "Vừa", settingsLabel: "Chuẩn (16px)", glyph: "M", pixels: 16, points: 12, lineHeight: 1.5 },
  { value: "extra-large", settingsValue: "lg", label: "Lớn", settingsLabel: "Lớn (20px)", glyph: "L", pixels: 20, points: 15, lineHeight: 1.6 },
];

export function settingsFontSizeToReadingScale(size: SettingsExamFontSize): ReadingFontScale {
  return READING_FONT_SCALE_OPTIONS.find((item) => item.settingsValue === size)?.value ?? "large";
}

export function readingScaleToSettingsFontSize(scale: ReadingFontScale): SettingsExamFontSize {
  return READING_FONT_SCALE_OPTIONS.find((item) => item.value === scale)?.settingsValue ?? "md";
}

export function isReadingFontScale(value: string | null): value is ReadingFontScale {
  return value === "standard" || value === "large" || value === "extra-large";
}

export function migrateLegacyReadingFontScale(value: string | null): ReadingFontScale {
  if (value === "normal" || value === "medium") return "large";
  if (value === "large") return "extra-large";
  return "standard";
}
