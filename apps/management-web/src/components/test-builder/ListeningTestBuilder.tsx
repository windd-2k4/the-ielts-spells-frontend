import {
  ArrowLeft, CaretDown, CaretUp, Clock, Copy, Eye, FastForward, FileAudio, FloppyDisk,
  Pause, Play, Plus, Rewind, ShieldCheck, SpinnerGap, Trash, UploadSimple, WarningCircle, X,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import type {
  ListeningPartSection, MediaAsset, QuestionCardItem, QuestionGroupIllustration, QuestionGroupItem, QuestionOption,
  QuestionTypeFormat, TestBankItem,
} from "../../library-types";
import { apiFetch, apiMediaUrl, apiUploadWithProgress, revokeMediaUrl, type ApiUploadTask } from "../../lib/api";
import ListeningQuestionGroupDialog, { type ListeningQuestionGroupDraft } from "./ListeningQuestionGroupDialog";
import GapFillGroupEditor, { gapFillPrompt, gapFillTemplateFromQuestions, inspectGapFillTemplate } from "./GapFillGroupEditor";
import PublishValidationModal from "./PublishValidationModal";
import QuestionGroupIllustrationField from "./QuestionGroupIllustrationField";
import ReadingRichTextEditor from "./ReadingRichTextEditor";
import {
  createDefaultSharedOptions,
  defaultGapFillLayout, questionTypeUsesGapTemplate, questionTypeUsesQuestionOptions,
  questionTypeUsesSharedOptions, readingQuestionTypeLabels,
} from "./readingQuestionGroupConfig";
import TestPreviewModal from "./TestPreviewModal";
import TestCoverImageControl, { testCoverImageOf, withTestCoverImage } from "./TestCoverImageControl";

type SaveStatus = "SAVING" | "SAVED" | "ERROR";

function newId(prefix: string) {
  const value = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  return `${prefix}-${value}`;
}

function formatTime(seconds: number) {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  return `${Math.floor(safe / 60).toString().padStart(2, "0")}:${Math.floor(safe % 60).toString().padStart(2, "0")}`;
}

function timestampToSeconds(value?: string) {
  const match = value?.match(/^(\d{1,3}):(\d{2})$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
}

function plainText(value: string) {
  return value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

function defaultOptions(): QuestionOption[] {
  return ["A", "B", "C", "D"].map((label) => ({ id: newId("option"), label, text: "" }));
}

function defaultMultipleOptions(): QuestionOption[] {
  return ["A", "B", "C", "D", "E"].map((label) => ({ id: newId("option"), label, text: "" }));
}

function normalizeQuestion(question: Partial<QuestionCardItem>, number: number, type: QuestionTypeFormat): QuestionCardItem {
  const prompt = typeof question.prompt === "string" ? question.prompt : "";
  const answers = Array.isArray(question.correctAnswers) ? question.correctAnswers.map(String) : [];
  return {
    id: typeof question.id === "string" ? question.id : newId("question"),
    number: typeof question.number === "number" ? question.number : number,
    typeFormat: question.typeFormat ?? type,
    prompt,
    options: Array.isArray(question.options) ? question.options : [],
    correctAnswers: answers,
    acceptableAnswers: Array.isArray(question.acceptableAnswers) ? question.acceptableAnswers.map(String) : [],
    linkedAudioTimestamp: typeof question.linkedAudioTimestamp === "string" ? question.linkedAudioTimestamp : undefined,
    reviewAudioTimestamp: typeof question.reviewAudioTimestamp === "string" ? question.reviewAudioTimestamp : undefined,
    evidenceQuote: typeof question.evidenceQuote === "string" ? question.evidenceQuote : undefined,
    explanation: typeof question.explanation === "string" ? question.explanation : "",
    teacherNote: typeof question.teacherNote === "string" ? question.teacherNote : "",
    isComplete: Boolean(prompt.trim() && answers.length),
    hasError: !(prompt.trim() && answers.length),
    errorMessage: !prompt.trim() ? "Chưa nhập câu hỏi." : answers.length === 0 ? "Chưa nhập đáp án." : undefined,
  };
}

function createQuestion(number: number, type: QuestionTypeFormat) {
  const options = type === "MULTIPLE_ANSWERS"
    ? defaultMultipleOptions()
    : questionTypeUsesQuestionOptions(type)
    ? defaultOptions()
    : [];
  return normalizeQuestion({
    id: newId("question"), number, typeFormat: type, prompt: "",
    options, correctAnswers: [],
  }, number, type);
}

function readGroupIllustration(value: unknown): QuestionGroupItem["illustration"] {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const fileUrl = typeof raw.fileUrl === "string" ? raw.fileUrl : "";
  const altText = typeof raw.altText === "string" ? raw.altText : "";
  if (!fileUrl) return undefined;
  return {
    fileUrl,
    altText,
    filename: typeof raw.filename === "string" ? raw.filename : "illustration.png",
    assetId: typeof raw.assetId === "string" ? raw.assetId : "asset",
    width: typeof raw.width === "number" ? raw.width : undefined,
    height: typeof raw.height === "number" ? raw.height : undefined,
  };
}

function normalizeGroups(value: unknown): QuestionGroupItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is QuestionGroupItem => Boolean(item && typeof item === "object")).map((group) => {
    const type = group.typeFormat ?? "NOTE_COMPLETION";
    const start = typeof group.startQuestionNo === "number" ? group.startQuestionNo : 1;
    const qTimestamps = typeof group.questionTimestamps === "object" && group.questionTimestamps ? (group.questionTimestamps as Record<string, string>) : undefined;
    const qQuotes = typeof group.questionEvidenceQuotes === "object" && group.questionEvidenceQuotes ? (group.questionEvidenceQuotes as Record<string, string>) : undefined;
    const questions = Array.isArray(group.questions)
      ? group.questions.map((question, index) => {
          const q = normalizeQuestion(question, start + index, type);
          if (!q.linkedAudioTimestamp && qTimestamps) {
            q.linkedAudioTimestamp = qTimestamps[String(q.number)] || qTimestamps[q.id];
          }
          if (!q.evidenceQuote && qQuotes) {
            q.evidenceQuote = qQuotes[String(q.number)] || qQuotes[q.id];
          }
          if (!q.reviewAudioTimestamp && group.questionReviewTimestamps) {
            q.reviewAudioTimestamp = group.questionReviewTimestamps[String(q.number)] || group.questionReviewTimestamps[q.id];
          }
          return q;
        })
      : [];
    if (type === "MULTIPLE_ANSWERS" && questions.length > 0) {
      const k = group.requiredAnswerCount ?? 2;
      for (let i = 0; i < questions.length; i += k) {
        const primary = questions[i];
        for (let j = 1; j < k && i + j < questions.length; j++) {
          const sibling = questions[i + j];
          if (!sibling.prompt && primary.prompt) sibling.prompt = primary.prompt;
          if ((!sibling.options || sibling.options.length === 0) && primary.options?.length) {
            sibling.options = primary.options;
          }
          if ((!sibling.correctAnswers || sibling.correctAnswers.length === 0) && primary.correctAnswers?.length) {
            sibling.correctAnswers = primary.correctAnswers;
          }
        }
      }
    }
    return {
      id: group.id || newId("group"), title: group.title || "Questions", titleMode: group.titleMode ?? "AUTO",
      startQuestionNo: start, endQuestionNo: group.endQuestionNo ?? questions.at(-1)?.number ?? start,
      typeFormat: type, instructions: group.instructions ?? "", wordLimitRule: group.wordLimitRule ?? "",
      answerSource: group.answerSource ?? "PASSAGE", requiredAnswerCount: group.requiredAnswerCount,
      sharedOptions: group.sharedOptions ?? [], allowOptionReused: Boolean(group.allowOptionReused),
      gapFillTitle: typeof group.gapFillTitle === "string" ? group.gapFillTitle : undefined,
      gapFillTemplate: typeof group.gapFillTemplate === "string" ? group.gapFillTemplate : undefined,
      gapFillLayout: group.gapFillLayout === "TABLE" ? "TABLE" : group.gapFillLayout === "LIST" ? "LIST" : "PARAGRAPH",
      illustration: readGroupIllustration(group.illustration),
      linkedAudioTimestamp: group.linkedAudioTimestamp,
      questionTimestamps: typeof group.questionTimestamps === "object" && group.questionTimestamps ? (group.questionTimestamps as Record<string, string>) : undefined,
      questionReviewTimestamps: group.questionReviewTimestamps,
      questionEvidenceQuotes: typeof group.questionEvidenceQuotes === "object" && group.questionEvidenceQuotes ? (group.questionEvidenceQuotes as Record<string, string>) : undefined,
      questions,
      isCollapsed: Boolean(group.isCollapsed),
    };
  });
}

function emptyPart(partNo: number): ListeningPartSection {
  return { id: newId(`part-${partNo}`), partNo, title: `Listening Part ${partNo}`, transcriptHtml: "", questionGroups: [] };
}

function detectListeningFormat(content: Record<string, unknown>, test?: TestBankItem | null): string {
  const tagFormat = test?.tags?.find((t) => ["SECTION_1", "SECTION_2", "SECTION_3", "SECTION_4", "DICTATION"].includes(t.toUpperCase()));
  if (tagFormat) return tagFormat.toUpperCase();

  const preset = typeof content.sectionsPreset === "string" ? content.sectionsPreset.toUpperCase() : "";
  if (["SECTION_1", "SECTION_2", "SECTION_3", "SECTION_4", "DICTATION"].includes(preset)) return preset;

  const contentFormat = typeof content.format === "string" ? content.format.toUpperCase() : "";
  if (["SECTION_1", "SECTION_2", "SECTION_3", "SECTION_4", "DICTATION"].includes(contentFormat)) return contentFormat;

  if (test?.testType === "FULL_TEST" || preset === "FULL" || contentFormat === "FULL") {
    return "FULL";
  }

  if (Array.isArray(content.parts) && content.parts.length === 1) {
    const first = content.parts[0];
    const no = typeof first === "object" && first && "partNo" in first && typeof first.partNo === "number" ? first.partNo : 1;
    return `SECTION_${no}`;
  }

  if (test?.tags?.includes("FULL")) return "FULL";

  return "FULL";
}

function normalizeParts(content: Record<string, unknown>, test?: TestBankItem | null): ListeningPartSection[] {
  let loaded: ListeningPartSection[] = [];
  if (Array.isArray(content.parts)) {
    loaded = content.parts.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item))).map((part, index) => ({
      id: typeof part.id === "string" ? part.id : newId(`part-${index + 1}`),
      partNo: typeof part.partNo === "number" ? part.partNo : index + 1,
      title: typeof part.title === "string" ? part.title : `Listening Part ${index + 1}`,
      audioUrl: typeof part.audioUrl === "string" ? part.audioUrl : undefined,
      audioFilename: typeof part.audioFilename === "string" ? part.audioFilename : undefined,
      audioDurationSeconds: typeof part.audioDurationSeconds === "number" ? part.audioDurationSeconds : undefined,
      reviewAudio: part.reviewAudio && typeof part.reviewAudio === "object" && "url" in part.reviewAudio && typeof part.reviewAudio.url === "string" ? part.reviewAudio as ListeningPartSection["reviewAudio"] : undefined,
      transcriptHtml: typeof part.transcriptHtml === "string" ? part.transcriptHtml : "",
      questionGroups: normalizeGroups(part.questionGroups),
    }));
  } else if (typeof content.transcriptText === "string" && content.transcriptText.trim()) {
    const legacy = content.transcriptText.split("\n").map((line) => `<p>${line || "<br>"}</p>`).join("");
    loaded = [{
      ...emptyPart(1), transcriptHtml: legacy,
      audioDurationSeconds: typeof content.audioDurationSeconds === "number" ? content.audioDurationSeconds : undefined,
      questionGroups: normalizeGroups(content.questionGroups),
    }];
  }

  const format = detectListeningFormat(content, test);
  const isFull = format === "FULL";

  if (isFull) {
    return [1, 2, 3, 4].map((partNo) => loaded.find((part) => part.partNo === partNo) ?? emptyPart(partNo));
  }

  const targetPartNo = format === "SECTION_2" ? 2
    : format === "SECTION_3" ? 3
    : format === "SECTION_4" ? 4
    : 1;

  const existing = loaded.find((part) => part.partNo === targetPartNo)
    ?? (loaded.length === 1 ? loaded[0] : loaded.find((p) => p.audioUrl || p.questionGroups.length > 0));

  if (existing) {
    return [{
      ...existing,
      partNo: targetPartNo,
      title: existing.title || `Listening Part ${targetPartNo}`,
    }];
  }

  return [emptyPart(targetPartNo)];
}

function renumberParts(parts: ListeningPartSection[]) {
  let number = 1;
  return parts.map((part) => ({
    ...part,
    questionGroups: part.questionGroups.map((group) => {
      const start = number;
      const questions = group.questions.map((question) => normalizeQuestion({ ...question, number: number++ }, number - 1, group.typeFormat));
      const end = questions.at(-1)?.number ?? start;
      return { ...group, startQuestionNo: start, endQuestionNo: end, title: group.titleMode === "CUSTOM" ? group.title : `Questions ${start}–${end}`, questions };
    }),
  }));
}

function AnswerEditor({ group, question, onChange }: {
  group: QuestionGroupItem; question: QuestionCardItem; onChange: (value: QuestionCardItem) => void;
}) {
  const update = (patch: Partial<QuestionCardItem>) => onChange(normalizeQuestion({ ...question, ...patch }, question.number, question.typeFormat));
  if (questionTypeUsesSharedOptions(group.typeFormat, group.answerSource) && group.sharedOptions?.length) {
    return (
      <div className="mt-3">
        <span className="mb-1.5 block text-[11px] font-bold text-[#746A6E]">
          {group.typeFormat === "DIAGRAM_LABELING" ? "Chọn chữ cái tương ứng trên bản đồ (A–H)" : "Đáp án từ Option bank"}
        </span>
        <div className="flex flex-wrap gap-2">
          {group.sharedOptions.map((option) => {
            const checked = question.correctAnswers.includes(option.id) || question.correctAnswers.includes(option.code);
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => update({
                  correctAnswers: [option.id],
                  acceptableAnswers: [option.code],
                })}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                  checked
                    ? "border-[#8f4458] bg-[#f7e7ec] text-[#8f4458] shadow-sm ring-1 ring-[#8f4458]"
                    : "border-[#e3dce2] bg-white text-[#746A6E] hover:bg-[#f8f6fa] hover:text-[#211A1D]"
                }`}
              >
                <span className="font-extrabold">{option.code}</span>
                {option.text?.trim() && option.text !== option.code && !option.text.startsWith("Vị trí ") ? (
                  <span className="max-w-[130px] truncate text-[11px] font-normal text-[#746A6E]">({option.text})</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    );
  }
  if (questionTypeUsesQuestionOptions(question.typeFormat)) {
    const multiple = question.typeFormat === "MULTIPLE_ANSWERS";
    return <div className="mt-3 space-y-2"><div className="flex items-center justify-between"><span className="text-[11px] font-bold text-[#746A6E]">Các lựa chọn</span><button type="button" onClick={() => update({ options: [...question.options, { id: newId("option"), label: String.fromCharCode(65 + question.options.length), text: "" }] })} className="text-[11px] font-bold text-[#8f4458]">+ Thêm option</button></div>{question.options.map((option) => <div key={option.id} className="flex items-center gap-2"><input type={multiple ? "checkbox" : "radio"} name={`answer-${question.id}`} checked={question.correctAnswers.includes(option.id)} onChange={(event) => update({ correctAnswers: multiple ? event.target.checked ? [...question.correctAnswers, option.id] : question.correctAnswers.filter((answer) => answer !== option.id) : [option.id] })} className="accent-[#8f4458]" aria-label={`Đáp án ${option.label}`} /><span className="w-5 text-xs font-bold text-[#8f4458]">{option.label}.</span><input value={option.text} onChange={(event) => update({ options: question.options.map((item) => item.id === option.id ? { ...item, text: event.target.value } : item) })} className="min-h-9 flex-1 rounded-xl border border-[#e3dce2] px-3 text-xs focus:border-[#8f4458] focus:outline-none" placeholder={`Option ${option.label}`} /><button type="button" disabled={question.options.length <= 2} onClick={() => update({ options: question.options.filter((item) => item.id !== option.id).map((item, index) => ({ ...item, label: String.fromCharCode(65 + index) })), correctAnswers: question.correctAnswers.filter((answer) => answer !== option.id) })} aria-label={`Xóa option ${option.label}`} className="grid size-9 place-items-center rounded-lg text-[#b4232d] hover:bg-rose-50 disabled:opacity-30"><Trash size={15} /></button></div>)}</div>;
  }
  return <div className="mt-3 grid gap-3 md:grid-cols-2"><label><span className="mb-1 block text-[11px] font-bold text-[#746A6E]">Đáp án đúng</span><input value={question.correctAnswers.join(", ")} onChange={(event) => update({ correctAnswers: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} className="min-h-9 w-full rounded-xl border border-[#e3dce2] px-3 text-xs focus:border-[#8f4458] focus:outline-none" placeholder="Các đáp án cách nhau bằng dấu phẩy" /></label><label><span className="mb-1 block text-[11px] font-bold text-[#746A6E]">Đáp án thay thế</span><input value={(question.acceptableAnswers ?? []).join(", ")} onChange={(event) => update({ acceptableAnswers: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} className="min-h-9 w-full rounded-xl border border-[#e3dce2] px-3 text-xs focus:border-[#8f4458] focus:outline-none" placeholder="Các cách viết vẫn chấp nhận" /></label></div>;
}

function MultipleAnswersGroupEditor({
  group,
  currentTime,
  onUpdateGroup,
  onRenumberParts,
  activePartNo,
}: {
  group: QuestionGroupItem;
  currentTime: number;
  onUpdateGroup: (groupId: string, updater: (group: QuestionGroupItem) => QuestionGroupItem) => void;
  onRenumberParts: (updater: (current: ListeningPartSection[]) => ListeningPartSection[]) => void;
  activePartNo: number;
}) {
  const clusterSize = group.requiredAnswerCount ?? 2;
  const clusters: QuestionCardItem[][] = [];
  for (let i = 0; i < group.questions.length; i += clusterSize) {
    clusters.push(group.questions.slice(i, i + clusterSize));
  }

  const addCluster = () => {
    const nextStart = group.endQuestionNo + 1;
    const newQuestions = Array.from({ length: clusterSize }, (_, i) => {
      const qNum = nextStart + i;
      const opts = defaultMultipleOptions();
      return normalizeQuestion(
        {
          id: newId("question"),
          number: qNum,
          typeFormat: group.typeFormat,
          prompt: "",
          options: opts,
          correctAnswers: [],
        },
        qNum,
        group.typeFormat
      );
    });

    onRenumberParts((current) =>
      renumberParts(
        current.map((part) =>
          part.partNo === activePartNo
            ? {
                ...part,
                questionGroups: part.questionGroups.map((item) =>
                  item.id === group.id
                    ? { ...item, questions: [...item.questions, ...newQuestions] }
                    : item
                ),
              }
            : part
        )
      )
    );
  };

  return (
    <div className="mt-4 space-y-4">
      {clusters.map((cluster) => {
        const primary = cluster[0];
        const startNum = primary.number;
        const endNum = cluster.at(-1)?.number ?? startNum;
        const hasMultiple = startNum !== endNum;
        const clusterLabel = hasMultiple ? `Câu ${startNum} – ${endNum}` : `Câu ${startNum}`;
        const selectedAnswers = primary.correctAnswers;
        const isCountValid = selectedAnswers.length === clusterSize;
        const isPromptValid = Boolean(primary.prompt.trim());
        const hasError = !isPromptValid || !isCountValid;
        const errorMessage = !isPromptValid
          ? "Chưa nhập câu hỏi."
          : !isCountValid
          ? `Cần chọn đúng ${clusterSize} đáp án (hiện chọn ${selectedAnswers.length}).`
          : undefined;

        const options = primary.options.length >= 2 ? primary.options : defaultMultipleOptions();

        const updateAllInCluster = (updater: (item: QuestionCardItem) => QuestionCardItem) => {
          onUpdateGroup(group.id, (g) => ({
            ...g,
            questions: g.questions.map((q) => {
              if (cluster.some((cq) => cq.id === q.id)) {
                return updater(q);
              }
              return q;
            }),
          }));
        };

        const deleteCluster = () => {
          if (!window.confirm(`Xóa cụm ${clusterLabel} và toàn bộ câu hỏi bên trong?`)) return;
          onRenumberParts((current) =>
            renumberParts(
              current.map((part) =>
                part.partNo === activePartNo
                  ? {
                      ...part,
                      questionGroups: part.questionGroups.map((g) =>
                        g.id === group.id
                          ? {
                              ...g,
                              questions: g.questions.filter((q) => !cluster.some((cq) => cq.id === q.id)),
                            }
                          : g
                      ),
                    }
                  : part
              )
            )
          );
        };

        const updateSingleInCluster = (questionId: string, patch: Partial<QuestionCardItem>) => {
          onUpdateGroup(group.id, (currGroup) => ({
            ...currGroup,
            questions: currGroup.questions.map((q) =>
              q.id === questionId ? normalizeQuestion({ ...q, ...patch }, q.number, q.typeFormat) : q
            ),
          }));
        };

        return (
          <div
            key={primary.id}
            id={primary.id}
            className={`rounded-2xl border p-4.5 transition ${
              hasError ? "border-rose-200 bg-white shadow-sm" : "border-[#e3dce2] bg-white shadow-sm"
            }`}
          >
            {/* Header: chuẩn phong cách câu hỏi, số câu dạng wine badge, không nhãn thừa */}
            <div className="flex items-center justify-between border-b border-[#e3dce2]/80 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="grid min-w-7 h-7 place-items-center rounded-lg bg-[#8f4458] px-2 text-xs font-bold text-white shadow-sm">
                  {startNum} – {endNum}
                </span>
                <strong className="text-sm font-bold text-[#211A1D]">{clusterLabel}</strong>
                {errorMessage && (
                  <span className="text-[11px] font-semibold text-rose-600">
                    ({errorMessage})
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={deleteCluster}
                aria-label={`Xóa cụm ${clusterLabel}`}
                title={`Xóa cụm ${clusterLabel}`}
                className="grid size-8 place-items-center rounded-lg text-[#b4232d] hover:bg-rose-50"
              >
                <Trash size={16} />
              </button>
            </div>

            {/* Nội dung câu hỏi */}
            <label className="mt-3.5 block">
              <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">
                Nội dung câu hỏi
              </span>
              <textarea
                rows={2}
                value={primary.prompt}
                onChange={(event) =>
                  updateAllInCluster((q) =>
                    normalizeQuestion({ ...q, prompt: event.target.value }, q.number, q.typeFormat)
                  )
                }
                className="w-full rounded-xl border border-[#e3dce2] p-3 text-xs leading-5 focus:border-[#8f4458] focus:outline-none"
                placeholder="VD: In which TWO ways will the new system affect the company?"
              />
            </label>

            {/* Các lựa chọn: giao diện thoáng, tinh tế theo Ảnh 2 */}
            <div className="mt-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#746A6E]">Các lựa chọn</span>
                <button
                  type="button"
                  onClick={() => {
                    const nextLabel = String.fromCharCode(65 + options.length);
                    const nextOptions = [...options, { id: newId("option"), label: nextLabel, text: "" }];
                    updateAllInCluster((q) =>
                      normalizeQuestion({ ...q, options: nextOptions }, q.number, q.typeFormat)
                    );
                  }}
                  className="text-[11px] font-bold text-[#8f4458] hover:underline"
                >
                  + Thêm option
                </button>
              </div>

              {options.map((option) => {
                const isChecked = selectedAnswers.includes(option.id);
                return (
                  <div key={option.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      name={`cluster-ans-${primary.id}`}
                      checked={isChecked}
                      onChange={(event) => {
                        const nextAnswers = event.target.checked
                          ? [...selectedAnswers, option.id]
                          : selectedAnswers.filter((id) => id !== option.id);
                        updateAllInCluster((q) =>
                          normalizeQuestion({ ...q, correctAnswers: nextAnswers }, q.number, q.typeFormat)
                        );
                      }}
                      className="size-4.5 rounded border-[#e3dce2] text-[#8f4458] accent-[#8f4458] focus:ring-[#8f4458]"
                      aria-label={`Đáp án ${option.label}`}
                    />
                    <span className="w-5 text-xs font-bold text-[#8f4458]">{option.label}.</span>
                    <input
                      value={option.text}
                      onChange={(event) => {
                        const nextOptions = options.map((item) =>
                          item.id === option.id ? { ...item, text: event.target.value } : item
                        );
                        updateAllInCluster((q) =>
                          normalizeQuestion({ ...q, options: nextOptions }, q.number, q.typeFormat)
                        );
                      }}
                      className="min-h-9 flex-1 rounded-xl border border-[#e3dce2] px-3 text-xs focus:border-[#8f4458] focus:outline-none"
                      placeholder={`Option ${option.label}`}
                    />
                    <button
                      type="button"
                      disabled={options.length <= clusterSize + 1}
                      onClick={() => {
                        const filtered = options
                          .filter((item) => item.id !== option.id)
                          .map((item, index) => ({ ...item, label: String.fromCharCode(65 + index) }));
                        const nextAnswers = selectedAnswers.filter((id) => id !== option.id);
                        updateAllInCluster((q) =>
                          normalizeQuestion(
                            { ...q, options: filtered, correctAnswers: nextAnswers },
                            q.number,
                            q.typeFormat
                          )
                        );
                      }}
                      aria-label={`Xóa option ${option.label}`}
                      className="grid size-9 place-items-center rounded-lg text-[#b4232d] hover:bg-rose-50 disabled:opacity-30"
                    >
                      <Trash size={15} />
                    </button>
                  </div>
                );
              })}

              {!isCountValid && (
                <p className="pt-0.5 text-[11px] font-medium text-amber-700">
                  * Vui lòng chọn đủ {clusterSize} đáp án đúng (hiện đã chọn {selectedAnswers.length}).
                </p>
              )}
            </div>

            {/* Dẫn chứng & Giải thích riêng biệt cho từng câu trong cụm (Tham khảo Ảnh 2 & Ảnh 3) */}
            <div className="mt-4 space-y-3.5 border-t border-[#e3dce2] pt-3.5">
              {cluster.map((q, idx) => {
                const associatedAnswerId = selectedAnswers[idx];
                const associatedOption = options.find((o) => o.id === associatedAnswerId);

                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#e3dce2] bg-[#fcfbfa] p-3.5 transition"
                  >
                    <div className="mb-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="grid size-6 place-items-center rounded-md bg-[#8f4458] text-xs font-bold text-white shadow-sm">
                          {q.number}
                        </span>
                        <span className="text-xs font-bold text-[#211A1D]">
                          Chi tiết đáp án & Dẫn chứng câu {q.number}
                        </span>
                        {associatedOption && (
                          <span className="rounded-md border border-[#f3d3dc] bg-[#fff0f4] px-2 py-0.5 text-[11px] font-bold text-[#8f4458]">
                            Gắn với đáp án {associatedOption.label}{associatedOption.text?.trim() ? `: ${associatedOption.text}` : ""}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Row 1: Mốc audio & Đoạn trích transcript */}
                    <div className="grid gap-3 md:grid-cols-[180px_minmax(0,1fr)]">
                      <div>
                        <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">
                          Mốc audio câu {q.number}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            value={q.linkedAudioTimestamp ?? ""}
                            onChange={(event) =>
                              updateSingleInCluster(q.id, { linkedAudioTimestamp: event.target.value })
                            }
                            className="min-h-9 w-full rounded-lg border border-[#e3dce2] bg-white px-2.5 text-xs font-bold tabular-nums focus:border-[#8f4458] focus:outline-none"
                            placeholder="00:00"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateSingleInCluster(q.id, { linkedAudioTimestamp: formatTime(currentTime) })
                            }
                            title="Lấy mốc thời gian audio đang phát hiện tại"
                            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-[#8f4458] bg-[#fbf5f7] px-2 text-[10px] font-bold text-[#8f4458] hover:bg-[#f7e7ec]"
                          >
                            <Clock size={13} /> {formatTime(currentTime)}
                          </button>
                        </div>
                      </div>

                      <div>
                        <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">
                          Đoạn trích transcript (Bằng chứng highlight)
                        </span>
                        <input
                          value={q.evidenceQuote ?? ""}
                          onChange={(event) =>
                            updateSingleInCluster(q.id, { evidenceQuote: event.target.value })
                          }
                          className="min-h-9 w-full rounded-lg border border-[#e3dce2] bg-white px-2.5 text-xs focus:border-[#8f4458] focus:outline-none"
                          placeholder={`Dán câu tiếng Anh trong transcript để kính lúp highlight câu ${q.number}...`}
                        />
                      </div>
                    </div>

                    {/* Row 2: Giải thích & Teacher note */}
                    <div className="mt-2.5 grid gap-3 md:grid-cols-2">
                      <label>
                        <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">
                          Giải thích đáp án (Chi tiết / dịch nghĩa)
                        </span>
                        <textarea
                          rows={2}
                          value={q.explanation ?? ""}
                          onChange={(event) =>
                            updateSingleInCluster(q.id, { explanation: event.target.value })
                          }
                          placeholder={`Giải thích tại sao chọn đáp án câu ${q.number}, bẫy từ vựng...`}
                          className="w-full rounded-xl border border-[#e3dce2] bg-white p-2.5 text-xs focus:border-[#8f4458] focus:outline-none"
                        />
                      </label>
                      <label>
                        <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">
                          Teacher note (Nội bộ)
                        </span>
                        <textarea
                          rows={2}
                          value={q.teacherNote ?? ""}
                          onChange={(event) =>
                            updateSingleInCluster(q.id, { teacherNote: event.target.value })
                          }
                          placeholder={`Ghi chú nội bộ cho giáo viên câu ${q.number}...`}
                          className="w-full rounded-xl border border-[#e3dce2] bg-white p-2.5 text-xs focus:border-[#8f4458] focus:outline-none"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      <button
        type="button"
        onClick={addCluster}
        className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#8f4458] bg-[#fff5f8] px-4 text-xs font-bold text-[#8f4458] transition hover:bg-[#fcecef]"
      >
        <Plus size={15} weight="bold" /> Thêm câu hỏi gộp ({clusterSize} câu)
      </button>
    </div>
  );
}

export function ListeningTestBuilder() {
  const navigate = useNavigate();
  const { testId } = useParams();
  const { roles } = useAuth();
  const audioRef = useRef<HTMLAudioElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recordRef = useRef<TestBankItem | null>(null);
  const [testRecord, setTestRecord] = useState<TestBankItem | null>(null);
  const [testTitle, setTestTitle] = useState("");
  const [coverImage, setCoverImage] = useState<QuestionGroupIllustration>();
  const [audioMode, setAudioMode] = useState<"PER_PART" | "FULL_AUDIO">("PER_PART");
  const [fullAudioUrl, setFullAudioUrl] = useState<string | undefined>();
  const [fullAudioFilename, setFullAudioFilename] = useState<string | undefined>();
  const [fullAudioDurationSeconds, setFullAudioDurationSeconds] = useState<number | undefined>();
  const [editingReviewAudio, setEditingReviewAudio] = useState(false);
  const [parts, setParts] = useState<ListeningPartSection[]>(() => [1, 2, 3, 4].map(emptyPart));
  const [activePartNo, setActivePartNo] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("SAVED");
  const [lastSavedTime, setLastSavedTime] = useState("—");
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const uploadTaskRef = useRef<ApiUploadTask<MediaAsset> | null>(null);
  const saveInFlightRef = useRef<Promise<TestBankItem | null> | null>(null);
  const [showAudioLibrary, setShowAudioLibrary] = useState(false);
  const [loadingAudioLibrary, setLoadingAudioLibrary] = useState(false);
  const [audioLibraryItems, setAudioLibraryItems] = useState<MediaAsset[]>([]);
  const [audioLibraryError, setAudioLibraryError] = useState("");
  const [audioError, setAudioError] = useState("");
  const [audioObjectUrl, setAudioObjectUrl] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [timestampRequest, setTimestampRequest] = useState<{ id: number; html: string }>();
  const [showGroupDialog, setShowGroupDialog] = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const canPublish = roles.includes("admin");
  const workflowStatus = canPublish ? "PUBLISHED" : "IN_REVIEW";
  const workflowLabel = canPublish ? "Xuất bản" : "Gửi duyệt";

  const activePart = parts.find((part) => part.partNo === activePartNo) ?? parts[0];
  const allQuestions = parts.flatMap((part) => part.questionGroups).flatMap((group) => group.questions);
  const nextQuestionNo = Math.max(0, ...allQuestions.map((question) => question.number)) + 1;
  const detectedFormat = useMemo(() => detectListeningFormat(testRecord?.builderContent ?? {}, testRecord), [testRecord]);
  const isFull = detectedFormat === "FULL";
  const effectiveAudioMode: "PER_PART" | "FULL_AUDIO" = isFull ? audioMode : "PER_PART";
  const isFullAudioMode = effectiveAudioMode === "FULL_AUDIO";
  const expectedQuestions = isFull ? 40 : detectedFormat === "DICTATION" ? 20 : 10;
  const activeAudioUrl = editingReviewAudio ? activePart?.reviewAudio?.url : isFullAudioMode ? fullAudioUrl : activePart?.audioUrl;
  const activeAudioFilename = editingReviewAudio ? activePart?.reviewAudio?.filename : isFullAudioMode ? fullAudioFilename : activePart?.audioFilename;
  const activeAudioDurationSeconds = editingReviewAudio ? activePart?.reviewAudio?.durationSeconds : isFullAudioMode ? fullAudioDurationSeconds : activePart?.audioDurationSeconds;

  const validationCount = useMemo(() => parts.reduce((sum, part) => sum
    + (isFullAudioMode ? 0 : !part.audioUrl ? 1 : 0)
    + (!plainText(part.transcriptHtml) ? 1 : 0)
    + part.questionGroups.reduce((groupSum, group) => {
      const templateIssues = questionTypeUsesGapTemplate(group.typeFormat, group.answerSource)
        ? inspectGapFillTemplate(group.gapFillTemplate ?? "", group.questions.length)
        : { missing: [], duplicated: [], invalid: [] };
      const invalidTemplate = group.gapFillTemplate !== undefined && questionTypeUsesGapTemplate(group.typeFormat, group.answerSource)
        && (!group.gapFillTemplate?.trim() || templateIssues.missing.length > 0 || templateIssues.duplicated.length > 0 || templateIssues.invalid.length > 0);
      return groupSum + (invalidTemplate ? 1 : 0) + group.questions.reduce((questionSum, question) => questionSum
        + (!question.prompt.trim() ? 1 : 0)
        + (!question.correctAnswers.length ? 1 : 0), 0);
    }, 0), (testTitle.trim() ? 0 : 1) + (isFullAudioMode && !fullAudioUrl ? 1 : 0)), [fullAudioUrl, isFullAudioMode, parts, testTitle]);
  const builderTest = useMemo<TestBankItem | null>(() => testRecord ? {
    ...testRecord,
    title: testTitle,
    sectionsCount: parts.length,
    totalQuestions: allQuestions.length,
    builderContent: withTestCoverImage({
      ...(testRecord.builderContent ?? {}),
      format: detectedFormat,
      sectionsPreset: detectedFormat,
      audioMode: effectiveAudioMode,
      fullAudioUrl,
      fullAudioFilename,
      fullAudioDurationSeconds,
      parts,
    }, coverImage),
  } : null, [allQuestions.length, coverImage, detectedFormat, effectiveAudioMode, fullAudioDurationSeconds, fullAudioFilename, fullAudioUrl, parts, testRecord, testTitle]);

  useEffect(() => { recordRef.current = testRecord; }, [testRecord]);
  useEffect(() => {
    if (!testId) return;
    setLoaded(false);
    void apiFetch<TestBankItem>(`/admin/test-bank/${testId}`).then((test) => {
      setTestRecord(test);
      setTestTitle(test.title);
      const content = test.builderContent ?? {};
      const normalized = renumberParts(normalizeParts(content, test));
      setParts(normalized);
      setCoverImage(testCoverImageOf(content));
      setAudioMode(content.audioMode === "FULL_AUDIO" ? "FULL_AUDIO" : "PER_PART");
      setFullAudioUrl(typeof content.fullAudioUrl === "string" ? content.fullAudioUrl : undefined);
      setFullAudioFilename(typeof content.fullAudioFilename === "string" ? content.fullAudioFilename : undefined);
      setFullAudioDurationSeconds(typeof content.fullAudioDurationSeconds === "number" ? content.fullAudioDurationSeconds : undefined);
      if (normalized.length > 0) {
        setActivePartNo((curr) => normalized.some((p) => p.partNo === curr) ? curr : normalized[0].partNo);
      }
      setLastSavedTime(new Date(test.updatedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }));
      setLoaded(true);
    }).catch((reason) => {
      setLoadError(reason instanceof Error ? reason.message : "Không thể tải draft Listening.");
      setLoaded(true);
    });
  }, [testId]);

  const latestDraftRef = useRef({
    testTitle,
    coverImage,
    audioMode,
    fullAudioUrl,
    fullAudioFilename,
    fullAudioDurationSeconds,
    parts,
  });
  latestDraftRef.current = {
    testTitle,
    coverImage,
    audioMode,
    fullAudioUrl,
    fullAudioFilename,
    fullAudioDurationSeconds,
    parts,
  };

  const saveDraft = useCallback(async (silent = false): Promise<TestBankItem | null> => {
    const runSave = async (): Promise<TestBankItem | null> => {
      const record = recordRef.current;
      if (!testId || !record || record.status !== "DRAFT") return null;
      if (!silent) setSaveStatus("SAVING");

      const sendPut = async (targetRecord: TestBankItem) => {
        const snapshot = latestDraftRef.current;
        const currentFormat = detectListeningFormat(targetRecord.builderContent ?? {}, targetRecord);
        const defaultDuration = currentFormat === "FULL" ? 40 : currentFormat === "DICTATION" ? 20 : 10;
        const partsToSave = snapshot.parts.map((part) => ({
          ...part,
          questionGroups: part.questionGroups.map((group) => {
            const questionTimestamps: Record<string, string> = {
              ...(group.questionTimestamps ?? {}),
            };
            const questionEvidenceQuotes: Record<string, string> = {
              ...(group.questionEvidenceQuotes ?? {}),
            };
            const questionReviewTimestamps: Record<string, string> = {};
            group.questions.forEach((q) => {
              if (q.reviewAudioTimestamp?.trim()) {
                questionReviewTimestamps[String(q.number)] = q.reviewAudioTimestamp.trim();
                questionReviewTimestamps[q.id] = q.reviewAudioTimestamp.trim();
              }
              if (q.linkedAudioTimestamp?.trim()) {
                questionTimestamps[String(q.number)] = q.linkedAudioTimestamp.trim();
                questionTimestamps[q.id] = q.linkedAudioTimestamp.trim();
              }
              if (q.evidenceQuote?.trim()) {
                questionEvidenceQuotes[String(q.number)] = q.evidenceQuote.trim();
                questionEvidenceQuotes[q.id] = q.evidenceQuote.trim();
              }
            });
            return {
              ...group,
              questionTimestamps,
              questionEvidenceQuotes,
              questionReviewTimestamps,
            };
          }),
        }));
        return apiFetch<TestBankItem>(`/admin/test-bank/${testId}`, {
          method: "PUT",
          body: JSON.stringify({
            title: snapshot.testTitle,
            description: null,
            skill: "LISTENING",
            testType: targetRecord.testType,
            durationMinutes: targetRecord.durationMinutes || defaultDuration,
            version: targetRecord.version,
            tags: targetRecord.tags,
            draftRevision: targetRecord.draftRevision,
            builderContent: withTestCoverImage({
              ...(targetRecord.builderContent ?? {}),
              format: currentFormat,
              sectionsPreset: currentFormat,
              audioMode: currentFormat === "FULL" ? snapshot.audioMode : "PER_PART",
              fullAudioUrl: snapshot.fullAudioUrl,
              fullAudioFilename: snapshot.fullAudioFilename,
              fullAudioDurationSeconds: snapshot.fullAudioDurationSeconds,
              parts: partsToSave,
            }, snapshot.coverImage),
          }),
        });
      };

      try {
        // A conflict must never retry stale local content against a newer revision.
        const saved = await sendPut(record);
        setTestRecord(saved);
        recordRef.current = saved;
        setSaveStatus("SAVED");
        setLastSavedTime(new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }));
        return saved;
      } catch {
        setSaveStatus("ERROR");
        return null;
      }
    };

    const previous = saveInFlightRef.current;
    const next = (previous ? previous.catch(() => null) : Promise.resolve(null)).then(() => runSave());
    saveInFlightRef.current = next;
    try {
      return await next;
    } finally {
      if (saveInFlightRef.current === next) {
        saveInFlightRef.current = null;
      }
    }
  }, [testId]);

  useEffect(() => {
    if (!loaded || !recordRef.current || recordRef.current.status !== "DRAFT") return undefined;
    const timer = window.setTimeout(() => void saveDraft(true), 1600);
    return () => window.clearTimeout(timer);
  }, [audioMode, coverImage, fullAudioDurationSeconds, fullAudioFilename, fullAudioUrl, loaded, parts, saveDraft, testTitle]);

  useEffect(() => {
    setCurrentTime(0); setIsPlaying(false); setAudioError("");
    if (!activeAudioUrl) { setAudioObjectUrl(""); return undefined; }
    let disposed = false; let url = "";
    void apiMediaUrl(activeAudioUrl).then((resolvedUrl) => { if (!disposed) { url = resolvedUrl; setAudioObjectUrl(url); } }).catch((reason) => setAudioError(reason instanceof Error ? reason.message : "Không thể tải audio."));
    return () => { disposed = true; if (url) revokeMediaUrl(url); };
  }, [activeAudioUrl]);
  useEffect(() => { if (audioRef.current) audioRef.current.playbackRate = playbackSpeed; }, [playbackSpeed]);

  function updateActivePart(updater: (part: ListeningPartSection) => ListeningPartSection) {
    setParts((current) => current.map((part) => part.partNo === activePartNo ? updater(part) : part));
  }
  function updateGroup(id: string, updater: (group: QuestionGroupItem) => QuestionGroupItem) {
    updateActivePart((part) => ({ ...part, questionGroups: part.questionGroups.map((group) => group.id === id ? updater(group) : group) }));
  }
  function updateQuestion(groupId: string, questionId: string, updater: (question: QuestionCardItem) => QuestionCardItem) {
    updateGroup(groupId, (group) => ({ ...group, questions: group.questions.map((question) => question.id === questionId ? updater(question) : question) }));
  }

  function applySelectedAudioAsset(asset: Pick<MediaAsset, "fileUrl" | "filename" | "durationSeconds">, review = editingReviewAudio, partNo = activePart.partNo) {
    if (review) {
      setParts((current) => current.map((part) => part.partNo === partNo ? { ...part, reviewAudio: { url: asset.fileUrl, filename: asset.filename, durationSeconds: asset.durationSeconds } } : part));
    } else if (isFullAudioMode) {
      setFullAudioUrl(asset.fileUrl);
      setFullAudioFilename(asset.filename);
      setFullAudioDurationSeconds(asset.durationSeconds);
    } else {
      updateActivePart((part) => ({
        ...part,
        audioUrl: asset.fileUrl,
        audioFilename: asset.filename,
        audioDurationSeconds: asset.durationSeconds,
      }));
    }
    setAudioError("");
  }

  async function openAudioLibrary() {
    setShowAudioLibrary(true);
    setLoadingAudioLibrary(true);
    setAudioLibraryError("");
    try {
      const page = await apiFetch<{ content: MediaAsset[] }>("/admin/library/media?type=AUDIO&size=20&sort=createdAt,desc");
      setAudioLibraryItems(Array.isArray(page.content) ? page.content : []);
    } catch (reason) {
      setAudioLibraryError(reason instanceof Error ? reason.message : "Không thể tải danh sách audio.");
    } finally {
      setLoadingAudioLibrary(false);
    }
  }

  async function uploadAudio(file: File) {
    const looksLikeAudio = file.type.startsWith("audio/") || /\.(mp3|wav|m4a|ogg|aac|flac|webm)$/i.test(file.name);
    if (!looksLikeAudio) { setAudioError("Vui lòng chọn đúng tệp audio (.mp3, .wav, .m4a...)."); return; }
    if (file.size > 50 * 1024 * 1024) {
      setAudioError(`File quá lớn (${(file.size / 1048576).toFixed(1)} MB). Giới hạn tối đa là 50 MB.`);
      return;
    }
    setUploadingAudio(true);
    setUploadProgress(0);
    setAudioError("");
    const form = new FormData();
    form.append("file", file);
    const task = apiUploadWithProgress<MediaAsset>("/admin/library/media", form, (percent) => setUploadProgress(percent));
    uploadTaskRef.current = task;
    const targetReview = editingReviewAudio;
    const targetPartNo = activePart.partNo;
    try {
      const asset = await task.promise;
      applySelectedAudioAsset(asset, targetReview, targetPartNo);
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") {
        setAudioError("Đã hủy tải audio.");
      } else {
        setAudioError(reason instanceof Error ? reason.message : "Không thể tải audio lên.");
      }
    } finally {
      if (uploadTaskRef.current === task) uploadTaskRef.current = null;
      setUploadingAudio(false);
      setUploadProgress(null);
    }
  }

  function createGroup(draft: ListeningQuestionGroupDraft) {
    let questions: QuestionCardItem[];
    if (draft.typeFormat === "MULTIPLE_ANSWERS") {
      const k = draft.requiredAnswerCount ?? 2;
      questions = [];
      for (let i = 0; i < draft.questionCount; i += k) {
        const clusterSize = Math.min(k, draft.questionCount - i);
        const clusterOpts = defaultMultipleOptions();
        for (let j = 0; j < clusterSize; j++) {
          const qNum = nextQuestionNo + i + j;
          questions.push(normalizeQuestion({
            id: newId("question"),
            number: qNum,
            typeFormat: draft.typeFormat,
            prompt: "",
            options: clusterOpts,
            correctAnswers: [],
          }, qNum, draft.typeFormat));
        }
      }
    } else {
      questions = Array.from({ length: draft.questionCount }, (_, index) => createQuestion(nextQuestionNo + index, draft.typeFormat));
    }
    const end = nextQuestionNo + draft.questionCount - 1;
    const answerSource = draft.answerSource || (draft.typeFormat === "DIAGRAM_LABELING" && draft.sharedOptions.length > 0 ? "OPTION_BANK" : "PASSAGE");
    const group: QuestionGroupItem = {
      id: newId("listening-group"), title: draft.title || `Questions ${nextQuestionNo}–${end}`, titleMode: draft.title ? "CUSTOM" : "AUTO",
      startQuestionNo: nextQuestionNo, endQuestionNo: end, typeFormat: draft.typeFormat, instructions: draft.instructions,
      wordLimitRule: draft.wordLimitRule, answerSource, requiredAnswerCount: draft.requiredAnswerCount,
      sharedOptions: draft.sharedOptions, allowOptionReused: draft.allowOptionReused,
      gapFillTemplate: questionTypeUsesGapTemplate(draft.typeFormat, answerSource) ? "" : undefined,
      gapFillLayout: defaultGapFillLayout(draft.typeFormat),
      linkedAudioTimestamp: draft.linkedAudioTimestamp, questions,
    };
    setParts((current) => renumberParts(current.map((part) => part.partNo === activePartNo
      ? { ...part, questionGroups: [...part.questionGroups, group] }
      : part)));
    setShowGroupDialog(false);
  }

  function removeGroup(id: string) {
    if (!window.confirm("Xóa Question Group và toàn bộ câu hỏi bên trong?")) return;
    setParts((current) => renumberParts(current.map((part) => part.partNo === activePartNo ? { ...part, questionGroups: part.questionGroups.filter((group) => group.id !== id) } : part)));
  }
  function duplicateGroup(group: QuestionGroupItem) {
    const copy = { ...group, id: newId("group"), title: `${group.title} (bản sao)`, titleMode: "CUSTOM" as const, questions: group.questions.map((question) => ({ ...question, id: newId("question"), correctAnswers: [], options: question.options.map((option) => ({ ...option, id: newId("option") })) })) };
    setParts((current) => renumberParts(current.map((part) => part.partNo === activePartNo ? { ...part, questionGroups: [...part.questionGroups, copy] } : part)));
  }
  function addQuestion(group: QuestionGroupItem) {
    setParts((current) => renumberParts(current.map((part) => part.partNo === activePartNo ? { ...part, questionGroups: part.questionGroups.map((item) => item.id === group.id ? { ...item, questions: [...item.questions, createQuestion(item.endQuestionNo + 1, item.typeFormat)] } : item) } : part)));
  }
  function removeQuestion(groupId: string, questionId: string) {
    setParts((current) => renumberParts(current.map((part) => part.partNo === activePartNo ? { ...part, questionGroups: part.questionGroups.map((group) => group.id === groupId ? { ...group, questions: group.questions.filter((question) => question.id !== questionId) } : group) } : part)));
  }
  function seekTo(seconds: number) {
    if (!audioRef.current) return;
    audioRef.current.currentTime = Math.max(0, Math.min(seconds, audioRef.current.duration || seconds)); setCurrentTime(audioRef.current.currentTime);
  }

  if (!loaded) return <div className="grid h-screen place-items-center bg-[#F8F6FA]"><span className="inline-flex items-center gap-2 text-sm font-bold text-[#746A6E]"><SpinnerGap size={20} className="animate-spin" /> Đang tải Listening Builder...</span></div>;
  if (loadError || !activePart) return <div className="grid h-screen place-items-center bg-[#F8F6FA] p-6"><div className="max-w-lg rounded-2xl border border-rose-200 bg-white p-6 text-center"><WarningCircle size={28} className="mx-auto text-[#b4232d]" /><h1 className="mt-3 font-display text-lg font-bold">Không thể mở Listening Builder</h1><p className="mt-2 text-sm text-[#746A6E]">{loadError || "Draft không hợp lệ."}</p><Link to="/test-bank" className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-[#8f4458] px-4 text-sm font-bold text-white">Quay lại</Link></div></div>;

  if (testRecord && testRecord.status !== "DRAFT") return <div className="grid min-h-screen place-items-center bg-[#F8F6FA] p-6 text-center"><div className="max-w-md rounded-2xl border border-[#e3dce2] bg-white p-7 shadow-sm"><WarningCircle size={32} className="mx-auto text-[#8f4458]" /><h1 className="mt-3 font-display text-xl font-bold">Đề không ở chế độ soạn thảo</h1><p className="mt-2 text-sm leading-6 text-[#746A6E]">Đề đang chờ duyệt hoặc đã xuất bản. Hãy quay lại ngân hàng đề để xem trước hoặc tạo bản chỉnh sửa.</p><Link to="/test-bank" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#8f4458] px-4 text-sm font-bold text-white">Quay lại ngân hàng đề</Link></div></div>;

  return <div className="flex h-screen min-w-0 flex-col overflow-hidden bg-[#F8F6FA] text-[#211A1D]">
    <header className="z-30 flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#e3dce2] bg-white px-5 py-2 shadow-sm">
      <div className="flex min-w-0 items-center gap-4"><Link to="/test-bank" className="flex shrink-0 items-center gap-1.5 text-xs font-bold text-[#746A6E] hover:text-[#8f4458]"><ArrowLeft size={16} /> Ngân hàng đề</Link><span className="h-4 w-px bg-[#e3dce2]" /><label className="min-w-0"><span className="sr-only">Tên đề</span><input value={testTitle} onChange={(event) => setTestTitle(event.target.value)} className="min-w-[240px] max-w-[420px] border-b border-transparent font-display text-sm font-bold focus:border-[#8f4458] focus:outline-none" /></label><span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold uppercase text-[#746A6E]">{testRecord?.status ?? "DRAFT"}</span></div>
      <div className="flex items-center gap-2"><span className={`hidden text-[11px] font-semibold lg:inline ${saveStatus === "ERROR" ? "text-[#b4232d]" : "text-[#237653]"}`}>{saveStatus === "ERROR" ? "Lưu thất bại" : `Đã lưu ${lastSavedTime}`}</span>{validationCount > 0 && <span className="hidden rounded-full bg-rose-50 px-3 py-1 text-[11px] font-bold text-[#b4232d] xl:inline">{validationCount} mục cần xử lý</span>}<TestCoverImageControl value={coverImage} onChange={setCoverImage} /><button type="button" onClick={() => void saveDraft()} disabled={saveStatus === "SAVING"} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#e3dce2] px-3.5 text-xs font-bold disabled:opacity-50"><FloppyDisk size={16} /> Lưu nháp</button><button type="button" onClick={() => setShowPreview(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#8f4458] px-3.5 text-xs font-bold text-[#8f4458]"><Eye size={16} /> Xem trước</button><button type="button" onClick={() => { void saveDraft().then((saved) => { if (saved) setShowValidation(true); }); }} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#8f4458] px-4 text-xs font-bold text-white"><ShieldCheck size={16} /> {workflowLabel}</button></div>
    </header>

    <nav className="flex min-h-12 shrink-0 items-center justify-between border-b border-[#e3dce2] bg-[#f1eef4] px-5" aria-label="Các phần Listening"><div className="flex gap-1">{parts.map((part) => { const count = part.questionGroups.reduce((sum, group) => sum + group.questions.length, 0); return <button key={part.id} type="button" onClick={() => setActivePartNo(part.partNo)} aria-current={activePartNo === part.partNo ? "page" : undefined} className={`min-h-10 rounded-t-xl px-5 text-xs font-bold ${activePartNo === part.partNo ? "bg-white text-[#8f4458] shadow-sm" : "text-[#746A6E] hover:bg-[#e3dce2]"}`}>Part {part.partNo}<span className="ml-2 rounded-full bg-black/5 px-1.5 py-0.5 text-[10px]">{count}</span></button>; })}</div><span className="hidden text-xs font-semibold text-[#746A6E] lg:inline">Listening Builder · {allQuestions.length}/{expectedQuestions} câu</span></nav>

    <main className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-2">
      <section className="custom-scrollbar min-w-0 overflow-y-auto border-r border-[#e3dce2] bg-white p-5">
        <div className="mb-3 rounded-xl border border-[#e3dce2] p-3">
          <div className="flex gap-2" role="group" aria-label="Mục đích audio">
            <button type="button" disabled={uploadingAudio} aria-pressed={!editingReviewAudio} onClick={() => setEditingReviewAudio(false)} className="min-h-10 rounded-lg border border-[#e3dce2] px-3 text-xs font-bold aria-pressed:bg-[#f7e7ec]">Audio làm bài</button>
            <button type="button" disabled={uploadingAudio} aria-pressed={editingReviewAudio} onClick={() => setEditingReviewAudio(true)} className="min-h-10 rounded-lg border border-[#e3dce2] px-3 text-xs font-bold aria-pressed:bg-[#f7e7ec]">Audio sửa bài theo section</button>
          </div>
          <p className="mt-2 text-xs text-[#746A6E]">{editingReviewAudio ? `Audio sửa bài của Section ${activePart.partNo}. Mốc bằng chứng tính từ đầu file này; audio làm bài được giữ nguyên.` : "Chọn nguồn nghe khi học viên làm bài. Có thể bổ sung audio sửa bài riêng cho từng section."}</p>
        </div>
        {isFull && !editingReviewAudio && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e3dce2] bg-[#f8f6fa] px-3.5 py-2.5">
            <div>
              <p className="text-xs font-bold text-[#211A1D]">Nguồn audio Full Listening</p>
              <p className="text-[11px] text-[#746A6E]">
                {isFullAudioMode
                  ? "1 audio xuyên suốt cả 4 Part — học viên chỉ làm theo giao diện thi thật (không tua)."
                  : "4 file audio tách riêng từng Part — hỗ trợ cả Luyện tập & Thi thật."}
              </p>
            </div>
            <div className="flex rounded-xl border border-[#e3dce2] bg-white p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setAudioMode("PER_PART")}
                aria-pressed={!isFullAudioMode}
                className={`min-h-8 rounded-lg px-3 transition ${!isFullAudioMode ? "bg-[#8f4458] text-white" : "text-[#746A6E] hover:text-[#211A1D]"}`}
              >
                Riêng từng Part
              </button>
              <button
                type="button"
                onClick={() => setAudioMode("FULL_AUDIO")}
                aria-pressed={isFullAudioMode}
                className={`min-h-8 rounded-lg px-3 transition ${isFullAudioMode ? "bg-[#8f4458] text-white" : "text-[#746A6E] hover:text-[#211A1D]"}`}
              >
                1 Audio Full (Thi thật)
              </button>
            </div>
          </div>
        )}
        <div className="relative rounded-[18px] border border-[#8f4458]/20 bg-[#fff8fa] p-4 shadow-sm">
          <input ref={fileInputRef} type="file" accept="audio/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadAudio(file); event.target.value = ""; }} />
          <audio ref={audioRef} src={audioObjectUrl || undefined} preload="metadata" onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)} onLoadedMetadata={(event) => { const duration = event.currentTarget.duration; if (Number.isFinite(duration)) { if (editingReviewAudio) updateActivePart((part) => ({ ...part, reviewAudio: part.reviewAudio ? { ...part.reviewAudio, durationSeconds: duration } : undefined })); else if (isFullAudioMode) setFullAudioDurationSeconds(duration); else updateActivePart((part) => ({ ...part, audioDurationSeconds: duration })); } }} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onEnded={() => setIsPlaying(false)} />
          <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#8f4458] text-white"><FileAudio size={20} /></span><div className="min-w-0"><h2 className="font-display text-sm font-bold">{editingReviewAudio ? `Audio sửa bài Section ${activePart.partNo}` : isFullAudioMode ? "Audio Full cả bài (Part 1–4)" : `Audio Part ${activePart.partNo}`}</h2><p className="truncate text-[11px] text-[#746A6E]">{uploadingAudio ? (uploadProgress !== null && uploadProgress < 100 ? `Đang tải lên (${uploadProgress}%)...` : "Đang lưu vào kho lưu trữ...") : (activeAudioFilename || "Chưa tải file audio")}</p></div></div><div className="flex flex-wrap items-center gap-2"><button type="button" disabled={uploadingAudio} onClick={() => void openAudioLibrary()} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#e3dce2] bg-white px-3 text-xs font-bold text-[#746A6E] hover:text-[#8f4458] disabled:opacity-50">Chọn từ kho</button>{uploadingAudio ? <button type="button" onClick={() => uploadTaskRef.current?.cancel()} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-[#b4232d]"><SpinnerGap size={15} className="animate-spin" /> Hủy ({uploadProgress ?? 0}%)</button> : <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#e3dce2] bg-white px-3 text-xs font-bold text-[#8f4458]"><UploadSimple size={16} /> {activeAudioUrl ? "Đổi audio" : "Tải audio"}</button>}</div></div>
          {showAudioLibrary && (
            <div className="mt-3 rounded-xl border border-[#e3dce2] bg-white p-3 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#e3dce2] pb-2">
                <p className="text-xs font-bold text-[#211A1D]">Chọn audio đã tải lên</p>
                <button type="button" onClick={() => setShowAudioLibrary(false)} className="grid size-7 place-items-center rounded-lg text-[#746A6E] hover:bg-stone-100" aria-label="Đóng kho audio"><X size={14} /></button>
              </div>
              {loadingAudioLibrary ? (
                <p className="py-3 text-center text-xs text-[#746A6E]"><SpinnerGap size={15} className="mr-1.5 inline animate-spin" />Đang tải danh sách...</p>
              ) : audioLibraryError ? (
                <p className="py-2 text-xs text-[#b4232d]">{audioLibraryError}</p>
              ) : audioLibraryItems.length === 0 ? (
                <p className="py-3 text-center text-xs text-[#746A6E]">Chưa có file audio nào trong kho.</p>
              ) : (
                <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto">
                  {audioLibraryItems.map((asset) => (
                    <li key={asset.id}>
                      <button
                        type="button"
                        onClick={() => {
                          applySelectedAudioAsset(asset);
                          setShowAudioLibrary(false);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#e3dce2] px-3 py-2 text-left text-xs hover:border-[#8f4458] hover:bg-[#fff8fa]"
                      >
                        <span className="truncate font-semibold text-[#211A1D]">{asset.filename}</span>
                        <span className="shrink-0 text-[11px] font-bold text-[#8f4458]">{(asset.sizeBytes / 1048576).toFixed(1)} MB</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {audioError && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-[#b4232d]">{audioError}</p>}
          <div className="mt-4"><input type="range" min={0} max={Math.max(1, activeAudioDurationSeconds ?? 0)} step={0.1} value={Math.min(currentTime, activeAudioDurationSeconds ?? currentTime)} onChange={(event) => seekTo(Number(event.target.value))} disabled={!audioObjectUrl} aria-label="Vị trí audio" className="w-full accent-[#8f4458] disabled:opacity-40" /><div className="mt-1 flex justify-between text-[10px] font-bold tabular-nums text-[#746A6E]"><span>{formatTime(currentTime)}</span><span>{formatTime(activeAudioDurationSeconds ?? 0)}</span></div></div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><button type="button" disabled={!audioObjectUrl} onClick={() => seekTo(currentTime - 5)} aria-label="Tua lùi 5 giây" className="grid size-10 place-items-center rounded-xl border border-[#e3dce2] bg-white disabled:opacity-40"><Rewind size={17} /></button><button type="button" disabled={!audioObjectUrl} onClick={() => { const player = audioRef.current; if (!player) return; if (player.paused) void player.play(); else player.pause(); }} aria-label={isPlaying ? "Tạm dừng" : "Phát"} className="grid size-11 place-items-center rounded-xl bg-[#8f4458] text-white disabled:opacity-40">{isPlaying ? <Pause size={19} /> : <Play size={19} />}</button><button type="button" disabled={!audioObjectUrl} onClick={() => seekTo(currentTime + 5)} aria-label="Tua tới 5 giây" className="grid size-10 place-items-center rounded-xl border border-[#e3dce2] bg-white disabled:opacity-40"><FastForward size={17} /></button></div><div className="flex items-center gap-1.5"><span className="mr-1 text-[11px] font-bold text-[#746A6E]">Tốc độ</span>{[0.8, 1, 1.25, 1.5].map((speed) => <button key={speed} type="button" onClick={() => setPlaybackSpeed(speed)} aria-pressed={playbackSpeed === speed} className={`min-h-9 rounded-lg px-2.5 text-[10px] font-bold ${playbackSpeed === speed ? "bg-[#8f4458] text-white" : "border border-[#e3dce2] bg-white text-[#746A6E]"}`}>{speed}x</button>)}</div></div>
        </div>
        <div className="mt-5"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-base font-bold">Transcript Editor</h2><p className="mt-1 text-xs text-[#746A6E]">Rich text editor và timestamp tại vị trí con trỏ.</p></div><button type="button" onClick={() => setTimestampRequest({ id: Date.now(), html: `<span style="color:#8f4458;font-weight:700">[${formatTime(currentTime)}]</span>&nbsp;` })} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#8f4458] px-3 text-xs font-bold text-[#8f4458]"><Plus size={15} /> Chèn [{formatTime(currentTime)}]</button></div><ReadingRichTextEditor passageId={activePart.id} value={activePart.transcriptHtml} onChange={(html) => updateActivePart((part) => ({ ...part, transcriptHtml: html }))} editorLabel={`Transcript Part ${activePart.partNo}`} placeholder="Nhập hoặc paste transcript tiếng Anh tại đây..." minHeight={440} insertHtmlRequest={timestampRequest} /></div>
      </section>

      <section id="listening-question-panel" className="custom-scrollbar min-w-0 overflow-y-auto bg-[#F8F6FA] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e3dce2] bg-white p-4 shadow-sm"><div><h2 className="font-display text-base font-bold">Question Groups · Part {activePart.partNo}</h2><p className="mt-1 text-xs text-[#746A6E]">{activePart.questionGroups.length} group · {activePart.questionGroups.reduce((sum, group) => sum + group.questions.length, 0)} câu</p></div><button type="button" onClick={() => setShowGroupDialog(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#8f4458] px-4 text-xs font-bold text-white"><Plus size={17} /> Thêm Question Group</button></div>
        {activePart.questionGroups.length === 0 ? <div className="mt-5 rounded-2xl border border-dashed border-[#d8ced6] bg-white p-10 text-center"><FileAudio size={30} className="mx-auto text-[#8f4458]" /><h3 className="mt-3 font-display text-base font-bold">Part này chưa có câu hỏi</h3><p className="mt-1 text-sm text-[#746A6E]">Tạo group đầu tiên và chọn đúng dạng bài.</p><button type="button" onClick={() => setShowGroupDialog(true)} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#8f4458] px-4 text-sm font-bold text-white"><Plus size={17} /> Tạo group</button></div> : <div className="mt-5 space-y-5">{activePart.questionGroups.map((group) => <article key={group.id} id={group.id} className="rounded-[18px] border border-[#e3dce2] bg-white p-5 shadow-sm">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e3dce2] pb-4"><div className="min-w-0 flex-1"><input value={group.title} onChange={(event) => updateGroup(group.id, (value) => ({ ...value, title: event.target.value, titleMode: "CUSTOM" }))} aria-label="Tên group" className="w-full border-b border-transparent font-display text-sm font-bold text-[#8f4458] focus:border-[#8f4458] focus:outline-none" /><p className="mt-1 text-[11px] font-semibold text-[#746A6E]">{readingQuestionTypeLabels[group.typeFormat]} · Câu {group.startQuestionNo}–{group.endQuestionNo}</p></div><div className="flex items-center gap-1.5">{group.linkedAudioTimestamp && <button type="button" onClick={() => seekTo(timestampToSeconds(group.linkedAudioTimestamp))} className="min-h-9 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-[11px] font-bold tabular-nums text-[#237653]">Phát [{group.linkedAudioTimestamp}]</button>}<button type="button" onClick={() => duplicateGroup(group)} aria-label="Nhân bản group" className="grid size-9 place-items-center rounded-lg border border-[#e3dce2]"><Copy size={15} /></button><button type="button" onClick={() => removeGroup(group.id)} aria-label="Xóa group" className="grid size-9 place-items-center rounded-lg border border-rose-200 text-[#b4232d]"><Trash size={15} /></button><button type="button" onClick={() => updateGroup(group.id, (value) => ({ ...value, isCollapsed: !value.isCollapsed }))} aria-label="Thu gọn group" className="grid size-9 place-items-center rounded-lg border border-[#e3dce2]">{group.isCollapsed ? <CaretDown size={15} /> : <CaretUp size={15} />}</button></div></header>
          {!group.isCollapsed && <>
            <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_120px]">
              <label>
                <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">Instructions</span>
                <textarea rows={2} value={group.instructions} onChange={(event) => updateGroup(group.id, (value) => ({ ...value, instructions: event.target.value }))} className="w-full rounded-xl border border-[#e3dce2] p-3 text-xs focus:border-[#8f4458] focus:outline-none" />
              </label>
              <label>
                <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">Timestamp</span>
                <input value={group.linkedAudioTimestamp ?? ""} onChange={(event) => updateGroup(group.id, (value) => ({ ...value, linkedAudioTimestamp: event.target.value }))} className="min-h-10 w-full rounded-xl border border-[#e3dce2] px-3 text-xs font-bold tabular-nums focus:border-[#8f4458] focus:outline-none" placeholder="00:00" />
              </label>
            </div>

            {group.typeFormat === "DIAGRAM_LABELING" && (
              <div className="mt-3 rounded-xl border border-[#e3dce2] bg-[#f8f6fa] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#746A6E]">Phân loại dạng bài Diagram / Map:</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => updateGroup(group.id, (value) => ({
                        ...value,
                        answerSource: "OPTION_BANK",
                        wordLimitRule: "",
                        sharedOptions: value.sharedOptions?.length ? value.sharedOptions : createDefaultSharedOptions("DIAGRAM_LABELING", () => newId("opt")),
                        instructions: value.instructions || `Label the map below. Write the correct letter, A-H, next to Questions ${value.startQuestionNo}–${value.endQuestionNo}.`,
                      }))}
                      className={`min-h-8 rounded-lg px-3 text-xs font-bold transition ${
                        group.answerSource === "OPTION_BANK"
                          ? "border border-[#8f4458] bg-[#8f4458] text-white"
                          : "border border-[#e3dce2] bg-white text-[#746A6E] hover:bg-white"
                      }`}
                    >
                      Nối chữ cái A–H (Radio Grid)
                    </button>
                    <button
                      type="button"
                      onClick={() => updateGroup(group.id, (value) => ({
                        ...value,
                        answerSource: "PASSAGE",
                        sharedOptions: [],
                        wordLimitRule: value.wordLimitRule || "NO MORE THAN TWO WORDS AND/OR A NUMBER",
                        instructions: value.instructions || "Label the plan, map or diagram below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.",
                      }))}
                      className={`min-h-8 rounded-lg px-3 text-xs font-bold transition ${
                        group.answerSource !== "OPTION_BANK"
                          ? "border border-[#8f4458] bg-[#8f4458] text-white"
                          : "border border-[#e3dce2] bg-white text-[#746A6E] hover:bg-white"
                      }`}
                    >
                      Điền từ vào bản đồ (Completion)
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-3">
              {group.typeFormat === "DIAGRAM_LABELING" && (
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-[#8f4458]">
                    Ảnh bản đồ / sơ đồ (Bắt buộc cho Diagram / Map Labelling)
                  </span>
                  {!group.illustration?.fileUrl && (
                    <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                      Chưa tải ảnh bản đồ
                    </span>
                  )}
                </div>
              )}
              <QuestionGroupIllustrationField
                value={group.illustration}
                onChange={(illustration) => updateGroup(group.id, (value) => ({ ...value, illustration }))}
              />
            </div>

            {group.wordLimitRule && <label className="mt-3 block"><span className="mb-1 block text-[11px] font-bold text-[#746A6E]">Word limit</span><input value={group.wordLimitRule} onChange={(event) => updateGroup(group.id, (value) => ({ ...value, wordLimitRule: event.target.value }))} className="min-h-9 w-full rounded-xl border border-[#e3dce2] px-3 text-xs" /></label>}
            {((group.sharedOptions?.length ?? 0) > 0 || group.typeFormat === "FLOW_CHART_COMPLETION") && (
              <div className="mt-3 rounded-xl border border-[#e3dce2] bg-[#f8f6fa] p-3">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold text-[#746A6E]">
                    {group.typeFormat === "DIAGRAM_LABELING"
                      ? "Danh sách chữ cái trên bản đồ (Option bank)"
                      : group.typeFormat === "MATCHING_INFORMATION"
                      ? "List of Options (Ngân hàng lựa chọn A–H)"
                      : "Option bank"}
                  </p>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => updateGroup(group.id, (value) => {
                        const current = value.sharedOptions ?? [];
                        const nextIndex = current.length;
                        const nextCode = String.fromCharCode(65 + nextIndex);
                        return {
                          ...value,
                          sharedOptions: [...current, { id: newId("opt"), code: nextCode, text: "" }],
                        };
                      })}
                      className="text-[11px] font-bold text-[#8f4458] hover:underline"
                    >
                      + Thêm phương án
                    </button>
                    {(group.typeFormat === "DIAGRAM_LABELING" || group.typeFormat === "MATCHING_INFORMATION") && (
                      <button
                        type="button"
                        onClick={() => updateGroup(group.id, (value) => ({
                          ...value,
                          sharedOptions: ["A", "B", "C", "D", "E", "F", "G", "H"].map((code) => ({
                            id: newId("opt"),
                            code,
                            text: "",
                          })),
                        }))}
                        className="text-[11px] font-bold text-[#8f4458] hover:underline"
                      >
                        Đặt lại A–H
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  {(group.sharedOptions ?? []).map((option) => (
                    <div key={option.id} className="flex items-center gap-1.5">
                      <span className="w-5 text-xs font-bold text-[#8f4458]">{option.code}.</span>
                      <input
                        aria-label={`Nội dung lựa chọn ${option.code}`}
                        value={option.text}
                        onChange={(event) => updateGroup(group.id, (value) => ({
                          ...value,
                          sharedOptions: value.sharedOptions?.map((item) => item.id === option.id ? { ...item, text: event.target.value } : item)
                        }))}
                        className="min-h-9 flex-1 rounded-lg border border-[#e3dce2] px-2.5 text-xs focus:border-[#8f4458] focus:outline-none"
                        placeholder={group.typeFormat === "MATCHING_INFORMATION" ? `Nội dung lựa chọn ${option.code}...` : `Ký hiệu ${option.code}`}
                      />
                      {group.sharedOptions && group.sharedOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => updateGroup(group.id, (value) => ({
                            ...value,
                            sharedOptions: value.sharedOptions?.filter((item) => item.id !== option.id),
                          }))}
                          className="grid size-7 shrink-0 place-items-center rounded-lg text-[#746A6E] hover:bg-rose-50 hover:text-rose-600"
                          title="Xóa lựa chọn này"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {group.typeFormat === "MATCHING_INFORMATION" && (
                  <label className="mt-2.5 flex items-center gap-2 text-xs font-semibold text-[#746A6E]">
                    <input
                      type="checkbox"
                      checked={Boolean(group.allowOptionReused)}
                      onChange={(event) => updateGroup(group.id, (value) => ({ ...value, allowOptionReused: event.target.checked }))}
                      className="accent-[#8f4458]"
                    />
                    Cho phép dùng lại phương án (You may use any letter more than once)
                  </label>
                )}
              </div>
            )}
            {group.typeFormat === "MULTIPLE_ANSWERS" ? (
              <MultipleAnswersGroupEditor
                group={group}
                currentTime={currentTime}
                onUpdateGroup={updateGroup}
                onRenumberParts={setParts}
                activePartNo={activePartNo}
              />
            ) : questionTypeUsesGapTemplate(group.typeFormat, group.answerSource) ? (
              <div className="mt-4 space-y-4">
                <GapFillGroupEditor
                  title={group.title}
                  heading={group.gapFillTitle ?? ""}
                  template={group.gapFillTemplate ?? gapFillTemplateFromQuestions(group.questions)}
                  layout={group.gapFillLayout ?? defaultGapFillLayout(group.typeFormat)}
                  questions={group.questions}
                  sharedOptions={questionTypeUsesSharedOptions(group.typeFormat, group.answerSource) ? group.sharedOptions : undefined}
                  onHeadingChange={(gapFillTitle) => updateGroup(group.id, (current) => ({ ...current, gapFillTitle }))}
                  onTemplateChange={(template) => updateGroup(group.id, (current) => ({
                    ...current,
                    gapFillTemplate: template,
                    questions: current.questions.map((question, index) => ({
                      ...question,
                      prompt: gapFillPrompt(template, index + 1, current.title),
                    })),
                  }))}
                  onLayoutChange={(layout) => updateGroup(group.id, (current) => ({ ...current, gapFillLayout: layout }))}
                  onAnswerChange={(questionId, correctAnswers, acceptableAnswers) => updateQuestion(
                    group.id,
                    questionId,
                    (question) => ({ ...question, correctAnswers, acceptableAnswers }),
                  )}
                />
                <details className="rounded-xl border border-[#e3dce2] bg-white p-4">
                  <summary className="cursor-pointer text-sm font-bold text-[#8f4458]">Bằng chứng và giải thích ({group.questions.length} câu)</summary>
                  <div className="mt-4 space-y-4">
                    {group.questions.map((question) => (
                      <fieldset key={question.id} className="min-w-0 rounded-xl border border-[#e3dce2] p-3">
                        <legend className="px-1 text-xs font-bold text-[#8f4458]">Câu {question.number}</legend>
                        <div className="grid min-w-0 gap-3 md:grid-cols-2">
                          <label className="min-w-0 text-xs">
                            <span className="mb-1 block font-bold text-[#746A6E]">Mốc audio</span>
                            <input aria-label={`Mốc audio câu ${question.number}`} value={question.linkedAudioTimestamp ?? ""} placeholder="00:00" onChange={(event) => updateQuestion(group.id, question.id, (value) => ({ ...value, linkedAudioTimestamp: event.target.value }))} className="min-h-10 w-full rounded-lg border border-[#e3dce2] px-3" />
                          </label>
                          <label className="min-w-0 text-xs">
                            <span className="mb-1 block font-bold text-[#746A6E]">Mốc sửa bài theo section</span>
                            <input aria-label={`Mốc sửa bài câu ${question.number}`} value={question.reviewAudioTimestamp ?? ""} placeholder="00:00" onChange={(event) => updateQuestion(group.id, question.id, (value) => ({ ...value, reviewAudioTimestamp: event.target.value }))} className="min-h-10 w-full rounded-lg border border-[#e3dce2] px-3" />
                          </label>
                          <label className="min-w-0 text-xs">
                            <span className="mb-1 block font-bold text-[#746A6E]">Bằng chứng trong transcript</span>
                            <textarea aria-label={`Bằng chứng câu ${question.number}`} rows={3} value={question.evidenceQuote ?? ""} onChange={(event) => updateQuestion(group.id, question.id, (value) => ({ ...value, evidenceQuote: event.target.value }))} className="w-full rounded-lg border border-[#e3dce2] p-3" />
                          </label>
                          <label className="min-w-0 text-xs">
                            <span className="mb-1 block font-bold text-[#746A6E]">Giải thích đáp án</span>
                            <textarea aria-label={`Giải thích câu ${question.number}`} rows={3} value={question.explanation ?? ""} onChange={(event) => updateQuestion(group.id, question.id, (value) => ({ ...value, explanation: event.target.value }))} className="w-full rounded-lg border border-[#e3dce2] p-3" />
                          </label>
                          <label className="min-w-0 text-xs">
                            <span className="mb-1 block font-bold text-[#746A6E]">Ghi chú nội bộ</span>
                            <textarea aria-label={`Ghi chú nội bộ câu ${question.number}`} rows={3} value={question.teacherNote ?? ""} onChange={(event) => updateQuestion(group.id, question.id, (value) => ({ ...value, teacherNote: event.target.value }))} className="w-full rounded-lg border border-[#e3dce2] p-3" />
                          </label>
                        </div>
                      </fieldset>
                    ))}
                  </div>
                </details>
              </div>
            ) : (
              <>
                <div className="mt-4 space-y-3">
                  {group.questions.map((question) => (
                    <div
                      key={question.id}
                      id={question.id}
                      className={`rounded-xl border p-4 ${question.hasError ? "border-rose-200 bg-rose-50/30" : "border-[#e3dce2]"}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="grid size-8 place-items-center rounded-lg bg-[#8f4458] text-xs font-bold text-white">
                            {question.number}
                          </span>
                          <span className="text-xs font-bold">Câu {question.number}</span>
                          {question.hasError && (
                            <span className="text-[10px] font-bold text-[#b4232d]">{question.errorMessage}</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeQuestion(group.id, question.id)}
                          aria-label={`Xóa câu ${question.number}`}
                          className="grid size-9 place-items-center rounded-lg text-[#b4232d]"
                        >
                          <Trash size={15} />
                        </button>
                      </div>

                      {!questionTypeUsesGapTemplate(group.typeFormat, group.answerSource) && (
                        <>
                          <label className="mt-3 block">
                            <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">
                              {group.typeFormat === "DIAGRAM_LABELING"
                                ? (group.answerSource === "OPTION_BANK" ? "Tên địa điểm / câu hỏi" : "Tên vị trí hoặc mô tả cần điền")
                                : "Nội dung câu hỏi"}
                            </span>
                            <textarea
                              rows={2}
                              value={question.prompt}
                              onChange={(event) =>
                                updateQuestion(group.id, question.id, (value) =>
                                  normalizeQuestion({ ...value, prompt: event.target.value }, value.number, value.typeFormat)
                                )
                              }
                              className="w-full rounded-xl border border-[#e3dce2] p-3 text-xs focus:border-[#8f4458] focus:outline-none"
                              placeholder={
                                group.typeFormat === "DIAGRAM_LABELING"
                                  ? (group.answerSource === "OPTION_BANK" ? "VD: scarecrow, Cafe, Black Barn..." : "VD: 11 scarecrow, Vị trí 12...")
                                  : "Nhập câu hỏi, form, note hoặc vị trí cần điền..."
                              }
                            />
                          </label>
                          <AnswerEditor group={group} question={question} onChange={(value) => updateQuestion(group.id, question.id, () => value)} />
                        </>
                      )}

                      {/* Audio Timestamp & Evidence Quote Tracking */}
                      <div className="mt-3 grid gap-3 border-t border-[#e3dce2] pt-3 md:grid-cols-[180px_minmax(0,1fr)]">
                        <div>
                          <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">Mốc audio câu {question.number}</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              value={question.linkedAudioTimestamp ?? ""}
                              onChange={(event) =>
                                updateQuestion(group.id, question.id, (value) => ({ ...value, linkedAudioTimestamp: event.target.value }))
                              }
                              className="min-h-9 w-full rounded-lg border border-[#e3dce2] px-2.5 text-xs font-bold tabular-nums focus:border-[#8f4458] focus:outline-none"
                              placeholder="00:00"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(group.id, question.id, (value) => ({
                                  ...value,
                                  linkedAudioTimestamp: formatTime(currentTime),
                                }))
                              }
                              title="Lấy mốc thời gian audio đang phát hiện tại"
                              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-[#8f4458] bg-[#fbf5f7] px-2 text-[10px] font-bold text-[#8f4458] hover:bg-[#f7e7ec]"
                            >
                              <Clock size={13} /> {formatTime(currentTime)}
                            </button>
                          </div>
                        </div>

                        <div>
                          <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">Đoạn trích transcript (Bằng chứng highlight)</span>
                          <input
                            value={question.evidenceQuote ?? ""}
                            onChange={(event) =>
                              updateQuestion(group.id, question.id, (value) => ({ ...value, evidenceQuote: event.target.value }))
                            }
                            className="min-h-9 w-full rounded-lg border border-[#e3dce2] px-2.5 text-xs focus:border-[#8f4458] focus:outline-none"
                            placeholder="Dán câu tiếng Anh trong transcript để kính lúp highlight..."
                          />
                        </div>
                      </div>

                      <div className="mt-2.5 grid gap-3 md:grid-cols-2">
                        <label>
                          <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">Mốc sửa bài theo section</span>
                          <input aria-label={`Mốc sửa bài câu ${question.number}`} value={question.reviewAudioTimestamp ?? ""} placeholder="00:00" onChange={(event) => updateQuestion(group.id, question.id, (value) => ({ ...value, reviewAudioTimestamp: event.target.value }))} className="min-h-10 w-full rounded-lg border border-[#e3dce2] px-3 text-xs" />
                        </label>
                        <label>
                          <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">Giải thích đáp án (Chi tiết / dịch nghĩa)</span>
                          <textarea
                            rows={2}
                            value={question.explanation ?? ""}
                            onChange={(event) => updateQuestion(group.id, question.id, (value) => ({ ...value, explanation: event.target.value }))}
                            placeholder="Giải thích tại sao chọn đáp án này, bẫy từ vựng..."
                            className="w-full rounded-xl border border-[#e3dce2] p-2.5 text-xs"
                          />
                        </label>
                        <label>
                          <span className="mb-1 block text-[11px] font-bold text-[#746A6E]">Teacher note (Nội bộ)</span>
                          <textarea
                            rows={2}
                            value={question.teacherNote ?? ""}
                            onChange={(event) => updateQuestion(group.id, question.id, (value) => ({ ...value, teacherNote: event.target.value }))}
                            placeholder="Ghi chú nội bộ cho giáo viên..."
                            className="w-full rounded-xl border border-[#e3dce2] p-2.5 text-xs"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => addQuestion(group)} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#e3dce2] px-3 text-xs font-bold text-[#8f4458]"><Plus size={15} /> Thêm câu hỏi</button>
              </>
            )}</>}
        </article>)}</div>}
      </section>
    </main>

    <ListeningQuestionGroupDialog open={showGroupDialog} partNo={activePart.partNo} startQuestionNo={nextQuestionNo} currentTimestamp={formatTime(currentTime)} createId={() => newId("shared-option")} onClose={() => setShowGroupDialog(false)} onCreate={createGroup} />
    {showValidation && builderTest && <PublishValidationModal test={builderTest} actionLabel={`Xác nhận ${workflowLabel.toLowerCase()}`} onClose={() => setShowValidation(false)} onPublished={async () => { const saved = await saveDraft(); if (!saved || !testId) return; await apiFetch(`/admin/test-bank/${testId}/status`, { method: "PATCH", body: JSON.stringify({ status: workflowStatus, draftRevision: saved.draftRevision }) }); navigate("/test-bank"); }} />}
    {showPreview && builderTest && <TestPreviewModal test={builderTest} onClose={() => setShowPreview(false)} />}
  </div>;
}
