import type { ReadingSection } from "@ielts/contracts";
import { apiMediaUrl, revokeMediaUrl } from "@/lib/api";

export function listeningExamTracks(sections: ReadingSection[]) {
  const full = sections.find(section => section.examAudioUrl)?.examAudioUrl;
  if (full) return [{ url: full, sectionKey: sections[0]?.key, durationSeconds: undefined as number | undefined }];
  const seen = new Set<string>();
  return sections.flatMap(section => {
    if (!section.audioUrl || seen.has(section.audioUrl)) return [];
    seen.add(section.audioUrl);
    return [{ url: section.audioUrl, sectionKey: section.key, durationSeconds: section.audioDurationSeconds ?? undefined }];
  });
}

export async function listeningAudioDuration(url: string) {
  const objectUrl = await apiMediaUrl(url);
  const audio = new Audio();
  try {
    return await new Promise<number>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("Chưa đọc được thời lượng audio. Hãy thử lại.")), 30_000);
      audio.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        if (Number.isFinite(audio.duration) && audio.duration > 0) resolve(Math.ceil(audio.duration));
        else reject(new Error("Thời lượng audio không hợp lệ."));
      };
      audio.onerror = () => { window.clearTimeout(timeout); reject(new Error("Không thể đọc thời lượng audio.")); };
      audio.preload = "metadata"; audio.src = objectUrl; audio.load();
    });
  } finally {
    audio.onloadedmetadata = null; audio.onerror = null;
    audio.removeAttribute("src"); audio.load(); revokeMediaUrl(objectUrl);
  }
}
