"use client";

import type { FormEvent, MouseEvent as ReactMouseEvent } from "react";
import type {
  ReadingAnnotationColor,
  ReadingAnswer,
  ReadingQuestion,
  ReadingSection,
  SpeakingVocabLookupResponse,
} from "@ielts/contracts";
import {
  BookOpenText,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  CircleNotch,
  Clock,
  CornersIn,
  CornersOut,
  Cursor,
  Eye,
  EyeSlash,
  Flag,
  GearSix,
  Highlighter,
  MagnifyingGlass,
  Monitor,
  Moon,
  NotePencil,
  PaperPlaneTilt,
  Translate,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useVocabularySave } from "@/features/flashcards/VocabularySaveDialog";
import { lookupQuickDictionary } from "./quickDictionaryApi";
import { READING_FONT_SCALE_OPTIONS, type ReadingFontScale } from "./readingFontScale";
import { formatDuration, isAnswered, requestMessage } from "./readingFormat";
import styles from "./PracticeChrome.module.css";

export type PracticeToolMode = "cursor" | "highlight" | "note" | "vocab";
export type PracticeColorTheme = "standard" | "eye-care" | "dark";
export type PracticeSaveState = "idle" | "saving" | "saved" | "failed";

const HIGHLIGHT_COLOR_CHOICES: Array<{ color: ReadingAnnotationColor; label: string; hex: string }> = [
  { color: "YELLOW", label: "Màu vàng", hex: "#fde047" },
  { color: "GREEN", label: "Màu xanh lá", hex: "#86efac" },
  { color: "PINK", label: "Màu hồng", hex: "#f9a8d4" },
  { color: "CYAN", label: "Màu xanh dương", hex: "#67e8f9" },
];

export interface PracticeTopBarProps {
  title: string;
  remainingSeconds: number | null;
  hideTimer: boolean;
  onToggleHideTimer: () => void;
  countdownWarning: boolean;
  saveState: PracticeSaveState;
  isOnline?: boolean;
  onRetrySave?: () => void;
  notesOpen: boolean;
  annotationsCount: number;
  onToggleNotes: () => void;
  colorTheme: PracticeColorTheme;
  onChangeColorTheme: (theme: PracticeColorTheme) => void;
  fontScale: ReadingFontScale;
  onChangeFontScale: (scale: ReadingFontScale) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onSwitchToExamMode: () => void;
  onRequestExit: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}

export function PracticeTopBar({
  title,
  remainingSeconds,
  hideTimer,
  onToggleHideTimer,
  countdownWarning,
  saveState,
  isOnline = true,
  onRetrySave,
  notesOpen,
  annotationsCount,
  onToggleNotes,
  colorTheme,
  onChangeColorTheme,
  fontScale,
  onChangeFontScale,
  isFullscreen,
  onToggleFullscreen,
  onSwitchToExamMode,
  onRequestExit,
}: PracticeTopBarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (settingsRef.current && event.target instanceof Node && !settingsRef.current.contains(event.target)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open][data-vocabulary-save]")) return;
      if (event.key === "Escape") setSettingsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [settingsOpen]);

  const isWarning = countdownWarning && remainingSeconds !== null && remainingSeconds <= 300;
  const isEyeCare = colorTheme === "eye-care";

  return (
    <header className={styles.topBar}>
      <div className={styles.topLeft}>
        <button
          type="button"
          onClick={onRequestExit}
          className={styles.exitCircleBtn}
          aria-label="Thoát khỏi bài làm"
          title="Thoát khỏi bài làm"
        >
          <X size={16} weight="bold" aria-hidden="true" />
        </button>

        <div className={styles.titleGroup}>
          <h1 className={styles.testTitle} title={title}>{title}</h1>
          {!isOnline ? (
            <span className={`${styles.savePill} ${styles.savePillFailed}`}>
              <WarningCircle size={13} weight="fill" aria-hidden="true" />
              Ngoại tuyến
            </span>
          ) : saveState === "saving" ? (
            <span className={styles.savePill}>
              <CircleNotch size={13} className="animate-spin" aria-hidden="true" />
              Đang lưu...
            </span>
          ) : saveState === "failed" ? (
            <span className={`${styles.savePill} ${styles.savePillFailed}`}>
              <WarningCircle size={13} weight="fill" aria-hidden="true" />
              Lỗi lưu
              {onRetrySave ? (
                <button type="button" onClick={onRetrySave} className={styles.saveRetryBtn}>
                  Thử lại
                </button>
              ) : null}
            </span>
          ) : saveState === "saved" ? (
            <span className={`${styles.savePill} ${styles.savePillSaved}`}>
              <CheckCircle size={13} weight="fill" aria-hidden="true" />
              Đã lưu
            </span>
          ) : null}
        </div>
      </div>

      <div className={styles.topCenter}>
        {remainingSeconds !== null ? (
          <button
            type="button"
            onClick={onToggleHideTimer}
            className={`${styles.timerPill} ${isWarning ? styles.timerPillWarning : ""}`}
            aria-label={hideTimer ? "Hiện đồng hồ đếm giờ" : `Thời gian còn lại ${formatDuration(remainingSeconds)}. Nhấn để ẩn`}
            title={hideTimer ? "Nhấn để hiện đồng hồ" : "Nhấn để ẩn đồng hồ"}
          >
            <Clock size={16} weight="bold" aria-hidden="true" />
            <span>{hideTimer ? "--:--:--" : formatDuration(remainingSeconds)}</span>
            {hideTimer ? <EyeSlash size={14} aria-hidden="true" /> : null}
          </button>
        ) : null}
      </div>

      <div className={styles.topRight}>
        <button
          type="button"
          onClick={onToggleNotes}
          className={`${styles.headerPillBtn} ${notesOpen ? styles.headerPillBtnActive : ""}`}
          aria-expanded={notesOpen}
          aria-label={`Xem note và đoạn tô sáng, ${annotationsCount} mục`}
        >
          <BookOpenText size={16} weight="bold" aria-hidden="true" />
          <span className={styles.btnText}>Xem note</span>
          {annotationsCount > 0 ? <span className={styles.noteCountBadge}>{annotationsCount}</span> : null}
        </button>

        <div ref={settingsRef} className={styles.settingsAnchor}>
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            className={`${styles.headerPillBtn} ${settingsOpen ? styles.headerPillBtnActive : ""}`}
            aria-expanded={settingsOpen}
            aria-haspopup="dialog"
            aria-label="Mở cài đặt giao diện làm bài"
          >
            <GearSix size={16} weight="bold" aria-hidden="true" />
            <span className={styles.btnText}>Cài đặt</span>
          </button>

          {settingsOpen ? (
            <div className={styles.settingsPopover} role="dialog" aria-label="Cài đặt hiển thị">
              <div className={styles.settingRow}>
                <span className={styles.settingLabel}>
                  <Eye size={16} aria-hidden="true" />
                  Chế độ bảo vệ mắt
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isEyeCare}
                  aria-label="Chế độ bảo vệ mắt"
                  onClick={() => onChangeColorTheme(isEyeCare ? "standard" : "eye-care")}
                  className={`${styles.switchBtn} ${isEyeCare ? styles.switchBtnActive : ""}`}
                >
                  <span className={styles.switchThumb} />
                </button>
              </div>

              <div className={styles.settingRow}>
                <span className={styles.settingLabel}>
                  <Moon size={16} aria-hidden="true" />
                  Chế độ tối (Ban đêm)
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={colorTheme === "dark"}
                  aria-label="Chế độ tối"
                  onClick={() => onChangeColorTheme(colorTheme === "dark" ? "standard" : "dark")}
                  className={`${styles.switchBtn} ${colorTheme === "dark" ? styles.switchBtnActive : ""}`}
                >
                  <span className={styles.switchThumb} />
                </button>
              </div>

              <div className={styles.settingRow}>
                <span className={styles.settingLabel}>Kích cỡ chữ</span>
                <div className={styles.sizePillsGroup} role="group" aria-label="Chọn kích cỡ chữ">
                  {READING_FONT_SCALE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onChangeFontScale(opt.value)}
                      aria-pressed={fontScale === opt.value}
                      aria-label={`Cỡ chữ ${opt.label}, ${opt.pixels}px`}
                      title={`${opt.label} (${opt.pixels}px)`}
                      className={`${styles.sizePillBtn} ${fontScale === opt.value ? styles.sizePillBtnActive : ""}`}
                    >
                      {opt.glyph}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.settingRow}>
                <span className={styles.settingLabel}>
                  {isFullscreen ? <CornersIn size={16} aria-hidden="true" /> : <CornersOut size={16} aria-hidden="true" />}
                  Toàn màn hình
                </span>
                <button type="button" onClick={onToggleFullscreen} className={styles.settingActionBtn}>
                  {isFullscreen ? "Thu gọn" : "Mở rộng"}
                </button>
              </div>

              <div className={styles.settingRow}>
                <span className={styles.settingLabel}>
                  <Monitor size={16} aria-hidden="true" />
                  Phòng thi máy
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    onSwitchToExamMode();
                  }}
                  className={styles.settingActionBtn}
                >
                  Thi thật
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

export interface PracticeToolsRailProps {
  activeTool: PracticeToolMode;
  onChangeTool: (tool: PracticeToolMode) => void;
  activeHighlightColor: ReadingAnnotationColor;
  onChangeHighlightColor: (color: ReadingAnnotationColor) => void;
  onOpenNotes: () => void;
  onOpenVocabLookup: () => void;
}

export function PracticeToolsRail({
  activeTool,
  onChangeTool,
  activeHighlightColor,
  onChangeHighlightColor,
  onOpenNotes,
  onOpenVocabLookup,
}: PracticeToolsRailProps) {
  return (
    <aside className={styles.toolsRail} aria-label="Công cụ làm bài">
      <span className={styles.toolsRailHeading}>Công cụ</span>

      <button
        type="button"
        onClick={() => onChangeTool("cursor")}
        aria-pressed={activeTool === "cursor"}
        className={`${styles.toolCardBtn} ${activeTool === "cursor" ? styles.toolCardBtnActive : ""}`}
        title="Con trỏ mặc định (Phím Esc)"
      >
        <Cursor size={18} weight="fill" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => onChangeTool(activeTool === "highlight" ? "cursor" : "highlight")}
        aria-pressed={activeTool === "highlight"}
        className={`${styles.toolCardBtn} ${activeTool === "highlight" ? styles.toolCardBtnActive : ""}`}
        title="Bôi đen đoạn văn để tô sáng nhanh (Phím H)"
      >
        <Highlighter size={18} weight="duotone" aria-hidden="true" />
        <span className={styles.toolCardLabel}>Highlight</span>
        <span className={styles.toolCardShortcut}>Phím (H)</span>
      </button>

      {activeTool === "highlight" ? (
        <div className={styles.highlightColorsPopover} role="group" aria-label="Màu tô sáng">
          {HIGHLIGHT_COLOR_CHOICES.map((item) => (
            <button
              key={item.color}
              type="button"
              onClick={() => onChangeHighlightColor(item.color)}
              aria-label={item.label}
              aria-pressed={activeHighlightColor === item.color}
              title={item.label}
              className={`${styles.highlightColorDot} ${activeHighlightColor === item.color ? styles.highlightColorDotActive : ""}`}
              style={{ backgroundColor: item.hex }}
            />
          ))}
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => {
          onChangeTool(activeTool === "note" ? "cursor" : "note");
          onOpenNotes();
        }}
        aria-pressed={activeTool === "note"}
        className={`${styles.toolCardBtn} ${activeTool === "note" ? styles.toolCardBtnActive : ""}`}
        title="Ghi chú bài làm (Phím N)"
      >
        <NotePencil size={18} weight="duotone" aria-hidden="true" />
        <span className={styles.toolCardLabel}>Notes</span>
        <span className={styles.toolCardShortcut}>Phím (N)</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onChangeTool(activeTool === "vocab" ? "cursor" : "vocab");
          onOpenVocabLookup();
        }}
        aria-pressed={activeTool === "vocab"}
        className={`${styles.toolCardBtn} ${activeTool === "vocab" ? styles.toolCardBtnActive : ""}`}
        title="Tra từ vựng nhanh (Phím T)"
      >
        <Translate size={18} weight="duotone" aria-hidden="true" />
        <span className={styles.toolCardLabel}>Tra từ vựng</span>
        <span className={styles.toolCardShortcut}>Phím (T)</span>
      </button>
    </aside>
  );
}

export interface PracticeBottomBarProps {
  sections: ReadingSection[];
  activeSectionKey: string;
  activeQuestionKey: string;
  answers: Record<string, ReadingAnswer>;
  flaggedKeys: Set<string>;
  onSelectSection: (section: ReadingSection) => void;
  onGoToQuestion: (section: ReadingSection, question: ReadingQuestion) => void;
  onPrevQuestion: () => void;
  onNextQuestion: () => void;
  canPrev: boolean;
  canNext: boolean;
  onToggleCurrentFlag: () => void;
  currentQuestionNumber: number | null;
  currentQuestionFlagged: boolean;
  onRequestSubmit: () => void;
  isSubmitting?: boolean;
}

export function PracticeBottomBar({
  sections,
  activeSectionKey,
  activeQuestionKey,
  answers,
  flaggedKeys,
  onSelectSection,
  onGoToQuestion,
  onPrevQuestion,
  onNextQuestion,
  canPrev,
  canNext,
  onToggleCurrentFlag,
  currentQuestionNumber,
  currentQuestionFlagged,
  onRequestSubmit,
  isSubmitting = false,
}: PracticeBottomBarProps) {
  return (
    <footer className={styles.bottomBar} role="navigation" aria-label="Điều hướng câu hỏi">
      <div className={styles.bottomLeft}>
        <button
          type="button"
          onClick={onToggleCurrentFlag}
          className={`${styles.reviewToggleBtn} ${currentQuestionFlagged ? styles.reviewToggleBtnActive : ""}`}
          aria-pressed={currentQuestionFlagged}
          title={currentQuestionNumber ? `Đánh dấu xem lại câu ${currentQuestionNumber}` : "Đánh dấu xem lại"}
        >
          <Flag size={14} weight={currentQuestionFlagged ? "fill" : "regular"} aria-hidden="true" />
          <span>
            {currentQuestionFlagged ? "Đã đánh dấu" : "Đánh dấu"}
            {flaggedKeys.size > 0 ? ` (${flaggedKeys.size})` : ""}
          </span>
        </button>
      </div>

      <div className={styles.bottomCenter}>
        {sections.map((section, idx) => {
          const sectionQuestions = section.questionGroups.flatMap((group) => group.questions);
          const isCurrentSection = section.key === activeSectionKey;
          return (
            <div
              key={section.key}
              className={`${styles.partPillGroup} ${isCurrentSection ? styles.partPillGroupActive : ""}`}
            >
              {sections.length > 1 ? (
                <button
                  type="button"
                  onClick={() => onSelectSection(section)}
                  className={styles.partPillLabel}
                  title={`Chuyển sang Part ${section.sectionNo ?? idx + 1}`}
                >
                  P{section.sectionNo ?? idx + 1}
                </button>
              ) : null}

              {sectionQuestions.map((question) => {
                const answered = isAnswered(answers[question.key]);
                const active = question.key === activeQuestionKey;
                const flagged = flaggedKeys.has(question.key);

                return (
                  <button
                    key={question.key}
                    type="button"
                    onClick={() => onGoToQuestion(section, question)}
                    className={`${styles.qPillBtn} ${answered ? styles.qPillBtnAnswered : ""} ${active ? styles.qPillBtnActive : ""}`}
                    aria-current={active ? "step" : undefined}
                    aria-label={`Câu ${question.number}, ${answered ? "đã làm" : "chưa làm"}${flagged ? ", đã đánh dấu" : ""}`}
                    title={`Câu ${question.number}${answered ? " (Đã làm)" : ""}${flagged ? " (Đánh dấu xem lại)" : ""}`}
                  >
                    <span>{question.number}</span>
                    {flagged ? <span className={styles.qPillFlagDot} aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
          );
        })}

        <div className={styles.navArrowGroup}>
          <button
            type="button"
            onClick={onPrevQuestion}
            disabled={!canPrev}
            className={styles.navCircleArrow}
            aria-label="Câu trước"
            title="Câu trước"
          >
            <CaretLeft size={15} weight="bold" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onNextQuestion}
            disabled={!canNext}
            className={styles.navCircleArrow}
            aria-label="Câu tiếp theo"
            title="Câu tiếp theo"
          >
            <CaretRight size={15} weight="bold" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className={styles.bottomRight}>
        <button
          type="button"
          onClick={onRequestSubmit}
          disabled={isSubmitting}
          className={styles.finishBtn}
        >
          {isSubmitting ? <CircleNotch size={16} className="animate-spin" aria-hidden="true" /> : <PaperPlaneTilt size={15} weight="fill" aria-hidden="true" />}
          <span>{isSubmitting ? "Đang nộp..." : "Hoàn thành"}</span>
        </button>
      </div>
    </footer>
  );
}

export interface VocabLookupModalProps {
  open: boolean;
  initialTerm: string;
  contextSentence: string;
  sourceLabel: string;
  onClose: () => void;
}

export function VocabLookupModal({
  open,
  initialTerm,
  contextSentence,
  sourceLabel,
  onClose,
}: VocabLookupModalProps) {
  const [query, setQuery] = useState(initialTerm);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SpeakingVocabLookupResponse | null>(null);
  const [error, setError] = useState("");
  const [savingCard, setSavingCard] = useState(false);
  const { saveVocabularyCard, vocabularySaveDialog } = useVocabularySave();
  const [savedMessage, setSavedMessage] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const lookupId = useRef(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [resolvedTerm, setResolvedTerm] = useState("");

  useEffect(() => {
    if (!open) return;
    setQuery(initialTerm);
    setSavedMessage("");
    setError("");
    if (initialTerm.trim()) {
      void runLookup(initialTerm.trim());
    } else {
      setResult(null);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open, initialTerm]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open][data-vocabulary-save]")) return;
      if (event.key === "Escape") closeRef.current();
      if (event.key !== "Tab") return;
      const controls = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),a[href]') ?? [])];
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { lookupId.current++; document.body.style.overflow = overflow; document.removeEventListener("keydown", onKeyDown); previous?.focus(); };
  }, [open]);

  async function runLookup(term: string) {
    const clean = term.trim().slice(0, 200);
    if (!clean) return;
    const id = ++lookupId.current;
    setLoading(true); setResult(null); setError(""); setSavedMessage("");
    try {
      const response = await lookupQuickDictionary(clean);
      if (id === lookupId.current) { setResult(response); setResolvedTerm(clean); }
    } catch (failure) {
      if (id === lookupId.current) setError(requestMessage(failure));
    } finally {
      if (id === lookupId.current) setLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!query.trim() || loading) return;
    await runLookup(query);
  }

  async function handleSaveFlashcard() {
    if (!result || savingCard) return;
    const term = resolvedTerm;
    if (!term) return;
    setSavingCard(true);
    setError("");
    try {
      const saved = await saveVocabularyCard({
        term,
        meaning: result.mainTranslation,
        partOfSpeech: result.partOfSpeech ?? null,
        exampleSentence: contextSentence || result.examples?.[0]?.english || null,
        sourceLabel,
      }, result.phonetic);
      if (!saved) return;
      setSavedMessage(`Đã lưu “${saved.term}” vào Sổ từ vựng.`);
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      setSavingCard(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className={styles.vocabBackdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {vocabularySaveDialog}
      <section ref={dialogRef} className={styles.vocabCard} role="dialog" aria-modal="true" aria-labelledby="vocab-lookup-title">
        <header className={styles.vocabHeader}>
          <div className={styles.vocabHeaderTitle} id="vocab-lookup-title">
            <Translate size={18} weight="bold" aria-hidden="true" />
            <span>Tra từ vựng nhanh</span>
          </div>
          <button type="button" onClick={onClose} className={styles.vocabCloseBtn} aria-label="Đóng cửa sổ tra từ">
            <X size={16} weight="bold" aria-hidden="true" />
          </button>
        </header>

        <div className={styles.vocabBody}>
          <form onSubmit={handleSubmit} className={styles.vocabSearchRow}>
            <input
              ref={inputRef}
              type="text"
              value={query}
              maxLength={200}
              onChange={(event) => { lookupId.current++; setLoading(false); setResult(null); setQuery(event.target.value); }}
              placeholder="Nhập từ hoặc cụm từ tiếng Anh..."
              className={styles.vocabSearchInput}
              aria-label="Từ cần tra"
            />
            <button type="submit" disabled={!query.trim() || loading} className={styles.vocabSearchBtn}>
              {loading ? <CircleNotch size={15} className="animate-spin" aria-hidden="true" /> : <Translate size={15} weight="bold" aria-hidden="true" />}
              <span>Tra từ</span>
            </button>
          </form>

          {!loading && !result && !error ? (
            <p className={styles.vocabStatusMsg}>
              Bôi đen một từ trong bài đọc/câu hỏi khi bật công cụ Tra từ vựng (phím T), hoặc nhập trực tiếp từ cần tra ở trên.
            </p>
          ) : null}

          {loading ? (
            <div className={styles.vocabResultBox}>
              <span className={styles.vocabStatusMsg} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <CircleNotch size={16} className="animate-spin" aria-hidden="true" />
                Đang tra cứu nghĩa và ngữ cảnh...
              </span>
            </div>
          ) : null}

          {error ? <div className={styles.vocabErrorMsg} role="alert">{error}</div> : null}

          {result && !loading ? (
            <div className={styles.vocabResultBox}>
              <div className={styles.vocabWordTop}>
                <div>
                  <div className={styles.vocabWordTerm}>{resolvedTerm}</div>
                  {result.phonetic || result.partOfSpeech ? (
                    <div className={styles.vocabWordMeta}>
                      {[result.phonetic, result.partOfSpeech].filter(Boolean).join(" · ")}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className={styles.vocabMeaning}>{result.mainTranslation}</div>

              {result.synonyms?.length ? (
                <div className={styles.vocabChips}>
                  {result.synonyms.slice(0, 5).map((syn, idx) => (
                    <span key={`${syn}-${idx}`} className={styles.vocabChip}>{syn}</span>
                  ))}
                </div>
              ) : null}

              {result.examples?.slice(0, 2).map((example, idx) => (
                <div key={idx} className={styles.vocabExample}>
                  <div>&ldquo;{example.english}&rdquo;</div>
                  {example.vietnamese ? <div className={styles.vocabExampleVi}>{example.vietnamese}</div> : null}
                </div>
              ))}

              <button
                type="button"
                onClick={() => void handleSaveFlashcard()}
                disabled={savingCard || Boolean(savedMessage)}
                className={styles.vocabSaveFlashcardBtn}
              >
                {savingCard ? (
                  <CircleNotch size={15} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Check size={15} weight="bold" aria-hidden="true" />
                )}
                <span>{savedMessage || "Lưu vào Sổ từ vựng"}</span>
              </button>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

export interface PracticeExitConfirmModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirmExit: () => void;
  continuousTimer?: boolean;
}

export function PracticeExitConfirmModal({ open, onCancel, onConfirmExit, continuousTimer = false }: PracticeExitConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open][data-vocabulary-save]")) return;
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className={styles.modalBackdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section className={styles.modalCard} role="dialog" aria-modal="true" aria-labelledby="exit-practice-title">
        <h2 id="exit-practice-title" className={styles.modalTitle}>Thoát khỏi bài làm?</h2>
        <p className={styles.modalBody}>
          {continuousTimer
            ? "Đáp án được tự động lưu. Đồng hồ thi vẫn tiếp tục chạy khi bạn thoát; hãy quay lại trước hạn nộp."
            : "Đáp án đã làm của bạn đã được lưu tự động. Bạn có thể quay lại làm tiếp bất cứ lúc nào từ danh sách luyện tập."}
        </p>
        <div className={styles.modalActions}>
          <button type="button" onClick={onCancel} className={styles.modalSecondaryBtn}>
            Quay lại làm bài
          </button>
          <button type="button" onClick={onConfirmExit} className={styles.modalPrimaryBtn}>
            Thoát
          </button>
        </div>
      </section>
    </div>
  );
}
