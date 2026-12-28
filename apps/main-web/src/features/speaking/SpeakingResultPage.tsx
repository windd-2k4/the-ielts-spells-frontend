"use client";

import { AiAssessmentAccessNotice } from "../ai-connections/AiFeatureAccessNotice";
import { ContextualTutor } from "@/features/ai-tutor/ContextualTutor";
import { AttemptAnnotationsProvider } from "@/features/reading/AttemptAnnotations";

import { PlanFeatureLink } from "@/features/student-plans/PlanFeatureLink";
import { AssessmentSuggestion } from "@/features/student-plans/AssessmentSuggestion";
import { useStudentPlan } from "@/features/student-plans/StudentPlanProvider";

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
import { useVocabularySave } from "@/features/flashcards/VocabularySaveDialog";
import { VocabularySelection } from "@/features/flashcards/VocabularySelection";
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
  const { data: plan } = useStudentPlan();
  const { saveVocabularyCard, vocabularySaveDialog } = useVocabularySave();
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
      const saved = await saveVocabularyCard({
        term: collocation,
        meaning: `Collocation Band 7.5+ (từ bài Speaking)`,
        exampleSentence: upgraded || undefined,
        note: original ? `Nâng cấp từ câu: "${original}"` : undefined,
        sourceLabel: "IELTS Speaking AI Upgrade",
      });
      if (!saved) return;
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

  const questionKeys = result.parts.flatMap((part) => part.questions.map((question) => question.questionKey));
  const responseFor = (questionKey: string) => result.responses.find((response) => response.questionKey === questionKey)
    ?? (result.variant ? result.responses[questionKeys.indexOf(questionKey)] : undefined);
  const totalQuestions = questionKeys.length;
  const answeredQuestions = questionKeys.filter((questionKey) => {
    const response = responseFor(questionKey);
    return Boolean(response?.audioUrl || response?.transcript);
  }).length;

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

  const aiCompleted = result.resultVisible && evaluation?.status === "AI_COMPLETED";
  const insufficientData = evaluation?.status === "INSUFFICIENT_DATA";
  const aiStatusInfo = !result.resultVisible
    ? { label: "Chưa mở", className: styles.aiStatusLocked }
    : pending
      ? { label: "Đang chấm", className: styles.aiStatusPending }
      : aiCompleted
        ? { label: "Đã chấm AI", className: styles.aiStatusDone }
        : insufficientData
          ? { label: "Chưa đủ dữ liệu", className: styles.aiStatusLocked }
        : result.aiEligible
          ? { label: "Sẵn sàng", className: styles.aiStatusReady }
          : { label: "Chưa mở khóa", className: styles.aiStatusLocked };

  const titleText = !result.variant || result.variant === "FULL_MOCK"
    ? "Speaking Test 1 · Full test"
    : `AI Speaking Examiner · ${result.variant.replace("_", " ")}`;

  return (
    <AttemptAnnotationsProvider attemptId={attemptId}>
    {vocabularySaveDialog}
    <div className={styles.page}>
      <main className={styles.content}>
        {/* ================= TOP NAV & SUMMARY BANNER ================= */}
        <nav className={styles.topNavStrip} aria-label="Điều hướng kết quả Speaking">
          <div className={styles.topNavLeft}>
            {fromPlacement ? (
              <Link href="/student/placement-test/mocktest" className={`${styles.backLink} ${styles.backLinkPlacement}`}>
                <ArrowLeft size={15} weight="bold" />
                <span>Quay lại Test đầu vào</span>
              </Link>
            ) : (
              <Link href="/student/practice?skill=SPEAKING" className={styles.backLink}>
                <ArrowLeft size={15} weight="bold" />
                <span>Danh mục Speaking</span>
              </Link>
            )}
            <span className={styles.navDivider} aria-hidden="true">/</span>
            <span className={styles.breadcrumbLabel}>Kết quả bài thi IELTS Speaking</span>
          </div>

          <div className={styles.topNavActions}>
            {fromPlacement && (
              <Link
                href="/student/placement-test/mocktest"
                className={`${styles.primaryLink} ${styles.primaryLinkPlacement}`}
              >
                <ArrowLeft size={15} weight="bold" />
                <span>Tiếp tục Test đầu vào</span>
              </Link>
            )}
            <Link href="/student" className={styles.homeLink}>
              <House size={15} weight="bold" />
              <span>Trang học viên</span>
            </Link>
            <Link href="/student/practice?skill=SPEAKING" className={styles.primaryLink}>
              <PencilSimple size={15} weight="bold" />
              <span>Luyện đề khác</span>
            </Link>
          </div>
        </nav>

        <header className={styles.summaryBanner} aria-label="Tổng quan bài nộp">
          <div className={styles.summaryTitleArea}>
            <div className={styles.statusIcon} aria-hidden="true">
              <CheckCircle size={17} weight="fill" />
            </div>
            <div className={styles.summaryText}>
              <div className={styles.summaryTitleRow}>
                <h1>{titleText}</h1>
                <span className={styles.statusPill}>
                  <span className={styles.statusDot} />
                  Đã nộp
                </span>
              </div>
            </div>
          </div>

          <dl className={styles.summaryMetrics}>
            <div>
              <dt>Số phần</dt>
              <dd>{result.parts.length}{!result.variant || result.variant === "FULL_MOCK" ? "/3 Part" : " Part"}</dd>
            </div>
            <div>
              <dt>Đã trả lời</dt>
              <dd>{answeredQuestions}/{totalQuestions} câu</dd>
            </div>
            <div>
              <dt>Thời gian nộp</dt>
              <dd>{formatSubmissionTime(result.submittedAt)}</dd>
            </div>
          </dl>
        </header>

        {!fromPlacement && result.submittedAt && result.resultVisible && !result.aiEligible &&
          !pending && !aiCompleted && !insufficientData && answeredQuestions > 0 &&
          <AssessmentSuggestion key={attemptId} skill="speaking" attemptId={attemptId} />}

        {/* ================= 2-COLUMN WORKSPACE ================= */}
        <div className={styles.mainGrid}>
          {/* LEFT COLUMN: SINGLE-LAYER PART LIST */}
          <section className={styles.answersColumn} aria-label="Bản ghi âm và bản ghi chép">
            {result.parts.map((part) => {
              const isOpen = openParts[part.partNo] ?? true;
              return (
                <article key={part.id} className={styles.partCard}>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenParts((prev) => ({
                        ...prev,
                        [part.partNo]: !isOpen,
                      }))
                    }
                    className={styles.partHeader}
                    aria-expanded={isOpen}
                  >
                    <div className={styles.partTitleGroup}>
                      <span className={styles.partTag}>Part {part.partNo}</span>
                      <strong className={styles.partName}>
                        {part.topicTitle || (part.partNo === 2 ? "Cue Card Topic" : `Part ${part.partNo}`)}
                      </strong>
                    </div>

                    <div className={styles.partMeta}>
                      <span>{part.questions.length} câu</span>
                      {isOpen ? <CaretUp size={15} weight="bold" /> : <CaretDown size={15} weight="bold" />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className={styles.questionList}>
                      {part.questions.map((q, qIdx) => {
                        const saved = responseFor(q.questionKey);
                        const playbackKey = saved?.questionKey ?? q.questionKey;
                        const isPlaying = playingKey === playbackKey;

                        return (
                          <div key={q.id} className={styles.questionRow}>
                            {result.resultVisible && <ContextualTutor reference={{ type: "SPEAKING_SESSION", resourceId: attemptId, questionKey: q.questionKey }} />}
                            <div className={styles.questionRowTop}>
                              <div className={styles.questionTitleWrap}>
                                <span className={styles.questionNumber}>
                                  {String(qIdx + 1).padStart(2, "0")}
                                </span>
                                <h3 className={styles.questionPromptText}>
                                  <VocabularySelection inline sectionKey={`surface:speaking:${q.questionKey}:prompt`} sourceLabel={`Speaking · Part ${part.partNo}`}>{q.promptText || part.topicTitle}</VocabularySelection>
                                </h3>
                              </div>

                              {saved?.audioUrl && (
                                <button
                                  type="button"
                                  onClick={() => void toggleAudio(playbackKey, saved.audioUrl!)
                                    .catch(() => setActionError("Không thể tải bản ghi âm."))}
                                  className={`${styles.audioBtn} ${isPlaying ? styles.audioBtnActive : ""}`}
                                  title="Nghe lại bài nói"
                                >
                                  {isPlaying ? <Pause size={13} weight="fill" /> : <Play size={13} weight="fill" />}
                                  <span>{isPlaying ? "Đang phát" : "Nghe lại"}</span>
                                </button>
                              )}
                            </div>

                            {part.partNo === 2 && part.cueCardBullets && part.cueCardBullets.length > 0 && (
                              <ul className={styles.cueCardBullets}>
                                {part.cueCardBullets.map((bullet, idx) => (
                                  <li key={idx}>{bullet}</li>
                                ))}
                              </ul>
                            )}

                            <VocabularySelection sectionKey={`surface:speaking:${q.questionKey}:transcript`} sourceLabel={`Speaking · ${titleText} · Part ${part.partNo} · Câu ${qIdx + 1}`}>
                              <p className={`${styles.transcriptQuote} ${saved?.transcript ? "" : styles.transcriptEmpty}`}>
                                {saved?.transcript ? `“${saved.transcript}”` : "(Chưa nhận diện được nội dung bản ghi chép)"}
                              </p>
                            </VocabularySelection>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </section>

          {/* RIGHT COLUMN: AI EXAMINER & TEACHER ASSESSMENT */}
          <aside className={styles.evaluationPanel} aria-label="Đánh giá từ AI và Giáo viên">
            <div className={styles.aiSection}>
              <div className={styles.aiHeader}>
                <div className={styles.aiHeaderLeft}>
                  <div className={styles.aiIconWrapper}>
                    <Sparkle size={18} weight="fill" />
                  </div>
                  <div className={styles.aiTitleGroup}>
                    <span>AI Tutor & Evaluation</span>
                    <strong>The IELTS Spells AI Examiner</strong>
                  </div>
                </div>
                <span className={`${styles.aiStatusBadge} ${aiStatusInfo.className}`}>
                  {aiStatusInfo.label}
                </span>
              </div>

              {actionError ? (
                <div className={styles.inlineError}>
                  <WarningCircle size={16} weight="fill" />
                  <span>{actionError}</span>
                </div>
              ) : null}

              {aiCompleted && evaluation ? (
                <>
                  <div className={styles.bandSummary}>
                    {evaluation.overallBandAvailable ? (
                      <div className={styles.overallBand}>
                        <div>
                          <span>TIS Overall Band</span>
                          <small>Trung bình 4 tiêu chí IELTS</small>
                        </div>
                        <strong>{evaluation.overallBand?.toFixed(1)}</strong>
                      </div>
                    ) : (
                      <div className={styles.overallBand}>
                        <div>
                          <span>Phạm vi đánh giá</span>
                          <small>Không tính overall band cho bài Part lẻ</small>
                        </div>
                        <strong>Part {evaluation.partsEvaluated.join(", ")}</strong>
                      </div>
                    )}

                    <div className={styles.miniBandGrid}>
                      <div className={styles.miniBandCell}>
                        <span>Phát âm</span>
                        <strong>{evaluation.pronunciationBand?.toFixed(1) ?? "—"}</strong>
                      </div>
                      <div className={styles.miniBandCell}>
                        <span>Ngữ pháp</span>
                        <strong>{evaluation.grammarBand?.toFixed(1) ?? "—"}</strong>
                      </div>
                      <div className={styles.miniBandCell}>
                        <span>Từ vựng</span>
                        <strong>{evaluation.lexicalBand?.toFixed(1) ?? "—"}</strong>
                      </div>
                      <div className={styles.miniBandCell}>
                        <span>Trôi chảy</span>
                        <strong>{evaluation.fluencyBand?.toFixed(1) ?? "—"}</strong>
                      </div>
                    </div>
                  </div>

                  <div className={styles.criteriaTabs} role="tablist" aria-label="Tiêu chí đánh giá">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "PRONUNCIATION"}
                      onClick={() => setActiveTab("PRONUNCIATION")}
                      className={`${styles.criteriaTabBtn} ${activeTab === "PRONUNCIATION" ? styles.criteriaTabBtnActive : ""}`}
                    >
                      <span className={styles.dotPronunciation} />
                      <span>Phát âm</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "GRAMMAR"}
                      onClick={() => setActiveTab("GRAMMAR")}
                      className={`${styles.criteriaTabBtn} ${activeTab === "GRAMMAR" ? styles.criteriaTabBtnActive : ""}`}
                    >
                      <span className={styles.dotGrammar} />
                      <span>Ngữ pháp</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "VOCAB"}
                      onClick={() => setActiveTab("VOCAB")}
                      className={`${styles.criteriaTabBtn} ${activeTab === "VOCAB" ? styles.criteriaTabBtnActive : ""}`}
                    >
                      <span className={styles.dotLexical} />
                      <span>Từ vựng</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "FLUENCY"}
                      onClick={() => setActiveTab("FLUENCY")}
                      className={`${styles.criteriaTabBtn} ${activeTab === "FLUENCY" ? styles.criteriaTabBtnActive : ""}`}
                    >
                      <span className={styles.dotFluency} />
                      <span>Trôi chảy</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "UPGRADES"}
                      onClick={() => setActiveTab("UPGRADES")}
                      className={`${styles.criteriaTabBtn} ${activeTab === "UPGRADES" ? styles.criteriaTabBtnActive : ""}`}
                    >
                      <span className={styles.dotUpgrades} />
                      <span>Nâng cấp 7.5+</span>
                      {answerUpgrades.length > 0 && (
                        <span className={styles.upgradeCountBadge}>{answerUpgrades.length}</span>
                      )}
                    </button>
                  </div>

                  <div className={styles.criterionBody}>
                    {activeTab === "UPGRADES" ? (
                      <div className={styles.upgradesSection}>
                        <div className={styles.upgradesHeader}>
                          <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
                            <TrendUp size={15} weight="bold" />
                            <span>Đề xuất Band 7.5+ ({answerUpgrades.length})</span>
                          </span>
                          <span style={{ fontSize: 11, color: "var(--student-text-muted)", fontWeight: 600 }}>Click cụm từ để lưu sổ từ</span>
                        </div>

                        {answerUpgrades.length === 0 ? (
                          <p style={{ fontSize: 12.5, color: "var(--student-text-muted)", fontStyle: "italic", textAlign: "center", padding: "10px 0" }}>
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
                                  <strong>Câu gốc:</strong> “{orig}”
                                </p>
                                <p className={styles.upgradedSnippet}>
                                  <strong>AI Band 7.5+:</strong> “{upg}”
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
                        <div>
                          <div className={styles.criterionHeaderRow}>
                            <span>{criterion.label}</span>
                            <strong>{criterion.band?.toFixed(1) ?? "-"}</strong>
                          </div>
                          <p className={styles.criterionFeedbackText}>
                            {evaluation.criteriaFeedback[criterion.key] || "Chưa có nhận xét."}
                          </p>
                        </div>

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

                        {activeTab === "PRONUNCIATION" && pronunciationIssues.length > 0 && (
                          <div className={styles.metricsSection}>
                            <div className={styles.metricsHeading}>
                              <SpeakerHigh size={14} weight="bold" />
                              <span>Chi tiết phát âm & Phiên âm IPA ({pronunciationIssues.length})</span>
                            </div>

                            <div className={styles.pronunciationBox}>
                              {pronunciationIssues.map((issue, idx) => (
                                <div key={idx} className={styles.pronunciationCard}>
                                  <div className={styles.pronunciationWordRow}>
                                    <span className={styles.pronunciationWord}>{issue.word}</span>
                                    <div className={styles.ipaBadges}>
                                      {issue.ipa && <span className={styles.ipaExpected} title="Phiên âm chuẩn">/{issue.ipa}/</span>}
                                    </div>
                                  </div>
                                  {issue.issue && <p className={styles.pronunciationNote}>{issue.issue}</p>}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {answerUpgrades.length > 0 && (
                          <div className={styles.upgradesCallout}>
                            <span className={styles.upgradesCalloutText}>
                              <LightbulbFilament size={14} weight="fill" />
                              Có {answerUpgrades.length} câu gợi ý nâng Band 7.5+
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveTab("UPGRADES")}
                              className={styles.upgradesCalloutBtn}
                            >
                              Xem ngay
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </>
              ) : (
                <div className={styles.aiStateNotice}>
                  <div className={styles.aiStateTop}>
                    <div className={styles.aiStateIcon}>
                      {!result.resultVisible ? (
                        <Lock size={17} weight="bold" />
                      ) : pending ? (
                        <SpinnerGap size={18} className={styles.spinIcon} />
                      ) : result.aiEligible ? (
                        <Sparkle size={17} weight="fill" />
                      ) : (
                        <Lock size={17} weight="bold" />
                      )}
                    </div>
                    <h3>
                      {!result.resultVisible
                        ? "Kết quả chưa được mở"
                        : pending
                          ? "TIS đang nghe và chấm phần đã luyện"
                          : insufficientData
                            ? "Chưa đủ dữ liệu để ước lượng band"
                          : evaluation?.status === "FAILED"
                            ? "TIS chưa thể hoàn tất lần chấm"
                            : result.aiEligible
                              ? "Nhận đánh giá Speaking từ TIS"
                              : "Chưa có nhận xét từ AI"}
                    </h3>
                  </div>

                  <p>
                    {!result.resultVisible
                      ? "Giáo viên hoặc khóa học sẽ mở kết quả khi đến thời điểm phù hợp."
                      : pending
                        ? "Bạn có thể rời trang; kết quả sẽ tự cập nhật khi bốn tiêu chí IELTS được xử lý xong."
                        : insufficientData
                          ? "Hệ thống chưa nhận được đủ lời nói rõ ràng. Kết quả không bị gán điểm 0; hãy thực hiện lại bài nói khi thuận tiện."
                        : evaluation?.status === "FAILED"
                          ? "File ghi âm hoặc dịch vụ AI gặp lỗi. Bạn có thể gửi lại mà không tạo điểm giả."
                          : result.aiEligible
                            ? "TIS nghe toàn bộ audio và chấm bốn tiêu chí IELTS kèm gợi ý nâng Band 7.5+."
                            : "Bạn có thể nghe lại từng câu trả lời trong phần bài làm của mình."}
                  </p>

                  {(result.aiEligible || plan?.plan === "PRO") && <AiAssessmentAccessNotice attemptId={attemptId} skill="speaking" />}
              {result.resultVisible && !pending && !insufficientData && result.aiEligible ? (
                    <button
                      type="button"
                      onClick={() => void requestAi()}
                      disabled={requesting}
                      className={styles.aiUpgradeBtn}
                    >
                      {requesting ? <SpinnerGap size={15} className={styles.spinIcon} /> : <Sparkle size={15} weight="fill" />}
                      <span>{requesting ? "Đang gửi bài..." : "Nhờ TIS chấm bài"}</span>
                    </button>
                  ) : (
                    <span className={styles.aiScopeLine}>
                      Phạm vi chấm AI: Phát âm · Ngữ pháp · Từ vựng · Độ trôi chảy · Nâng cấp 7.5+
                    </span>
                  )}
                </div>
              )}
            </div>

            {result.resultVisible && !pending && !aiCompleted && !insufficientData && !result.aiEligible && plan?.plan === "PRO" && <PlanFeatureLink feature="speaking" />}

            <section className={styles.teacherSection}>
              <span className={styles.teacherLabel}>Giáo viên chấm bài</span>
              {!result.resultVisible ? (
                <p>Kết quả giáo viên sẽ hiển thị khi khóa học mở quyền xem.</p>
              ) : evaluation?.teacherStatus === "PUBLISHED" ? (
                <>
                  <strong>Overall {evaluation.overallBandTeacher?.toFixed(1)}</strong>
                  <div className={styles.teacherCriteria}>
                    <span>Fluency <b>{evaluation.fluencyBandTeacher?.toFixed(1)}</b></span>
                    <span>Lexical <b>{evaluation.lexicalBandTeacher?.toFixed(1)}</b></span>
                    <span>Grammar <b>{evaluation.grammarBandTeacher?.toFixed(1)}</b></span>
                    <span>Pronunciation <b>{evaluation.pronunciationBandTeacher?.toFixed(1)}</b></span>
                  </div>
                  <p>{evaluation.teacherFeedback || "Giáo viên đã công bố điểm."}</p>
                </>
              ) : (
                <p>
                  {evaluation?.teacherStatus === "REVIEWED"
                    ? "Giáo viên đã lưu bản chấm. Điểm sẽ hiện sau khi công bố."
                    : "Bài của bạn đang chờ giáo viên lựa chọn và chấm."}
                </p>
              )}
            </section>
          </aside>
        </div>
      </main>
    </div>
    </AttemptAnnotationsProvider>
  );
}
