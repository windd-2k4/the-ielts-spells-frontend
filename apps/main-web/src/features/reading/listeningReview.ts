import type { ReadingQuestionGroup, ReadingSection } from "@ielts/contracts";

export function listeningReviewSource(section: ReadingSection | undefined) {
  return section?.reviewAudio?.url
    ? { url: section.reviewAudio.url, filename: section.reviewAudio.filename, separate: true }
    : { url: section?.audioUrl ?? "", filename: section?.audioFilename, separate: false };
}

export function sectionReviewTimestamp(group: ReadingQuestionGroup | undefined, key: string, number: number): number | null {
  const map = group?.answerConfig.questionReviewTimestamps;
  if (!map || typeof map !== "object") return null;
  const values = map as Record<string, unknown>;
  const value = values[key] ?? values[String(number)];
  if (typeof value !== "string" || !/^\d{1,3}:[0-5]\d$/.test(value.trim())) return null;
  const [minutes, seconds] = value.trim().split(":").map(Number);
  const rawOffset = group?.answerConfig.reviewAudioOffsetSeconds;
  const offset = typeof rawOffset === "number" && Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  return minutes * 60 + seconds + offset;
}
