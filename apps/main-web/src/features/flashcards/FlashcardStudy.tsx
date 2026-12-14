"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, SpeakerHigh, SpinnerGap } from "@phosphor-icons/react";
import type { ReviewVocabularyCardInput, VocabularyReviewRating, VocabularyStudyResponse } from "@ielts/contracts";
import { getVocabularyStudy, reviewVocabularyCard } from "./flashcardApi";
import { requestMessage } from "@/features/reading/readingFormat";
import styles from "./FlashcardStudy.module.css";

const RATINGS: Array<{ rating: VocabularyReviewRating; label: string; hint: string }> = [
  { rating: "AGAIN", label: "Quên", hint: "Không nhớ được" },
  { rating: "HARD", label: "Khó", hint: "Nhớ nhưng khó khăn" },
  { rating: "GOOD", label: "Nhớ", hint: "Nhớ đúng" },
  { rating: "EASY", label: "Dễ", hint: "Nhớ ngay, dễ dàng" },
];

function nextReviewLabel(dueAt: string, serverNow: string) {
  const minutes = Math.max(1, Math.round((Date.parse(dueAt) - Date.parse(serverNow)) / 60_000));
  if (minutes < 60) return `${minutes} phút`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} giờ`;
  return `${Math.round(minutes / 1440)} ngày`;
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
      ? previous : { cardId: entry.card.id, reviewId: crypto.randomUUID(), rating, expectedReviewCount: entry.reviewCount };
    pendingRef.current = input;
    try {
      const updated = await reviewVocabularyCard(entry.card.id, {
        reviewId: input.reviewId, rating: input.rating, expectedReviewCount: input.expectedReviewCount,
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
    } catch (failure) { setError(requestMessage(failure)); }
    finally { savingRef.current = false; setSaving(false); }
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.repeat || target.closest("input, textarea, select, [contenteditable=true]")) return;
      if (event.code === "Space" && !target.closest("button, a") && !savingRef.current && entry) {
        event.preventDefault(); setFlipped((value) => !value);
      }
      const item = RATINGS[Number(event.key) - 1];
      if (item) void rate(item.rating);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [entry, flipped]);

  function speak() {
    if (!entry || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(entry.card.term);
    utterance.lang = "en-US"; utterance.rate = 0.88;
    window.speechSynthesis.speak(utterance);
  }

  return <section className={styles.page} aria-label="Ôn tập flashcard">
    <header className={styles.header}>
      <button type="button" onClick={onBack} disabled={saving}><ArrowLeft size={18} />{topicName}</button>
      <span>Mục tiêu ghi nhớ {Math.round((session?.desiredRetention ?? .9) * 100)}%</span>
    </header>
    <p className={styles.progress} aria-live="polite">Đã ôn {completed} thẻ{session ? ` · Còn ${session.cards.length} thẻ trong lượt này` : ""}</p>
    {loading ? <p role="status"><SpinnerGap size={20} /> Đang lấy thẻ đến hạn…</p> : !session ? <div className={styles.empty}>
      <h1>Chưa tải được phiên học</h1>
      <p role="alert">{error}</p><button type="button" onClick={() => void load()}>Thử lại</button>
    </div> : <>
      <p className={styles.summary}>{session.dueCount} thẻ đến hạn · {session.newCount} từ mới · Còn {session.newRemainingToday}/{session.dailyNewLimit} lượt từ mới hôm nay</p>
      {entry ? <>
        <div className={styles.cardHead}>
          <span>{entry.state === "NEW" ? "Từ mới" : entry.state === "REVIEW" ? "Ôn tập" : "Đang học lại"}</span>
          <button type="button" aria-label={`Nghe phát âm ${entry.card.term}`} onClick={speak}><SpeakerHigh size={20} />Nghe phát âm</button>
        </div>
        <button type="button" className={styles.card} onClick={() => !saving && setFlipped((value) => !value)} disabled={saving} aria-label={flipped ? "Ẩn nghĩa của từ" : "Xem nghĩa của từ"}>
          <h1>{entry.card.term}</h1>
          {entry.card.partOfSpeech ? <p className={styles.muted}>{entry.card.partOfSpeech}</p> : null}
          {flipped ? <div className={styles.answer}>
            <strong>{entry.card.meaning}</strong>
            {entry.card.exampleSentence ? <p>{entry.card.exampleSentence}</p> : null}
            {entry.card.note ? <p className={styles.muted}>{entry.card.note}</p> : null}
            {entry.card.sourceLabel ? <small>{entry.card.sourceLabel}</small> : null}
          </div> : <p className={styles.muted}>Tự nhớ nghĩa, sau đó nhấn Space hoặc chạm để lật thẻ.</p>}
        </button>
        <p className={styles.hint}>{saving ? "Đang lưu lượt ôn…" : flipped ? "Chọn theo khả năng nhớ trước khi xem đáp án. Khó là vẫn nhớ được." : "Lật thẻ để đánh giá khả năng nhớ."}</p>
        <div className={styles.ratings} aria-label="Đánh giá khả năng nhớ">
          {RATINGS.map((item, index) => {
            const option = entry.options.find((value) => value.rating === item.rating);
            return <button key={item.rating} type="button" onClick={() => void rate(item.rating)} disabled={!flipped || saving} title={item.hint}>
              <span><kbd>{index + 1}</kbd>{item.label}</span>
              <small>{option ? nextReviewLabel(option.dueAt, session.serverNow) : "—"}</small>
            </button>;
          })}
        </div>
      </> : <div className={styles.empty}>
        <h1>{completed ? "Đã hoàn thành lượt ôn" : "Hiện chưa có thẻ cần ôn"}</h1>
        <p>{session.nextDueAt ? `Thẻ tiếp theo đến hạn lúc ${new Date(session.nextDueAt).toLocaleString("vi-VN")}.` : "Thêm từ có nghĩa vào sổ để bắt đầu học."}</p>
        {session.newCount > 0 && session.newRemainingToday === 0 ? <p>Đã đạt giới hạn từ mới hôm nay. Ngày mai bạn có thể học tiếp; thẻ đến hạn vẫn được ôn.</p> : null}
        <button type="button" onClick={() => void load()}>Tải lượt đến hạn</button>
      </div>}
      {session.missingMeaningCount > 0 ? <p className={styles.hint}>{session.missingMeaningCount} từ chưa có nghĩa, chưa đưa vào phiên học. <Link href="/student/flashcards">Bổ sung trong sổ từ</Link></p> : null}
      {error ? <div className={styles.error} role="alert"><p>{error}</p><button type="button" onClick={() => void load()}>Tải lại phiên học</button></div> : null}
      {message ? <p className={styles.status} role="status">{message}</p> : null}
    </>}
  </section>;
}
