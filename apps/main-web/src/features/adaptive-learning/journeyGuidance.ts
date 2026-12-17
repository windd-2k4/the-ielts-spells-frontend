import { hasReachedThreshold } from "@ielts/contracts";
import type {
  AdaptiveJourney,
  AdaptiveJourneyDecision,
} from "@ielts/contracts";

export const mastery = (value: number | null | undefined) =>
  value == null
    ? "—"
    : `${(value * 100).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%`;
export type CompanionMood =
  | "greeting"
  | "guiding"
  | "thinking"
  | "analyzing"
  | "encouraging"
  | "reviewing"
  | "celebrating"
  | "waiting"
  | "empty";
export type CompanionGuidance = {
  mood: CompanionMood;
  title: string;
  message: string;
};

export function journeyGuidance(
  journey: AdaptiveJourney,
  completion?: AdaptiveJourneyDecision,
): CompanionGuidance {
  if (!journey.profile.enabled)
    return {
      mood: "waiting",
      title: "Mình vẫn ở đây cùng bạn",
      message:
        "Đề xuất thích ứng đang tạm nghỉ. Bạn vẫn có thể làm bài được giao hoặc chọn một bài Reading.",
    };
  if (
    completion?.completedAt &&
    completion.masteryBefore != null &&
    completion.masteryAfter != null
  ) {
    const before = completion.masteryBefore,
      after = completion.masteryAfter;
    if ((completion.evidenceCountAfter ?? 0) >= (completion.confirmationEvidenceThreshold ?? 5) && after >= journey.graph.threshold && before < journey.graph.threshold)
      return {
        mood: "celebrating",
        title: "Một dấu mốc đáng ghi nhận!",
        message: `${completion.componentName} đã đạt ${mastery(after)}, vượt ngưỡng ${mastery(journey.graph.threshold)} của mô hình. Đây là kết quả ước lượng từ bằng chứng đã lưu.`,
      };
    return {
      mood: after > before ? "celebrating" : "encouraging",
      title:
        after > before
          ? "Bạn đã tiến thêm một bước"
          : "Mỗi bài luyện giúp mình hiểu bạn hơn",
      message: `${completion.componentName}: ${mastery(before)} trước luyện → ${mastery(after)} sau luyện. ${after < before ? "Kết quả mới cho thấy nội dung này vẫn cần củng cố. Mình cùng xem lại những câu chưa đúng nhé." : "Cùng nhìn lại bài làm rồi chọn bước tiếp theo nhé."}`,
    };
  }
  if (!journey.profile.knowledgeStates.some(s => s.evidenceCount >= 2))
    return {
      mood: "empty",
      title: "Bắt đầu hành trình của riêng bạn",
      message:
        "Mình chưa có bằng chứng để đánh giá. Hãy hoàn thành một bài Reading có kết quả được công bố; từ đó mình sẽ cùng bạn chọn nội dung cần luyện.",
    };
  const next = journey.nextPractice;
  if (next && next.evidenceCount >= 2)
    return {
      mood: "guiding",
      title: "Hôm nay mình luyện gì?",
      message: `${next.evidenceCount < (next.confirmationEvidenceThreshold ?? 5) ? "Sơ bộ: " : ""}${next.componentName} đang có mức thành thạo ước lượng ${mastery(next.masteryProbability)} từ ${next.evidenceCount} câu đã trả lời. ${next.evidenceCount < 10 ? "Bằng chứng còn ít, mình cần thêm bài làm để theo dõi rõ hơn." : "Mình cùng dành thời gian củng cố nội dung này nhé."}`,
    };
  const weak = journey.profile.knowledgeStates.filter(
    (s) => s.evidenceCount >= 2 && !hasReachedThreshold(s,s.masteryProbability,journey.graph.threshold),
  );
  if (weak.length)
    return {
      mood: "thinking",
      title: "Cùng củng cố từng chút một",
      message: `Có ${weak.length} kiến thức dưới ngưỡng ${mastery(journey.graph.threshold)}, nhưng hiện chưa có bài được ưu tiên phù hợp. Bạn có thể chọn một bài Reading hoặc xem lại lỗi sai.`,
    };
  return {
    mood: journey.profile.recentMistakes.length ? "reviewing" : "encouraging",
    title: "Giữ nhịp học của bạn",
    message:
      "Các kiến thức đã được theo dõi hiện đạt ngưỡng của mô hình. Phần chưa đánh giá vẫn cần thêm bằng chứng; mình có thể cùng bạn ôn lại bài cũ hoặc khám phá bài Reading mới.",
  };
}
