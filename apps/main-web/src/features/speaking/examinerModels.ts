import type { SpeakingExamState } from "@ielts/contracts";
import type { CallPresentationPhase, SpellieExaminerState } from "./spellieExaminerState";

export type ExaminerModelId = "spellie-2d-primary" | "spellie-2d-alternate" | "spellie-3d";
export type Spellie2DPack = "primary" | "alternate";

export type Spellie2DPoseKey =
  | "idle"
  | "welcome"
  | "speaking"
  | "asking"
  | "listening"
  | "thinking"
  | "note_taking"
  | "explaining"
  | "encouraging"
  | "time_warning"
  | "closing"
  | "celebration";

export interface ExaminerStatBar {
  label: string;
  value: number;
  displayValue: string;
}

export interface ExaminerTrait {
  title: string;
  summary: string;
}

export interface ExaminerModelSpec {
  id: ExaminerModelId;
  codeName: string;
  name: string;
  epithet: string;
  badge: string;
  rendererType: "2d" | "3d";
  pack: Spellie2DPack | null;
  demeanor: string;
  lore: string;
  description: string;
  accentColor: string;
  accentSecondary: string;
  accentWash: string;
  avatarUrl: string;
  showcaseImageUrl: string;
  highlights: string[];
  traits: ExaminerTrait[];
  stats: ExaminerStatBar[];
}

export interface UpcomingExaminerSlot {
  id: string;
  codeName: string;
  name: string;
  epithet: string;
  silhouetteNote: string;
}

export interface ShowcasePoseOption {
  key: Spellie2DPoseKey;
  label: string;
}

export const EXAMINER_STORAGE_KEY = "tis_speaking_examiner_model_v1";
export const DEFAULT_EXAMINER_MODEL_ID: ExaminerModelId = "spellie-2d-primary";

const PRIMARY_POSE_FILES: Record<Spellie2DPoseKey, string> = {
  idle: "01_idle.png",
  welcome: "02_welcome.png",
  speaking: "03_speaking.png",
  asking: "05_asking_question.png",
  listening: "07_listening_attentive.png",
  thinking: "09_thinking.png",
  note_taking: "04_note_taking.png",
  explaining: "10_explaining.png",
  encouraging: "12_encouraging.png",
  time_warning: "16_time_warning.png",
  closing: "19_closing.png",
  celebration: "20_celebration.png",
};

const ALTERNATE_POSE_FILES: Record<Spellie2DPoseKey, string> = {
  idle: "01_idle.png",
  welcome: "02_welcome.png",
  speaking: "04_speaking.png",
  asking: "18_reading_question.png",
  listening: "05_listening.png",
  thinking: "07_thinking.png",
  note_taking: "13_note_taking.png",
  explaining: "08_explaining.png",
  encouraging: "11_encouraging.png",
  time_warning: "14_time_warning.png",
  closing: "19_closing.png",
  celebration: "15_results.png",
};

export const SHOWCASE_POSE_OPTIONS: ShowcasePoseOption[] = [
  { key: "idle", label: "Mặc định" },
  { key: "welcome", label: "Chào mừng" },
  { key: "speaking", label: "Đang hỏi" },
  { key: "listening", label: "Lắng nghe" },
  { key: "note_taking", label: "Ghi chép" },
  { key: "thinking", label: "Đánh giá" },
  { key: "encouraging", label: "Khích lệ" },
  { key: "celebration", label: "Vinh danh" },
];

export const EXAMINER_MODELS: ExaminerModelSpec[] = [
  {
    id: "spellie-2d-primary",
    codeName: "ARCANA · 2D V2",
    name: "Spellie · Học Giả",
    epithet: "Giám khảo Chuẩn mực & Ấm áp",
    badge: "MỚI · 20 BIỂU CẢM",
    rendererType: "2d",
    pack: "primary",
    demeanor: "Gần gũi · Biểu cảm giàu sắc thái",
    lore: "“Mỗi câu trả lời tự nhiên đều là một phép màu nhỏ — hãy hít sâu và cất tiếng nói tự tin nhé.”",
    description:
      "Phiên bản Spellie 2D thiết kế mới với 20 trạng thái cảm xúc thủ công: đeo tai nghe khi bạn trả lời, cầm bút ghi chú trong Part 2 và nâng cúp chúc mừng khi hoàn tất bài thi.",
    accentColor: "#d95b7d",
    accentSecondary: "#8b5cf6",
    accentWash: "rgba(217, 91, 125, 0.2)",
    avatarUrl: "/images/spellie-examiner-2d/primary/02_welcome.png",
    showcaseImageUrl: "/images/spellie-examiner-2d/primary/01_idle.png",
    highlights: ["20 tư thế độc bản", "Tai nghe lắng nghe", "Nhẹ & mượt mọi thiết bị"],
    traits: [
      {
        title: "20 Biểu Cảm Ngữ Cảnh",
        summary: "Đeo tai nghe khi lắng nghe, ghi chép trong Part 2 và nâng cúp chúc mừng cuối buổi.",
      },
      {
        title: "Phong Thái Chuẩn Mực",
        summary: "Ấm áp, gần gũi giúp bạn giữ tâm lý thoải mái và tự nhiên suốt 3 phần thi.",
      },
      {
        title: "Phản Hồi Tức Thì",
        summary: "Hoạt ảnh 2D siêu nhẹ, chuyển cảnh mượt và sắc nét trên mọi thiết bị.",
      },
    ],
    stats: [
      { label: "Biểu cảm ngữ cảnh", value: 96, displayValue: "20 poses" },
      { label: "Tốc độ phản hồi", value: 98, displayValue: "Instant" },
      { label: "Độ sắc nét 2D", value: 94, displayValue: "Retina" },
    ],
  },
  {
    id: "spellie-2d-alternate",
    codeName: "STARLIGHT · 2D V1",
    name: "Spellie · Tinh Tú",
    epithet: "Giám khảo Phép Thuật Viền Vàng",
    badge: "BẢN ĐẶC BIỆT · 2D",
    rendererType: "2d",
    pack: "alternate",
    demeanor: "Hoạt bát · Đũa phép dẫn dắt",
    lore: "“Ngọn đũa tinh tú sẽ mở ra từng chủ đề Speaking rõ ràng, giúp bạn giữ nhịp mạch lạc suốt 3 phần.”",
    description:
      "Biến thể Spellie 2D áo choàng viền vàng cùng đũa phép dẫn nhịp câu hỏi, sở hữu trọn bộ 20 biểu cảm sinh động dành cho thí sinh thích phong cách kỳ ảo cổ điển.",
    accentColor: "#e2a246",
    accentSecondary: "#c85f78",
    accentWash: "rgba(226, 162, 70, 0.22)",
    avatarUrl: "/images/spellie-examiner-2d/alternate/02_welcome.png",
    showcaseImageUrl: "/images/spellie-examiner-2d/alternate/04_speaking.png",
    highlights: ["Áo choàng viền vàng", "Đũa phép đặt câu hỏi", "20 biểu cảm đầy đủ"],
    traits: [
      {
        title: "Đũa Phép Tinh Tú",
        summary: "Dẫn dắt câu hỏi nhịp nhàng cùng tạo hình áo choàng viền vàng cổ điển.",
      },
      {
        title: "Trọn Bộ 20 Tư Thế",
        summary: "Thể hiện đầy đủ sắc thái từ lúc chào mừng, đọc đề đến đánh giá kết quả.",
      },
      {
        title: "Nhịp Độ Tập Trung",
        summary: "Giữ không khí phòng thi trang nhã, hỗ trợ diễn đạt trôi chảy liền mạch.",
      },
    ],
    stats: [
      { label: "Biểu cảm ngữ cảnh", value: 92, displayValue: "20 poses" },
      { label: "Tốc độ phản hồi", value: 98, displayValue: "Instant" },
      { label: "Khí chất khảo thí", value: 95, displayValue: "Classic" },
    ],
  },
  {
    id: "spellie-3d",
    codeName: "VOXEL · 3D REALTIME",
    name: "Spellie · Thực Thể 3D",
    epithet: "Giám khảo Tương Tác Không Gian",
    badge: "3D ENGINE · WEBGL",
    rendererType: "3d",
    pack: null,
    demeanor: "Trực quan · Mấp máy môi theo âm",
    lore: "“Quan sát từng chuyển động đầu, gật nhịp lắng nghe và khẩu hình đồng bộ trực tiếp với giọng đọc AI.”",
    description:
      "Mô hình 3D thời gian thực dựng bằng Three.js với chuyển động cánh, gật đầu lắng nghe và đồng bộ khẩu hình theo sóng âm TTS trong phòng thi.",
    accentColor: "#38bdf8",
    accentSecondary: "#a855f7",
    accentWash: "rgba(56, 189, 248, 0.2)",
    avatarUrl: "/images/spellie/spellie_07_avatar.webp",
    showcaseImageUrl: "/images/spellie/spellie_01_examiner_alpha.png",
    highlights: ["Dựng hình 3D WebGL", "Đồng bộ mỏ theo giọng", "Gật đầu khi nghe"],
    traits: [
      {
        title: "Mô Hình WebGL 3D",
        summary: "Dựng hình không gian ba chiều với nhịp vỗ cánh và nghiêng đầu tự nhiên.",
      },
      {
        title: "Đồng Bộ Khẩu Hình",
        summary: "Mỏ chuyển động trực tiếp theo biên độ sóng âm giọng đọc AI trong thời gian thực.",
      },
      {
        title: "Tương Tác Trực Quan",
        summary: "Phản hồi gật đầu lắng nghe theo từng lượt thu âm tạo cảm giác đối thoại thật.",
      },
    ],
    stats: [
      { label: "Chuyển động 3D", value: 95, displayValue: "60 FPS" },
      { label: "Khớp sóng âm TTS", value: 94, displayValue: "Realtime" },
      { label: "Chiều sâu không gian", value: 97, displayValue: "WebGL" },
    ],
  },
];

export const EXAMINER_UPCOMING_SLOTS: UpcomingExaminerSlot[] = [
  {
    id: "upcoming-arthur",
    codeName: "LONDON · GEN-2",
    name: "Prof. Arthur",
    epithet: "Giám khảo Anh–Anh Học thuật",
    silhouetteNote: "Đang phát triển",
  },
  {
    id: "upcoming-claire",
    codeName: "OXFORD · GEN-2",
    name: "Ms. Claire",
    epithet: "Chuyên gia Khảo thí Band 8.5+",
    silhouetteNote: "Sắp ra mắt",
  },
];

export function getExaminerModelById(id?: string | null): ExaminerModelSpec {
  const found = EXAMINER_MODELS.find((model) => model.id === id);
  return found ?? EXAMINER_MODELS[0];
}

export function isExaminerModelId(value: string | null | undefined): value is ExaminerModelId {
  return EXAMINER_MODELS.some((model) => model.id === value);
}

export function readSelectedExaminerModel(): ExaminerModelId {
  if (typeof window === "undefined") return DEFAULT_EXAMINER_MODEL_ID;
  try {
    const raw = window.localStorage.getItem(EXAMINER_STORAGE_KEY);
    if (isExaminerModelId(raw)) return raw;
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return DEFAULT_EXAMINER_MODEL_ID;
}

export function saveSelectedExaminerModel(id: ExaminerModelId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(EXAMINER_STORAGE_KEY, id);
  } catch {
    // Ignore quota/privacy storage errors cleanly.
  }
}

export function getSpellie2DPoseUrl(pack: Spellie2DPack, poseKey: Spellie2DPoseKey): string {
  const filename = pack === "alternate" ? ALTERNATE_POSE_FILES[poseKey] : PRIMARY_POSE_FILES[poseKey];
  return `/images/spellie-examiner-2d/${pack}/${filename}`;
}

export function resolveRuntimeSpellie2DPose(params: {
  state: SpellieExaminerState;
  examState?: SpeakingExamState | null;
  presentationPhase?: CallPresentationPhase;
  completed?: boolean;
  poseOverride?: Spellie2DPoseKey | null;
}): Spellie2DPoseKey {
  const { state, examState, presentationPhase, completed, poseOverride } = params;
  if (poseOverride) return poseOverride;
  if (completed) return "celebration";
  if (examState === "ABORTED") return "closing";
  if (examState === "CLOSING" || presentationPhase === "CONCLUDING") {
    return state === "talking" ? "closing" : "encouraging";
  }
  if (examState === "PART_2_PREPARATION" || presentationPhase === "PREPARING") {
    return "note_taking";
  }
  switch (state) {
    case "talking":
      return examState === "IDENTITY_CHECK" || examState === "MIC_CHECK" ? "welcome" : "speaking";
    case "listening":
      return "listening";
    case "thinking":
      return examState === "PART_2_LONG_TURN" ? "note_taking" : "thinking";
    case "idle":
    default:
      return "idle";
  }
}
