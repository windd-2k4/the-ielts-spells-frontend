import {
  Article,
  ArrowRight,
  BookOpenText,
  BookmarkSimple,
  Cards,
  CaretDown,
  ChartBar,
  ChartLineUp,
  ChartPie,
  Chats,
  Check,
  CheckCircle,
  Checks,
  ClipboardText,
  Compass,
  DownloadSimple,
  Exam,
  Eye,
  GitMerge,
  GridFour,
  Headphones,
  Image as ImageIcon,
  Key,
  List,
  ListChecks,
  ListNumbers,
  MagnifyingGlass,
  MapPin,
  Microphone,
  Notebook,
  NotePencil,
  PaperPlaneTilt,
  PencilSimpleLine,
  Plus,
  PuzzlePiece,
  Robot,
  ShieldCheck,
  Sparkle,
  SpinnerGap,
  Table,
  Tag,
  Textbox,
  TextColumns,
  ThumbsUp,
  Trash,
  TreeStructure,
  TrendUp,
  UploadSimple,
  User,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import type { ComponentType, ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import type { Page } from "../../academic-types";
import { apiFetch, apiUpload } from "../../lib/api";
import type { TestCollectionCover } from "@ielts/contracts";
import type {
  ContentLifecycleStatus,
  MediaAsset,
  PassageSection,
  QuestionGroupIllustration,
  QuestionGroupItem,
  TestBankItem,
  TestBankSummary,
  TestSkill,
  TestType,
  WritingTaskSection,
} from "../../library-types";
import PublishValidationModal from "../test-builder/PublishValidationModal";
import TestPreviewModal from "../test-builder/TestPreviewModal";
import AuthenticatedMediaImage from "../test-builder/AuthenticatedMediaImage";
import AiImportCoverImageField from "./AiImportCoverImageField";
import { clipboardImageFile } from "./clipboardImage";
import PracticeAccessCodesDialog from "./PracticeAccessCodesDialog";
import { SystemTestAssignDialog, SystemTestReportsDialog } from "./SystemTestDialogs";

type Props = {
  onOpenBulkImport: () => void;
};

type AuthoringSkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

type FormatOption =
  | "ALL"
  | "SINGLE"
  | "FULL"
  | "DICTATION"
  | "PASSAGE_1"
  | "PASSAGE_2"
  | "PASSAGE_3"
  | "SECTION_1"
  | "SECTION_2"
  | "SECTION_3"
  | "SECTION_4"
  | "TASK_1"
  | "TASK_2"
  | "PART_1"
  | "PART_2"
  | "PART_3";

type CreateFormat = Exclude<FormatOption, "ALL" | "SINGLE">;

type PhosphorIcon = ComponentType<{
  size?: number;
  weight?: "thin" | "light" | "regular" | "bold" | "fill" | "duotone";
  className?: string;
}>;

type SkillCardConfig = {
  skill: AuthoringSkill;
  label: string;
  description: string;
  icon: PhosphorIcon;
  formats: Array<{ value: CreateFormat; label: string; helper: string }>;
};

type QuestionTypeItem = {
  id: string;
  label: string;
  icon?: PhosphorIcon;
  iconBg?: string;
  iconColor?: string;
};

type CreateTestForm = {
  title: string;
  skill: AuthoringSkill;
  format: CreateFormat;
  durationMinutes: number;
  description: string;
  tagsText: string;
  collection: TestCollection;
};

type TestCollection = string;

const collectionArtwork: Record<string, { badge: string; image: string; art: string }> = {
  INTENSIVE: { badge: "INTENSIVE", image: "/images/practice/reading-orbit-book.png", art: "bg-[#f9e4eb]" },
  FREE: { badge: "FINAL TEST", image: "/images/practice/listening-orbit-headphones.png", art: "bg-[#e4ecfb]" },
  VOL: { badge: "VOL", image: "/images/practice/reading-orbit-book.png", art: "bg-[#fae9d2]" },
};
const customCollectionArtwork = { badge: "BỘ ĐỀ", image: "/images/practice/reading-orbit-book.png", art: "bg-[#f7e7ec]" };

function collectionOf(test: TestBankItem | TestBankSummary): TestCollection {
  if (test.collection) return test.collection;
  const tags = test.tags.map((tag) => tag.toUpperCase());
  if (tags.some((tag) => ["INTENSIVE", "INTENSIVE_LISTENING_READING", "SESSION_1", "SESSION_2"].includes(tag))
      || /^\(session[ _-]*\d+\)/i.test(test.title)) return "INTENSIVE";
  if (tags.some((tag) => /^VOL[ ._-]*\d+|^VOL$|^VOLUME$/.test(tag))
      || /(^|[^a-z])vol[ ._-]*\d+/i.test(`${test.title} ${test.code}`)) return "VOL";
  return "FREE";
}

const statusLabels: Record<ContentLifecycleStatus, string> = {
  DRAFT: "Draft",
  IN_REVIEW: "Chờ duyệt",
  PUBLISHED: "Published",
  ARCHIVED: "Archived",
};

const skillLabels: Record<AuthoringSkill, string> = {
  READING: "Reading",
  LISTENING: "Listening",
  WRITING: "Writing",
  SPEAKING: "Speaking",
};

const formatLabels: Record<FormatOption, string> = {
  ALL: "Tất cả cấu trúc",
  SINGLE: "Bài lẻ",
  FULL: "Full đề",
  DICTATION: "Dictation",
  PASSAGE_1: "Reading Passage 1",
  PASSAGE_2: "Reading Passage 2",
  PASSAGE_3: "Reading Passage 3",
  SECTION_1: "Listening Section 1",
  SECTION_2: "Listening Section 2",
  SECTION_3: "Listening Section 3",
  SECTION_4: "Listening Section 4",
  TASK_1: "Writing Task 1",
  TASK_2: "Writing Task 2",
  PART_1: "Speaking Part 1",
  PART_2: "Speaking Part 2",
  PART_3: "Speaking Part 3",
};

const skillCards: SkillCardConfig[] = [
  {
    skill: "READING",
    label: "Reading",
    description: "Passage lẻ hoặc full 3 passages.",
    icon: BookOpenText,
    formats: [
      { value: "PASSAGE_1", label: "Passage 1", helper: "Bài lẻ 13 câu, dễ tái dùng vào full test." },
      { value: "PASSAGE_2", label: "Passage 2", helper: "Bài lẻ 13–14 câu." },
      { value: "PASSAGE_3", label: "Passage 3", helper: "Bài lẻ 13–14 câu." },
      { value: "FULL", label: "Full đề", helper: "Ghép 3 passages, mặc định 40 câu / 60 phút." },
    ],
  },
  {
    skill: "LISTENING",
    label: "Listening",
    description: "Section lẻ, full test hoặc dictation.",
    icon: Headphones,
    formats: [
      { value: "SECTION_1", label: "Section 1", helper: "Conversation ngắn, form/note/table completion." },
      { value: "SECTION_2", label: "Section 2", helper: "Monologue tình huống đời sống." },
      { value: "SECTION_3", label: "Section 3", helper: "Academic discussion." },
      { value: "SECTION_4", label: "Section 4", helper: "Lecture học thuật." },
      { value: "DICTATION", label: "Dictation", helper: "Luyện nghe chép chính tả." },
      { value: "FULL", label: "Full đề", helper: "4 sections, 40 câu." },
    ],
  },
  {
    skill: "WRITING",
    label: "Writing",
    description: "Task 1, Task 2 hoặc full Writing.",
    icon: PencilSimpleLine,
    formats: [
      { value: "TASK_1", label: "Task 1", helper: "Line graph, bar chart, table, map, process..." },
      { value: "TASK_2", label: "Task 2", helper: "Essay, opinion, discussion, problem-solution..." },
      { value: "FULL", label: "Full đề", helper: "Task 1 + Task 2, 60 phút." },
    ],
  },
  {
    skill: "SPEAKING",
    label: "Speaking",
    description: "Part lẻ hoặc full Speaking.",
    icon: Microphone,
    formats: [
      { value: "PART_1", label: "Part 1", helper: "Warm-up questions." },
      { value: "PART_2", label: "Part 2", helper: "Cue card + follow-up." },
      { value: "PART_3", label: "Part 3", helper: "Discussion mở rộng." },
      { value: "FULL", label: "Full đề", helper: "Part 1–3, 11–14 phút." },
    ],
  },
];

const readingQuestionTypes: QuestionTypeItem[] = [
  { id: "MATCHING_HEADINGS", label: "Matching Headings", icon: ListNumbers, iconBg: "bg-indigo-100", iconColor: "text-indigo-600" },
  { id: "TRUE_FALSE_NOT_GIVEN", label: "True / False / Not Given", icon: CheckCircle, iconBg: "bg-emerald-100", iconColor: "text-emerald-600" },
  { id: "YES_NO_NOT_GIVEN", label: "Yes / No / Not Given", icon: ThumbsUp, iconBg: "bg-teal-100", iconColor: "text-teal-600" },
  { id: "MULTIPLE_CHOICE", label: "Multiple Choice", icon: ListChecks, iconBg: "bg-blue-100", iconColor: "text-blue-600" },
  { id: "MULTIPLE_ANSWERS", label: "Multiple Answers", icon: Checks, iconBg: "bg-sky-100", iconColor: "text-sky-600" },
  { id: "MATCHING_INFORMATION", label: "Matching Information", icon: PuzzlePiece, iconBg: "bg-violet-100", iconColor: "text-violet-600" },
  { id: "MATCHING_FEATURES", label: "Matching Features", icon: Tag, iconBg: "bg-purple-100", iconColor: "text-purple-600" },
  { id: "MATCHING_SENTENCE_ENDINGS", label: "Matching Sentence Endings", icon: GitMerge, iconBg: "bg-fuchsia-100", iconColor: "text-fuchsia-700" },
  { id: "FILL_IN_BLANK", label: "Gap Filling", icon: Textbox, iconBg: "bg-amber-100", iconColor: "text-amber-600" },
  { id: "SHORT_ANSWER", label: "Short-answer Questions", icon: Chats, iconBg: "bg-lime-100", iconColor: "text-lime-700" },
  { id: "SENTENCE_COMPLETION", label: "Sentence Completion", icon: TextColumns, iconBg: "bg-orange-100", iconColor: "text-orange-600" },
  { id: "SUMMARY_COMPLETION", label: "Summary Completion", icon: Notebook, iconBg: "bg-rose-100", iconColor: "text-rose-600" },
  { id: "NOTE_COMPLETION", label: "Note Completion", icon: NotePencil, iconBg: "bg-amber-100", iconColor: "text-amber-700" },
  { id: "TABLE_COMPLETION", label: "Table Completion", icon: Table, iconBg: "bg-cyan-100", iconColor: "text-cyan-700" },
  { id: "FLOW_CHART_COMPLETION", label: "Flow-chart Completion", icon: TreeStructure, iconBg: "bg-green-100", iconColor: "text-green-700" },
  { id: "DIAGRAM_LABELING", label: "Diagram Labeling", icon: TreeStructure, iconBg: "bg-pink-100", iconColor: "text-pink-600" },
];

const listeningQuestionTypes: QuestionTypeItem[] = [
  { id: "FILL_IN_BLANK", label: "Form / Note / Table Completion", icon: ClipboardText, iconBg: "bg-amber-100", iconColor: "text-amber-600" },
  { id: "MAP_DIAGRAM_LABEL", label: "Map / Diagram Label", icon: Compass, iconBg: "bg-rose-100", iconColor: "text-rose-600" },
  { id: "MULTIPLE_CHOICE", label: "Multiple Choice", icon: ListChecks, iconBg: "bg-blue-100", iconColor: "text-blue-600" },
  { id: "MULTIPLE_ANSWERS", label: "Multiple Answers", icon: Checks, iconBg: "bg-sky-100", iconColor: "text-sky-600" },
  { id: "MATCHING_INFORMATION", label: "Matching", icon: PuzzlePiece, iconBg: "bg-purple-100", iconColor: "text-purple-600" },
  { id: "SUMMARY_COMPLETION", label: "Summary Completion", icon: Notebook, iconBg: "bg-emerald-100", iconColor: "text-emerald-600" },
];

const writingQuestionTypes: QuestionTypeItem[] = [
  { id: "LINE_GRAPH", label: "Line Graph", icon: TrendUp, iconBg: "bg-orange-100", iconColor: "text-orange-600" },
  { id: "BAR_CHART", label: "Bar Chart", icon: ChartBar, iconBg: "bg-emerald-100", iconColor: "text-emerald-600" },
  { id: "PIE_CHART", label: "Pie Chart", icon: ChartPie, iconBg: "bg-purple-100", iconColor: "text-purple-600" },
  { id: "TABLE", label: "Table", icon: Table, iconBg: "bg-blue-100", iconColor: "text-blue-600" },
  { id: "MIXED_GRAPH", label: "Mixed Graph", icon: ChartLineUp, iconBg: "bg-amber-100", iconColor: "text-amber-600" },
  { id: "MAP", label: "Map", icon: MapPin, iconBg: "bg-rose-100", iconColor: "text-rose-600" },
  { id: "PROCESS", label: "Process", icon: GitMerge, iconBg: "bg-yellow-100", iconColor: "text-yellow-600" },
  { id: "ESSAY", label: "Essay Task 2", icon: Article, iconBg: "bg-indigo-100", iconColor: "text-indigo-600" },
];

const speakingQuestionTypes: QuestionTypeItem[] = [
  { id: "PERSONAL_QUESTIONS", label: "Personal Questions", icon: User, iconBg: "bg-blue-100", iconColor: "text-blue-600" },
  { id: "CUE_CARD", label: "Cue Card", icon: Cards, iconBg: "bg-purple-100", iconColor: "text-purple-600" },
  { id: "DISCUSSION", label: "Discussion", icon: Chats, iconBg: "bg-emerald-100", iconColor: "text-emerald-600" },
];

const defaultCreateForm: CreateTestForm = {
  title: "",
  skill: "READING",
  format: "PASSAGE_1",
  durationMinutes: 20,
  description: "",
  tagsText: "",
  collection: "FREE",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAuthoringSkill(value: TestSkill | "ALL"): value is AuthoringSkill {
  return value === "READING" || value === "LISTENING" || value === "WRITING" || value === "SPEAKING";
}

function newId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function defaultFormatForSkill(skill: AuthoringSkill): CreateFormat {
  switch (skill) {
    case "READING":
      return "PASSAGE_1";
    case "LISTENING":
      return "SECTION_1";
    case "WRITING":
      return "TASK_1";
    case "SPEAKING":
      return "PART_1";
  }
}

function defaultDuration(skill: AuthoringSkill, format: CreateFormat) {
  if (format === "FULL") {
    if (skill === "READING" || skill === "WRITING") return 60;
    if (skill === "LISTENING") return 40;
    return 15;
  }
  if (skill === "READING") return 20;
  if (skill === "LISTENING") return format === "DICTATION" ? 20 : 10;
  if (skill === "WRITING") return format === "TASK_1" ? 20 : 40;
  return format === "PART_2" ? 4 : 5;
}

function expectedQuestionCount(skill: AuthoringSkill, format: CreateFormat) {
  if (skill === "READING") return format === "FULL" ? 40 : 13;
  if (skill === "LISTENING") return format === "FULL" ? 40 : format === "DICTATION" ? 20 : 10;
  if (skill === "WRITING") return format === "FULL" ? 2 : 1;
  return format === "FULL" ? 3 : 1;
}

function testTypeForFormat(format: CreateFormat): TestType {
  return format === "FULL" ? "FULL_TEST" : "SINGLE_SKILL";
}

function parseTags(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function dateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("vi-VN");
}

function coverImageOf(test: TestBankItem | TestBankSummary): QuestionGroupIllustration | undefined {
  const value = "coverImage" in test
    ? test.coverImage
    : "builderContent" in test ? test.builderContent?.coverImage : undefined;
  if (!value || typeof value !== "object") return undefined;
  const image = value as Record<string, unknown>;
  if (typeof image.assetId !== "string" || typeof image.fileUrl !== "string" || typeof image.filename !== "string" || typeof image.altText !== "string") return undefined;
  return {
    assetId: image.assetId,
    fileUrl: image.fileUrl,
    filename: image.filename,
    altText: image.altText,
    width: typeof image.width === "number" ? image.width : undefined,
    height: typeof image.height === "number" ? image.height : undefined,
  };
}

function normalizeToken(value: string) {
  return value.toLowerCase().replace(/[_/–—-]+/g, " ").replace(/\s+/g, " ").trim();
}

function isFormatOption(value: string): value is FormatOption {
  return [
    "ALL",
    "SINGLE",
    "FULL",
    "DICTATION",
    "PASSAGE_1",
    "PASSAGE_2",
    "PASSAGE_3",
    "SECTION_1",
    "SECTION_2",
    "SECTION_3",
    "SECTION_4",
    "TASK_1",
    "TASK_2",
    "PART_1",
    "PART_2",
    "PART_3",
  ].includes(value);
}

function formatOf(test: TestBankItem | TestBankSummary): FormatOption {
  const content = "builderContent" in test ? test.builderContent ?? {} : {};
  const preset = typeof content.sectionsPreset === "string" ? content.sectionsPreset.toUpperCase() : "";
  if (isFormatOption(preset)) return preset;
  const tagFormat = test.tags.find((tag) => isFormatOption(tag.toUpperCase()));
  if (tagFormat) return tagFormat.toUpperCase() as FormatOption;
  const summaryFormat = "format" in test && typeof test.format === "string" ? test.format.toUpperCase() : "";
  const format = summaryFormat || (typeof content.format === "string" ? content.format.toUpperCase() : "");
  if (isFormatOption(format)) return format;
  if (test.testType === "FULL_TEST" || test.sectionsCount > 1) return "FULL";
  return "SINGLE";
}

function usesWritingTaskImage(skill: TestSkill, format: FormatOption) {
  return skill === "WRITING" && (format === "TASK_1" || format === "FULL");
}

function writingTaskImageOf(test: TestBankItem | TestBankSummary) {
  if ("writingTaskImage" in test && test.writingTaskImage?.fileUrl) return test.writingTaskImage;
  const tasks = "builderContent" in test ? test.builderContent?.tasks : undefined;
  if (!Array.isArray(tasks)) return undefined;
  const task = tasks.find((value, index) => (
    isRecord(value) && (value.taskNo === 1 || (value.taskNo !== 2 && index === 0))
  ));
  if (!isRecord(task) || typeof task.imageUrl !== "string" || !task.imageUrl) return undefined;
  return {
    fileUrl: task.imageUrl,
    altText: typeof task.imageAltText === "string" && task.imageAltText.trim()
      ? task.imageAltText
      : `Hình minh họa Writing Task 1 của đề ${test.title}`,
  };
}

function summaryFromItem(test: TestBankItem): TestBankSummary {
  return {
    ...test,
    format: formatOf(test),
    questionTypes: [],
    coverImage: coverImageOf(test),
    writingTaskImage: writingTaskImageOf(test),
  };
}

function readPassages(content?: Record<string, unknown>): PassageSection[] {
  const rawPassages = content?.passages;
  if (Array.isArray(rawPassages)) {
    return rawPassages.filter(isRecord).map((item, index) => {
      const questionGroups = Array.isArray(item.questionGroups) ? item.questionGroups as QuestionGroupItem[] : [];
      return {
        id: typeof item.id === "string" ? item.id : newId("passage"),
        passageNo: typeof item.passageNo === "number" ? item.passageNo : index + 1,
        title: typeof item.title === "string" ? item.title : `Reading Passage ${index + 1}`,
        content: typeof item.content === "string" ? item.content : "",
        teacherAnnotations: Array.isArray(item.teacherAnnotations)
          ? item.teacherAnnotations as PassageSection["teacherAnnotations"]
          : [],
        questionGroups,
      };
    });
  }

  const legacyPassageContent = content?.passageContent;
  if (isRecord(legacyPassageContent)) {
    return [1, 2, 3]
      .map((passageNo) => ({
        id: newId("passage"),
        passageNo,
        title: `Reading Passage ${passageNo}`,
        content: typeof legacyPassageContent[String(passageNo)] === "string"
          ? legacyPassageContent[String(passageNo)] as string
          : "",
        questionGroups: passageNo === 1 && Array.isArray(content?.questionGroups)
          ? content.questionGroups as QuestionGroupItem[]
          : [],
      }))
      .filter((passage) => passage.content || passage.questionGroups.length > 0);
  }

  return [];
}

function emptyReadingPassage(passageNo: number): PassageSection {
  return {
    id: newId("passage"),
    passageNo,
    title: `Reading Passage ${passageNo}`,
    content: "",
    teacherAnnotations: [],
    questionGroups: [],
  };
}

function cloneReadingPassage(source: TestBankItem, passageNo: number): PassageSection {
  const sourcePassage = readPassages(source.builderContent)[0];
  const questionGroups = (sourcePassage?.questionGroups ?? []).map((group) => ({
    ...group,
    id: newId("group"),
    questions: group.questions.map((question) => {
      const optionIdMap = new Map<string, string>();
      const options = question.options.map((option) => {
        const nextId = newId("option");
        optionIdMap.set(option.id, nextId);
        return { ...option, id: nextId };
      });
      return {
        ...question,
        id: newId("question"),
        options,
        correctAnswers: question.correctAnswers.map((answer) => optionIdMap.get(answer) ?? answer),
      };
    }),
  }));
  return {
    id: newId("passage"),
    passageNo,
    title: sourcePassage?.title || `${source.code} • ${source.title}`,
    content: sourcePassage?.content || "",
    teacherAnnotations: sourcePassage?.teacherAnnotations ?? [],
    questionGroups,
  };
}

function emptyWritingTask(taskNo: 1 | 2): WritingTaskSection {
  return {
    id: newId("writing-task"),
    taskNo,
    title: `Writing Task ${taskNo}`,
    promptHtml: "",
    suggestedTimeMinutes: taskNo === 1 ? 20 : 40,
    minWords: taskNo === 1 ? 150 : 250,
    responseMode: "STRUCTURED",
    rubric: {
      taskAchievementWeight: 25,
      coherenceCohesionWeight: 25,
      lexicalResourceWeight: 25,
      grammaticalAccuracyWeight: 25,
      notes: "",
    },
    sampleBand8Answer: "",
    teacherNotes: "",
    enableAiAssessment: false,
  };
}

function emptySpeakingPart(partNo: 1 | 2 | 3) {
  return {
    id: newId("speaking-part"),
    partNo,
    topicTitle: "",
    cueCardPromptHtml: "",
    cueCardBullets: [],
    hintsEnabled: true,
    hintSteps: partNo === 2 ? ["Trả lời", "Lý do", "Ví dụ", "Kết luận"].map((title) => ({
      id: newId("speaking-hint"),
      title,
      instruction: "",
      options: [],
    })) : [],
    preparationTimeSeconds: partNo === 2 ? 60 : 0,
    answerTimeSeconds: partNo === 2 ? 120 : 30,
    followUpQuestions: [],
    questions: partNo === 1 || partNo === 3 ? [{
      id: newId("speaking-question"),
      promptText: "",
      hintsEnabled: true,
      hintSteps: ["Trả lời", "Lý do", "Ví dụ", "Kết luận"].map((title) => ({
        id: newId("speaking-hint"),
        title,
        instruction: "",
        options: [],
      })),
      sampleResponseText: "",
      teacherNotes: "",
    }] : [],
    recordingConfig: { allowReRecord: true, maxAttempts: 3 },
    rubric: {
      fluencyCoherenceWeight: 25,
      lexicalResourceWeight: 25,
      grammaticalAccuracyWeight: 25,
      pronunciationWeight: 25,
    },
    teacherNotes: "",
  };
}

function emptyListeningPart(partNo: number) {
  return {
    id: newId(`part-${partNo}`),
    partNo,
    title: `Listening Part ${partNo}`,
    transcriptHtml: "",
    questionGroups: [],
  };
}

function buildBuilderContent(form: CreateTestForm, selectedSourceTests: TestBankItem[], coverImage?: QuestionGroupIllustration) {
  const taskImageIsContent = usesWritingTaskImage(form.skill, form.format);
  const base = {
    format: form.format,
    expectedQuestions: expectedQuestionCount(form.skill, form.format),
    authoringSkill: form.skill,
    createdFrom: "TEST_BANK_CREATE_MODAL",
    ...(coverImage && !taskImageIsContent ? { coverImage } : {}),
  };

  if (form.skill === "READING") {
    if (form.format === "FULL") {
      const selectedPassages = selectedSourceTests.slice(0, 3).map((test, index) => cloneReadingPassage(test, index + 1));
      return {
        ...base,
        sectionsPreset: "READING_FULL",
        sourceTestIds: selectedSourceTests.slice(0, 3).map((test) => test.id),
        passages: [1, 2, 3].map((passageNo) => selectedPassages[passageNo - 1] ?? emptyReadingPassage(passageNo)),
      };
    }
    const passageNo = form.format === "PASSAGE_2" ? 2 : form.format === "PASSAGE_3" ? 3 : 1;
    return {
      ...base,
      sectionsPreset: form.format,
      passages: [emptyReadingPassage(passageNo)],
    };
  }

  if (form.skill === "LISTENING") {
    const isFull = form.format === "FULL";
    const partNo = form.format === "SECTION_2" ? 2
      : form.format === "SECTION_3" ? 3
      : form.format === "SECTION_4" ? 4
      : 1;
    const parts = isFull
      ? [1, 2, 3, 4].map(emptyListeningPart)
      : [emptyListeningPart(partNo)];
    return {
      ...base,
      sectionsPreset: form.format,
      format: form.format,
      parts,
    };
  }

  if (form.skill === "WRITING") {
    const taskNumbers: Array<1 | 2> = form.format === "FULL" ? [1, 2] : [form.format === "TASK_2" ? 2 : 1];
    return {
      ...base,
      sectionsPreset: form.format,
      tasks: taskNumbers.map(emptyWritingTask),
    };
  }

  const speakingPartNumbers: Array<1 | 2 | 3> = form.format === "FULL"
    ? [1, 2, 3]
    : [form.format === "PART_2" ? 2 : form.format === "PART_3" ? 3 : 1];
  return {
    ...base,
    sectionsPreset: form.format,
    parts: speakingPartNumbers.map(emptySpeakingPart),
  };
}

function questionTypeList(skill: TestSkill | "ALL") {
  if (skill === "LISTENING") return listeningQuestionTypes;
  if (skill === "WRITING") return writingQuestionTypes;
  if (skill === "SPEAKING") return speakingQuestionTypes;
  return readingQuestionTypes;
}

function renderSkillAvatar(skill: TestSkill) {
  switch (skill) {
    case "READING":
      return (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700 shadow-2xs">
          <BookOpenText size={20} weight="duotone" />
        </span>
      );
    case "LISTENING":
      return (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-100 text-indigo-700 shadow-2xs">
          <Headphones size={20} weight="duotone" />
        </span>
      );
    case "WRITING":
      return (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700 shadow-2xs">
          <PencilSimpleLine size={20} weight="duotone" />
        </span>
      );
    case "SPEAKING":
      return (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-700 shadow-2xs">
          <Microphone size={20} weight="duotone" />
        </span>
      );
    default:
      return (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-stone-100 text-stone-700 shadow-2xs">
          <Exam size={20} weight="duotone" />
        </span>
      );
  }
}

function renderSkillBadge(skill: TestSkill) {
  switch (skill) {
    case "READING":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200/90 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 shadow-2xs">
          <BookOpenText size={13} weight="fill" className="text-sky-600" />
          <span>READING</span>
        </span>
      );
    case "LISTENING":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200/90 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-800 shadow-2xs">
          <Headphones size={13} weight="fill" className="text-indigo-600" />
          <span>LISTENING</span>
        </span>
      );
    case "WRITING":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200/90 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 shadow-2xs">
          <PencilSimpleLine size={13} weight="fill" className="text-amber-600" />
          <span>WRITING</span>
        </span>
      );
    case "SPEAKING":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200/90 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-800 shadow-2xs">
          <Microphone size={13} weight="fill" className="text-rose-600" />
          <span>SPEAKING</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-bold text-stone-700">
          <span>{skill}</span>
        </span>
      );
  }
}

function renderFormatBadge(test: TestBankItem) {
  const format = formatOf(test);
  const label = formatLabels[format] ?? "Chưa xác định";

  if (format === "FULL" || test.testType === "FULL_TEST") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-purple-300/80 bg-gradient-to-r from-purple-100 to-indigo-100 px-2.5 py-1 text-[11px] font-extrabold text-purple-900 shadow-2xs">
        <Cards size={13} weight="fill" className="text-purple-700" />
        <span>Full đề (Full Test)</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
      <span>{label}</span>
    </span>
  );
}

function renderTags(tags: string[]) {
  if (!tags || tags.length === 0) return null;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {tags.slice(0, 3).map((tag, idx) => {
        const isAi = tag.toUpperCase().includes("AI") || tag.toUpperCase().includes("CRAWLED") || tag.toUpperCase().includes("GEMINI") || tag.toUpperCase().includes("NVIDIA");
        return (
          <span
            key={idx}
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
              isAi
                ? "bg-violet-50 text-violet-700 border border-violet-200/70"
                : "bg-stone-100 text-stone-600 border border-stone-200/60"
            }`}
          >
            {isAi && <Sparkle size={10} weight="fill" className="text-violet-500" />}
            <span>{tag}</span>
          </span>
        );
      })}
      {tags.length > 3 && (
        <span className="text-[10px] font-medium text-stone-400">+{tags.length - 3}</span>
      )}
    </div>
  );
}

function statusBadge(status: ContentLifecycleStatus) {
  switch (status) {
    case "PUBLISHED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/80 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 shadow-2xs">
          <CheckCircle size={12} weight="fill" className="text-emerald-600" />
          <span>Published</span>
        </span>
      );
    case "IN_REVIEW":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 shadow-2xs">
          <SpinnerGap size={12} className="animate-spin text-amber-600" />
          <span>Chờ duyệt</span>
        </span>
      );
    case "ARCHIVED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-300/80 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-800 shadow-2xs">
          <span>Archived</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-stone-300/80 bg-stone-100 px-2.5 py-1 text-[11px] font-bold text-stone-700 shadow-2xs">
          <span>Draft</span>
        </span>
      );
  }
}

function SkillCard({
  config,
  skillFilter,
  formatFilter,
  onSelect,
}: {
  config: SkillCardConfig;
  skillFilter: TestSkill | "ALL";
  formatFilter: FormatOption;
  onSelect: (skill: AuthoringSkill, format: FormatOption) => void;
}) {
  const Icon = config.icon;
  const selectedSkill = skillFilter === config.skill;
  const singleActive = selectedSkill && formatFilter !== "FULL" && formatFilter !== "ALL";

  return (
    <article
      className={`overflow-hidden rounded-xl border bg-white transition ${
        selectedSkill ? "border-[#8f4458] ring-2 ring-[#8f4458]/10" : "border-[#e3dce2] hover:border-[#cdbfc6]"
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(config.skill, "ALL")}
        aria-pressed={selectedSkill}
        className={`flex min-h-[52px] w-full items-center gap-2.5 px-3 text-left transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#8f4458]/20 ${
          selectedSkill ? "bg-[#f7e7ec] text-[#743447]" : "bg-[#f8f6fa] text-[#211A1D]"
        }`}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-[#8f4458] shadow-sm">
          <Icon size={17} weight="duotone" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-sm font-extrabold">{config.label}</span>
          <span className="block truncate text-[11px] font-semibold text-[#746A6E]">{config.description}</span>
        </span>
        <CaretDown size={14} className={`shrink-0 text-[#746A6E] transition ${selectedSkill ? "" : "-rotate-90"}`} />
      </button>

      {selectedSkill && (
        <div className="space-y-1.5 border-t border-[#ead2da] p-2">
          <button
            type="button"
            onClick={() => onSelect(config.skill, singleActive ? "ALL" : "SINGLE")}
            aria-pressed={singleActive}
            className="flex min-h-[44px] w-full items-center justify-between rounded-lg px-2.5 text-left hover:bg-[#f8f6fa] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#8f4458]/20"
          >
            <span className="flex items-center gap-2.5 text-sm font-bold text-[#211A1D]">
              <span className={`h-4 w-4 rounded-full border ${singleActive ? "border-[#8f4458] bg-[#8f4458]" : "border-[#cdbfc6] bg-white"}`} />
              Bài lẻ
            </span>
            <CaretDown size={14} className={`text-[#746A6E] transition ${singleActive ? "" : "-rotate-90"}`} />
          </button>

          {singleActive && (
            <div className="ml-4 space-y-1 border-l border-[#e3dce2] pl-2.5">
              {config.formats.filter((item) => item.value !== "FULL").map((format) => (
                <button
                  key={format.value}
                  type="button"
                  onClick={() => onSelect(config.skill, format.value)}
                  aria-pressed={formatFilter === format.value}
                  className={`flex min-h-[40px] w-full items-center justify-between rounded-lg px-2.5 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#8f4458]/20 ${
                    formatFilter === format.value ? "bg-[#f7e7ec] text-[#8f4458]" : "text-[#5f565b] hover:bg-[#f8f6fa]"
                  }`}
                >
                  {format.label}
                  {formatFilter === format.value && <Check size={13} weight="bold" />}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => onSelect(config.skill, "FULL")}
            aria-pressed={formatFilter === "FULL"}
            className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-bold transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#8f4458]/20 ${
              formatFilter === "FULL" ? "bg-[#f7e7ec] text-[#8f4458]" : "text-[#211A1D] hover:bg-[#f8f6fa]"
            }`}
          >
            <span className={`h-4 w-4 rounded-full border ${formatFilter === "FULL" ? "border-[#8f4458] bg-[#8f4458]" : "border-[#cdbfc6] bg-white"}`} />
            Full đề
          </button>
        </div>
      )}
    </article>
  );
}

export function TestBankWorkspace({ onOpenBulkImport }: Props) {
  const navigate = useNavigate();
  const { roles } = useAuth();
  const [tests, setTests] = useState<TestBankSummary[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageInfo, setPageInfo] = useState({ totalElements: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [skillFilter, setSkillFilter] = useState<TestSkill | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<ContentLifecycleStatus | "ALL">("ALL");
  const [collectionFilter, setCollectionFilter] = useState<TestCollection | "ALL">("ALL");
  const [collectionLanding, setCollectionLanding] = useState(true);
  const [collectionCovers, setCollectionCovers] = useState<TestCollectionCover[]>([]);
  const [showCreateCollection, setShowCreateCollection] = useState(false);
  const [collectionName, setCollectionName] = useState("");
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [collectionFormError, setCollectionFormError] = useState("");
  const [assigningCollection, setAssigningCollection] = useState<TestCollection | null>(null);
  const [assignQuery, setAssignQuery] = useState("");
  const [assignSkill, setAssignSkill] = useState<TestSkill | "ALL">("ALL");
  const [assignPage, setAssignPage] = useState(0);
  const [assignResults, setAssignResults] = useState<Page<TestBankSummary> | null>(null);
  const [assignSelectedIds, setAssignSelectedIds] = useState<string[]>([]);
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignError, setAssignError] = useState("");
  const [collectionCoverError, setCollectionCoverError] = useState("");
  const [uploadingCollection, setUploadingCollection] = useState<TestCollection>();
  const [formatFilter, setFormatFilter] = useState<FormatOption>("ALL");
  const [viewMode, setViewMode] = useState<"GRID" | "LIST">("GRID");
  const [selectedQuestionTypes, setSelectedQuestionTypes] = useState<string[]>([]);
  const [publishingTest, setPublishingTest] = useState<TestBankItem | null>(null);
  const [previewTest, setPreviewTest] = useState<TestBankItem | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const showAccessCodes = roles.includes("admin") && searchParams.get("dialog") === "access-codes";
  function setShowAccessCodes(open: boolean) {
    const params = new URLSearchParams(searchParams);
    if (open) params.set("dialog", "access-codes");
    else params.delete("dialog");
    setSearchParams(params, { replace: true });
  }
  const [showSystemReports, setShowSystemReports] = useState(false);
  const [systemAssignTest, setSystemAssignTest] = useState<TestBankItem | null>(null);
  const [systemAssignNotice, setSystemAssignNotice] = useState("");
  const [showImportDropdown, setShowImportDropdown] = useState(false);
  const [createForm, setCreateForm] = useState<CreateTestForm>(defaultCreateForm);
  const [createCoverImage, setCreateCoverImage] = useState<QuestionGroupIllustration>();
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [coverEditorTest, setCoverEditorTest] = useState<TestBankItem | null>(null);
  const [coverDraft, setCoverDraft] = useState<QuestionGroupIllustration>();
  const [coverError, setCoverError] = useState("");
  const [savingCover, setSavingCover] = useState(false);
  const [pastingTestId, setPastingTestId] = useState<string>();
  const [pasteNotice, setPasteNotice] = useState("");
  const [revisingTestId, setRevisingTestId] = useState<string>();
  const [savingCollectionId, setSavingCollectionId] = useState<string>();
  const [reloadToken, setReloadToken] = useState(0);
  const canPublish = roles.includes("admin");
  const canCategorize = canPublish;
  const collectionOptions = collectionCovers.map(({ collection, label }) => ({ value: collection, label }));
  const collectionCards = collectionCovers.map(({ collection, label }) => ({
    value: collection, label, ...(collectionArtwork[collection] ?? customCollectionArtwork),
  }));

  useEffect(() => {
    let active = true;
    void apiFetch<TestCollectionCover[]>("/practice-collections")
      .then((covers) => { if (active) { setCollectionCovers(covers); setCollectionCoverError(""); } })
      .catch(() => { if (active) setCollectionCoverError("Không tải được danh sách bộ đề. Vui lòng tải lại trang."); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!assigningCollection) return;
    let active = true;
    const timeout = window.setTimeout(() => {
      const params = new URLSearchParams({ page: String(assignPage), size: "24" });
      if (assignQuery.trim()) params.set("query", assignQuery.trim());
      if (assignSkill !== "ALL") params.set("skill", assignSkill);
      setAssignLoading(true);
      setAssignError("");
      void apiFetch<Page<TestBankSummary>>(`/admin/test-bank?${params.toString()}`)
        .then((page) => { if (active) setAssignResults(page); })
        .catch((reason: Error) => { if (active) setAssignError(reason.message); })
        .finally(() => { if (active) setAssignLoading(false); });
    }, 250);
    return () => { active = false; window.clearTimeout(timeout); };
  }, [assigningCollection, assignPage, assignQuery, assignSkill]);

  useEffect(() => {
    setPageIndex(0);
  }, [collectionFilter, formatFilter, query, skillFilter, statusFilter]);

  useEffect(() => {
    let active = true;
    const timeout = window.setTimeout(() => {
      const params = new URLSearchParams();
      params.set("size", "24");
      params.set("page", String(pageIndex));
      if (query.trim()) params.set("query", query.trim());
      if (isAuthoringSkill(skillFilter)) params.set("skill", skillFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (collectionFilter !== "ALL") params.set("collection", collectionFilter);
      if (formatFilter === "FULL") {
        params.set("testType", "FULL_TEST");
      } else if (formatFilter !== "ALL") {
        params.set("testType", "SINGLE_SKILL");
        if (formatFilter !== "SINGLE") params.set("format", formatFilter);
      }

      setLoading(true);
      setError("");
      apiFetch<Page<TestBankSummary>>(`/admin/test-bank?${params.toString()}`)
        .then((page) => {
          if (active) {
            setTests(page.content);
            setPageInfo({ totalElements: page.totalElements, totalPages: page.totalPages });
          }
        })
        .catch((reason: Error) => {
          if (active) setError(reason.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [collectionFilter, formatFilter, pageIndex, query, reloadToken, skillFilter, statusFilter]);

  const selectedTypes = questionTypeList(skillFilter);

  const filteredTests = useMemo(() => {
    if (selectedQuestionTypes.length === 0) return tests;
    return tests.filter((test) => {
      const haystack = normalizeToken([
        test.title,
        test.code,
        ...test.tags,
        ...test.questionTypes,
      ].join(" "));
      return selectedQuestionTypes.some((type) => haystack.includes(normalizeToken(type)));
    });
  }, [selectedQuestionTypes, tests]);

  const readingSingleSources = useMemo(() => (
    tests.filter((test) => {
      const format = formatOf(test);
      return test.skill === "READING"
        && test.testType === "SINGLE_SKILL"
        && test.status !== "ARCHIVED"
        && format !== "FULL";
    })
  ), [tests]);

  const createUsesWritingTaskImage = usesWritingTaskImage(createForm.skill, createForm.format);
  const showCollectionCards = collectionLanding && collectionFilter === "ALL" && !query.trim()
    && skillFilter === "ALL" && statusFilter === "ALL" && formatFilter === "ALL" && selectedQuestionTypes.length === 0;

  function handleSelectSkillFormat(skill: AuthoringSkill, format: FormatOption) {
    setSkillFilter(skill);
    setFormatFilter(format);
    setSelectedQuestionTypes([]);
  }

  function handleResetFilters() {
    setQuery("");
    setSkillFilter("ALL");
    setStatusFilter("ALL");
    setCollectionFilter("ALL");
    setFormatFilter("ALL");
    setSelectedQuestionTypes([]);
    setCollectionLanding(true);
  }

  function openCollection(collection: TestCollection) {
    setCollectionFilter(collection);
    setCollectionLanding(false);
  }

  async function createCollection() {
    const name = collectionName.trim();
    if (!name) { setCollectionFormError("Nhập tên bộ đề."); return; }
    setCreatingCollection(true);
    setCollectionFormError("");
    try {
      const created = await apiFetch<TestCollectionCover>("/admin/test-bank/collections", {
        method: "POST", body: JSON.stringify({ name }),
      });
      setCollectionCovers((current) => [...current, created]);
      setShowCreateCollection(false);
      setCollectionName("");
      setPasteNotice(`Đã tạo bộ đề “${created.label}”. Bạn có thể thêm đề mới hoặc xếp đề có sẵn vào bộ.`);
    } catch (reason) {
      setCollectionFormError(reason instanceof Error ? reason.message : "Không thể tạo bộ đề.");
    } finally {
      setCreatingCollection(false);
    }
  }

  function openAssignCollection(collection: TestCollection) {
    setAssigningCollection(collection);
    setAssignQuery("");
    setAssignSkill("ALL");
    setAssignPage(0);
    setAssignResults(null);
    setAssignSelectedIds([]);
    setAssignError("");
  }

  async function assignSelectedTests() {
    if (!assigningCollection || !assignSelectedIds.length) return;
    setAssignSaving(true);
    setAssignError("");
    try {
      await apiFetch<{ updated: number }>(`/admin/test-bank/collections/${assigningCollection}/tests`, {
        method: "PATCH", body: JSON.stringify({ testIds: assignSelectedIds }),
      });
      setPasteNotice(`Đã xếp ${assignSelectedIds.length} đề vào bộ “${collectionCovers.find((item) => item.collection === assigningCollection)?.label ?? assigningCollection}”.`);
      setAssigningCollection(null);
      setReloadToken((current) => current + 1);
    } catch (reason) {
      setAssignError(reason instanceof Error ? reason.message : "Không thể xếp đề vào bộ.");
    } finally {
      setAssignSaving(false);
    }
  }

  function showAllTests() {
    setQuery("");
    setSkillFilter("ALL");
    setStatusFilter("ALL");
    setCollectionFilter("ALL");
    setFormatFilter("ALL");
    setSelectedQuestionTypes([]);
    setCollectionLanding(false);
  }

  async function uploadCollectionCover(collection: TestCollection, file: File) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError("Ảnh bộ đề phải là PNG, JPG hoặc WebP và không vượt quá 5 MB.");
      return;
    }
    setUploadingCollection(collection);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      const cover = await apiUpload<TestCollectionCover>(`/admin/test-bank/collections/${collection}/cover`, body, "PUT");
      setCollectionCovers((current) => current.map((item) => item.collection === collection ? cover : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể lưu ảnh bộ đề.");
    } finally {
      setUploadingCollection(undefined);
    }
  }

  function updateCreateForm(patch: Partial<CreateTestForm>) {
    setCreateForm((current) => ({ ...current, ...patch }));
  }

  function selectCreateSkill(skill: AuthoringSkill) {
    const format = defaultFormatForSkill(skill);
    setCreateForm((current) => ({
      ...current,
      skill,
      format,
      durationMinutes: defaultDuration(skill, format),
    }));
    setSelectedSourceIds([]);
  }

  function selectCreateFormat(format: CreateFormat) {
    setCreateForm((current) => ({
      ...current,
      format,
      durationMinutes: defaultDuration(current.skill, format),
    }));
    if (format !== "FULL") setSelectedSourceIds([]);
  }

  function closeCreateModal() {
    setShowCreateModal(false);
    setCreateForm(defaultCreateForm);
    setCreateCoverImage(undefined);
    setSelectedSourceIds([]);
    setCreating(false);
  }

  async function handleCreateTest() {
    if (!createForm.title.trim()) return;
    setCreating(true);
    setError("");
    try {
      const selectedSourceTests = await Promise.all(
        selectedSourceIds.map((id) => apiFetch<TestBankItem>(`/admin/test-bank/${id}`)),
      );
      const tags = Array.from(new Set([createForm.format, createForm.skill, ...parseTags(createForm.tagsText)]));
      const created = await apiFetch<TestBankItem>("/admin/test-bank", {
        method: "POST",
        body: JSON.stringify({
          title: createForm.title.trim(),
          description: createForm.description.trim() || null,
          skill: createForm.skill,
          testType: testTypeForFormat(createForm.format),
          durationMinutes: createForm.durationMinutes,
          version: "v1.0",
          tags,
          collection: createForm.collection,
          builderContent: buildBuilderContent(createForm, selectedSourceTests, createCoverImage),
        }),
      });
      closeCreateModal();
      navigate(`/test-builder/${createForm.skill.toLowerCase()}/${created.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể tạo đề thi");
      setCreating(false);
    }
  }

  async function changeCollection(test: TestBankSummary, collection: TestCollection) {
    if (collection === collectionOf(test)) return;
    setSavingCollectionId(test.id);
    setError("");
    try {
      const updated = await apiFetch<TestBankItem>(`/admin/test-bank/${test.id}/collection`, {
        method: "PATCH",
        body: JSON.stringify({ collection }),
      });
      setTests((current) => current.map((item) => item.id === test.id ? { ...item, collection: updated.collection } : item));
      setReloadToken((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể đổi mục đề thi.");
    } finally {
      setSavingCollectionId(undefined);
    }
  }

  function renderCollectionControl(test: TestBankSummary) {
    return (
      <label className="block min-w-0 text-[11px] font-semibold text-[#746A6E]">
        <span className="sr-only">Mục của đề {test.title}</span>
        <select value={collectionOf(test)} disabled={!canCategorize || savingCollectionId === test.id}
          onChange={(event) => void changeCollection(test, event.target.value as TestCollection)}
          className="min-h-9 w-full max-w-full rounded-lg border border-[#e3dce2] bg-white px-2 text-[11px] font-bold text-[#8f4458] focus:border-[#8f4458] focus:outline-none focus:ring-2 focus:ring-[#8f4458]/15 disabled:opacity-65">
          {collectionOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
    );
  }

  async function handleArchive(test: TestBankItem) {
    const confirmed = window.confirm(`Archive đề "${test.title}"? Đề sẽ bị ẩn khỏi danh sách mặc định nhưng không bị xóa dữ liệu.`);
    if (!confirmed) return;
    try {
      await apiFetch<void>(`/admin/test-bank/${test.id}`, { method: "DELETE" });
      setTests((current) => current.filter((item) => item.id !== test.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể archive đề thi");
    }
  }

  async function handleCreateRevision(test: TestBankItem) {
    setError("");
    setRevisingTestId(test.id);
    try {
      const draft = await apiFetch<TestBankItem>(`/admin/test-bank/${test.id}/revisions`, {
        method: "POST",
        body: JSON.stringify({ draftRevision: test.draftRevision }),
      });
      setTests((current) => current.map((item) => item.id === draft.id ? summaryFromItem(draft) : item));
      navigate(`/test-builder/${draft.skill.toLowerCase()}/${draft.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể tạo bản chỉnh sửa từ phiên bản đã xuất bản.");
    } finally {
      setRevisingTestId(undefined);
    }
  }

  async function handleReturnToDraft(test: TestBankItem) {
    setError("");
    try {
      const updated = await apiFetch<TestBankItem>(`/admin/test-bank/${test.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "DRAFT", draftRevision: test.draftRevision }),
      });
      setTests((current) => current.map((item) => item.id === updated.id ? summaryFromItem(updated) : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể trả đề về nháp.");
    }
  }

  async function openCoverEditor(test: TestBankItem) {
    setCoverError("");
    try {
      const detail = await apiFetch<TestBankItem>(`/admin/test-bank/${test.id}`);
      setCoverEditorTest(detail);
      setCoverDraft(coverImageOf(detail));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể tải nội dung đề thi.");
    }
  }

  async function saveCoverImage() {
    if (!coverEditorTest) return;
    const builderContent = { ...(coverEditorTest.builderContent ?? {}) };
    if (coverDraft) builderContent.coverImage = coverDraft;
    else delete builderContent.coverImage;

    setSavingCover(true);
    setCoverError("");
    try {
      const updated = await apiFetch<TestBankItem>(`/admin/test-bank/${coverEditorTest.id}`, {
        method: "PUT",
        body: JSON.stringify({
          title: coverEditorTest.title,
          description: coverEditorTest.description ?? null,
          skill: coverEditorTest.skill,
          testType: coverEditorTest.testType,
          durationMinutes: coverEditorTest.durationMinutes,
          version: coverEditorTest.version,
          tags: coverEditorTest.tags,
          draftRevision: coverEditorTest.draftRevision,
          builderContent,
        }),
      });
      setTests((current) => current.map((test) => test.id === updated.id ? summaryFromItem(updated) : test));
      setCoverEditorTest(null);
      setCoverDraft(undefined);
    } catch (reason) {
      setCoverError(reason instanceof Error ? reason.message : "Không thể lưu ảnh minh họa.");
    } finally {
      setSavingCover(false);
    }
  }

  async function pasteTestCover(test: TestBankSummary, file: File) {
    if (pastingTestId) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError("Ảnh minh họa phải là PNG, JPG hoặc WebP và không vượt quá 10 MB.");
      return;
    }
    setPastingTestId(test.id);
    setError("");
    setPasteNotice("");
    try {
      const detail = await apiFetch<TestBankItem>(`/admin/test-bank/${test.id}`);
      if (usesWritingTaskImage(detail.skill, formatOf(detail))) {
        throw new Error("Ảnh Writing Task 1 cần sửa trong Builder.");
      }
      if (detail.status !== "DRAFT" && detail.status !== "PUBLISHED") {
        throw new Error("Chỉ có thể dán ảnh cho đề nháp hoặc đề đã xuất bản.");
      }
      const body = new FormData();
      body.append("file", file);
      const asset = await apiUpload<MediaAsset>("/admin/library/media", body);
      if (asset.mimeType !== "IMAGE") throw new Error("Tệp dán không được nhận diện là hình ảnh.");
      const editable = detail.status === "PUBLISHED"
        ? await apiFetch<TestBankItem>(`/admin/test-bank/${test.id}/revisions`, {
          method: "POST",
          body: JSON.stringify({ draftRevision: detail.draftRevision }),
        })
        : detail;
      if (detail.status === "PUBLISHED") {
        setTests((current) => current.map((item) => item.id === editable.id ? summaryFromItem(editable) : item));
      }
      const builderContent = {
        ...(editable.builderContent ?? {}),
        coverImage: {
          assetId: asset.id,
          fileUrl: asset.fileUrl,
          filename: asset.filename,
          altText: coverImageOf(editable)?.altText ?? "",
          width: asset.dimensions?.width,
          height: asset.dimensions?.height,
        },
      };
      const updated = await apiFetch<TestBankItem>(`/admin/test-bank/${test.id}`, {
        method: "PUT",
        body: JSON.stringify({
          title: editable.title,
          description: editable.description ?? null,
          skill: editable.skill,
          testType: editable.testType,
          durationMinutes: editable.durationMinutes,
          version: editable.version,
          tags: editable.tags,
          draftRevision: editable.draftRevision,
          builderContent,
        }),
      });
      setTests((current) => current.map((item) => item.id === updated.id ? summaryFromItem(updated) : item));
      setPasteNotice(detail.status === "PUBLISHED"
        ? `Đã tạo bản chỉnh sửa và lưu ảnh cho “${test.title}”. Xuất bản lại để học viên thấy ảnh mới.`
        : `Đã lưu ảnh minh họa cho “${test.title}”.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể dán ảnh minh họa.");
    } finally {
      setPastingTestId(undefined);
    }
  }

  function renderPasteableCover(test: TestBankSummary, content: ReactNode, className: string) {
    const busy = pastingTestId === test.id;
    return (
      <div className={`${className} relative`}>
        {content}
        <div contentEditable suppressContentEditableWarning role="textbox" aria-multiline={false}
          aria-label={`Dán ảnh minh họa cho ${test.title}. Nhấp chuột phải rồi chọn Dán, hoặc nhấn Ctrl+V.`}
          title={test.status === "PUBLISHED" ? "Bấm vào ảnh rồi dán Ctrl+V để tạo bản chỉnh sửa" : "Nhấp để sửa ảnh; nhấp chuột phải để dán ảnh"}
          onBeforeInput={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            if (event.key === "Enter" && test.status === "DRAFT") { event.preventDefault(); void openCoverEditor(test); }
          }}
          onClick={() => { if (!busy && test.status === "DRAFT") void openCoverEditor(test); }}
          onPaste={(event) => {
            event.preventDefault();
            const file = clipboardImageFile(event.clipboardData);
            if (file && !busy) void pasteTestCover(test, file);
          }}
          className="absolute inset-0 z-10 cursor-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#8f4458]"
        />
        {busy && <span className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-white/75 text-xs font-bold text-[#8f4458]"><SpinnerGap size={20} className="animate-spin" />Đang lưu ảnh...</span>}
      </div>
    );
  }

  function renderTestActions(test: TestBankItem) {
    const actionClass = "grid h-11 w-11 shrink-0 place-items-center rounded-xl transition focus:outline-none focus:ring-2 focus:ring-[#8f4458]/30";
    return (
      <div className="flex items-center justify-end gap-1">
        <button
          type="button"
          onClick={() => {
            void apiFetch<TestBankItem>(`/admin/test-bank/${test.id}`)
              .then(setPreviewTest)
              .catch((reason: Error) => setError(reason.message));
          }}
          className={`${actionClass} text-[#746A6E] hover:bg-[#f1eef4]`}
          title="Xem trước"
          aria-label={`Xem trước ${test.title}`}
        >
          <Eye size={17} />
        </button>
        {test.status === "DRAFT" && (
          <Link
            to={`/test-builder/${test.skill.toLowerCase()}/${test.id}`}
            className={`${actionClass} text-[#8f4458] hover:bg-[#f7e7ec]`}
            title="Mở Test Builder"
            aria-label={`Mở Test Builder cho ${test.title}`}
          >
            <NotePencil size={17} />
          </Link>
        )}
        {test.status === "PUBLISHED" && (
          canPublish && test.publishedVersion && <button
            type="button"
            onClick={() => { setSystemAssignNotice(""); setSystemAssignTest(test); }}
            className={`${actionClass} text-[#8f4458] hover:bg-[#f7e7ec]`}
            title="Giao đề toàn hệ thống"
            aria-label={`Giao đề ${test.title} toàn hệ thống`}
          >
            <PaperPlaneTilt size={18} weight="duotone" />
          </button>
        )}
        {test.status === "PUBLISHED" && (
          <button
            type="button"
            onClick={() => void handleCreateRevision(test)}
            disabled={revisingTestId === test.id}
            className={`${actionClass} text-[#8f4458] hover:bg-[#f7e7ec]`}
            title="Tạo bản chỉnh sửa để cập nhật ảnh và nội dung"
            aria-label={`Tạo bản chỉnh sửa để cập nhật ảnh và nội dung cho ${test.title}`}
          >
            {revisingTestId === test.id ? <SpinnerGap size={17} className="animate-spin" /> : <NotePencil size={17} />}
          </button>
        )}
        {test.status === "DRAFT" && (
          <button
            type="button"
            onClick={() => setPublishingTest(test)}
            className={`${actionClass} text-[#237653] hover:bg-emerald-50`}
            title={canPublish ? "Xuất bản" : "Gửi duyệt"}
            aria-label={`${canPublish ? "Xuất bản" : "Gửi duyệt"} ${test.title}`}
          >
            <ShieldCheck size={17} />
          </button>
        )}
        {test.status === "IN_REVIEW" && canPublish && (
          <>
            <button
              type="button"
              onClick={() => void handleReturnToDraft(test)}
              className={`${actionClass} text-[#8f4458] hover:bg-[#f7e7ec]`}
              title="Trả về nháp"
              aria-label={`Trả ${test.title} về nháp`}
            >
              <PencilSimpleLine size={17} />
            </button>
            <button
              type="button"
              onClick={() => setPublishingTest(test)}
              className={`${actionClass} text-[#237653] hover:bg-emerald-50`}
              title="Duyệt và xuất bản"
              aria-label={`Duyệt và xuất bản ${test.title}`}
            >
              <ShieldCheck size={17} />
            </button>
          </>
        )}
        {test.status !== "ARCHIVED" && (
          <button
            type="button"
            onClick={() => void handleArchive(test)}
            className={`${actionClass} text-[#b4232d] hover:bg-rose-50`}
            title="Archive đề"
            aria-label={`Archive ${test.title}`}
          >
            <Trash size={17} />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-2 rounded-xl border border-[#e3dce2] bg-white px-3 py-2 shadow-sm md:px-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 lg:w-[220px] lg:shrink-0 xl:w-[250px]">
          <h1 className="font-display text-base font-extrabold tracking-tight text-[#211A1D] md:text-lg">
            Ngân hàng đề thi IELTS
          </h1>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 lg:min-w-0 lg:flex-1 lg:flex-nowrap lg:justify-end">
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
          <label className="relative min-w-0 flex-1 sm:max-w-[300px]">
            <span className="sr-only">Tìm theo tên hoặc mã đề</span>
            <MagnifyingGlass size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#746A6E]" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm tên, mã đề, tag..."
              className="min-h-10 w-full rounded-xl border border-[#e3dce2] bg-white pl-10 pr-3 text-xs focus:border-[#8f4458] focus:outline-none focus:ring-2 focus:ring-[#8f4458]/15"
            />
          </label>

          <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Điều hướng bộ đề">
            <button type="button" onClick={handleResetFilters}
              aria-label="Chọn bộ đề" title="Chọn bộ đề" aria-pressed={showCollectionCards}
              className={`grid h-10 w-10 place-items-center rounded-xl border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f4458] ${showCollectionCards ? "border-[#8f4458] bg-[#f7e7ec] text-[#8f4458]" : "border-[#e3dce2] bg-white text-[#746A6E] hover:bg-[#f7e7ec]"}`}>
              <Cards size={19} weight="duotone" />
            </button>
            <button type="button" onClick={showAllTests}
              aria-label="Xem tất cả đề" title="Xem tất cả đề" aria-pressed={!showCollectionCards && collectionFilter === "ALL"}
              className={`grid h-10 w-10 place-items-center rounded-xl border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f4458] ${!showCollectionCards && collectionFilter === "ALL" ? "border-[#8f4458] bg-[#f7e7ec] text-[#8f4458]" : "border-[#e3dce2] bg-white text-[#746A6E] hover:bg-[#f7e7ec]"}`}>
              <List size={19} weight="duotone" />
            </button>
          </div>
          </div>

          {canPublish && <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Mã truy cập và báo cáo toàn hệ thống">
            <button type="button" onClick={() => setShowAccessCodes(true)} title="Cấu hình mã" aria-label="Cấu hình mã"
              className="grid size-10 place-items-center rounded-xl border border-[#e3dce2] bg-white text-[#8f4458] shadow-sm hover:bg-[#f7e7ec] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f4458]">
              <Key size={19} weight="duotone" />
            </button>
            <button type="button" onClick={() => setShowSystemReports(true)} title="Báo cáo đề toàn hệ thống" aria-label="Báo cáo đề toàn hệ thống"
              className="grid size-10 place-items-center rounded-xl border border-[#e3dce2] bg-white text-[#8f4458] shadow-sm hover:bg-[#f7e7ec] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f4458]">
              <ChartBar size={19} weight="duotone" />
            </button>
          </div>}

          <label htmlFor="test-bank-status" className="sr-only">Lọc theo trạng thái</label>
          <select
            id="test-bank-status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as ContentLifecycleStatus | "ALL")}
            className="min-h-10 rounded-xl border border-[#e3dce2] bg-white px-3 text-xs font-semibold text-[#211A1D] focus:border-[#8f4458] focus:outline-none focus:ring-2 focus:ring-[#8f4458]/15"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="DRAFT">Draft</option>
            <option value="IN_REVIEW">Chờ duyệt</option>
            <option value="PUBLISHED">Published</option>
            <option value="ARCHIVED">Archived</option>
          </select>

          {/* Dropdown menu cho các tính năng Import & Crawl */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowImportDropdown(!showImportDropdown)}
              className="inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#e3dce2] bg-white px-3 text-xs font-bold text-[#211A1D] shadow-sm transition hover:border-[#cdbfc6] hover:bg-[#f8f6fa] focus:outline-none"
            >
              <DownloadSimple size={18} className="text-[#8f4458]" />
              <span>Import &amp; Crawl</span>
              <CaretDown size={14} className={`text-[#746A6E] transition-transform duration-200 ${showImportDropdown ? "rotate-180" : ""}`} />
            </button>

            {showImportDropdown && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowImportDropdown(false)} />
                <div className="absolute right-0 z-20 mt-2 w-64 rounded-2xl border border-[#e3dce2] bg-white p-2 shadow-xl ring-1 ring-black/5 animate-in fade-in slide-in-from-top-2 duration-150">
                  <button
                    type="button"
                    onClick={() => { setShowImportDropdown(false); navigate("/test-bank/import-ai"); }}
                    className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left text-sm font-semibold text-[#211A1D] hover:bg-[#f7e7ec] hover:text-[#743447] transition"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f7e7ec] text-[#8f4458]">
                      <Sparkle size={17} weight="duotone" />
                    </span>
                    <div>
                      <div className="font-bold">Nhập đề bằng AI</div>
                      <div className="text-[11px] font-normal text-[#746A6E]">Dán văn bản hoặc file PDF</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setShowImportDropdown(false); navigate("/test-bank/crawl-hub"); }}
                    className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left text-sm font-semibold text-[#211A1D] hover:bg-[#e0e7ff] hover:text-[#3730a3] transition"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#e0e7ff] text-[#4338ca]">
                      <Robot size={17} weight="duotone" />
                    </span>
                    <div>
                      <div className="font-bold">Kho Đề Crawl Hub</div>
                      <div className="text-[11px] font-normal text-[#746A6E]">Duyệt đề cào Open Source</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setShowImportDropdown(false); onOpenBulkImport(); }}
                    className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left text-sm font-semibold text-[#211A1D] hover:bg-[#f1eef4] transition"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f1eef4] text-[#4a4044]">
                      <UploadSimple size={17} weight="bold" />
                    </span>
                    <div>
                      <div className="font-bold">Import Excel / CSV</div>
                      <div className="text-[11px] font-normal text-[#746A6E]">Tải lên định dạng bảng mẫu</div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Nút Tạo đề mới */}
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#8f4458] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#743447]"
          >
            <Plus size={18} weight="bold" />
            Tạo đề mới
          </button>
        </div>
      </header>
      {systemAssignNotice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{systemAssignNotice}</p>}

      <div className="flex flex-col items-start gap-4 lg:flex-row">
        <aside
          aria-label="Lọc kỹ năng và cấu trúc đề"
          className="w-full shrink-0 rounded-[18px] border border-[#e3dce2] bg-white p-3 shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:w-72 lg:overflow-y-auto"
        >
          <div className="flex items-start justify-between gap-3 px-1 pb-3">
            <div>
              <h2 className="font-display text-sm font-extrabold leading-5 text-[#211A1D]">Phân loại đề thi</h2>
              <p className="mt-0.5 text-[11px] leading-4 text-[#746A6E]">Chọn kỹ năng và cấu trúc.</p>
            </div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="min-h-[36px] shrink-0 rounded-lg px-2 text-[11px] font-bold text-[#8f4458] transition hover:bg-[#f7e7ec] focus:outline-none focus:ring-2 focus:ring-[#8f4458]/20"
            >
              Đặt lại
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
            {skillCards.map((card) => (
              <SkillCard
                key={card.skill}
                config={card}
                skillFilter={skillFilter}
                formatFilter={formatFilter}
                onSelect={handleSelectSkillFormat}
              />
            ))}
          </div>

          {(skillFilter !== "ALL" || formatFilter !== "ALL") && (
            <div className="mt-4 border-t border-[#e3dce2] pt-4">
              <div className="px-1">
                <h3 className="font-display text-sm font-extrabold text-[#211A1D]">Loại câu hỏi / task</h3>
                <p className="mt-0.5 text-[11px] leading-4 text-[#746A6E]">Lọc sâu theo dạng bài đã gắn trong đề.</p>
              </div>
              <div className="mt-2 space-y-1">
                {selectedQuestionTypes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedQuestionTypes([])}
                    className="min-h-[36px] rounded-lg px-2 text-[11px] font-bold text-[#8f4458] hover:bg-[#f7e7ec] focus:outline-none focus:ring-2 focus:ring-[#8f4458]/20"
                  >
                    Xóa lựa chọn loại bài
                  </button>
                )}
                {selectedTypes.map((item) => {
                  const checked = selectedQuestionTypes.includes(item.id);
                  const ItemIcon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => {
                        setSelectedQuestionTypes((current) => (
                          current.includes(item.id)
                            ? current.filter((value) => value !== item.id)
                            : [...current, item.id]
                        ));
                      }}
                      className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border px-2.5 text-left text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#8f4458]/20 ${
                        checked
                          ? "border-[#8f4458]/30 bg-[#f7e7ec] text-[#8f4458]"
                          : "border-transparent text-[#211A1D] hover:bg-[#f8f6fa]"
                      }`}
                    >
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${checked ? "border-[#8f4458] bg-[#8f4458]" : "border-[#cdbfc6] bg-white"}`}>
                        {checked && <Check size={13} weight="bold" className="text-white" />}
                      </span>
                      {ItemIcon && (
                        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ${item.iconBg ?? "bg-stone-100"} ${item.iconColor ?? "text-stone-700"}`}>
                          <ItemIcon size={14} weight="fill" />
                        </span>
                      )}
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        <section className="w-full min-w-0 flex-1">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-[#b4232d]">
              {error}
            </div>
          )}
          {pasteNotice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">{pasteNotice}</p>}

          {showCollectionCards ? (
            <>
            {collectionCoverError && <p role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-[#b4232d]">{collectionCoverError}</p>}
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Các bộ đề">
              {collectionCards.map((collection) => (
                <article key={collection.value} className="relative overflow-hidden rounded-[20px] border border-[#e3dce2] bg-white transition hover:border-[#8f4458]/60 hover:shadow-sm">
                  <button type="button" onClick={() => openCollection(collection.value)}
                    className="group block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8f4458]"
                    aria-label={`Mở ${collection.label}`}>
                    <span className={`relative grid h-44 place-items-center overflow-hidden ${collection.art}`}>
                      <span className="absolute inset-3 rounded-xl border border-white/80" aria-hidden="true" />
                      <img src={collection.image} alt="" className="relative h-36 w-4/5 object-contain drop-shadow-lg transition-transform duration-200 group-hover:scale-105" />
                      {collectionCovers.find((item) => item.collection === collection.value)?.imageUrl && (
                        <AuthenticatedMediaImage framed fileUrl={collectionCovers.find((item) => item.collection === collection.value)?.imageUrl ?? ""}
                          alt="" className="absolute inset-0 block h-full w-full overflow-hidden bg-[#f5eff1]" />
                      )}
                      <span className="absolute left-4 top-4 rounded-lg bg-white/85 px-2.5 py-1 text-[10px] font-extrabold tracking-wide text-[#743447]">{collection.badge}</span>
                    </span>
                    <span className="flex min-h-16 items-center justify-between gap-3 px-4 py-3">
                      <span className="min-w-0"><strong className="block font-display text-sm font-extrabold leading-5 text-[#211A1D]">{collection.label}</strong></span>
                      <ArrowRight size={19} className="shrink-0 text-[#8f4458]" aria-hidden="true" />
                    </span>
                  </button>
                  {canCategorize && (
                    <div contentEditable suppressContentEditableWarning role="textbox" aria-multiline={false}
                      aria-label={`Dán ảnh đại diện cho ${collection.label}. Nhấp chuột phải rồi chọn Dán, hoặc nhấn Ctrl+V.`}
                      title="Bấm vào ảnh rồi dán Ctrl+V, hoặc nhấp chuột phải chọn Dán"
                      onBeforeInput={(event) => event.preventDefault()}
                      onPaste={(event) => {
                        event.preventDefault();
                        const file = clipboardImageFile(event.clipboardData);
                        if (file && !uploadingCollection) void uploadCollectionCover(collection.value, file);
                      }}
                      className="absolute inset-x-0 top-0 z-10 h-44 cursor-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#8f4458]" />
                  )}
                  <div className="border-t border-[#e3dce2] px-4 py-2">
                    <button type="button" onClick={() => { setCreateForm((current) => ({ ...current, collection: collection.value })); setShowCreateModal(true); }}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-[#8f4458] hover:bg-[#f7e7ec] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f4458]">
                      <Plus size={16} weight="bold" /> Thêm đề
                    </button>
                    {canCategorize && (
                      <>
                      <button type="button" onClick={() => openAssignCollection(collection.value)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-[#8f4458] hover:bg-[#f7e7ec] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f4458]">
                        <Cards size={16} /> Xếp đề có sẵn
                      </button>
                      <label htmlFor={`collection-cover-${collection.value}`} className="ml-1 inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-[#8f4458] hover:bg-[#f7e7ec] focus-within:outline focus-within:outline-2 focus-within:outline-[#8f4458]">
                        {uploadingCollection === collection.value ? <SpinnerGap size={16} className="animate-spin" /> : <ImageIcon size={16} />}
                        {uploadingCollection === collection.value ? "Đang lưu..." : "Thay ảnh đại diện"}
                        <input id={`collection-cover-${collection.value}`} type="file" accept="image/png,image/jpeg,image/webp"
                          className="sr-only" disabled={Boolean(uploadingCollection)}
                          onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadCollectionCover(collection.value, file); event.target.value = ""; }} />
                      </label>
                      <button type="button" disabled={Boolean(uploadingCollection)}
                        title={`Bấm rồi dán ảnh đại diện cho ${collection.label} bằng Ctrl+V`}
                        onPaste={(event) => {
                          const file = clipboardImageFile(event.clipboardData);
                          if (!file) return;
                          event.preventDefault();
                          if (!uploadingCollection) void uploadCollectionCover(collection.value, file);
                        }}
                        className="inline-flex min-h-10 items-center rounded-lg px-2 text-xs font-bold text-[#8f4458] hover:bg-[#f7e7ec] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f4458] disabled:opacity-50">
                        Dán ảnh Ctrl+V
                      </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
              {canCategorize && <button type="button" onClick={() => { setCollectionFormError(""); setShowCreateCollection(true); }}
                className="flex min-h-[330px] flex-col items-center justify-center gap-3 rounded-[20px] border-2 border-dashed border-[#d9b7c2] bg-[#fff9fb] p-6 text-center text-[#8f4458] transition hover:border-[#8f4458] hover:bg-[#f7e7ec] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8f4458]"
                aria-label="Tạo bộ đề mới">
                <span className="grid size-16 place-items-center rounded-2xl border border-[#e9cbd4] bg-white shadow-sm"><Plus size={30} weight="bold" /></span>
                <strong className="font-display text-base">Tạo bộ đề mới</strong>
                <span className="max-w-52 text-xs font-medium text-[#746A6E]">Đặt tên, rồi thêm đề mới hoặc xếp đề đã có vào bộ.</span>
              </button>}
            </div>
            </>
          ) : (
          <div className="overflow-hidden rounded-[18px] border border-[#e3dce2] bg-white shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-[#e3dce2] bg-[#fbf9fb] px-4 py-3">
              <div>
                <h2 className="font-display text-sm font-extrabold text-[#211A1D]">Danh sách đề thi</h2>
                <p className="text-[11px] text-[#746A6E]">
                  {loading ? "Đang tải..." : `Hiển thị ${filteredTests.length}/${pageInfo.totalElements} đề`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {canCategorize && collectionFilter !== "ALL" && (
                  <button type="button" onClick={() => openAssignCollection(collectionFilter)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#d9b7c2] bg-white px-3 text-xs font-bold text-[#8f4458] hover:bg-[#f7e7ec] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f4458]">
                    <Plus size={15} weight="bold" /> Xếp đề có sẵn
                  </button>
                )}
                <span className="hidden text-xs font-bold text-[#746A6E] sm:inline">Hiển thị:</span>
                <div className="inline-flex rounded-xl border border-[#e3dce2] bg-white p-0.5" role="group" aria-label="Chế độ hiển thị ngân hàng đề">
                  <button
                    type="button"
                    onClick={() => setViewMode("LIST")}
                    aria-pressed={viewMode === "LIST"}
                    className={`grid h-11 w-11 place-items-center rounded-lg transition ${viewMode === "LIST" ? "bg-[#8f4458] text-white" : "text-[#746A6E] hover:bg-[#f1eef4]"}`}
                    title="Hiển thị dạng danh sách"
                    aria-label="Hiển thị dạng danh sách"
                  >
                    <List size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("GRID")}
                    aria-pressed={viewMode === "GRID"}
                    className={`grid h-11 w-11 place-items-center rounded-lg transition ${viewMode === "GRID" ? "bg-[#8f4458] text-white" : "text-[#746A6E] hover:bg-[#f1eef4]"}`}
                    title="Hiển thị dạng lưới"
                    aria-label="Hiển thị dạng lưới"
                  >
                    <GridFour size={18} />
                  </button>
                </div>
              </div>
            </div>

            {viewMode === "LIST" ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1040px] table-fixed border-collapse text-left text-xs">
                  <caption className="sr-only">Danh sách đề thi trong ngân hàng đề</caption>
                  <colgroup>
                    <col className="w-[38%]" />
                    <col className="w-[18%]" />
                    <col className="w-[11%]" />
                    <col className="w-[12%]" />
                    <col className="w-[11%]" />
                    <col className="w-[10%]" />
                  </colgroup>
                  <thead>
                    <tr className="border-y border-[#e3dce2] bg-[#f4f0f3] text-[11px] font-bold uppercase tracking-[0.08em] text-[#746A6E]">
                      <th scope="col" className="px-5 py-3">Đề thi</th>
                      <th scope="col" className="px-4 py-3">Phân loại</th>
                      <th scope="col" className="px-4 py-3">Quy mô</th>
                      <th scope="col" className="px-4 py-3">Phiên bản</th>
                      <th scope="col" className="px-4 py-3">Trạng thái</th>
                      <th scope="col" className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3dce2] bg-white">
                    {loading && (
                      <tr>
                        <td colSpan={6} className="p-10 text-center text-[#746A6E]">
                          <SpinnerGap className="mr-2 inline animate-spin" />
                          Đang tải dữ liệu...
                        </td>
                      </tr>
                    )}
                    {!loading && filteredTests.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-10 text-center text-[#746A6E]">
                          Chưa có đề thi phù hợp với bộ lọc hiện tại.
                        </td>
                      </tr>
                    )}
                    {!loading && filteredTests.map((test) => {
                      const format = formatOf(test);
                      const usesTaskImage = usesWritingTaskImage(test.skill, format);
                      const thumbnailImage = usesTaskImage ? writingTaskImageOf(test) : coverImageOf(test);
                      const thumbnail = thumbnailImage ? (
                        <AuthenticatedMediaImage
                          fileUrl={thumbnailImage.fileUrl}
                          alt={thumbnailImage.altText || ""}
                          className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <span className="flex h-full flex-col items-center justify-center gap-1 bg-[#f4f0f3] text-[#8f4458]">
                          <ImageIcon size={20} weight="duotone" />
                          <span className="text-[10px] font-bold">
                            {test.status === "DRAFT" ? "Thêm ảnh" : "Chưa có ảnh"}
                          </span>
                        </span>
                      );
                      const thumbnailClass = "group relative block h-[72px] w-24 shrink-0 overflow-hidden rounded-xl border border-[#e3dce2] bg-[#f4f0f3] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8f4458]";

                      return (
                        <tr key={test.id} className="align-middle transition-colors hover:bg-[#faf8f9]">
                          <td className="px-5 py-3.5">
                            <div className="flex min-w-0 items-center gap-3.5">
                              {test.status === "DRAFT" ? (
                                usesTaskImage ? (
                                  <Link
                                    to={`/test-builder/writing/${test.id}`}
                                    className={thumbnailClass}
                                    aria-label={`${thumbnailImage ? "Sửa" : "Thêm"} ảnh đề bài Writing Task 1 cho ${test.title}`}
                                  >
                                    {thumbnail}
                                  </Link>
                                ) : (
                                  renderPasteableCover(test, thumbnail, thumbnailClass)
                                )
                              ) : test.status === "PUBLISHED" && !usesTaskImage ? (
                                renderPasteableCover(test, thumbnail, thumbnailClass)
                              ) : test.status === "PUBLISHED" ? (
                                <button
                                  type="button"
                                  disabled={revisingTestId === test.id}
                                  onClick={() => void handleCreateRevision(test)}
                                  className={`${thumbnailClass} disabled:cursor-wait disabled:opacity-70`}
                                  aria-label={`Tạo bản chỉnh sửa để ${thumbnailImage ? "thay" : "thêm"} ảnh cho ${test.title}`}
                                >
                                  {thumbnail}
                                  {revisingTestId === test.id && (
                                    <span className="absolute inset-0 grid place-items-center bg-white/80 text-[#8f4458]">
                                      <SpinnerGap size={20} className="animate-spin" />
                                    </span>
                                  )}
                                </button>
                              ) : (
                                <div className={thumbnailClass}>{thumbnail}</div>
                              )}

                              <div className="min-w-0">
                                <span className="block truncate text-[11px] font-extrabold tracking-[0.04em] text-[#8f4458]">{test.code}</span>
                                <p className="mt-0.5 line-clamp-2 max-w-[360px] font-display text-sm font-extrabold leading-5 text-[#211A1D]" title={test.title}>{test.title}</p>
                                {renderTags(test.tags)}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-col items-start gap-2">
                              {renderSkillBadge(test.skill)}
                              {renderFormatBadge(test)}
                              {renderCollectionControl(test)}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="block font-bold text-[#211A1D]">{test.totalQuestions} câu</span>
                            <span className="mt-1 block font-medium text-[#746A6E]">{test.durationMinutes} phút</span>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="block font-bold text-[#8f4458]">{test.publishedVersion?.versionLabel ?? test.version}</span>
                            <span className="mt-1 block font-medium text-[#746A6E]">{dateLabel(test.updatedAt)}</span>
                          </td>
                          <td className="px-4 py-3.5">{statusBadge(test.status)}</td>
                          <td className="px-4 py-3.5 text-right">{renderTestActions(test)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4">
                {loading && (
                  <div className="grid min-h-48 place-items-center text-sm font-semibold text-[#746A6E]">
                    <span><SpinnerGap className="mr-2 inline animate-spin" />Đang tải dữ liệu...</span>
                  </div>
                )}
                {!loading && filteredTests.length === 0 && (
                  <div className="grid min-h-48 place-items-center text-sm text-[#746A6E]">
                    Chưa có đề thi phù hợp với bộ lọc hiện tại.
                  </div>
                )}
                {!loading && filteredTests.length > 0 && (
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                    {filteredTests.map((test) => {
                      const format = formatOf(test);
                      const usesTaskImage = usesWritingTaskImage(test.skill, format);
                      const thumbnailImage = usesTaskImage ? writingTaskImageOf(test) : coverImageOf(test);
                      const coverContent = thumbnailImage ? (
                        <AuthenticatedMediaImage
                          fileUrl={thumbnailImage.fileUrl}
                          alt={thumbnailImage.altText || ""}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <span className="flex h-full flex-col items-center justify-center gap-2 bg-[#f4f0f3] text-[#8f4458]">
                          <ImageIcon size={26} weight="duotone" />
                          <span className="text-[11px] font-bold">
                            {usesTaskImage && test.status === "DRAFT"
                              ? "Thêm ảnh trong Writing Builder"
                              : test.status === "DRAFT" ? "Thêm ảnh hoặc dán Ctrl+V" : "Chưa có ảnh minh họa"}
                          </span>
                        </span>
                      );

                      return (
                        <article key={test.id} className="flex h-full min-h-[330px] flex-col overflow-hidden rounded-2xl border border-[#e3dce2] bg-white transition-colors hover:border-[#8f4458]/45 hover:shadow-sm">
                          <div className="relative h-32 overflow-hidden border-b border-[#e3dce2]">
                            {test.status === "DRAFT" ? (
                              usesTaskImage ? (
                                <Link
                                  to={`/test-builder/writing/${test.id}`}
                                  className="group block h-full w-full overflow-hidden text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8f4458]"
                                  aria-label={`${thumbnailImage ? "Sửa" : "Thêm"} ảnh đề bài Writing Task 1 cho ${test.title}`}
                                >
                                  {coverContent}
                                  {thumbnailImage && (
                                    <span className="absolute bottom-2 right-2 rounded-lg bg-black/65 px-2.5 py-1 text-[10px] font-bold text-white opacity-0 backdrop-blur-sm transition group-hover:opacity-100 group-focus-visible:opacity-100">
                                      Sửa trong Builder
                                    </span>
                                  )}
                                </Link>
                              ) : (
                                renderPasteableCover(test, coverContent,
                                  "group block h-full w-full overflow-hidden text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8f4458]")
                              )
                            ) : test.status === "PUBLISHED" && !usesTaskImage ? (
                              renderPasteableCover(test, (
                                <>
                                  {coverContent}
                                  <span className="pointer-events-none absolute bottom-2 right-2 rounded-lg bg-black/65 px-2 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                                    Dán ảnh để tạo bản chỉnh sửa
                                  </span>
                                </>
                              ), "group block h-full w-full overflow-hidden text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8f4458]")
                            ) : test.status === "PUBLISHED" ? (
                              <button
                                type="button"
                                disabled={revisingTestId === test.id}
                                onClick={() => void handleCreateRevision(test)}
                                className="group block h-full w-full overflow-hidden text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8f4458] disabled:cursor-wait"
                                aria-label={`Tạo bản chỉnh sửa để ${thumbnailImage ? "thay" : "thêm"} ảnh cho ${test.title}`}
                              >
                                {coverContent}
                                <span className="absolute bottom-2 right-2 rounded-lg bg-black/65 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm transition group-hover:bg-[#743447] group-focus-visible:bg-[#743447]">
                                  {revisingTestId === test.id ? "Đang tạo bản nháp..." : "Tạo bản chỉnh sửa"}
                                </span>
                              </button>
                            ) : (
                              <div className="group h-full w-full">{coverContent}</div>
                            )}
                            {usesTaskImage && thumbnailImage && (
                              <span className="absolute left-3 top-3 rounded-lg bg-white/90 px-2 py-1 text-[10px] font-bold text-[#743447] backdrop-blur-sm">
                                Ảnh đề bài
                              </span>
                            )}
                            <span className="absolute right-3 top-3">{statusBadge(test.status)}</span>
                          </div>

                          <div className="flex flex-1 flex-col p-4">
                            <span className="truncate text-[11px] font-bold text-[#8f4458]">{test.code}</span>
                            <h3 className="mt-1 line-clamp-2 min-h-10 font-display text-sm font-extrabold leading-5 text-[#211A1D]" title={test.title}>
                              {test.title}
                            </h3>

                            <div className="mt-3 flex flex-wrap gap-2">
                              {renderSkillBadge(test.skill)}
                              {renderFormatBadge(test)}
                            </div>
                            <div className="mt-2">{renderCollectionControl(test)}</div>

                            <p className="mt-3 text-[11px] font-medium text-[#746A6E]">
                              {test.totalQuestions} câu <span aria-hidden="true">·</span> {test.durationMinutes} phút <span aria-hidden="true">·</span> Cập nhật {dateLabel(test.updatedAt)}
                            </p>

                            <div className="mt-auto flex items-center justify-end border-t border-[#e3dce2] pt-3">
                              {renderTestActions(test)}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            {!loading && pageInfo.totalPages > 1 && (
              <nav className="flex items-center justify-between gap-3 border-t border-[#e3dce2] bg-[#fbf9fb] px-4 py-3" aria-label="Phân trang ngân hàng đề">
                <span className="text-xs font-semibold text-[#746A6E]">
                  Trang {pageIndex + 1}/{pageInfo.totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pageIndex === 0}
                    onClick={() => setPageIndex((current) => Math.max(0, current - 1))}
                    className="min-h-[40px] rounded-xl border border-[#e3dce2] bg-white px-4 text-xs font-bold text-[#211A1D] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Trang trước
                  </button>
                  <button
                    type="button"
                    disabled={pageIndex + 1 >= pageInfo.totalPages}
                    onClick={() => setPageIndex((current) => current + 1)}
                    className="min-h-[40px] rounded-xl border border-[#e3dce2] bg-white px-4 text-xs font-bold text-[#211A1D] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Trang sau
                  </button>
                </div>
              </nav>
            )}
          </div>
          )}
        </section>
      </div>

      {showCreateCollection && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="create-collection-title">
        <form onSubmit={(event) => { event.preventDefault(); void createCollection(); }} className="w-full max-w-md rounded-[22px] border border-[#eadce1] bg-white p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-4">
            <div><span className="text-xs font-extrabold uppercase tracking-wide text-[#8f4458]">Ngân hàng đề</span>
              <h2 id="create-collection-title" className="mt-1 font-display text-xl font-extrabold text-[#211A1D]">Tạo bộ đề mới</h2></div>
            <button type="button" onClick={() => setShowCreateCollection(false)} aria-label="Đóng" className="grid size-9 place-items-center rounded-lg border border-[#e3dce2] hover:bg-[#f7e7ec]"><X size={18} /></button>
          </div>
          <label htmlFor="new-collection-name" className="mt-6 block text-sm font-bold text-[#211A1D]">Tên bộ đề</label>
          <input id="new-collection-name" autoFocus required maxLength={120} value={collectionName}
            onChange={(event) => setCollectionName(event.target.value)} placeholder="Ví dụ: Cambridge IELTS 19"
            className="mt-2 min-h-11 w-full rounded-xl border border-[#d9cbd1] px-3 text-sm focus:border-[#8f4458] focus:outline-none focus:ring-2 focus:ring-[#8f4458]/15" />
          <p className="mt-2 text-xs text-[#746A6E]">Sau khi tạo, bạn có thể xếp đề hiện có vào bộ và thay ảnh đại diện.</p>
          {collectionFormError && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{collectionFormError}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreateCollection(false)} className="min-h-10 rounded-xl border border-[#e3dce2] px-4 text-sm font-bold">Hủy</button>
            <button type="submit" disabled={creatingCollection || !collectionName.trim()} className="min-h-10 rounded-xl bg-[#8f4458] px-4 text-sm font-bold text-white disabled:opacity-50">
              {creatingCollection ? "Đang tạo..." : "Tạo bộ đề"}</button>
          </div>
        </form>
      </div>}

      {assigningCollection && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="assign-collection-title">
        <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[22px] border border-[#eadce1] bg-white shadow-2xl">
          <header className="flex items-start justify-between gap-4 border-b border-[#e3dce2] p-5">
            <div><h2 id="assign-collection-title" className="font-display text-lg font-extrabold text-[#211A1D]">Xếp đề vào {collectionCovers.find((item) => item.collection === assigningCollection)?.label}</h2>
              <p className="mt-1 text-xs text-[#746A6E]">Tìm và chọn đề đã có. Đề được chuyển sang bộ này ngay sau khi lưu.</p></div>
            <button type="button" onClick={() => setAssigningCollection(null)} aria-label="Đóng" className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#e3dce2] hover:bg-[#f7e7ec]"><X size={18} /></button>
          </header>
          <div className="grid gap-2 p-4 sm:grid-cols-[1fr_150px]">
            <label className="sr-only" htmlFor="assign-collection-search">Tìm tên hoặc mã đề</label>
            <input id="assign-collection-search" value={assignQuery} onChange={(event) => { setAssignQuery(event.target.value); setAssignPage(0); }}
              placeholder="Tìm tên hoặc mã đề" className="min-h-10 rounded-xl border border-[#d9cbd1] px-3 text-sm focus:border-[#8f4458] focus:outline-none" />
            <label className="sr-only" htmlFor="assign-collection-skill">Kỹ năng</label>
            <select id="assign-collection-skill" value={assignSkill} onChange={(event) => { setAssignSkill(event.target.value as TestSkill | "ALL"); setAssignPage(0); }}
              className="min-h-10 rounded-xl border border-[#d9cbd1] bg-white px-3 text-sm focus:border-[#8f4458] focus:outline-none">
              <option value="ALL">Mọi kỹ năng</option>{Object.entries(skillLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          {assignError && <p role="alert" className="mx-4 mb-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{assignError}</p>}
          <div className="min-h-24 flex-1 overflow-y-auto border-y border-[#e3dce2]">
            {assignLoading && <p className="p-6 text-center text-sm text-[#746A6E]">Đang tải đề...</p>}
            {!assignLoading && assignResults?.content.length === 0 && <p className="p-6 text-center text-sm text-[#746A6E]">Không tìm thấy đề phù hợp.</p>}
            {!assignLoading && assignResults?.content.map((test) => {
              const alreadyHere = collectionOf(test) === assigningCollection;
              const selected = assignSelectedIds.includes(test.id);
              return <label key={test.id} className={`flex min-h-16 items-center gap-3 border-b border-[#eee7eb] px-4 py-3 ${alreadyHere ? "bg-[#faf8f9] text-[#8e858a]" : "cursor-pointer hover:bg-[#fff8fa]"}`}>
                <input type="checkbox" disabled={alreadyHere} checked={selected || alreadyHere}
                  onChange={(event) => {
                    if (event.target.checked && assignSelectedIds.length >= 100) { setAssignError("Mỗi lượt chọn tối đa 100 đề."); return; }
                    setAssignSelectedIds((current) => event.target.checked ? [...current, test.id] : current.filter((id) => id !== test.id));
                  }} className="size-4 accent-[#8f4458]" />
                <span className="min-w-0 flex-1"><strong className="block truncate text-sm text-[#211A1D]">{test.title}</strong>
                  <small className="text-xs">{test.code} · {isAuthoringSkill(test.skill) ? skillLabels[test.skill] : test.skill} · {alreadyHere ? "Đã ở bộ này" : collectionCovers.find((item) => item.collection === collectionOf(test))?.label ?? collectionOf(test)}</small></span>
              </label>;
            })}
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#746A6E]">
              <span>Đã chọn {assignSelectedIds.length} đề</span>
              <button type="button" disabled={assignPage === 0} onClick={() => setAssignPage((page) => page - 1)} className="rounded-lg border px-2 py-1 disabled:opacity-40">Trước</button>
              <span>{assignPage + 1}/{Math.max(1, assignResults?.totalPages ?? 1)}</span>
              <button type="button" disabled={!assignResults || assignPage + 1 >= assignResults.totalPages} onClick={() => setAssignPage((page) => page + 1)} className="rounded-lg border px-2 py-1 disabled:opacity-40">Sau</button>
            </div>
            <button type="button" disabled={assignSaving || assignSelectedIds.length === 0} onClick={() => void assignSelectedTests()}
              className="min-h-10 rounded-xl bg-[#8f4458] px-4 text-sm font-bold text-white disabled:opacity-50">
              {assignSaving ? "Đang lưu..." : `Xếp ${assignSelectedIds.length} đề vào bộ`}
            </button>
          </footer>
        </div>
      </div>}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="custom-scrollbar max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-[24px] bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-[#e3dce2] p-6">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#8f4458]">
                  Test Bank Builder
                </span>
                <h3 className="mt-1 font-display text-2xl font-extrabold text-[#211A1D]">Khởi tạo đề thi mới</h3>
                <p className="mt-1 text-sm text-[#746A6E]">
                  Chọn kỹ năng, loại đề và cấu hình ban đầu. Sau khi tạo, hệ thống mở builder tương ứng.
                </p>
              </div>
              <button
                type="button"
                onClick={closeCreateModal}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#e3dce2] text-[#746A6E] hover:bg-[#f1eef4]"
                aria-label="Đóng modal tạo đề"
              >
                ×
              </button>
            </header>

            <div className="grid gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="space-y-5">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5f565b]">
                    Tên đề thi *
                  </label>
                  <input
                    value={createForm.title}
                    onChange={(event) => updateCreateForm({ title: event.target.value })}
                    placeholder="VD: IELTS Reading Passage 1 - Form Completion Strategy"
                    className="min-h-[46px] w-full rounded-xl border border-[#e3dce2] px-3.5 text-sm focus:border-[#8f4458] focus:outline-none"
                  />
                </div>

                <div>
                  <span className="mb-2 block text-xs font-bold uppercase tracking-wide text-[#5f565b]">
                    Kỹ năng
                  </span>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    {skillCards.map((item) => {
                      const Icon = item.icon;
                      const selected = createForm.skill === item.skill;
                      return (
                        <button
                          key={item.skill}
                          type="button"
                          onClick={() => selectCreateSkill(item.skill)}
                          className={`min-h-[86px] rounded-2xl border p-3 text-left transition ${
                            selected
                              ? "border-[#8f4458] bg-[#f7e7ec] text-[#743447] ring-2 ring-[#8f4458]/15"
                              : "border-[#e3dce2] bg-white text-[#211A1D] hover:bg-[#f8f6fa]"
                          }`}
                        >
                          <Icon size={22} weight="duotone" />
                          <span className="mt-2 block text-sm font-extrabold">{item.label}</span>
                          <span className="mt-0.5 block text-[11px] leading-4 text-[#746A6E]">{item.description}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="mb-2 block text-xs font-bold uppercase tracking-wide text-[#5f565b]">
                    Loại đề / section
                  </span>
                  <div className="grid gap-3 md:grid-cols-2">
                    {skillCards.find((item) => item.skill === createForm.skill)?.formats.map((format) => {
                      const selected = createForm.format === format.value;
                      return (
                        <button
                          key={format.value}
                          type="button"
                          onClick={() => selectCreateFormat(format.value)}
                          className={`min-h-[74px] rounded-2xl border p-4 text-left transition ${
                            selected ? "border-[#8f4458] bg-[#f7e7ec]" : "border-[#e3dce2] bg-white hover:bg-[#f8f6fa]"
                          }`}
                        >
                          <span className="flex items-center justify-between gap-3">
                            <span className="font-display text-sm font-extrabold text-[#211A1D]">{format.label}</span>
                            <span className={`grid h-5 w-5 place-items-center rounded-full border ${selected ? "border-[#8f4458] bg-[#8f4458]" : "border-[#cdbfc6]"}`}>
                              {selected && <Check size={12} weight="bold" className="text-white" />}
                            </span>
                          </span>
                          <span className="mt-1 block text-[11px] leading-4 text-[#746A6E]">{format.helper}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {createForm.skill === "READING" && createForm.format === "FULL" && (
                  <div className="rounded-2xl border border-[#e3dce2] bg-[#fbf9fb] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="font-display text-sm font-extrabold text-[#211A1D]">Ghép Reading Full Test từ Passage đã tạo</h4>
                        <p className="mt-1 text-xs leading-5 text-[#746A6E]">
                          Chọn tối đa 3 Reading passage lẻ. Chưa đủ 3 passage vẫn tạo được, các slot còn lại sẽ để trống để hoàn thiện sau.
                        </p>
                      </div>
                      <span className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#8f4458]">
                        {selectedSourceIds.length}/3
                      </span>
                    </div>

                    <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
                      {readingSingleSources.length === 0 && (
                        <div className="rounded-xl border border-dashed border-[#e3dce2] bg-white p-4 text-sm text-[#746A6E]">
                          Chưa có passage lẻ để ghép. Bạn có thể tạo full test trống rồi bổ sung passage trong builder.
                        </div>
                      )}
                      {readingSingleSources.map((test) => {
                        const selected = selectedSourceIds.includes(test.id);
                        const disabled = !selected && selectedSourceIds.length >= 3;
                        return (
                          <button
                            key={test.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              setSelectedSourceIds((current) => (
                                current.includes(test.id)
                                  ? current.filter((id) => id !== test.id)
                                  : [...current, test.id].slice(0, 3)
                              ));
                            }}
                            className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                              selected
                                ? "border-[#8f4458] bg-[#f7e7ec]"
                                : "border-[#e3dce2] bg-white hover:bg-[#f8f6fa] disabled:cursor-not-allowed disabled:opacity-50"
                            }`}
                          >
                            <span className={`mt-0.5 grid h-5 w-5 place-items-center rounded-md border ${selected ? "border-[#8f4458] bg-[#8f4458]" : "border-[#cdbfc6]"}`}>
                              {selected && <Check size={12} weight="bold" className="text-white" />}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs font-bold text-[#8f4458]">{test.code} • {formatLabels[formatOf(test)]}</span>
                              <span className="block truncate text-sm font-bold text-[#211A1D]">{test.title}</span>
                              <span className="block text-[11px] text-[#746A6E]">{test.totalQuestions} câu • cập nhật {dateLabel(test.updatedAt)}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="create-test-collection" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5f565b]">
                      Mục đề
                    </label>
                    <select id="create-test-collection" value={createForm.collection}
                      onChange={(event) => updateCreateForm({ collection: event.target.value as TestCollection })}
                      className="min-h-[44px] w-full rounded-xl border border-[#e3dce2] bg-white px-3 text-sm focus:border-[#8f4458] focus:outline-none">
                      {collectionOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5f565b]">
                      Thời lượng phút
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={createForm.durationMinutes}
                      onChange={(event) => updateCreateForm({ durationMinutes: Number(event.target.value) })}
                      className="min-h-[44px] w-full rounded-xl border border-[#e3dce2] px-3 text-sm focus:border-[#8f4458] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5f565b]">
                      Tags
                    </label>
                    <input
                      value={createForm.tagsText}
                      onChange={(event) => updateCreateForm({ tagsText: event.target.value })}
                      placeholder="Cam 18, T/F/NG, Forecast..."
                      className="min-h-[44px] w-full rounded-xl border border-[#e3dce2] px-3 text-sm focus:border-[#8f4458] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5f565b]">
                    Ghi chú mô tả
                  </label>
                  <textarea
                    rows={3}
                    value={createForm.description}
                    onChange={(event) => updateCreateForm({ description: event.target.value })}
                    placeholder="Mô tả nguồn đề, cách sử dụng, lưu ý cho giáo viên..."
                    className="w-full rounded-xl border border-[#e3dce2] p-3 text-sm focus:border-[#8f4458] focus:outline-none"
                  />
                </div>

                {createUsesWritingTaskImage ? (
                  <section className="flex items-start gap-3 rounded-[22px] border border-[#DED7DA] bg-[#F7F5F4] p-5" aria-labelledby="writing-task-image-note">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F7E5EA] text-[#AD4C64]">
                      <ImageIcon size={22} weight="duotone" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 id="writing-task-image-note" className="font-display text-base font-bold text-[#292528]">Ảnh đề bài Task 1</h2>
                      <p className="mt-1 text-xs leading-5 text-[#6F676C]">
                        Sau khi tạo draft, hãy tải biểu đồ, bản đồ hoặc quy trình trong Writing Builder. Hệ thống sẽ tự dùng chính ảnh đó làm thumbnail ngoài Ngân hàng đề.
                      </p>
                    </div>
                  </section>
                ) : (
                  <>
                    <AiImportCoverImageField
                      value={createCoverImage}
                      onChange={(value) => {
                        setCreateCoverImage(value);
                        setError("");
                      }}
                    />
                  </>
                )}
              </div>

              <aside className="space-y-4">
                <div className="rounded-2xl border border-[#e3dce2] bg-[#f8f6fa] p-5">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-[#8f4458] shadow-sm">
                    <Cards size={20} weight="duotone" />
                  </span>
                  <h4 className="mt-4 font-display text-lg font-extrabold text-[#211A1D]">Tóm tắt cấu hình</h4>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#746A6E]">Kỹ năng</dt>
                      <dd className="font-bold text-[#211A1D]">{skillLabels[createForm.skill]}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#746A6E]">Loại đề</dt>
                      <dd className="font-bold text-[#211A1D]">{formatLabels[createForm.format]}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#746A6E]">Dự kiến</dt>
                      <dd className="font-bold text-[#211A1D]">{expectedQuestionCount(createForm.skill, createForm.format)} câu</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#746A6E]">Thời lượng</dt>
                      <dd className="font-bold text-[#211A1D]">{createForm.durationMinutes} phút</dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                  <div className="flex items-start gap-2">
                    <WarningCircle size={18} className="mt-0.5 shrink-0 text-[#8a6000]" />
                    <p className="text-xs leading-5 text-[#6f4f00]">
                      Bước này chỉ khởi tạo draft. Đề chỉ hiển thị cho học viên sau khi builder được hoàn thiện và xuất bản.
                    </p>
                  </div>
                </div>
              </aside>
            </div>

            <footer className="flex items-center justify-between gap-3 border-t border-[#e3dce2] p-5">
              <button
                type="button"
                onClick={closeCreateModal}
                className="min-h-[42px] rounded-xl border border-[#e3dce2] px-4 text-xs font-bold text-[#211A1D] hover:bg-[#f1eef4]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleCreateTest()}
                disabled={!createForm.title.trim() || createForm.durationMinutes <= 0 || creating}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#8f4458] px-5 text-xs font-bold text-white hover:bg-[#743447] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {creating ? <SpinnerGap size={16} className="animate-spin" /> : <Plus size={16} weight="bold" />}
                {creating ? "Đang tạo..." : "Tạo draft & mở builder"}
              </button>
            </footer>
          </div>
        </div>
      )}

      {coverEditorTest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="cover-editor-title">
          <div className="custom-scrollbar max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[24px] bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-[#e3dce2] p-6">
              <div className="min-w-0">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#8f4458]">Ảnh nhận diện đề</span>
                <h3 id="cover-editor-title" className="mt-1 truncate font-display text-xl font-extrabold text-[#211A1D]">
                  {coverEditorTest.title}
                </h3>
                <p className="mt-1 text-sm text-[#746A6E]">Ảnh ngang, rõ chủ đề sẽ giúp giáo viên tìm đúng đề nhanh hơn.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCoverEditorTest(null);
                  setCoverDraft(undefined);
                  setCoverError("");
                }}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#e3dce2] text-[#746A6E] hover:bg-[#f1eef4]"
                aria-label="Đóng chỉnh sửa ảnh minh họa"
              >
                ×
              </button>
            </header>

            <div className="p-6">
              <AiImportCoverImageField
                autoFocus
                value={coverDraft}
                onChange={(value) => {
                  setCoverDraft(value);
                  setCoverError("");
                }}
              />
              {coverError && <p className="mt-3 text-xs font-semibold text-red-600" role="alert">{coverError}</p>}
            </div>

            <footer className="flex items-center justify-between gap-3 border-t border-[#e3dce2] p-5">
              <button
                type="button"
                onClick={() => {
                  setCoverEditorTest(null);
                  setCoverDraft(undefined);
                  setCoverError("");
                }}
                className="min-h-[42px] rounded-xl border border-[#e3dce2] px-4 text-xs font-bold text-[#211A1D] hover:bg-[#f1eef4]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void saveCoverImage()}
                disabled={savingCover}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#8f4458] px-5 text-xs font-bold text-white hover:bg-[#743447] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingCover ? <SpinnerGap size={16} className="animate-spin" /> : <ImageIcon size={16} weight="bold" />}
                {savingCover ? "Đang lưu..." : "Lưu ảnh minh họa"}
              </button>
            </footer>
          </div>
        </div>
      )}

      {publishingTest && (
        <PublishValidationModal
          test={publishingTest}
          actionLabel={canPublish ? "Xác nhận xuất bản" : "Xác nhận gửi duyệt"}
          onClose={() => setPublishingTest(null)}
          onPublished={async () => {
            const updated = await apiFetch<TestBankItem>(`/admin/test-bank/${publishingTest.id}/status`, {
              method: "PATCH",
              body: JSON.stringify({ status: canPublish ? "PUBLISHED" : "IN_REVIEW", draftRevision: publishingTest.draftRevision }),
            });
            setTests((current) => current.map((test) => (test.id === updated.id ? summaryFromItem(updated) : test)));
            setPublishingTest(null);
          }}
        />
      )}

      {previewTest && (
        <TestPreviewModal test={previewTest} onClose={() => setPreviewTest(null)} />
      )}

      {showAccessCodes && <PracticeAccessCodesDialog onClose={() => setShowAccessCodes(false)} />}
      {showSystemReports && <SystemTestReportsDialog onClose={() => setShowSystemReports(false)} />}
      {systemAssignTest && <SystemTestAssignDialog test={systemAssignTest} onClose={() => setSystemAssignTest(null)}
        onAssigned={(assignment) => {
          setSystemAssignTest(null);
          setSystemAssignNotice(`Đã giao “${assignment.title}” toàn hệ thống.`);
        }} />}

    </div>
  );
}
