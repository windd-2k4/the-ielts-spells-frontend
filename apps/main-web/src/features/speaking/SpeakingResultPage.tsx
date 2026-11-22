"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookmarkSimple,
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  Clock,
  House,
  LightbulbFilament,
  Lock,
  Pause,
  PencilSimple,
  Play,
  Sparkle,
  SpeakerHigh,
  SpinnerGap,
  TrendUp,
  WarningCircle,
  Waveform,
} from "@phosphor-icons/react";
import type { AnswerUpgrade, PronunciationIssue, SpeakingAttemptResult, SpeechMetrics, SpeakingEvaluationResult } from "@ielts/contracts";
import { StudentSessionGate } from "@/features/student-auth/StudentSessionGate";
import { apiMediaUrl, revokeMediaUrl } from "@/lib/api";
import { addVocabularyCard } from "@/features/flashcards/flashcardApi";
import { getSpeakingAttemptResult, requestSpeakingAiEvaluation } from "./speakingApi";
import styles from "./SpeakingResultPage.module.css";

function getWpm(metrics?: SpeechMetrics | null): number | null {
  return metrics?.wordsPerMinute ?? null;
}

function getPauseCount(metrics?: SpeechMetrics | null): number | null {
  return metrics?.pauseCount ?? null;
}

function getFillerWords(metrics?: SpeechMetrics | null): Array<{ word: string; count: number }> {
  if (!metrics) return [];
  return Object.entries(metrics.fillerWords ?? {}).map(([word, count]) => ({ word, count }));
}

function getPronunciationIssues(metrics?: SpeechMetrics | null): PronunciationIssue[] {
  if (!metrics) return [];
  return (metrics.pronunciationIssues ?? []).filter(Boolean);
}

function getAnswerUpgrades(evalItem?: SpeakingEvaluationResult | null): AnswerUpgrade[] {
  if (!evalItem?.answerUpgrades) return [];
  return evalItem.answerUpgrades;
}

export function SpeakingResultPage({ attemptId }: { attemptId: string }) {
  return (
    <StudentSessionGate>
      <SpeakingResultContent attemptId={attemptId} />
    </StudentSessionGate>
  );
}

function SpeakingResultContent({ attemptId }: { attemptId: string }) {
  const searchParams = useSearchParams();
  const fromPlacement = searchParams.get("from") === "placement";
  const [result, setResult] = useState<SpeakingAttemptResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [requesting, setRequesting] = useState(false);

  // Audio Playback
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlsRef = useRef(new Map<string, string>());

  // Accordion open/close state for Parts
  const [openParts, setOpenParts] = useState<Record<number, boolean>>({
    1: true,
    2: true,
    3: true,
  });

  // Right Tab (IELTS 4 Assessment Criteria + Band 7.5+ Upgrades)
  const [activeTab, setActiveTab] = useState<"PRONUNCIATION" | "GRAMMAR" | "VOCAB" | "FLUENCY" | "UPGRADES">("PRONUNCIATION");
  const [savedCollocations, setSavedCollocations] = useState<Record<string, boolean>>({});
  const [savingCollocation, setSavingCollocation] = useState<string | null>(null);

  async function handleSaveCollocation(collocation: string, original = "", upgraded = "") {
    if (savedCollocations[collocation] || savingCollocation) return;
    setSavingCollocation(collocation);
    try {
      await addVocabularyCard({
        term: collocation,
        meaning: `Collocation Band 7.5+ (từ bài Speaking)`,
        exampleSentence: upgraded || undefined,
        note: original ? `Nâng cấp từ câu: "${original}"` : undefined,
        sourceLabel: "IELTS Speaking AI Upgrade",
      });
      setSavedCollocations((prev) => ({ ...prev, [collocation]: true }));
    } catch {
      try {
        await navigator.clipboard.writeText(collocation);
        setActionError(`Đã sao chép "${collocation}" vào clipboard.`);
      } catch {
        setActionError("Không thể lưu hoặc sao chép cụm từ.");
      }
    } finally {
      setSavingCollocation(null);
    }
  }

  useEffect(() => {
    let active = true;
    void getSpeakingAttemptResult(attemptId)
      .then((data) => {
        if (active) setResult(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Không thể tải kết quả bài nói");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (audioRef.current) audioRef.current.pause();
      audioUrlsRef.current.forEach(revokeMediaUrl);
      audioUrlsRef.current.clear();
    };
  }, [attemptId]);

  const evaluation = result?.evaluations[0] ?? null;
  const pending = evaluation != null && ["QUEUED", "PROCESSING"].includes(evaluation.status);

  useEffect(() => {
    if (!pending) return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      void getSpeakingAttemptResult(attemptId).then((value) => {
        if (!cancelled) { setResult(value); setActionError(""); }
      }).catch(() => {
        if (!cancelled) setActionError("Chưa thể cập nhật trạng thái. Hệ thống sẽ tự thử lại.");
      });
    }, 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [attemptId, pending]);

  async function requestAi() {
    if (requesting) return;
    setRequesting(true); setActionError("");
    try {
      await requestSpeakingAiEvaluation(attemptId);
      setResult(await getSpeakingAttemptResult(attemptId));
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Không thể gửi yêu cầu chấm Speaking.");
    } finally { setRequesting(false); }
  }

  async function toggleAudio(key: string, url: string) {
    if (playingKey === key && audioRef.current) {
      audioRef.current.pause();
      setPlayingKey(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    let playableUrl = url;
    if (!url.startsWith("data:")) {
      playableUrl = audioUrlsRef.current.get(url) ?? await apiMediaUrl(url);
      audioUrlsRef.current.set(url, playableUrl);
    }
    const audio = new Audio(playableUrl);
    audioRef.current = audio;
    setPlayingKey(key);
    audio.onended = () => setPlayingKey(null);
    audio.onerror = () => setPlayingKey(null);
    void audio.play().catch(() => setPlayingKey(null));
  }

  function formatSubmissionTime(dateStr?: string | null) {
    if (!dateStr) {
      const now = new Date();
      return `${now.getHours().toString().padStart(2, "0")}:${now
        .getMinutes()
        .toString()
        .padStart(2, "0")} - ${now.getDate().toString().padStart(2, "0")}/${(now.getMonth() + 1)
        .toString()
        .padStart(2, "0")}/${now.getFullYear()}`;
    }
    const d = new Date(dateStr);
    return `${d.getHours().toString().padStart(2, "0")}:${d
      .getMinutes()
      .toString()
      .padStart(2, "0")} - ${d.getDate().toString().padStart(2, "0")}/${(d.getMonth() + 1)
      .toString()
      .padStart(2, "0")}/${d.getFullYear()}`;
  }

  if (loading) {
    return (
      <main className={styles.page}>
        <div className={styles.loadingState}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <SpinnerGap size={36} weight="bold" className={styles.spinIcon} />
            <span>Đang tổng hợp kết quả bài thi IELTS Speaking...</span>
          </div>
        </div>
      </main>
    );
  }

  if (error || !result) {
    return (
      <main className={styles.page}>
        <div className={styles.loadingState}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <WarningCircle size={40} color="#B91C1C" weight="fill" />
            <strong style={{ fontSize: 16 }}>{error || "Không tìm thấy dữ liệu bài thi"}</strong>
            <Link href="/student/practice?skill=SPEAKING" className={styles.backLink}>
              Quay lại danh mục Speaking
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // Calculate statistics
  let totalQuestions = 0;
  let answeredQuestions = 0;
  result.parts.forEach((p) => {
    totalQuestions += p.questions.length;
    p.questions.forEach((q) => {
      const res = result.responses.find((r) => r.questionKey === q.questionKey);
      if (res?.audioUrl || res?.transcript) answeredQuestions++;
    });
  });

  const criterion = activeTab === "PRONUNCIATION"
    ? { key: "pronunciation", label: "Pronunciation", band: evaluation?.pronunciationBand }
    : activeTab === "GRAMMAR"
      ? { key: "grammatical_range_accuracy", label: "Grammatical Range & Accuracy", band: evaluation?.grammarBand }
      : activeTab === "VOCAB"
        ? { key: "lexical_resource", label: "Lexical Resource", band: evaluation?.lexicalBand }
        : activeTab === "FLUENCY"
          ? { key: "fluency_coherence", label: "Fluency & Coherence", band: evaluation?.fluencyBand }
          : { key: "upgrades", label: "Band 7.5+ Upgrades", band: null };

  const wpm = getWpm(evaluation?.speechMetrics);
  const pauseCount = getPauseCount(evaluation?.speechMetrics);
  const fillerWords = getFillerWords(evaluation?.speechMetrics);
  const pronunciationIssues = getPronunciationIssues(evaluation?.speechMetrics);
  const answerUpgrades = getAnswerUpgrades(evaluation);

  return (
    <div className={styles.page}>
      {/* ================= TOPBAR ================= */}
      <nav className={styles.topbar} aria-label="Điều hướng kết quả Speaking">
        {fromPlacement ? (
          <Link href="/student/placement-test/mocktest" className={styles.backLink} style={{ color: "#FF6B00", fontWeight: 700 }}>
            <ArrowLeft size={16} weight="bold" />
            <span>Quay lại bài Test đầu vào</span>
          </Link>
        ) : (
          <Link href="/student/practice?skill=SPEAKING" className={styles.backLink}>
            <ArrowLeft size={16} weight="bold" />
            <span>Danh mục Speaking</span>
          </Link>
        )}

        <div className={styles.topbarTitle}>
          <span>IELTS Speaking</span>
          <strong>Kết quả bài thi tự luyện</strong>
        </div>

        <div className={styles.topbarActions}>
          {fromPlacement && (
            <Link
              href="/student/placement-test/mocktest"
              className={styles.primaryLink}
              style={{ background: "#FF6B00", borderColor: "#FF6B00", color: "#FFFFFF" }}
            >
              <ArrowLeft size={16} weight="bold" />
              <span>Tiếp tục Test đầu vào</span>
            </Link>
          )}
          <Link href="/student" className={styles.homeLink}>
            <House size={16} weight="bold" />
            <span>Trang học viên</span>
          </Link>
          <Link href="/student/practice?skill=SPEAKING" className={styles.primaryLink}>
            <PencilSimple size={16} weight="bold" />
            <span>Luyện đề khác</span>
          </Link>
        </div>
      </nav>

      {/* ================= CONTENT ================= */}
      <main className={styles.content}>
        {/* HERO SECTION */}
        <header className={styles.hero}>
          <div className={styles.successIcon}>
            <CheckCircle size={32} weight="fill" />
          </div>

          <div>
            <span className={styles.eyebrow}>Đã nộp thành công</span>
            <h1>Speaking Test 1 - Full test</h1>
            <p>
              Bài nói của bạn đã được hệ thống The IELTS Spells ghi nhận và lưu trữ an toàn. Bạn có thể nghe
              lại các đoạn ghi âm và đọc lại bản ghi chép bên dưới.
            </p>
          </div>

          <dl className={styles.summaryMetrics}>
            <div>
              <dt>Số phần</dt>
              <dd>{result.parts.length}/3 Part</dd>
            </div>
            <div>
              <dt>Câu đã trả lời</dt>
              <dd>{answeredQuestions}/{totalQuestions} câu</dd>
            </div>
            <div>
              <dt>Thời gian nộp</dt>
              <dd>{formatSubmissionTime(result.submittedAt)}</dd>
            </div>
          </dl>
        </header>

        {/* 2-COLUMN MAIN WORKSPACE */}
        <div className={styles.mainGrid}>
          {/* ================= LEFT COLUMN: RECORDINGS & TRANSCRIPTS ================= */}
          <section>
            {result.parts.map((part) => {
              const isOpen = openParts[part.partNo] ?? true;
              return (
                <article key={part.id} className={styles.partAccordionCard}>
                  {/* Accordion Header */}
                  <button
                    type="button"
                    onClick={() =>
                      setOpenParts((prev) => ({
                        ...prev,
                        [part.partNo]: !isOpen,
                      }))
                    }
                    className={styles.partAccordionHeader}
                    aria-expanded={isOpen}
                  >
                    <div className={styles.partAccordionTitleGroup}>
                      <span className={styles.partPill}>Part {part.partNo}</span>
                      <strong className={styles.partName}>
                        {part.topicTitle || (part.partNo === 2 ? "Cue Card Topic" : `Part ${part.partNo}`)}
                      </strong>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--muted)" }}>
                      <span style={{ fontSize: 12, fontWeight: 600 }}>
                        {part.questions.length} {part.partNo === 2 ? "chủ đề" : "câu hỏi"}
                      </span>
                      {isOpen ? <CaretUp size={16} weight="bold" /> : <CaretDown size={16} weight="bold" />}
                    </div>
                  </button>

                  {/* Accordion Body */}
                  {isOpen && (
                    <div className={styles.questionList}>
                      {part.questions.map((q) => {
                        const saved = result.responses.find((r) => r.questionKey === q.questionKey);
                        const isPlaying = playingKey === q.questionKey;

                        return (
                          <div key={q.id} className={styles.questionItem}>
                            <div className={styles.questionItemHeader}>
                              <h3 className={styles.questionPromptText}>
                                {q.promptText || part.topicTitle}
                              </h3>

                              {saved?.audioUrl && (
                                <button
                                  type="button"
                                  onClick={() => void toggleAudio(q.questionKey, saved.audioUrl!)
                                    .catch(() => setActionError("Không thể tải bản ghi âm."))}
                                  className={styles.audioPillBtn}
                                  title="Nghe lại bài nói"
                                >
                                  {isPlaying ? (
                                    <Pause size={13} weight="fill" />
                                  ) : (
                                    <Play size={13} weight="fill" />
                                  )}
                                  <span>Nghe âm thanh</span>
                                </button>
                              )}
                            </div>

                            {/* Cue Card bullets if Part 2 */}
                            {part.partNo === 2 && part.cueCardBullets && part.cueCardBullets.length > 0 && (
                              <ul style={{ listStyle: "disc", paddingLeft: 20, fontSize: 13, color: "var(--muted)", margin: "4px 0" }}>
                                {part.cueCardBullets.map((bullet, idx) => (
                                  <li key={idx}>{bullet}</li>
                                ))}
                              </ul>
                            )}

                            {/* Transcript box */}
                            <p className={styles.transcriptBox}>
                              "{saved?.transcript || "(Chưa nhận diện được nội dung bản ghi chép)"}"
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </section>

          {/* ================= RIGHT COLUMN: THE IELTS SPELLS AI EXAMINER ================= */}
          <aside className={styles.aiCard}>
            <div className={styles.aiCardHeader}>
              <div className={styles.aiIconWrapper}>
                <Sparkle size={20} weight="fill" />
              </div>
              <div className={styles.aiTitleGroup}>
                <span>AI Tutor & Evaluation</span>
                <strong>The IELTS Spells AI Examiner</strong>
              </div>
            </div>

            {/* Criteria Tabs */}
            <div className={styles.criteriaTabs} role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "PRONUNCIATION"}
                onClick={() => setActiveTab("PRONUNCIATION")}
                className={`${styles.criteriaTabBtn} ${
                  activeTab === "PRONUNCIATION" ? styles.criteriaTabBtnActive : ""
                }`}
              >
                <span className={styles.dotPronunciation} />
                <span>Phát âm</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "GRAMMAR"}
                onClick={() => setActiveTab("GRAMMAR")}
                className={`${styles.criteriaTabBtn} ${
                  activeTab === "GRAMMAR" ? styles.criteriaTabBtnActive : ""
                }`}
              >
                <span className={styles.dotGrammar} />
                <span>Ngữ pháp</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "VOCAB"}
                onClick={() => setActiveTab("VOCAB")}
                className={`${styles.criteriaTabBtn} ${
                  activeTab === "VOCAB" ? styles.criteriaTabBtnActive : ""
                }`}
              >
                <span className={styles.dotLexical} />
                <span>Từ vựng</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "FLUENCY"}
                onClick={() => setActiveTab("FLUENCY")}
                className={`${styles.criteriaTabBtn} ${
                  activeTab === "FLUENCY" ? styles.criteriaTabBtnActive : ""
                }`}
              >
                <span className={styles.dotFluency} />
                <span>Độ trôi chảy</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "UPGRADES"}
                onClick={() => setActiveTab("UPGRADES")}
                className={`${styles.criteriaTabBtn} ${
                  activeTab === "UPGRADES" ? styles.criteriaTabBtnActive : ""
                }`}
              >
                <span className={styles.dotUpgrades} />
                <span>Nâng cấp 7.5+</span>
                {answerUpgrades.length > 0 && (
                  <span style={{ fontSize: 10, background: "#8B5CF6", color: "#fff", padding: "1px 5px", borderRadius: 8, fontWeight: 800 }}>
                    {answerUpgrades.length}
                  </span>
                )}
              </button>
            </div>

            {actionError ? <div className={styles.inlineError}><WarningCircle weight="fill" />{actionError}</div> : null}

            <div className={styles.aiEvaluationBox}>
              {!result.resultVisible ? <><div className={styles.aiLockCircle}><Lock size={22} weight="bold"/></div><h3>Kết quả chưa được mở</h3><p>Giáo viên hoặc khóa học sẽ mở kết quả khi đến thời điểm phù hợp.</p></> : null}
              {result.resultVisible && pending ? <><SpinnerGap size={30} className={styles.spinIcon}/><h3>TIS đang nghe và chấm toàn bộ bài nói</h3><p>Bạn có thể rời trang; kết quả sẽ tự cập nhật khi bốn tiêu chí IELTS được xử lý xong.</p></> : null}
              {result.resultVisible && evaluation?.status === "AI_COMPLETED" ? (
                <>
                  <div className={styles.overallBand}>
                    <span>TIS Overall band</span>
                    <strong>{evaluation.overallBand?.toFixed(1)}</strong>
                  </div>

                  {activeTab === "UPGRADES" ? (
                    <div className={styles.upgradesSection}>
                      <div className={styles.upgradesHeader}>
                        <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
                          <TrendUp size={16} weight="bold" />
                          <span>Đề xuất diễn đạt Band 7.5+ ({answerUpgrades.length})</span>
                        </span>
                        <span style={{ fontSize: 10, color: "var(--muted)", fontWeight: 600 }}>Click cụm từ để lưu sổ từ</span>
                      </div>

                      {answerUpgrades.length === 0 ? (
                        <p style={{ fontSize: 12, color: "var(--muted)", fontStyle: "italic", textAlign: "center", padding: "12px 0" }}>
                          Chưa có gợi ý nâng cấp cho lượt chấm này.
                        </p>
                      ) : (
                        answerUpgrades.map((upgrade, idx) => {
                          const orig = upgrade.originalText;
                          const upg = upgrade.upgradedText;
                          const collocations = upgrade.collocations;

                          return (
                            <div key={idx} className={styles.upgradeCard}>
                              <p className={styles.originalSnippet}>
                                <strong>Câu gốc:</strong> "{orig}"
                              </p>
                              <p className={styles.upgradedSnippet}>
                                <strong>AI Band 7.5+:</strong> "{upg}"
                              </p>

                              {collocations.length > 0 && (
                                <div className={styles.collocationRow}>
                                  <span className={styles.collocationLabel}>Collocations đắt giá:</span>
                                  <div className={styles.collocationPills}>
                                    {collocations.map((col, cIdx) => {
                                      const isSaved = !!savedCollocations[col];
                                      const isSaving = savingCollocation === col;
                                      return (
                                        <button
                                          key={cIdx}
                                          type="button"
                                          onClick={() => void handleSaveCollocation(col, orig, upg)}
                                          disabled={isSaving}
                                          className={`${styles.collocationPill} ${isSaved ? styles.collocationPillSaved : ""}`}
                                          title={isSaved ? "Đã lưu vào Sổ từ" : "Lưu collocation này vào Sổ từ"}
                                        >
                                          {isSaved ? <Check size={12} weight="bold" /> : <BookmarkSimple size={12} weight="bold" />}
                                          <span>{col}</span>
                                          {isSaved && <span style={{ fontSize: 9 }}>(Đã lưu)</span>}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {upgrade.explanation && (
                                <p className={styles.upgradeExplanation}>
                                  💡 {upgrade.explanation}
                                </p>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  ) : (
                    <>
                      <div className={styles.criterionResult}>
                        <div>
                          <span>{criterion.label}</span>
                          <strong>{criterion.band?.toFixed(1) ?? "-"}</strong>
                        </div>
                        <p>{evaluation.criteriaFeedback[criterion.key] || "Chưa có nhận xét."}</p>
                      </div>

                      {/* Fluency Metrics */}
                      {activeTab === "FLUENCY" && (wpm != null || pauseCount != null || fillerWords.length > 0) && (
                        <div className={styles.metricsSection}>
                          <div className={styles.metricsHeading}>
                            <Waveform size={14} weight="bold" />
                            <span>Chỉ số độ lưu loát & âm học</span>
                          </div>

                          <div className={styles.metricsGrid}>
                            <div className={styles.metricCard}>
                              <span className={styles.metricCardLabel}>Tốc độ nói (WPM)</span>
                              <span className={styles.metricCardValue}>{wpm ?? "—"}</span>
                              <span className={styles.metricCardStatus}>
                                {wpm == null
                                  ? ""
                                  : wpm < 110
                                  ? "Hơi chậm (< 110)"
                                  : wpm > 155
                                  ? "Hơi nhanh (> 155)"
                                  : "Chuẩn tự nhiên (110-155)"}
                              </span>
                            </div>

                            <div className={styles.metricCard}>
                              <span className={styles.metricCardLabel}>Khoảng lặng / ngập</span>
                              <span className={styles.metricCardValue}>{pauseCount ?? 0}</span>
                              <span className={styles.metricCardStatus} style={{ color: (pauseCount ?? 0) > 5 ? "#B91C1C" : "#059669" }}>
                                {evaluation.speechMetrics?.pauseCountEstimated ? "AI ước lượng · " : ""}
                                {(pauseCount ?? 0) > 5 ? "Cần giảm ngắt nghỉ" : "Dưới kiểm soát"}
                              </span>
                            </div>
                          </div>

                          {fillerWords.length > 0 && (
                            <div className={styles.fillerWordsBox}>
                              <div className={styles.fillerWordsLabel}>
                                <span>Từ đệm phát hiện (Filler words)</span>
                                <span style={{ fontSize: 10, color: "#B91C1C", fontWeight: 700 }}>
                                  {fillerWords.reduce((acc, f) => acc + f.count, 0)} từ
                                </span>
                              </div>
                              <div className={styles.fillerPills}>
                                {fillerWords.map((item, idx) => (
                                  <span key={idx} className={styles.fillerPill}>
                                    <span>{item.word}</span>
                                    <span className={styles.fillerPillCount}>{item.count}</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Pronunciation IPA Errors */}
                      {activeTab === "PRONUNCIATION" && pronunciationIssues.length > 0 && (
                        <div className={styles.metricsSection}>
                          <div className={styles.metricsHeading}>
                            <SpeakerHigh size={14} weight="bold" />
                            <span>Chi tiết phát âm & Phiên âm IPA ({pronunciationIssues.length})</span>
                          </div>

                          <div className={styles.pronunciationBox}>
                            {pronunciationIssues.map((issue, idx) => {
                              return (
                                <div key={idx} className={styles.pronunciationCard}>
                                  <div className={styles.pronunciationWordRow}>
                                    <span className={styles.pronunciationWord}>{issue.word}</span>
                                    <div className={styles.ipaBadges}>
                                      {issue.ipa && <span className={styles.ipaExpected} title="Phiên âm chuẩn">/{issue.ipa}/</span>}
                                    </div>
                                  </div>
                                  {issue.issue && <p className={styles.pronunciationNote}>{issue.issue}</p>}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Callout to Upgrades if available */}
                      {answerUpgrades.length > 0 && (
                        <div style={{ marginTop: 10, width: "100%", padding: "8px 10px", borderRadius: 10, background: "#FAF5FF", border: "1px dashed #DDD6FE", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                          <span style={{ fontSize: 11, color: "#6B21A8", fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>
                            <LightbulbFilament size={14} weight="fill" />
                            Có {answerUpgrades.length} câu gợi ý nâng Band 7.5+
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveTab("UPGRADES")}
                            style={{ fontSize: 11, fontWeight: 800, color: "#7C3AED", background: "#EDE9FE", border: "none", borderRadius: 6, padding: "3px 8px", cursor: "pointer" }}
                          >
                            Xem ngay
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </>
              ) : null}
              {result.resultVisible && !pending && evaluation?.status !== "AI_COMPLETED" ? <>
                <div className={styles.aiLockCircle}>{result.aiEligible ? <Sparkle size={22} weight="fill"/> : <Lock size={22} weight="bold"/>}</div>
                <h3>{evaluation?.status === "FAILED" ? "TIS chưa thể hoàn tất lần chấm" : result.aiEligible ? "Nhận đánh giá Speaking từ TIS" : "Bạn chưa có lượt chấm Speaking AI"}</h3>
                <p>{evaluation?.status === "FAILED" ? "File ghi âm hoặc dịch vụ AI gặp lỗi. Bạn có thể gửi lại mà không tạo điểm giả." : result.aiEligible ? "TIS nghe toàn bộ audio và chấm bốn tiêu chí có trọng số bằng nhau." : "Liên hệ giáo viên để được cấp ngân sách AI. Bản ghi của bạn vẫn được lưu bình thường."}</p>
                {result.aiEligible ? <button type="button" onClick={() => void requestAi()} disabled={requesting} className={styles.aiUpgradeBtn}>{requesting ? <SpinnerGap className={styles.spinIcon}/> : <Sparkle size={15} weight="fill"/>}<span>{requesting ? "Đang gửi bài..." : "Nhờ TIS chấm bài"}</span></button> : null}
              </> : null}
            </div>

            <section className={styles.teacherBox}>
              <span>Giáo viên chấm bài</span>
              {!result.resultVisible ? <p>Kết quả giáo viên sẽ hiển thị khi khóa học mở quyền xem.</p> : evaluation?.teacherStatus === "PUBLISHED" ? <><strong>Overall {evaluation.overallBandTeacher?.toFixed(1)}</strong><div className={styles.teacherCriteria}><span>Fluency <b>{evaluation.fluencyBandTeacher?.toFixed(1)}</b></span><span>Lexical <b>{evaluation.lexicalBandTeacher?.toFixed(1)}</b></span><span>Grammar <b>{evaluation.grammarBandTeacher?.toFixed(1)}</b></span><span>Pronunciation <b>{evaluation.pronunciationBandTeacher?.toFixed(1)}</b></span></div><p>{evaluation.teacherFeedback || "Giáo viên đã công bố điểm."}</p></> : <p>{evaluation?.teacherStatus === "REVIEWED" ? "Giáo viên đã lưu bản chấm. Điểm sẽ hiện sau khi công bố." : "Bài của bạn đang chờ giáo viên lựa chọn và chấm."}</p>}
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
