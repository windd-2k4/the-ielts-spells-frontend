"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowsClockwise,
  BookOpen,
  Check,
  CheckCircle,
  Info,
  Lightning,
  NotePencil,
  Sparkle,
  SpeakerHigh,
  SpinnerGap,
  Target,
  Warning,
  WarningCircle,
} from "@phosphor-icons/react";
import type {
  ReviewVocabularyCardInput,
  VocabularyMemoryState,
  VocabularyReviewRating,
  VocabularyStudyResponse,
} from "@ielts/contracts";
import { getVocabularyStudy, reviewVocabularyCard } from "./flashcardApi";
import { requestMessage } from "@/features/reading/readingFormat";
import styles from "./FlashcardStudy.module.css";

const RATINGS: Array<{
  rating: VocabularyReviewRating;
  label: string;
  hint: string;
  toneClass: string;
}> = [
  { rating: "AGAIN", label: "Quên", hint: "Không nhớ được", toneClass: styles.rateAgain },
  { rating: "HARD", label: "Khó", hint: "Nhớ nhưng khó khăn", toneClass: styles.rateHard },
  { rating: "GOOD", label: "Nhớ", hint: "Nhớ đúng", toneClass: styles.rateGood },
  { rating: "EASY", label: "Dễ", hint: "Nhớ ngay, dễ dàng", toneClass: styles.rateEasy },
];

function ratingIcon(rating: VocabularyReviewRating) {
  if (rating === "AGAIN") return <ArrowCounterClockwise size={15} weight="bold" />;
  if (rating === "HARD") return <Warning size={15} weight="bold" />;
  if (rating === "GOOD") return <Check size={15} weight="bold" />;
  return <Lightning size={15} weight="duotone" />;
}

function nextReviewLabel(dueAt: string, serverNow: string) {
  const minutes = Math.max(1, Math.round((Date.parse(dueAt) - Date.parse(serverNow)) / 60_000));
  if (minutes < 60) return `${minutes} phút`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} giờ`;
  return `${Math.round(minutes / 1440)} ngày`;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlightedExample(sentence: string, term: string) {
  const cleanTerm = term.trim();
  if (!cleanTerm) return sentence;
  const matcher = new RegExp(`(${escapeRegExp(cleanTerm)}[a-zA-Z]*)`, "gi");
  const parts = sentence.split(matcher);
  if (parts.length <= 1) return sentence;
  const normalized = cleanTerm.toLowerCase();
  return parts.map((part, index) => (
    part.toLowerCase().startsWith(normalized)
      ? <mark key={`${index}-${part}`} className={styles.termMark}>{part}</mark>
      : <span key={`${index}-${part}`}>{part}</span>
  ));
}

function cardStateMeta(state: VocabularyMemoryState) {
  if (state === "NEW") return { label: "Từ mới", className: styles.badgeNew };
  if (state === "REVIEW") return { label: "Ôn tập", className: styles.badgeReview };
  if (state === "LEARNING") return { label: "Đang học", className: styles.badgeRelearning };
  return { label: "Đang học lại", className: styles.badgeRelearning };
}

export function FlashcardStudy({ topicId, topicName, onBack }: { topicId: string; topicName: string; onBack: () => void }) {
  const [session, setSession] = useState<VocabularyStudyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flipped, setFlipped] = useState(false);
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(0);
  const [message, setMessage] = useState("");
  const savingRef = useRef(false);
  const loadIdRef = useRef(0);
  const pendingRef = useRef<(ReviewVocabularyCardInput & { cardId: string }) | null>(null);
  const entry = session?.cards[0];

  const totalInQueue = session ? completed + session.cards.length : 0;
  const progressPercent = totalInQueue > 0 ? Math.min(100, Math.round((completed / totalInQueue) * 100)) : 0;

  async function load() {
    const id = ++loadIdRef.current;
    setLoading(true);
    setSession(null);
    setError("");
    setFlipped(false);
    try {
      const value = await getVocabularyStudy(topicId);
      if (id === loadIdRef.current) setSession(value);
    } catch (failure) {
      if (id === loadIdRef.current) setError(requestMessage(failure));
    } finally {
      if (id === loadIdRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    return () => { loadIdRef.current++; };
  }, [topicId]);

  async function rate(rating: VocabularyReviewRating) {
    if (!entry || !flipped || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    const previous = pendingRef.current;
    const input = previous?.cardId === entry.card.id && previous.rating === rating && previous.expectedReviewCount === entry.reviewCount
      ? previous
      : { cardId: entry.card.id, reviewId: crypto.randomUUID(), rating, expectedReviewCount: entry.reviewCount };
    pendingRef.current = input;
    try {
      const updated = await reviewVocabularyCard(entry.card.id, {
        reviewId: input.reviewId,
        rating: input.rating,
        expectedReviewCount: input.expectedReviewCount,
      });
      pendingRef.current = null;
      setCompleted((value) => value + 1);
      setFlipped(false);
      setMessage(`Đã lưu lượt ôn “${entry.card.term}”.`);
      setSession((value) => value ? {
        ...value,
        cards: value.cards.filter((item) => item.card.id !== entry.card.id),
        newRemainingToday: Math.max(0, value.newRemainingToday - (entry.state === "NEW" ? 1 : 0)),
        newCount: Math.max(0, value.newCount - (entry.state === "NEW" ? 1 : 0)),
        dueCount: Math.max(0, value.dueCount - (entry.state === "NEW" ? 0 : 1)),
        nextDueAt: updated.dueAt && (!value.nextDueAt || updated.dueAt < value.nextDueAt) ? updated.dueAt : value.nextDueAt,
      } : value);
    } catch (failure) {
      setError(requestMessage(failure));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function speak() {
    if (!entry || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(entry.card.term);
    utterance.lang = "en-US";
    utterance.rate = 0.88;
    window.speechSynthesis.speak(utterance);
  }

  function toggleFlip() {
    if (saving || !entry) return;
    setFlipped((value) => !value);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.repeat || target.closest("input, textarea, select, [contenteditable=true]")) return;
      if (event.code === "Space" && !target.closest("button, a") && !savingRef.current && entry) {
        event.preventDefault();
        setFlipped((value) => !value);
        return;
      }
      if (event.key.toLowerCase() === "a" && !event.ctrlKey && !event.metaKey && !event.altKey && entry) {
        event.preventDefault();
        speak();
        return;
      }
      const item = RATINGS[Number(event.key) - 1];
      if (item) void rate(item.rating);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [entry, flipped]);

  const stateMeta = entry ? cardStateMeta(entry.state) : null;

  return (
    <section className={styles.page} aria-label="Ôn tập flashcard">
      <header className={styles.studioHud}>
        <div className={styles.hudTop}>
          <button type="button" className={styles.backBtn} onClick={onBack} disabled={saving}>
            <ArrowLeft size={16} weight="bold" />
            <span>{topicName}</span>
          </button>

          <div className={styles.hudMeta}>
            {session ? (
              <p className={styles.summary}>
                <span>{session.dueCount} đến hạn</span>
                <span aria-hidden="true">·</span>
                <span>{session.newCount} từ mới</span>
                <span aria-hidden="true">·</span>
                <span>Còn {session.newRemainingToday}/{session.dailyNewLimit} lượt mới</span>
              </p>
            ) : null}
            <span className={styles.retentionBadge}>
              <Target size={14} weight="duotone" />
              <span>Mục tiêu ghi nhớ {Math.round((session?.desiredRetention ?? 0.9) * 100)}%</span>
            </span>
          </div>
        </div>

        <div className={styles.progressWrap}>
          <div className={styles.progressTrack} aria-hidden="true">
            <div className={styles.progressFill} style={{ width: `${progressPercent}%` }} />
          </div>
          <div className={styles.progressMeta}>
            <p className={styles.progress} aria-live="polite">
              Đã ôn {completed} thẻ{session ? ` · Còn ${session.cards.length} thẻ trong lượt này` : ""}
            </p>
            {session && totalInQueue > 0 ? (
              <span className={styles.progressPct}>{completed}/{totalInQueue} · {progressPercent}%</span>
            ) : null}
          </div>
        </div>
      </header>

      {loading ? (
        <div className={styles.loadingCard} role="status">
          <SpinnerGap size={24} className={styles.spin} />
          <span>Đang lấy thẻ đến hạn…</span>
        </div>
      ) : !session ? (
        <div className={styles.emptyCard}>
          <div className={styles.emptyIconDanger}>
            <WarningCircle size={28} weight="duotone" />
          </div>
          <h1>Chưa tải được phiên học</h1>
          <p role="alert">{error}</p>
          <button type="button" className={styles.primaryAction} onClick={() => void load()}>
            <ArrowsClockwise size={16} weight="bold" />
            <span>Thử lại</span>
          </button>
        </div>
      ) : (
        <>
          {entry && stateMeta ? (
            <>
              <div className={`${styles.deckStage} ${session.cards.length > 1 ? styles.deckHasStack : ""}`}>
                <div className={styles.flipScene}>
                  <div className={`${styles.flipCard} ${flipped ? styles.flipCardFlipped : ""}`}>
                    {/* FRONT FACE (RECALL) */}
                    <div
                      className={`${styles.cardFace} ${styles.faceFront}`}
                      aria-hidden={flipped}
                      style={{ pointerEvents: flipped ? "none" : "auto" }}
                    >
                      <div className={styles.faceToolbar}>
                        <div className={styles.toolbarLeft}>
                          <span className={`${styles.stateBadge} ${stateMeta.className}`}>
                            <span className={styles.stateDot} aria-hidden="true" />
                            {stateMeta.label}
                          </span>
                          <span className={styles.sideTag}>Mặt trước · Nhớ nghĩa</span>
                        </div>
                        <button
                          type="button"
                          className={styles.audioBtn}
                          aria-label={`Nghe phát âm ${entry.card.term}`}
                          onClick={speak}
                          tabIndex={flipped ? -1 : 0}
                          title="Nghe phát âm (Phím A)"
                        >
                          <SpeakerHigh size={17} weight="duotone" />
                          <span>Nghe phát âm</span>
                          <kbd>A</kbd>
                        </button>
                      </div>

                      <button
                        type="button"
                        className={styles.faceTrigger}
                        onClick={toggleFlip}
                        disabled={saving}
                        tabIndex={flipped ? -1 : 0}
                        aria-label="Xem nghĩa của từ"
                      >
                        <div className={styles.frontCenter}>
                          <h1>{entry.card.term}</h1>
                          {entry.card.partOfSpeech ? (
                            <span className={styles.posChip}>{entry.card.partOfSpeech}</span>
                          ) : null}
                        </div>

                        <div className={styles.flipCtaBar}>
                          <ArrowsClockwise size={16} weight="bold" />
                          <span>Chạm thẻ hoặc nhấn</span>
                          <kbd>Space</kbd>
                          <span>để lật xem đáp án</span>
                        </div>
                      </button>
                    </div>

                    {/* BACK FACE (ANSWER & CONTEXT) */}
                    <div
                      className={`${styles.cardFace} ${styles.faceBack}`}
                      aria-hidden={!flipped}
                      style={{ pointerEvents: !flipped ? "none" : "auto" }}
                    >
                      <div className={`${styles.faceToolbar} ${styles.backToolbar}`}>
                        <div className={styles.toolbarLeft}>
                          <span className={`${styles.stateBadge} ${stateMeta.className}`}>
                            <span className={styles.stateDot} aria-hidden="true" />
                            {stateMeta.label}
                          </span>
                          <span className={styles.backTermInline}>{entry.card.term}</span>
                          {entry.card.partOfSpeech ? (
                            <span className={styles.posChip}>{entry.card.partOfSpeech}</span>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          className={styles.audioBtn}
                          aria-label={`Nghe phát âm ${entry.card.term}`}
                          onClick={speak}
                          tabIndex={!flipped ? -1 : 0}
                          title="Nghe phát âm (Phím A)"
                        >
                          <SpeakerHigh size={17} weight="duotone" />
                          <span>Nghe phát âm</span>
                          <kbd>A</kbd>
                        </button>
                      </div>

                      <button
                        type="button"
                        className={styles.faceTrigger}
                        onClick={toggleFlip}
                        disabled={saving}
                        tabIndex={!flipped ? -1 : 0}
                        aria-label="Ẩn nghĩa của từ"
                      >
                        <div className={styles.backCenter}>
                          <span className={styles.answerCaption}>Nghĩa của từ</span>
                          <div className={styles.meaningHero}>
                            <strong>{entry.card.meaning}</strong>
                          </div>

                          {entry.card.exampleSentence ? (
                            <blockquote className={styles.exampleBox}>
                              {renderHighlightedExample(entry.card.exampleSentence, entry.card.term)}
                            </blockquote>
                          ) : (
                            <p className={styles.contextHint}>
                              Gợi ý: Tự đặt nhanh một câu với “{entry.card.term}” trước khi chọn mức độ nhớ.
                            </p>
                          )}

                          {entry.card.note || entry.card.sourceLabel ? (
                            <div className={styles.metaFooter}>
                              {entry.card.note ? (
                                <p className={styles.noteLine}>
                                  <NotePencil size={15} weight="duotone" />
                                  <span>{entry.card.note}</span>
                                </p>
                              ) : null}
                              {entry.card.sourceLabel ? (
                                <small className={styles.sourceTag}>
                                  <BookOpen size={14} weight="duotone" />
                                  <span>{entry.card.sourceLabel}</span>
                                </small>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        <div className={styles.flipBackBar}>
                          <ArrowsClockwise size={14} weight="bold" />
                          <span>Chạm hoặc nhấn Space để xem lại mặt trước</span>
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className={styles.dockHeader}>
                <p className={styles.hint}>
                  {saving
                    ? "Đang lưu lượt ôn…"
                    : flipped
                      ? "Đánh giá mức độ ghi nhớ của bạn (hoặc bấm phím 1–4):"
                      : "Lật thẻ xong, chọn 1 trong 4 mức dưới đây để hệ thống FSRS lên lịch ôn lại."}
                </p>
              </div>

              <div className={`${styles.ratings} ${flipped ? styles.ratingsReady : ""}`} aria-label="Đánh giá khả năng nhớ">
                {RATINGS.map((item, index) => {
                  const option = entry.options.find((value) => value.rating === item.rating);
                  return (
                    <button
                      key={item.rating}
                      type="button"
                      className={`${styles.rateBtn} ${item.toneClass}`}
                      onClick={() => void rate(item.rating)}
                      disabled={!flipped || saving}
                      title={item.hint}
                    >
                      <kbd className={styles.rateKey}>{index + 1}</kbd>
                      <span className={styles.rateIcon} aria-hidden="true">
                        {ratingIcon(item.rating)}
                      </span>
                      <span className={styles.rateName}>{item.label}</span>
                      <small className={styles.rateInterval}>
                        {option ? nextReviewLabel(option.dueAt, session.serverNow) : "-"}
                      </small>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className={styles.emptyCard}>
              <div className={completed > 0 ? styles.emptyIconSuccess : styles.emptyIconNeutral}>
                {completed > 0 ? <CheckCircle size={32} weight="duotone" /> : <Sparkle size={30} weight="duotone" />}
              </div>
              <h1>{completed ? "Đã hoàn thành lượt ôn" : "Hiện chưa có thẻ cần ôn"}</h1>
              <p>
                {session.nextDueAt
                  ? `Thẻ tiếp theo đến hạn lúc ${new Date(session.nextDueAt).toLocaleString("vi-VN")}.`
                  : "Thêm từ có nghĩa vào sổ để bắt đầu học."}
              </p>
              {session.newCount > 0 && session.newRemainingToday === 0 ? (
                <p className={styles.limitNote}>
                  Đã đạt giới hạn từ mới hôm nay. Ngày mai bạn có thể học tiếp; thẻ đến hạn vẫn được ôn.
                </p>
              ) : null}
              <div className={styles.emptyActions}>
                <button type="button" className={styles.primaryAction} onClick={() => void load()}>
                  <ArrowsClockwise size={16} weight="bold" />
                  <span>Tải lượt đến hạn</span>
                </button>
              </div>
            </div>
          )}

          {session.missingMeaningCount > 0 ? (
            <div className={styles.missingNotice}>
              <Info size={16} weight="duotone" />
              <span>
                {session.missingMeaningCount} từ chưa có nghĩa, chưa đưa vào phiên học.{" "}
                <Link href="/student/flashcards">Bổ sung trong sổ từ</Link>
              </span>
            </div>
          ) : null}

          {error ? (
            <div className={styles.error} role="alert">
              <div className={styles.errorText}>
                <WarningCircle size={18} weight="duotone" />
                <p>{error}</p>
              </div>
              <button type="button" onClick={() => void load()}>Tải lại phiên học</button>
            </div>
          ) : null}

          {message ? (
            <p className={styles.status} role="status">
              <CheckCircle size={15} weight="duotone" />
              <span>{message}</span>
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
