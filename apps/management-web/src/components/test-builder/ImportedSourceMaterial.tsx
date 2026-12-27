import { useState } from "react";
import AuthenticatedMediaImage from "./AuthenticatedMediaImage";

type SourceImage = { fileUrl: string; altText: string; filename: string };
type SourceMaterial = {
  screenshots: SourceImage[];
  diagrams: SourceImage[];
  answerExplanationEvidenceText: string;
};

function imageList(value: unknown): SourceImage[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is SourceImage =>
    typeof item === "object" && item !== null
    && typeof item.fileUrl === "string"
    && typeof item.altText === "string"
    && typeof item.filename === "string");
}

function sourceMaterialOf(content: Record<string, unknown> | undefined): SourceMaterial | null {
  const source = content?.sourceMaterial;
  if (!source || typeof source !== "object" || Array.isArray(source)) return null;
  const record = source as Record<string, unknown>;
  const screenshots = imageList(record.screenshots);
  const diagrams = imageList(record.diagrams);
  const answerExplanationEvidenceText = typeof record.answerExplanationEvidenceText === "string"
    ? record.answerExplanationEvidenceText : "";
  return screenshots.length || diagrams.length || answerExplanationEvidenceText
    ? { screenshots, diagrams, answerExplanationEvidenceText } : null;
}

export default function ImportedSourceMaterial({ content }: { content: Record<string, unknown> | undefined }) {
  const [showAnswers, setShowAnswers] = useState(false);
  const source = sourceMaterialOf(content);
  if (!source) return null;

  return (
    <section aria-label="Tư liệu gốc của đề" className="mb-5 rounded-2xl border border-[#e3dce2] bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-[#211A1D]">Tư liệu gốc của đề</h2>
          <p className="mt-1 text-xs text-[#746A6E]">Ảnh chứa passage và câu hỏi; lời giải được lưu riêng cho người soạn.</p>
        </div>
        <button type="button" onClick={() => setShowAnswers((value) => !value)} aria-expanded={showAnswers}
          className="min-h-9 rounded-xl border border-[#8f4458] px-3 text-xs font-bold text-[#8f4458] hover:bg-[#f7e7ec]">
          {showAnswers ? "Ẩn đáp án, giải thích, bằng chứng" : "Xem đáp án, giải thích, bằng chứng"}
        </button>
      </div>
      {showAnswers ? (
        <div className="mt-4 max-h-[65vh] overflow-auto rounded-xl border border-[#e3dce2] bg-[#F8F6FA] p-4">
          <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-6 text-[#211A1D]">{source.answerExplanationEvidenceText || "Chưa có văn bản lời giải."}</pre>
        </div>
      ) : (
        <div className="mt-4 max-h-[70vh] space-y-4 overflow-auto">
          {source.screenshots.map((item, index) => (
            <figure key={`${item.filename}-${index}`} className="rounded-xl border border-[#e3dce2] bg-[#F8F6FA] p-2">
              <AuthenticatedMediaImage fileUrl={item.fileUrl} alt={item.altText} className="h-auto w-full object-contain" />
              <figcaption className="mt-2 text-xs font-semibold text-[#746A6E]">Ảnh đề {index + 1}/{source.screenshots.length}</figcaption>
            </figure>
          ))}
          {source.diagrams.map((item, index) => (
            <figure key={`${item.filename}-${index}`} className="rounded-xl border border-[#e3dce2] bg-[#F8F6FA] p-2">
              <AuthenticatedMediaImage fileUrl={item.fileUrl} alt={item.altText} className="h-auto w-full object-contain" />
              <figcaption className="mt-2 text-xs font-semibold text-[#746A6E]">Sơ đồ {index + 1}/{source.diagrams.length}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
