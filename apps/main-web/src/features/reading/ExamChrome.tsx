"use client";

import type { MouseEvent as ReactMouseEvent } from "react";
import type { ReadingAnswer, ReadingQuestion, ReadingSection } from "@ielts/contracts";
import {
  ArrowLeft,
  BookmarkSimple,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  CircleNotch,
  Clock,
  CornersIn,
  CornersOut,
  Eye,
  EyeSlash,
  FloppyDisk,
  List,
  NotePencil,
  PaperPlaneTilt,
  SpeakerHigh,
  SpeakerSlash,
  WarningCircle,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import type { PracticeColorTheme, PracticeSaveState } from "./PracticeChrome";
import { READING_FONT_SCALE_OPTIONS, type ReadingFontScale } from "./readingFontScale";
import { formatDuration, isAnswered } from "./readingFormat";
import styles from "./ExamChrome.module.css";

export interface ExamTopBarProps {
  title: string;
  skill: "READING" | "LISTENING";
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
  allowPracticeMode?: boolean;
  onSwitchToPracticeMode: () => void;
  onRequestExit: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  onRequestSubmit: () => void;
  isSubmitting?: boolean;
  /* Listening-only audio status + topbar volume */
  audioPlaying?: boolean;
  audioMuted?: boolean;
  audioVolume?: number;
  onToggleAudioMute?: () => void;
  onChangeAudioVolume?: (volume: number) => void;
}

export function ExamTopBar({
  title,
  skill,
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
  allowPracticeMode = true,
  onSwitchToPracticeMode,
  onRequestExit,
  onRequestSubmit,
  isSubmitting = false,
  audioPlaying = false,
  audioMuted = false,
  audioVolume = 0.8,
  onToggleAudioMute,
  onChangeAudioVolume,
}: ExamTopBarProps) {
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

  return (
    <header className={styles.examTopBar}>
      <div className={styles.topLeft}>
        <button
          type="button"
          className={styles.exitBtn}
          onClick={onRequestExit}
          title="Thoát phòng thi"
          aria-label="Thoát khỏi bài làm"
        >
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
        </button>

        <span className={styles.ieltsMark} aria-label="IELTS Computer-Delivered">
          IELTS
        </span>

        <span className={styles.dividerPipe} aria-hidden="true" />

        <div className={styles.titleWrap}>
          <h1 className={styles.testTitle} title={title}>{title}</h1>
          <span className={styles.modeTag}>Thi thật</span>
        </div>
      </div>

      <div className={styles.topCenter}>
        {skill === "LISTENING" ? (
          <div className={styles.audioControlPill} aria-label="Âm thanh bài nghe">
            {audioPlaying ? <span className={styles.audioPlayingDot} aria-hidden="true" /> : null}
            <span>{audioPlaying ? "Audio đang phát" : "Audio phòng thi"}</span>
            {onToggleAudioMute ? (
              <button
                type="button"
                className={styles.audioMuteBtn}
                onClick={onToggleAudioMute}
                aria-label={audioMuted || audioVolume === 0 ? "Bật âm thanh" : "Tắt âm thanh"}
                title={audioMuted || audioVolume === 0 ? "Bật âm thanh" : "Tắt âm thanh"}
              >
                {audioMuted || audioVolume === 0 ? (
                  <SpeakerSlash size={15} weight="bold" />
                ) : (
                  <SpeakerHigh size={15} weight="bold" />
                )}
              </button>
            ) : null}
            {onChangeAudioVolume ? (
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audioMuted ? 0 : audioVolume}
                onChange={(e) => onChangeAudioVolume(Number(e.target.value))}
                className={styles.audioVolumeRange}
                aria-label="Chỉnh âm lượng"
                title={`Âm lượng: ${Math.round((audioMuted ? 0 : audioVolume) * 100)}%`}
              />
            ) : null}
          </div>
        ) : (
          <div
            className={`${styles.saveStatusPill} ${
              !isOnline || saveState === "failed"
                ? styles.saveStatusFailed
                : saveState === "saved"
                ? styles.saveStatusSaved
                : ""
            }`}
          >
            {!isOnline ? (
              <>
                <WarningCircle size={13} weight="fill" aria-hidden="true" />
                <span>Ngoại tuyến</span>
              </>
            ) : saveState === "saving" ? (
              <>
                <CircleNotch size={13} className={styles.spin} aria-hidden="true" />
                <span>Đang lưu...</span>
              </>
            ) : saveState === "failed" ? (
              <button
                type="button"
                onClick={onRetrySave}
                style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700 }}
              >
                <WarningCircle size={13} weight="fill" aria-hidden="true" />
                <span>Lỗi lưu · Thử lại</span>
              </button>
            ) : saveState === "saved" ? (
              <>
                <CheckCircle size={13} weight="fill" aria-hidden="true" />
                <span>Đã lưu</span>
              </>
            ) : (
              <span>Tự động lưu</span>
            )}
          </div>
        )}
      </div>

      <div className={styles.topRight}>
        {remainingSeconds !== null ? (
          <button
            type="button"
            className={`${styles.timerBtn} ${isWarning ? styles.timerBtnWarning : ""}`}
            onClick={onToggleHideTimer}
            title={hideTimer ? "Nhấn để hiện đồng hồ" : "Nhấn để ẩn đồng hồ"}
            aria-label={hideTimer ? "Đồng hồ đang ẩn. Nhấn để hiện" : `Thời gian còn lại ${formatDuration(remainingSeconds)}. Nhấn để ẩn`}
          >
            <Clock size={15} weight="bold" aria-hidden="true" />
            <span>{hideTimer ? "--:--" : formatDuration(remainingSeconds)}</span>
            {hideTimer ? <EyeSlash size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
          </button>
        ) : null}

        <button
          type="button"
          className={styles.iconBtn}
          onClick={onToggleNotes}
          aria-expanded={notesOpen}
          aria-label={`Xem ghi chú, ${annotationsCount} mục`}
          title="Xem danh sách ghi chú & tô sáng"
        >
          <NotePencil size={15} weight="bold" aria-hidden="true" />
          <span className={styles.notesLabel}>Notes</span>
          {annotationsCount > 0 ? <span className={styles.notesBadge}>{annotationsCount}</span> : null}
        </button>

        <button
          type="button"
          className={`${styles.iconBtn} ${styles.fullscreenBtn}`}
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
          title={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
        >
          {isFullscreen ? <CornersIn size={16} aria-hidden="true" /> : <CornersOut size={16} aria-hidden="true" />}
        </button>

        <div className={styles.settingsAnchor} ref={settingsRef}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-expanded={settingsOpen}
            aria-label="Mở cài đặt phòng thi"
            title="Cài đặt hiển thị & phòng thi"
          >
            <List size={17} weight="bold" aria-hidden="true" />
          </button>

          {settingsOpen ? (
            <div className={styles.settingsPopover} role="dialog" aria-label="Cài đặt phòng thi">
              <p className={styles.settingsTitle}>Cài đặt phòng thi CBT</p>

              <div className={styles.settingsGroup}>
                <span className={styles.settingsLabel}>Độ tương phản</span>
                <div className={styles.segmentedRow}>
                  <button
                    type="button"
                    className={`${styles.segBtn} ${colorTheme === "standard" ? styles.segBtnActive : ""}`}
                    onClick={() => onChangeColorTheme("standard")}
                  >
                    Chuẩn
                  </button>
                  <button
                    type="button"
                    className={`${styles.segBtn} ${colorTheme === "eye-care" ? styles.segBtnActive : ""}`}
                    onClick={() => onChangeColorTheme("eye-care")}
                  >
                    Bảo vệ mắt
                  </button>
                  <button
                    type="button"
                    className={`${styles.segBtn} ${colorTheme === "dark" ? styles.segBtnActive : ""}`}
                    onClick={() => onChangeColorTheme("dark")}
                  >
                    Nền đen
                  </button>
                </div>
              </div>

              <div className={styles.settingsGroup}>
                <span className={styles.settingsLabel}>Cỡ chữ hiển thị</span>
                <div className={styles.segmentedRow}>
                  {READING_FONT_SCALE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`${styles.segBtn} ${fontScale === option.value ? styles.segBtnActive : ""}`}
                      onClick={() => onChangeFontScale(option.value)}
                    >
                      {option.glyph} ({option.label})
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.popoverActionRow}>
                {onRetrySave ? (
                  <button
                    type="button"
                    className={styles.popoverActionBtn}
                    onClick={() => {
                      onRetrySave();
                      setSettingsOpen(false);
                    }}
                  >
                    <span>Lưu bài ngay</span>
                    <FloppyDisk size={15} />
                  </button>
                ) : null}
                {allowPracticeMode ? (
                  <button
                    type="button"
                    className={styles.popoverActionBtn}
                    onClick={() => {
                      setSettingsOpen(false);
                      onSwitchToPracticeMode();
                    }}
                  >
                    <span>Chuyển sang Luyện tập</span>
                    <ArrowLeft size={14} />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          className={styles.submitBtn}
          onClick={onRequestSubmit}
          disabled={isSubmitting}
        >
          {isSubmitting ? <CircleNotch size={15} className={styles.spin} /> : <PaperPlaneTilt size={15} weight="bold" />}
          <span>Nộp bài</span>
        </button>
      </div>
    </header>
  );
}

export function ExamPartBanner({
  partNumber,
  skill,
  questionRangeText,
}: {
  partNumber: number;
  skill: "READING" | "LISTENING";
  questionRangeText: string;
}) {
  return (
    <section className={styles.partBanner} aria-label={`Part ${partNumber}`}>
      <h2 className={styles.partBannerHeading}>Part {partNumber}</h2>
      <p className={styles.partBannerSub}>
        {skill === "READING"
          ? `Read the text and answer questions ${questionRangeText}.`
          : `Listen and answer questions ${questionRangeText}.`}
      </p>
    </section>
  );
}

export interface ExamNavItem {
  key: string;
  label: string;
  firstQuestion: ReadingQuestion;
  isActive: boolean;
  isAnswered: boolean;
  isFlagged: boolean;
}

export interface ExamBottomBarProps {
  sections: ReadingSection[];
  activeSectionKey: string;
  answers: Record<string, ReadingAnswer>;
  navItems: ExamNavItem[];
  onSelectSection: (section: ReadingSection) => void;
  onGoToQuestion: (section: ReadingSection, question: ReadingQuestion) => void;
  onPrev: () => void;
  onNext: () => void;
  canPrev: boolean;
  canNext: boolean;
  currentQuestionNumber: number | null;
  currentQuestionFlagged: boolean;
  onToggleCurrentFlag: () => void;
  onRequestSubmit: () => void;
  isSubmitting?: boolean;
}

export function ExamBottomBar({
  sections,
  activeSectionKey,
  answers,
  navItems,
  onSelectSection,
  onGoToQuestion,
  onPrev,
  onNext,
  canPrev,
  canNext,
  currentQuestionNumber,
  currentQuestionFlagged,
  onToggleCurrentFlag,
  onRequestSubmit,
  isSubmitting = false,
}: ExamBottomBarProps) {
  const activeSection = sections.find((s) => s.key === activeSectionKey) ?? sections[0];

  return (
    <footer className={styles.examBottomBar} role="navigation" aria-label="Điều hướng câu hỏi phòng thi">
      <div className={styles.bottomLeft}>
        <button
          type="button"
          className={`${styles.reviewToggleBtn} ${currentQuestionFlagged ? styles.reviewToggleBtnActive : ""}`}
          onClick={onToggleCurrentFlag}
          disabled={currentQuestionNumber === null}
          aria-pressed={currentQuestionFlagged}
          title="Đánh dấu xem lại câu hiện tại (Review)"
        >
          <BookmarkSimple size={14} weight={currentQuestionFlagged ? "fill" : "regular"} aria-hidden="true" />
          <span>Review</span>
        </button>

        {sections.length > 0 ? (
          <div className={styles.partTabsGroup}>
            {sections.map((sec) => {
              const secQuestions = sec.questionGroups.flatMap((g) => g.questions);
              const answeredSec = secQuestions.filter((q) => isAnswered(answers[q.key])).length;
              const isActive = sec.key === activeSectionKey;
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => onSelectSection(sec)}
                  className={`${styles.partTabBtn} ${isActive ? styles.partTabBtnActive : ""}`}
                >
                  <span>Part {sec.sectionNo}</span>
                  <span className={styles.partTabCount}>
                    {answeredSec}/{secQuestions.length}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className={styles.questionsTrack}>
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              if (activeSection) onGoToQuestion(activeSection, item.firstQuestion);
            }}
            className={`${styles.qSquareBtn} ${item.isAnswered ? styles.qSquareAnswered : ""} ${
              item.isFlagged ? styles.qSquareFlagged : ""
            } ${item.isActive ? styles.qSquareActive : ""}`}
            aria-label={`Câu ${item.label}${item.isAnswered ? ", đã trả lời" : ", chưa trả lời"}${
              item.isFlagged ? ", đang đánh dấu xem lại" : ""
            }`}
            title={`Câu ${item.label}${item.isAnswered ? " (Đã làm)" : ""}${item.isFlagged ? " (Review)" : ""}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className={styles.bottomRight}>
        <button
          type="button"
          onClick={onPrev}
          disabled={!canPrev}
          className={styles.navArrowBtn}
          aria-label="Câu trước"
          title="Câu trước"
        >
          <CaretLeft size={18} weight="bold" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={!canNext}
          className={styles.navArrowBtn}
          aria-label="Câu tiếp theo"
          title="Câu tiếp theo"
        >
          <CaretRight size={18} weight="bold" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onRequestSubmit}
          disabled={isSubmitting}
          className={styles.bottomSubmitBtn}
          aria-label="Nộp bài thi"
          title="Nộp bài thi"
        >
          <Check size={18} weight="bold" aria-hidden="true" />
        </button>
      </div>
    </footer>
  );
}
