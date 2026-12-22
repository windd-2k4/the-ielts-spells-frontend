"use client";

import { PlanFeatureLink } from "@/features/student-plans/PlanFeatureLink";

import type {
  IeltsSkill,
  PageResponse,
  PracticeProgressFilter,
  SpeakingSessionVariant,
  StudentPracticeCatalogItem,
  TestCollectionCover,
} from "@ielts/contracts";
import {
  ArrowLeft,
  ArrowCounterClockwise,
  ArrowRight,
  BookOpenText,
  Broadcast,
  CaretDown,
  ChartBar,
  ChartLineUp,
  Check,
  CheckCircle,
  CircleNotch,
  ClockCountdown,
  FunnelSimple,
  Headphones,
  MagnifyingGlass,
  Microphone,
  PencilCircle,
  PencilSimpleLine,
  Play,
  Robot,
  SpeakerHigh,
  Sparkle,
  WarningCircle,
  Waves,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import Image from "next/image";
import { FormEvent, Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PracticeCoverImage } from "@/features/practice/PracticeCoverImage";
import { readCachedStudentPreferences } from "@/features/student-hub/studentPortalPreferences";
import { getAllIntensiveCatalog, getPracticeCatalog, getPracticeCollectionCovers } from "@/features/practice/practiceApi";
import { intensiveSessionNumber } from "@/features/practice/intensiveSessions";
import { questionTypeOption, questionTypesBySkill } from "@/features/practice/questionTypeCatalog";
import { getReadingAttempt, startOrResumeSelfPractice } from "@/features/reading/readingApi";
import { getWritingAttempt, startOrResumeWritingSelfPractice } from "@/features/writing/writingApi";
import { getSpeakingAttempt, startOrResumeSpeakingSelfPractice } from "@/features/speaking/speakingApi";
import styles from "./StudentPracticePage.module.css";
import { apiFetch } from "@/lib/api";
import type { StudentAccessPlan } from "@ielts/contracts";

const skills = [
  { id: "READING", label: "Reading", icon: BookOpenText },
  { id: "LISTENING", label: "Listening", icon: Headphones },
  { id: "WRITING", label: "Writing", icon: PencilSimpleLine },
  { id: "SPEAKING", label: "Speaking", icon: Microphone },
] as const;

const practiceCollections = [
  { id: "INTENSIVE", title: "Đề Intensive Listening Reading", image: "/images/practice/reading-orbit-book.png", badge: "INTENSIVE" },
  { id: "FREE", title: "Final Test", image: "/images/practice/listening-orbit-headphones.png", badge: "FINAL TEST" },
  { id: "VOL", title: "Đề Vol", image: "/images/practice/reading-orbit-book.png", badge: "VOL" },
] as const;

type PracticePlayerMode = "PRACTICE" | "EXAM" | "AI_EXAMINER";

const AI_EXAMINER_ENABLED = process.env.NEXT_PUBLIC_AI_SPEAKING_EXAMINER_ENABLED === "true";
const AI_EXAMINER_PART_2_ENABLED = process.env.NEXT_PUBLIC_AI_SPEAKING_PART_2_ENABLED === "true";
const AI_EXAMINER_PART_3_ENABLED = process.env.NEXT_PUBLIC_AI_SPEAKING_PART_3_ENABLED === "true";
const AI_EXAMINER_FORECAST_ENABLED = process.env.NEXT_PUBLIC_AI_SPEAKING_FORECAST_ENABLED === "true";

function requestedSpeakingVariant(value: string | null): SpeakingSessionVariant {
  return value === "PART_1" || value === "PART_2" || value === "PART_3" ? value : "FULL_MOCK";
}

const statusOptions: Array<{ value: PracticeProgressFilter; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "NOT_STARTED", label: "Chưa làm" },
  { value: "IN_PROGRESS", label: "Đang làm" },
  { value: "COMPLETED", label: "Đã hoàn thành" },
];

const formats: Record<IeltsSkill, Array<{ value: string; label: string }>> = {
  READING: [
    { value: "ALL", label: "Tất cả dạng Reading" },
    { value: "PASSAGE_1", label: "Passage 1" },
    { value: "PASSAGE_2", label: "Passage 2" },
    { value: "PASSAGE_3", label: "Passage 3" },
    { value: "FULL", label: "Full Reading" },
  ],
  LISTENING: [
    { value: "ALL", label: "Tất cả dạng Listening" },
    { value: "SECTION_1", label: "Section 1" },
    { value: "SECTION_2", label: "Section 2" },
    { value: "SECTION_3", label: "Section 3" },
    { value: "SECTION_4", label: "Section 4" },
    { value: "FULL", label: "Full Listening" },
  ],
  WRITING: [
    { value: "ALL", label: "Tất cả dạng Writing" },
    { value: "TASK_1", label: "Task 1" },
    { value: "TASK_2", label: "Task 2" },
    { value: "FULL", label: "Full Writing" },
  ],
  SPEAKING: [
    { value: "ALL", label: "Tất cả dạng Speaking" },
    { value: "PART_1", label: "Part 1" },
    { value: "PART_2", label: "Part 2" },
    { value: "PART_3", label: "Part 3" },
    { value: "FULL", label: "Full Speaking" },
  ],
};

const emptyPage: PageResponse<StudentPracticeCatalogItem> = {
  content: [], page: 0, size: 24, totalElements: 0, totalPages: 0, first: true, last: true,
};

type ResumePrompt = {
  item: StudentPracticeCatalogItem;
  attemptId: string;
  answeredCount: number;
  remainingSeconds: number;
};

function isSkill(value: string | null): value is IeltsSkill {
  return skills.some((skill) => skill.id === value);
}

function isProgress(value: string | null): value is PracticeProgressFilter {
  return statusOptions.some((option) => option.value === value);
}

export default function StudentPracticePage() {
  return (
    <Suspense fallback={<PracticePageSkeleton />}>
      <PracticeRoute />
    </Suspense>
  );
}

function PracticeRoute() {
  const searchParams = useSearchParams();
  const skillParam = searchParams.get("skill");
  return isSkill(skillParam) ? <PracticeCatalog skill={skillParam} /> : <PracticeLanding />;
}

const landingDetails = {
  READING: {
    icon: BookOpenText,
    code: "01",
    status: "SẴN SÀNG",
    label: "Reading",
    description: "Mở các bài Reading đã được giao trong khóa học của bạn.",
    eyebrow: "READ · UNDERSTAND · MASTER",
    features: [
      { icon: ClockCountdown, label: "Đề thi bám sát format thật" },
      { icon: ChartLineUp, label: "Có chấm điểm và phân tích" },
      { icon: CheckCircle, label: "Luyện tập linh hoạt" },
    ],
  },
  LISTENING: {
    icon: Headphones,
    code: "02",
    status: "SẴN SÀNG",
    label: "Listening",
    description: "Luyện nghe theo Part 1-4 bám sát định dạng bài thi thật.",
    eyebrow: "LISTEN · FOLLOW · COMPREHEND",
    features: [],
  },
  WRITING: {
    icon: PencilCircle,
    code: "03",
    status: "SẴN SÀNG",
    label: "Writing",
    description: "Luyện Task 1, Task 2 và nhận phản hồi theo tiêu chí IELTS.",
    eyebrow: "WRITE · REFINE · PROGRESS",
    features: [],
  },
  SPEAKING: {
    icon: Microphone,
    code: "04",
    status: "SẴN SÀNG",
    label: "Speaking",
    description: "Luyện nói theo chủ đề, ghi âm và theo dõi tiến bộ.",
    eyebrow: "SPEAK · RECORD · GAIN CONFIDENCE",
    features: [],
  },
} as const;

const landingCardClasses = {
  READING: styles.landingReading,
  LISTENING: styles.landingListening,
  WRITING: styles.landingWriting,
  SPEAKING: styles.landingSpeaking,
};

function PracticeLanding() {
  const [defaultSkill, setDefaultSkill] = useState<IeltsSkill>("READING");

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setDefaultSkill(readCachedStudentPreferences().defaultPracticeSkill);
  }, []);

  const orderedSkills = [...skills].sort((a, b) =>
    a.id === defaultSkill ? -1 : b.id === defaultSkill ? 1 : 0,
  );

  return (
    <main className={styles.landingPage}>
      <section className={styles.landingSkillGrid} aria-label="Chọn kỹ năng luyện đề">
        {orderedSkills.map((skill) => {
          const detail = landingDetails[skill.id];
          const Icon = detail.icon;
          const isDefaultSkill = skill.id === defaultSkill;
          return (
            <Link
              key={skill.id}
              href={`/student/practice?skill=${skill.id}`}
              className={`${styles.landingCard} ${landingCardClasses[skill.id]} ${styles.landingAvailableCard}`}
              aria-label={`Mở danh mục luyện IELTS ${detail.label}`}
            >
              <span className={styles.landingGlow} aria-hidden="true" />
              <div className={styles.landingCardTop}>
                <span className={styles.landingIconBox}><Icon size={24} weight="duotone" /></span>
                <span className={styles.landingStatus}>
                  <i aria-hidden="true" />
                  {isDefaultSkill ? "ƯU TIÊN MẶC ĐỊNH" : detail.status}
                </span>
                <span className={styles.landingModuleNumber} aria-hidden="true">{detail.code}</span>
              </div>

              <div className={styles.landingCopy}>
                <h2 className={styles.landingSkillName}>
                  <span className={styles.landingIelts}>IELTS</span>
                  {detail.label}
                </h2>
                <p className={styles.landingDescription}>{detail.description}</p>
              </div>

              <LandingArtwork skill={skill.id} />

              {skill.id === "READING" && detail.features.length ? (
                <ul className={styles.landingFeatureList} aria-label={`Điểm nổi bật của khu vực ${detail.label}`}>
                  {detail.features.map((feature) => {
                    const FeatureIcon = feature.icon;
                    return <li key={feature.label}><FeatureIcon size={17} weight="duotone" /><span>{feature.label}</span></li>;
                  })}
                </ul>
              ) : null}

              <div className={styles.landingCardFooter}>
                <span className={styles.landingMicroCopy}>{detail.eyebrow}</span>
                <span className={styles.landingAction}>
                  {`Bắt đầu ${detail.label}`}<ArrowRight size={16} weight="bold" />
                </span>
              </div>
            </Link>
          );
        })}
      </section>

      <footer className={styles.landingFooter}>
        <span />
        <em>Practice today.<br />Perform with confidence.</em>
        <small>READ / LISTEN<br />WRITE / SPEAK</small>
      </footer>
    </main>
  );
}

function LandingArtwork({ skill }: { skill: IeltsSkill }) {
  const artwork = {
    READING: {
      src: "/images/practice/reading-orbit-book.png",
      width: 1254,
      height: 1254,
      className: styles.landingReadingArt,
    },
    LISTENING: {
      src: "/images/practice/listening-orbit-headphones.png",
      width: 1536,
      height: 1024,
      className: styles.landingListeningArt,
    },
    WRITING: {
      src: "/images/practice/writing-orbit-pen.png",
      width: 1254,
      height: 1254,
      className: styles.landingWritingArt,
    },
    SPEAKING: {
      src: "/images/practice/speaking-orbit-microphone.png",
      width: 1254,
      height: 1254,
      className: styles.landingSpeakingArt,
    },
  } as const;
  const item = artwork[skill];

  return (
    <div className={`${styles.landingArtwork} ${item.className}`} aria-hidden="true">
      <Image
        className={styles.landingArtImage}
        src={item.src}
        alt=""
        width={item.width}
        height={item.height}
        sizes={skill === "READING" ? "(max-width: 900px) 62vw, 30vw" : "(max-width: 900px) 46vw, 20vw"}
        priority={skill === "READING"}
      />
    </div>
  );
}

function PracticeCatalog({ skill }: { skill: IeltsSkill }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const progressParam = searchParams.get("status");
  const progress: PracticeProgressFilter = isProgress(progressParam) ? progressParam : "ALL";
  const aiExaminerCatalog = AI_EXAMINER_ENABLED
    && skill === "SPEAKING"
    && searchParams.get("experience") === "AI_EXAMINER";
  const forecastCatalog = aiExaminerCatalog
    && AI_EXAMINER_FORECAST_ENABLED
    && searchParams.get("forecast") === "true";
  const requestedVariant = requestedSpeakingVariant(searchParams.get("variant"));
  const selectedVariant = forecastCatalog && requestedVariant === "FULL_MOCK" ? "PART_1" : requestedVariant;
  const typeParam = searchParams.get("type");
  const testType: "ALL" | "FULL_TEST" | "SINGLE_SKILL" = forecastCatalog
    ? "ALL"
    : aiExaminerCatalog ? "FULL_TEST"
    : typeParam === "FULL_TEST" || typeParam === "SINGLE_SKILL" ? typeParam : "ALL";
  const format = forecastCatalog ? "FORECAST" : searchParams.get("format") ?? "ALL";
  const availableQuestionTypes = questionTypesBySkill[skill];
  const selectedQuestionTypes = (searchParams.get("questionTypes") ?? "")
    .split(",")
    .filter((value) => availableQuestionTypes.some((item) => item.id === value));
  const catalogQuestionTypes = forecastCatalog
    ? [selectedVariant === "PART_1" ? "PERSONAL_QUESTIONS" : selectedVariant === "PART_2" ? "CUE_CARD" : "DISCUSSION"]
    : selectedQuestionTypes;
  const questionTypesKey = catalogQuestionTypes.join(",");
  const query = searchParams.get("q") ?? "";
  const collectionParam = searchParams.get("collection");
  const collection = collectionParam === "INTENSIVE" || collectionParam === "FREE" || collectionParam === "VOL" ? collectionParam : null;
  const sessionParam = searchParams.get("session");
  const selectedSession = collection === "INTENSIVE" && sessionParam !== null && /^\d{1,2}$/.test(sessionParam)
    ? Number(sessionParam) : null;
  const showSessionIndex = collection === "INTENSIVE" && selectedSession === null;
  const hasCatalogFilters = Boolean(query || progress !== "ALL" || selectedQuestionTypes.length
    || (!aiExaminerCatalog && (testType !== "ALL" || format !== "ALL")));
  const hasCollections = skill === "READING" || skill === "LISTENING";
  const showCollectionCards = hasCollections && !collectionParam && !hasCatalogFilters;
  const currentPage = Math.max(0, Number(searchParams.get("page") ?? "1") - 1 || 0);
  const [searchDraft, setSearchDraft] = useState(query);
  const [result, setResult] = useState(emptyPage);
  const [sessionCounts, setSessionCounts] = useState<Array<{ number: number; count: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [collectionCovers, setCollectionCovers] = useState<TestCollectionCover[]>([]);
  const [collectionCoverError, setCollectionCoverError] = useState("");
  const [startingId, setStartingId] = useState("");
  const [resumePrompt, setResumePrompt] = useState<ResumePrompt | null>(null);
  const [resumeError, setResumeError] = useState("");
  const [modePrompt, setModePrompt] = useState<{ item: StudentPracticeCatalogItem } | null>(null);
  const [selectedMode, setSelectedMode] = useState<PracticePlayerMode>("PRACTICE");
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [speakingMenuOpen, setSpeakingMenuOpen] = useState(false);
  const speakingMenuRef = useRef<HTMLDivElement>(null);
  const speakingButtonRef = useRef<HTMLButtonElement>(null);

  function updateParams(updates: Record<string, string | null>, resetPage = true) {
    const next = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (!value || value === "ALL") next.delete(key);
      else next.set(key, value);
    });
    if (resetPage) next.delete("page");
    const suffix = next.toString();
    router.replace(suffix ? `${pathname}?${suffix}` : pathname, { scroll: false });
  }

  useEffect(() => setSearchDraft(query), [query]);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 620px)");
    const syncFilterVisibility = () => setFiltersOpen(!mobile.matches);
    syncFilterVisibility();
    mobile.addEventListener("change", syncFilterVisibility);
    return () => mobile.removeEventListener("change", syncFilterVisibility);
  }, []);

  useEffect(() => {
    const closeOutside = (event: MouseEvent) => {
      if (speakingMenuRef.current && !speakingMenuRef.current.contains(event.target as Node)) {
        setSpeakingMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", closeOutside);
    return () => document.removeEventListener("mousedown", closeOutside);
  }, []);

  useEffect(() => {
    setSpeakingMenuOpen(false);
  }, [skill, aiExaminerCatalog]);

  useEffect(() => {
    if (!hasCollections) return;
    let active = true;
    void getPracticeCollectionCovers()
      .then((covers) => { if (active) { setCollectionCovers(covers); setCollectionCoverError(""); } })
      .catch(() => { if (active) setCollectionCoverError("Không tải được ảnh riêng của bộ đề. Đang hiển thị ảnh mặc định."); });
    return () => { active = false; };
  }, [hasCollections]);

  useEffect(() => {
    if (showCollectionCards) return;
    let active = true;
    setLoading(true);
    setError("");
    setResult(emptyPage);
    const request = collection === "INTENSIVE"
      ? getAllIntensiveCatalog({ skill, query: showSessionIndex ? "" : query,
          testType: showSessionIndex ? "ALL" : testType, format: showSessionIndex ? "ALL" : format,
          questionTypes: showSessionIndex ? [] : catalogQuestionTypes,
          progress: showSessionIndex ? "ALL" : progress })
          .then((items) => {
            const counts = new Map<number, number>();
            for (const item of items) {
              const number = intensiveSessionNumber(item) ?? 0;
              counts.set(number, (counts.get(number) ?? 0) + 1);
            }
            const sessions = [...counts].map(([number, count]) => ({ number, count }))
              .sort((a, b) => a.number === 0 ? 1 : b.number === 0 ? -1 : a.number - b.number);
            const filtered = showSessionIndex ? [] : items.filter((item) => (intensiveSessionNumber(item) ?? 0) === selectedSession);
            const start = currentPage * 24;
            const totalPages = Math.ceil(filtered.length / 24);
            return { sessions, page: { ...emptyPage, content: filtered.slice(start, start + 24),
              page: currentPage, totalElements: filtered.length, totalPages,
              first: currentPage === 0, last: currentPage + 1 >= totalPages } };
          })
      : getPracticeCatalog({ skill, query, testType, format, questionTypes: catalogQuestionTypes,
          progress, collection: collection ?? undefined, page: currentPage, size: 24 })
          .then((page) => ({ sessions: [], page }));
    void request
      .then((response) => {
        if (active) { setResult(response.page); setSessionCounts(response.sessions); }
      })
      .catch((failure) => {
        if (active) {
          setResult(emptyPage);
          setError(failure instanceof Error ? failure.message : "Không tải được danh mục luyện đề.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [collection, currentPage, format, progress, query, questionTypesKey, skill, testType,
    showCollectionCards, showSessionIndex, selectedSession]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    updateParams({ q: searchDraft.trim() || null, collection: collectionParam ?? (searchDraft.trim() ? "ALL_TESTS" : null) });
  }

  function toggleQuestionType(id: string) {
    const next = selectedQuestionTypes.includes(id)
      ? selectedQuestionTypes.filter((value) => value !== id)
      : [...selectedQuestionTypes, id];
    updateParams({ questionTypes: next.length ? next.join(",") : null });
  }

  async function start(item: StudentPracticeCatalogItem, mode: PracticePlayerMode = "PRACTICE") {
    const isReady = item.deliveryReady || item.skill === "SPEAKING";
    if (!isReady) return;
    const skillPath = item.skill.toLowerCase();
    setStartingId(item.testVersionId);
    setError("");
    try {
      if (item.systemTest) {
        const campaign = item.systemTest;
        const attempt = await apiFetch<{ attemptId: string }>(`/student/${skillPath}/assignments/${campaign.id}/attempts`, { method: "POST" });
        localStorage.setItem(`ielts_attempt_mode_${attempt.attemptId}`, "exam");
        router.push(`/student/${skillPath}/attempts/${attempt.attemptId}?mode=exam`);
        return;
      }
      if (mode === "AI_EXAMINER") {
        const access = await apiFetch<StudentAccessPlan>("/student/access-plan");
        if (access.plan !== "PRO") { router.push("/student/plans?feature=examiner"); return; }
        if (!access.features.SPEAKING_EXAMINER.available && !item.activeAttemptId) throw new Error("Bạn đã dùng hết lượt AI Speaking Examiner trong tuần. Xem quỹ lượt tại Gói học tập.");
      }
      if (item.activeAttemptId) {
        if (item.skill === "SPEAKING" && mode === "AI_EXAMINER") {
          localStorage.setItem(`ielts_speaking_mode_${item.activeAttemptId}`, "ai_examiner");
          localStorage.setItem(`ielts_speaking_variant_${item.activeAttemptId}`, selectedVariant);
          router.push(`/student/speaking/attempts/${item.activeAttemptId}/examiner?variant=${selectedVariant}`);
          return;
        }
        const attempt = item.skill === "WRITING"
          ? await getWritingAttempt(item.activeAttemptId)
          : item.skill === "SPEAKING"
          ? await getSpeakingAttempt(item.activeAttemptId)
          : await getReadingAttempt(item.activeAttemptId, skillPath);
        setResumeError("");
        setResumePrompt({
          item,
          attemptId: item.activeAttemptId,
          answeredCount: attempt.responses.length,
          remainingSeconds: attempt.remainingSeconds,
        });
        return;
      }
      const effectiveMode = mode;
      const isExam = effectiveMode === "EXAM";
      const querySuffix = isExam ? "?mode=exam" : "";
      if (item.skill === "WRITING") {
        const attempt = await startOrResumeWritingSelfPractice(item.testVersionId);
        if (typeof window !== "undefined") {
          localStorage.setItem(`ielts_attempt_mode_${attempt.attemptId}`, isExam ? "exam" : "practice");
          localStorage.setItem(`ielts_test_mode_${item.testVersionId}`, isExam ? "exam" : "practice");
        }
        router.push(`/student/writing/attempts/${attempt.attemptId}${querySuffix}`);
      } else if (item.skill === "SPEAKING") {
        const attempt = await startOrResumeSpeakingSelfPractice(item.testVersionId);
        if (typeof window !== "undefined") {
          localStorage.setItem(`ielts_speaking_mode_${attempt.attemptId}`, effectiveMode === "AI_EXAMINER" ? "ai_examiner" : "fixed_practice");
          if (effectiveMode === "AI_EXAMINER") localStorage.setItem(`ielts_speaking_variant_${attempt.attemptId}`, selectedVariant);
        }
        router.push(effectiveMode === "AI_EXAMINER"
          ? `/student/speaking/attempts/${attempt.attemptId}/examiner?variant=${selectedVariant}`
          : `/student/speaking/attempts/${attempt.attemptId}`);
      } else {
        const attempt = await startOrResumeSelfPractice(item.testVersionId, item.skill);
        if (typeof window !== "undefined") {
          localStorage.setItem(`ielts_attempt_mode_${attempt.attemptId}`, isExam ? "exam" : "practice");
          localStorage.setItem(`ielts_test_mode_${item.testVersionId}`, isExam ? "exam" : "practice");
        }
        router.push(`/student/${skillPath}/attempts/${attempt.attemptId}${querySuffix}`);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể bắt đầu đề này.");
    } finally {
      setStartingId("");
    }
  }

  async function restart() {
    if (!resumePrompt) return;
    const { item } = resumePrompt;
    const skillPath = item.skill.toLowerCase();
    setStartingId(item.testVersionId);
    setResumeError("");
    try {
      const savedMode = typeof window !== "undefined"
        ? (localStorage.getItem(`ielts_attempt_mode_${resumePrompt.attemptId}`) || localStorage.getItem(`ielts_test_mode_${item.testVersionId}`))
        : null;
      const speakingMode = typeof window !== "undefined"
        ? localStorage.getItem(`ielts_speaking_mode_${resumePrompt.attemptId}`)
        : null;
      const isExam = savedMode === "exam";
      const attempt = item.skill === "WRITING"
        ? await startOrResumeWritingSelfPractice(item.testVersionId, true)
        : item.skill === "SPEAKING"
        ? await startOrResumeSpeakingSelfPractice(item.testVersionId, true)
        : await startOrResumeSelfPractice(item.testVersionId, item.skill, true);
      let querySuffix = "";
      if (typeof window !== "undefined") {
        localStorage.setItem(`ielts_attempt_mode_${attempt.attemptId}`, isExam ? "exam" : "practice");
        localStorage.setItem(`ielts_test_mode_${item.testVersionId}`, isExam ? "exam" : "practice");
        if (isExam) querySuffix = "?mode=exam";
        if (item.skill === "SPEAKING") {
          localStorage.setItem(`ielts_speaking_mode_${attempt.attemptId}`, speakingMode === "ai_examiner" ? "ai_examiner" : "fixed_practice");
        }
      }
      setResumePrompt(null);
      router.push(item.skill === "SPEAKING" && speakingMode === "ai_examiner"
        ? `/student/speaking/attempts/${attempt.attemptId}/examiner?variant=${localStorage.getItem(`ielts_speaking_variant_${resumePrompt.attemptId}`) || "FULL_MOCK"}`
        : `/student/${skillPath}/attempts/${attempt.attemptId}${querySuffix}`);
    } catch (failure) {
      setResumeError(failure instanceof Error ? failure.message : "Không thể làm lại đề này.");
    } finally {
      setStartingId("");
    }
  }

  const currentSkill = skills.find((item) => item.id === skill) ?? skills[0];
  const CurrentSkillIcon = currentSkill.icon;
  const hasFilters = hasCatalogFilters;

  return (
    <main className={`${styles.page} ${styles[skill.toLowerCase()]} ${aiExaminerCatalog ? styles.aiExaminerPage : ""}`}>
      <header className={`${styles.hero} ${aiExaminerCatalog ? styles.aiHero : ""}`}>
        <div className={styles.heroMain}>
          <div className={styles.heroKicker}>
            <Link href="/student/practice" className={styles.backToSkills}><ArrowLeft size={15} /> Tất cả kỹ năng</Link>
            <span aria-hidden="true" />
            <p className={styles.eyebrow}>
              {aiExaminerCatalog ? <Robot size={14} weight="fill" /> : <Sparkle size={14} weight="fill" />}
              {aiExaminerCatalog ? "Phòng thi Giám khảo AI · 1-on-1 Simulation" : "Thư viện tự luyện"}
            </p>
          </div>
          <div className={styles.heroCopy}>
            <h1>{forecastCatalog ? "Luyện Speaking Forecast" : aiExaminerCatalog ? "AI Speaking Examiner" : <>Luyện đề <em>IELTS</em></>}</h1>
            <p>{aiExaminerCatalog
              ? forecastCatalog
                ? `Chọn bộ Forecast đã xuất bản và luyện riêng ${selectedVariant.replace("_", " ")} với giám khảo AI.`
              : selectedVariant === "PART_1"
                ? "Luyện riêng Part 1 với giám khảo AI và nhận đánh giá theo bốn tiêu chí."
                : selectedVariant === "PART_2"
                  ? "Luyện cue card, một phút chuẩn bị và bài nói dài Part 2 với giám khảo AI."
                  : selectedVariant === "PART_3"
                    ? "Luyện thảo luận Part 3, phát triển lập luận và nhận đánh giá theo bốn tiêu chí."
                : "Mô phỏng phòng thi thật 1-on-1 với giám khảo AI bản xứ. Đối thoại giọng nói trực tiếp trọn vẹn 3 Parts."
              : "Select a skill and practice published tests at your own pace."}</p>
          </div>
        </div>
        {aiExaminerCatalog ? (
          <div className={styles.aiHeroRight}>
            <div className={styles.aiHeroVisual} aria-hidden="true">
              <span className={styles.aiHeroRing} />
              <div className={styles.aiHeroOrb}>
                <Robot size={22} weight="fill" />
              </div>
              <div className={styles.aiHeroWaves}>
                <i /><i /><i /><i /><i />
              </div>
            </div>
            <div className={styles.metric} aria-label={`${result.totalElements} đề phù hợp`}>
              <span>Đang sẵn sàng</span>
              <strong>{loading ? "-" : result.totalElements}</strong>
              <small>đề phỏng vấn AI</small>
            </div>
          </div>
        ) : (
          <div className={styles.metric} aria-label={showCollectionCards ? "3 bộ đề" : showSessionIndex ? `${sessionCounts.length} Session` : `${result.totalElements} đề phù hợp`}>
            <span>Đang hiển thị</span>
            <strong>{showCollectionCards ? practiceCollections.length : loading ? "-" : showSessionIndex ? sessionCounts.length : result.totalElements}</strong>
            <small>{showCollectionCards ? "bộ đề" : showSessionIndex ? "Session" : `đề ${currentSkill.label}`}</small>
          </div>
        )}
      </header>

      <div className={styles.catalogNav}>
        <nav className={styles.skillTabs} aria-label="Chọn kỹ năng IELTS">
          {skills.map((item) => {
            const Icon = item.icon;
            const active = item.id === skill;
            if (item.id === "SPEAKING" && AI_EXAMINER_ENABLED) {
              const ActiveSpeakingIcon = aiExaminerCatalog ? Robot : Microphone;
              return (
                <div
                  key={item.id}
                  ref={speakingMenuRef}
                  className={`${styles.skillTabWrap} ${speakingMenuOpen ? styles.skillTabWrapOpen : ""}`}
                  onMouseEnter={() => setSpeakingMenuOpen(true)}
                  onMouseLeave={() => setSpeakingMenuOpen(false)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setSpeakingMenuOpen(false);
                      speakingButtonRef.current?.focus();
                    }
                    if (event.key === "ArrowDown" && !speakingMenuOpen) {
                      event.preventDefault();
                      setSpeakingMenuOpen(true);
                    }
                  }}
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                      setSpeakingMenuOpen(false);
                    }
                  }}
                >
                  <button
                    ref={speakingButtonRef}
                    type="button"
                    className={`${styles.skillTabTrigger} ${styles.speaking} ${aiExaminerCatalog ? styles.skillTabAiActive : ""}`}
                    aria-current={active ? "page" : undefined}
                    aria-haspopup="menu"
                    aria-expanded={speakingMenuOpen}
                    aria-controls="practice-speaking-mode-menu"
                    onClick={() => setSpeakingMenuOpen((open) => !open)}
                  >
                    <ActiveSpeakingIcon size={18} weight={active ? "fill" : "regular"} />
                    <span>{item.label}</span>
                    {active ? (
                      <em className={styles.skillTabModeBadge}>
                        {aiExaminerCatalog ? "AI Examiner" : "Thông thường"}
                      </em>
                    ) : null}
                    <CaretDown size={12} weight="bold" className={styles.skillTabCaret} />
                  </button>
                  {speakingMenuOpen ? (
                    <div id="practice-speaking-mode-menu" className={styles.skillDropdown} role="menu" aria-label="Chọn chế độ luyện Speaking">
                      <Link
                        href="/student/practice?skill=SPEAKING"
                        role="menuitem"
                        className={`${styles.skillDropdownItem} ${styles.skillDropdownItemNormal} ${active && !aiExaminerCatalog ? styles.skillDropdownItemCurrent : ""}`}
                        onClick={() => setSpeakingMenuOpen(false)}
                      >
                        <span className={styles.skillDropdownIcon}><Microphone size={17} weight="duotone" /></span>
                        <span className={styles.skillDropdownCopy}>
                          <strong>Luyện Speaking thông thường</strong>
                          <small>Tự luyện từng câu theo Part 1–3</small>
                        </span>
                        {active && !aiExaminerCatalog ? <Check size={15} weight="bold" className={styles.skillDropdownCheck} /> : null}
                      </Link>
                      <Link
                        href="/student/practice?skill=SPEAKING&type=FULL_TEST&experience=AI_EXAMINER"
                        role="menuitem"
                        className={`${styles.skillDropdownItem} ${styles.skillDropdownItemAi} ${aiExaminerCatalog ? styles.skillDropdownItemCurrent : ""}`}
                        onClick={() => setSpeakingMenuOpen(false)}
                      >
                        <span className={styles.skillDropdownIcon}><Robot size={17} weight="duotone" /></span>
                        <span className={styles.skillDropdownCopy}>
                          <strong>AI Speaking Examiner</strong>
                          <small>Phỏng vấn 1-on-1 với giám khảo AI</small>
                        </span>
                        {aiExaminerCatalog ? <Check size={15} weight="bold" className={styles.skillDropdownCheck} /> : null}
                      </Link>
                    </div>
                  ) : null}
                </div>
              );
            }
            return (
              <Link key={item.id} href={`/student/practice?skill=${item.id}${collection === "INTENSIVE" && (item.id === "READING" || item.id === "LISTENING") ? "&collection=INTENSIVE" : ""}`} className={styles[item.id.toLowerCase()]}
                aria-current={active ? "page" : undefined}>
                <Icon size={19} weight={active ? "fill" : "regular"} /><span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <section className={styles.statusBar} aria-label="Trạng thái làm đề" hidden={showSessionIndex}>
          {statusOptions.map((option) => (
            <button key={option.value} type="button" aria-pressed={progress === option.value}
              onClick={() => updateParams({ status: option.value })}>{option.label}</button>
          ))}
        </section>
      </div>

      {aiExaminerCatalog && <PlanFeatureLink feature="examiner" />}
      <div className={styles.workspace}>
        <aside className={`${styles.filters} ${showSessionIndex ? styles.filtersDisabled : ""}`}
          aria-label={`Bộ lọc ${currentSkill.label}`} inert={showSessionIndex}>
                    <button type="button" className={styles.filterHeading} aria-expanded={filtersOpen}
            aria-controls="practice-filter-options" onClick={() => setFiltersOpen((open) => !open)}>
            <FunnelSimple size={19} /><span><strong>Bộ lọc</strong><small>{currentSkill.label}{hasFilters ? " · đang áp dụng" : ""}</small></span>
            <CaretDown size={17} weight="bold" />
          </button>
          <div id="practice-filter-options" className={`${styles.filterBody} ${filtersOpen ? styles.filterBodyOpen : ""}`}>
            {aiExaminerCatalog ? <fieldset className={styles.examinerVariantGroup}>
              <legend><Robot size={15} weight="fill" /> Hình thức phỏng vấn AI</legend>
              <p>Chọn phạm vi bài phỏng vấn</p>
              <div className={styles.examinerVariantList}>
                <button type="button" aria-pressed={!forecastCatalog && selectedVariant === "FULL_MOCK"}
                  onClick={() => updateParams({ variant: "FULL_MOCK", forecast: null })}>
                  <span>Full Mock Test</span><small>Đủ 3 Part</small>
                </button>
                <button type="button" aria-pressed={!forecastCatalog && selectedVariant === "PART_1"}
                  onClick={() => updateParams({ variant: "PART_1", forecast: null })}>
                  <span>Part 1</span><small>Phỏng vấn ngắn</small>
                </button>
                <button type="button" disabled={!AI_EXAMINER_PART_2_ENABLED}
                  aria-pressed={!forecastCatalog && selectedVariant === "PART_2"}
                  onClick={() => updateParams({ variant: "PART_2", forecast: null })}>
                  <span>Part 2</span><small>{AI_EXAMINER_PART_2_ENABLED ? "Cue Card" : "Sắp có"}</small>
                </button>
                <button type="button" disabled={!AI_EXAMINER_PART_3_ENABLED}
                  aria-pressed={!forecastCatalog && selectedVariant === "PART_3"}
                  onClick={() => updateParams({ variant: "PART_3", forecast: null })}>
                  <span>Part 3</span><small>{AI_EXAMINER_PART_3_ENABLED ? "Thảo luận" : "Sắp có"}</small>
                </button>
                <button type="button" disabled={!AI_EXAMINER_FORECAST_ENABLED} aria-pressed={forecastCatalog}
                  onClick={() => updateParams({ forecast: "true", variant: selectedVariant === "FULL_MOCK" ? "PART_1" : selectedVariant })}>
                  <span>Forecast</span><small>{AI_EXAMINER_FORECAST_ENABLED ? "Bộ dự đoán" : "Sắp có"}</small>
                </button>
              </div>
              {forecastCatalog ? <div className={styles.forecastPartSelector} aria-label="Chọn Part Forecast">
                <button type="button" aria-pressed={selectedVariant === "PART_1"}
                  onClick={() => updateParams({ variant: "PART_1" })}>Part 1</button>
                <button type="button" disabled={!AI_EXAMINER_PART_2_ENABLED} aria-pressed={selectedVariant === "PART_2"}
                  onClick={() => updateParams({ variant: "PART_2" })}>Part 2</button>
                <button type="button" disabled={!AI_EXAMINER_PART_3_ENABLED} aria-pressed={selectedVariant === "PART_3"}
                  onClick={() => updateParams({ variant: "PART_3" })}>Part 3</button>
              </div> : null}
            </fieldset> : <fieldset>
              <legend>Cấu trúc đề</legend>
              {[{ value: "ALL", label: "Tất cả" }, { value: "SINGLE_SKILL", label: "Bài lẻ" }, { value: "FULL_TEST", label: "Full đề" }].map((option) => (
                <label key={option.value}><input type="radio" name="test-type" checked={testType === option.value}
                  onChange={() => updateParams({ type: option.value })} /><span>{option.label}</span></label>
              ))}
            </fieldset>}
            {!aiExaminerCatalog ? <fieldset>
              <legend>Dạng bài</legend>
              {formats[skill].map((option) => (
                <label key={option.value}><input type="radio" name="format" checked={format === option.value}
                  onChange={() => updateParams({ format: option.value })} /><span>{option.label}</span></label>
              ))}
            </fieldset> : null}
            {!forecastCatalog ? <fieldset className={styles.questionTypeGroup}>
              <legend>Dạng câu hỏi</legend>
              <p>Chọn một hoặc nhiều dạng</p>
              <div className={styles.questionTypeList}>
                {availableQuestionTypes.map((item) => {
                  const selected = selectedQuestionTypes.includes(item.id);
                  const ItemIcon = item.icon;
                  return (
                    <button key={item.id} type="button" className={styles.questionTypeButton}
                      aria-pressed={selected} onClick={() => toggleQuestionType(item.id)}>
                      <span className={styles.questionCheck}>{selected ? <Check size={12} weight="bold" /> : null}</span>
                      <span className={`${styles.questionTypeIcon} ${item.iconBg} ${item.iconColor}`}>
                        <ItemIcon size={14} weight="fill" />
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset> : null}
            {hasFilters ? <button type="button" className={styles.clearFilters}
              onClick={() => { setSearchDraft(""); updateParams({ q: null, type: null, format: null, status: null, questionTypes: null }); }}>Xóa bộ lọc</button> : null}
          </div>
        </aside>

        <div className={styles.results}>
          {!showSessionIndex ? <form className={styles.search} onSubmit={submitSearch} role="search">
            <MagnifyingGlass size={21} />
            <label className="sr-only" htmlFor="practice-search">Tìm theo tên hoặc mã đề</label>
            <input id="practice-search" value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)}
              placeholder={`Tìm đề ${currentSkill.label} theo tên, mã hoặc chủ đề`} />
            <button type="submit">Tìm kiếm</button>
          </form> : null}

          {hasCollections ? (
            <div className={styles.collectionNavigation}>
              <div>
                {showCollectionCards ? <strong>Chọn bộ đề</strong> : (
                  <button type="button" className={styles.collectionBack} onClick={() => updateParams(selectedSession !== null
                    ? { session: null, q: null, type: null, format: null, status: null, questionTypes: null }
                    : { collection: null, session: null, q: null, type: null, format: null, status: null, questionTypes: null })}>
                    <ArrowLeft size={15} /> {selectedSession !== null ? "Các Session" : "Các bộ đề"}
                  </button>
                )}
                {!showCollectionCards ? <span>{selectedSession !== null ? `Session ${selectedSession || "Khác"} · ${currentSkill.label}` : practiceCollections.find((entry) => entry.id === collection)?.title ?? "Tất cả đề"}</span> : null}
              </div>
              <button type="button" className={styles.collectionAll} aria-current={collectionParam === "ALL_TESTS" ? "page" : undefined}
                onClick={() => { setSearchDraft(""); updateParams({ collection: "ALL_TESTS", session: null, q: null, type: null, format: null, status: null, questionTypes: null }); }}>Xem tất cả đề <ArrowRight size={15} /></button>
            </div>
          ) : null}

          {showSessionIndex && !loading && !error ? (
            <div className={styles.sessionGrid} aria-label={`Các Session ${currentSkill.label}`}>
              {sessionCounts.map(({ number, count }) => (
                <Link key={number} className={styles.sessionCard}
                  href={`${pathname}?skill=${skill}&collection=INTENSIVE&session=${number}`}>
                  <span className={styles.sessionNumber}>{number ? String(number).padStart(2, "0") : "—"}</span>
                  <span className={styles.sessionCopy}><strong>{number ? `Session ${number}` : "Chưa xếp Session"}</strong>
                    <small>{count} đề {currentSkill.label}</small></span>
                </Link>
              ))}
            </div>
          ) : null}
          {showSessionIndex && !loading && !error && sessionCounts.length === 0 ? (
            <div className={styles.empty}>
              <CurrentSkillIcon size={42} weight="duotone" /><h2>Chưa có Session</h2>
              <p>Chưa có đề {currentSkill.label} nào trong bộ Intensive LR.</p>
            </div>
          ) : null}

          {showCollectionCards ? (
            <>
            {collectionCoverError ? <p role="alert" className={styles.error}>{collectionCoverError}</p> : null}
            <div className={styles.catalog} aria-label="Các bộ đề">
              {practiceCollections.map((entry) => (
                <Link key={entry.id} href={`${pathname}?skill=${skill}&collection=${entry.id}`}
                  className={`${styles.card} ${styles.collectionCard}`}>
                  <span className={`${styles.collectionArt} ${styles[`collectionArt${entry.id}`]}`}>
                    <Image src={entry.image} alt="" width={400} height={300} className={styles.collectionImage} sizes="(max-width: 820px) 100vw, 25vw" />
                    {collectionCovers.find((cover) => cover.collection === entry.id)?.imageUrl ? (
                      <PracticeCoverImage framed fileUrl={collectionCovers.find((cover) => cover.collection === entry.id)!.imageUrl}
                        alt="" className={styles.collectionCustomImage} />
                    ) : null}
                    <span className={styles.collectionBadge}>{entry.badge}</span>
                  </span>
                  <span className={styles.collectionCopy}>
                    <strong>{entry.title}</strong>
                    <ArrowRight size={18} weight="bold" aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
            </>
          ) : null}

          {!showCollectionCards && error ? <div className={styles.error} role="alert"><WarningCircle size={20} weight="fill" />{error}</div> : null}
          {!showCollectionCards && loading ? <CatalogSkeleton /> : null}
          {!showCollectionCards && !showSessionIndex && !loading && !error && result.content.length === 0 ? (
            <div className={styles.empty}>
              <CurrentSkillIcon size={42} weight="duotone" /><h2>Chưa có đề phù hợp</h2>
              <p>{forecastCatalog
                ? "Chưa có bộ Speaking Forecast nào được xuất bản cho Part đã chọn."
                : hasFilters ? "Hãy thử từ khóa hoặc bộ lọc khác." : `Chưa có đề ${currentSkill.label} nào được xuất bản trong danh mục tự luyện.`}</p>
              {hasFilters ? <button type="button" onClick={() => { setSearchDraft(""); updateParams({ q: null, type: null, format: null, status: null, questionTypes: null, collection: hasCollections ? "ALL_TESTS" : null }); }}>Xem tất cả đề</button> : null}
            </div>
          ) : null}
          {!showCollectionCards && !showSessionIndex && !loading && result.content.length > 0 ? (
            <div className={styles.catalog} aria-label={`Danh sách đề ${currentSkill.label}`}>
              {result.content.map((item) => (
                <PracticeCard
                  key={item.testVersionId}
                  item={item}
                  starting={startingId === item.testVersionId}
                  examinerMode={aiExaminerCatalog && !item.systemTest}
                  examinerVariant={selectedVariant}
                  onStart={(clickedItem) => {
                    if (clickedItem.systemTest) { void start(clickedItem); return; }
                    if (aiExaminerCatalog) {
                      void start(clickedItem, "AI_EXAMINER");
                      return;
                    }
                    if (clickedItem.activeAttemptId && clickedItem.skill !== "SPEAKING") {
                      void start(clickedItem, "PRACTICE");
                    } else {
                      setSelectedMode("PRACTICE");
                      setModePrompt({ item: clickedItem });
                    }
                  }}
                />
              ))}
            </div>
          ) : null}

          {!showCollectionCards && !showSessionIndex && !loading && result.totalPages > 1 ? (
            <nav className={styles.pagination} aria-label="Phân trang danh mục đề">
              <button type="button" disabled={result.first} onClick={() => updateParams({ page: String(result.page) }, false)}>Trang trước</button>
              <span>Trang {result.page + 1}/{result.totalPages}</span>
              <button type="button" disabled={result.last} onClick={() => updateParams({ page: String(result.page + 2) }, false)}>Trang sau</button>
            </nav>
          ) : null}
        </div>
      </div>
      {resumePrompt ? (
        <ResumeAttemptDialog
          prompt={resumePrompt}
          busy={startingId === resumePrompt.item.testVersionId}
          error={resumeError}
          onClose={() => { setResumePrompt(null); setResumeError(""); }}
          onContinue={() => {
            const speakingMode = typeof window !== "undefined"
              ? localStorage.getItem(`ielts_speaking_mode_${resumePrompt.attemptId}`)
              : null;
            if (resumePrompt.item.skill === "SPEAKING" && speakingMode === "ai_examiner") {
              const variant = localStorage.getItem(`ielts_speaking_variant_${resumePrompt.attemptId}`) || "FULL_MOCK";
              router.push(`/student/speaking/attempts/${resumePrompt.attemptId}/examiner?variant=${variant}`);
              return;
            }
            let modeSuffix = "";
            if (typeof window !== "undefined") {
              const savedMode = localStorage.getItem(`ielts_attempt_mode_${resumePrompt.attemptId}`) || localStorage.getItem(`ielts_test_mode_${resumePrompt.item.testVersionId}`);
              if (savedMode === "exam") {
                modeSuffix = "?mode=exam";
              }
            }
            router.push(`/student/${resumePrompt.item.skill.toLowerCase()}/attempts/${resumePrompt.attemptId}${modeSuffix}`);
          }}
          onRestart={() => void restart()}
        />
      ) : null}
      {modePrompt ? (
        <ModeSelectionDialog
          prompt={modePrompt}
          selectedMode={selectedMode}
          onSelectMode={setSelectedMode}
          onClose={() => setModePrompt(null)}
          onSubmit={() => {
            const target = modePrompt.item;
            setModePrompt(null);
            void start(target, selectedMode);
          }}
          busy={startingId === modePrompt.item.testVersionId}
        />
      ) : null}
    </main>
  );
}

function ResumeAttemptDialog({
  prompt,
  busy,
  error,
  onClose,
  onContinue,
  onRestart,
}: {
  prompt: ResumePrompt;
  busy: boolean;
  error: string;
  onClose: () => void;
  onContinue: () => void;
  onRestart: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const total = Math.max(1, prompt.item.totalItems);
  const answered = Math.min(prompt.answeredCount, total);
  const progress = Math.round((answered / total) * 100);
  const unit = prompt.item.skill === "WRITING" ? "task" : "câu";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={dialogRef} className={styles.resumeDialog} aria-labelledby="resume-attempt-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          if (!busy) onClose();
        }
      }}>
      <button type="button" className={styles.resumeClose} onClick={onClose} disabled={busy} aria-label="Đóng">
        <X size={19} />
      </button>
      <span className={styles.resumeIcon}><ClockCountdown size={30} weight="duotone" /></span>
      <p className={styles.resumeEyebrow}>Bài làm chưa hoàn thành</p>
      <h2 id="resume-attempt-title">Bạn muốn tiếp tục hay làm lại?</h2>
      <p className={styles.resumeTitle}>{prompt.item.title}</p>
      <div className={styles.resumeSummary}>
        <div><strong>{answered}/{total}</strong><span>{unit} đã làm</span></div>
        <div><strong>{remainingTime(prompt.remainingSeconds)}</strong><span>thời gian còn lại</span></div>
      </div>
      <div className={styles.resumeProgress} aria-label={`Đã hoàn thành ${progress}%`}>
        <span style={{ width: `${progress}%` }} />
      </div>
      <p className={styles.resumeHint}>Chọn tiếp tục để trở lại đúng tiến độ đã lưu. Làm lại sẽ kết thúc lượt hiện tại và bắt đầu một lượt mới.</p>
      {error ? <p className={styles.resumeError} role="alert"><WarningCircle size={18} weight="fill" />{error}</p> : null}
      <div className={styles.resumeActions}>
        <button type="button" className={styles.restartButton} onClick={onRestart} disabled={busy}>
          {busy ? <CircleNotch size={18} className={styles.spin} /> : <ArrowCounterClockwise size={18} />}
          {busy ? "Đang tạo lượt mới" : "Làm lại từ đầu"}
        </button>
        <button type="button" className={styles.continueButton} onClick={onContinue} disabled={busy} autoFocus>
          <Play size={17} weight="fill" />Tiếp tục làm bài
        </button>
      </div>
    </dialog>
  );
}

function PracticePreviewMockup() {
  return (
    <svg width="100%" height="100%" viewBox="0 0 280 140" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <rect width="280" height="140" fill="#faf8f5" />
      <rect x="0" y="0" width="280" height="20" fill="#ffffff" />
      <circle cx="16" cy="10" r="4" fill="#f97316" />
      <rect x="26" y="8" width="60" height="4" rx="2" fill="#e2e8f0" />
      <rect x="26" y="8" width="24" height="4" rx="2" fill="#f97316" />
      <rect x="210" y="6" width="24" height="8" rx="4" fill="#ffedd5" />
      <rect x="240" y="6" width="28" height="8" rx="4" fill="#f97316" />
      <rect x="12" y="28" width="120" height="100" rx="6" fill="#ffffff" stroke="#e2e8f0" />
      <rect x="20" y="36" width="50" height="6" rx="3" fill="#cbd5e1" />
      <rect x="20" y="48" width="104" height="4" rx="2" fill="#f1f5f9" />
      <rect x="20" y="56" width="96" height="4" rx="2" fill="#fef08a" />
      <rect x="20" y="64" width="100" height="4" rx="2" fill="#f1f5f9" />
      <rect x="20" y="76" width="40" height="14" rx="3" fill="#ecfdf5" stroke="#10b981" />
      <rect x="140" y="28" width="128" height="100" rx="6" fill="#ffffff" stroke="#e2e8f0" />
      <circle cx="152" cy="42" r="5" fill="#10b981" />
      <rect x="162" y="40" width="70" height="4" rx="2" fill="#94a3b8" />
      <circle cx="152" cy="60" r="3" stroke="#94a3b8" strokeWidth="1.5" />
      <rect x="162" y="58" width="80" height="4" rx="2" fill="#cbd5e1" />
      <circle cx="152" cy="74" r="3" stroke="#94a3b8" strokeWidth="1.5" />
      <rect x="162" y="72" width="65" height="4" rx="2" fill="#cbd5e1" />
      <rect x="148" y="104" width="112" height="14" rx="4" fill="#fff7ed" stroke="#fdba74" />
      <rect x="156" y="109" width="45" height="4" rx="2" fill="#ea580c" />
    </svg>
  );
}

function ExamPreviewMockup() {
  return (
    <svg width="100%" height="100%" viewBox="0 0 280 140" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <rect width="280" height="140" fill="#ffffff" />
      <rect x="0" y="0" width="280" height="18" fill="#1e293b" />
      <rect x="10" y="6" width="70" height="5" rx="2" fill="#ffffff" />
      <rect x="210" y="6" width="40" height="5" rx="2" fill="#94a3b8" />
      <rect x="14" y="26" width="252" height="84" rx="4" fill="#ffffff" stroke="#94a3b8" />
      <line x1="14" y1="44" x2="266" y2="44" stroke="#cbd5e1" strokeWidth="1" />
      <line x1="14" y1="62" x2="266" y2="62" stroke="#cbd5e1" strokeWidth="1" />
      <line x1="14" y1="80" x2="266" y2="80" stroke="#cbd5e1" strokeWidth="1" />
      <line x1="14" y1="98" x2="266" y2="98" stroke="#cbd5e1" strokeWidth="1" />
      <line x1="80" y1="26" x2="80" y2="110" stroke="#cbd5e1" strokeWidth="1" />
      <line x1="150" y1="26" x2="150" y2="110" stroke="#cbd5e1" strokeWidth="1" />
      <line x1="210" y1="26" x2="210" y2="110" stroke="#cbd5e1" strokeWidth="1" />
      <rect x="86" y="49" width="36" height="9" rx="2" fill="#ffffff" stroke="#000000" strokeWidth="1" />
      <rect x="156" y="67" width="36" height="9" rx="2" fill="#ffffff" stroke="#000000" strokeWidth="1" />
      <rect x="86" y="85" width="36" height="9" rx="2" fill="#ffffff" stroke="#000000" strokeWidth="1" />
      <rect x="0" y="118" width="280" height="22" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="1" />
      <rect x="10" y="125" width="22" height="8" rx="2" fill="#000000" />
      <rect x="36" y="127" width="140" height="4" rx="2" fill="#64748b" />
      <rect x="236" y="122" width="14" height="14" rx="2" fill="#0f172a" />
      <rect x="254" y="122" width="14" height="14" rx="2" fill="#0f172a" />
    </svg>
  );
}

function AiExaminerPreviewMockup() {
  return (
    <svg viewBox="0 0 280 140" role="img" aria-label="Xem trước phòng AI Speaking Examiner" width="100%" height="100%">
      <rect width="280" height="140" fill="#f7f5f4" />
      <rect width="280" height="24" fill="#ffffff" />
      <circle cx="17" cy="12" r="5" fill="#c85f78" />
      <rect x="30" y="8" width="56" height="7" rx="3.5" fill="#433c40" />
      <g fill="#ded7da">
        <rect x="124" y="9" width="22" height="5" rx="2.5" />
        <rect x="151" y="9" width="22" height="5" rx="2.5" />
        <rect x="178" y="9" width="22" height="5" rx="2.5" />
      </g>
      <rect x="35" y="38" width="210" height="48" rx="10" fill="#ffffff" stroke="#ded7da" />
      <rect x="54" y="49" width="48" height="5" rx="2.5" fill="#c85f78" opacity=".82" />
      <rect x="54" y="61" width="156" height="7" rx="3.5" fill="#292528" />
      <rect x="54" y="73" width="112" height="4" rx="2" fill="#b6acb1" />
      <rect x="75" y="97" width="130" height="29" rx="14.5" fill="#f7e5ea" stroke="#c85f78" />
      <circle cx="96" cy="111.5" r="8" fill="#c85f78" />
      <path d="M94 107.5v5a2 2 0 0 0 4 0v-5a2 2 0 0 0-4 0Zm-2 4.5a4 4 0 0 0 8 0M96 116v3" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="110" y="108.5" width="71" height="6" rx="3" fill="#814153" />
    </svg>
  );
}

function ModeSelectionDialog({
  prompt,
  selectedMode,
  onSelectMode,
  onClose,
  onSubmit,
  busy,
}: {
  prompt: { item: StudentPracticeCatalogItem };
  selectedMode: PracticePlayerMode;
  onSelectMode: (mode: PracticePlayerMode) => void;
  onClose: () => void;
  onSubmit: () => void;
  busy: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const examOnly = Boolean(prompt.item.systemTest);

  useEffect(() => {
    if (examOnly && selectedMode !== "EXAM") {
      onSelectMode("EXAM");
    }
  }, [examOnly, onSelectMode, selectedMode]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={styles.modeDialog}
      aria-labelledby="mode-selection-title"
      onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      onKeyDown={(e) => { if (e.key === "Escape" && !busy) { e.preventDefault(); onClose(); } }}
    >
      <div className={styles.modeHeader}>
        <span className={styles.modeTitleText}>
          [{prompt.item.title}] - {formatLabel(prompt.item)}
        </span>
        <button
          type="button"
          className={styles.modeCloseBtn}
          onClick={onClose}
          disabled={busy}
          aria-label="Đóng"
        >
          <X size={18} />
        </button>
      </div>

      <h3 id="mode-selection-title" className={styles.modeHeading}>
        Chọn cách luyện
      </h3>

      <div className={styles.modeGrid}>
        {/* Option 1: Giao diện Luyện tập */}
        <div
          role="button"
          tabIndex={examOnly ? -1 : 0}
          aria-disabled={examOnly || undefined}
          className={`${styles.modeCard} ${selectedMode === "PRACTICE" && !examOnly ? styles.modeCardSelected : ""}`}
          style={examOnly ? { opacity: 0.48, cursor: "not-allowed", filter: "grayscale(0.3)" } : undefined}
          onClick={() => { if (!examOnly) onSelectMode("PRACTICE"); }}
          onKeyDown={(e) => { if (!examOnly && (e.key === "Enter" || e.key === " ")) onSelectMode("PRACTICE"); }}
        >
          <div className={styles.modeCardPreview}>
            <PracticePreviewMockup />
          </div>
          <h4 className={styles.modeCardTitle}>
            Luyện tập có hướng dẫn
          </h4>
          <p className={styles.modeCardDesc}>
            {examOnly
              ? "Đề kiểm tra bắt buộc dùng giao diện thi thật."
              : "Công cụ hỗ trợ để bạn tự luyện theo từng câu."}
          </p>
        </div>

        {/* Option 2: Giao diện Thi thật */}
        <div
          role="button"
          tabIndex={0}
          className={`${styles.modeCard} ${selectedMode === "EXAM" ? styles.modeCardSelected : ""}`}
          onClick={() => onSelectMode("EXAM")}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSelectMode("EXAM"); }}
        >
          <span className={styles.modeBadgeExam}>Chuẩn thi máy</span>
          <div className={styles.modeCardPreview}>
            <ExamPreviewMockup />
          </div>
          <h4 className={styles.modeCardTitle}>
            Giao diện Thi thật
          </h4>
          <p className={styles.modeCardDesc}>
            Mô phỏng phòng thi máy chuẩn, hỗ trợ Highlight &amp; Review.
          </p>
        </div>

        {prompt.item.skill === "SPEAKING" && prompt.item.testType === "FULL_TEST" && AI_EXAMINER_ENABLED ? <div
          role="button"
          tabIndex={0}
          className={`${styles.modeCard} ${selectedMode === "AI_EXAMINER" ? styles.modeCardSelected : ""}`}
          onClick={() => onSelectMode("AI_EXAMINER")}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSelectMode("AI_EXAMINER"); }}
        >
          <span className={styles.modeBadgeAi}>Pro</span>
          <div className={styles.modeCardPreview}>
            <AiExaminerPreviewMockup />
          </div>
          <h4 className={styles.modeCardTitle}>AI Speaking Examiner</h4>
          <p className={styles.modeCardDesc}>Phỏng vấn ba phần bằng giọng nói, tự lưu tiến trình.</p>
        </div> : null}
      </div>

      {selectedMode === "AI_EXAMINER" && <PlanFeatureLink feature="examiner" />}
      <button
        type="button"
        className={styles.modeSubmitBtn}
        onClick={onSubmit}
        disabled={busy}
      >
        {busy ? <CircleNotch size={18} className={styles.spin} /> : null}
        <span>Bắt đầu làm bài</span>
      </button>
    </dialog>
  );
}

function remainingTime(seconds: number) {
  if (seconds <= 0) return "Đã hết giờ";
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `${minutes} phút`;
}

function PracticeCard({ item, starting, examinerMode, examinerVariant = "FULL_MOCK", onStart }: { item: StudentPracticeCatalogItem; starting: boolean; examinerMode?: boolean; examinerVariant?: SpeakingSessionVariant; onStart: (item: StudentPracticeCatalogItem) => void }) {
  const Icon = item.skill === "READING" ? BookOpenText : item.skill === "LISTENING" ? Headphones : item.skill === "WRITING" ? PencilSimpleLine : Microphone;
  const resume = Boolean(item.activeAttemptId);
  const systemTest = item.systemTest;
  const exhausted = !!systemTest && !resume && item.attemptsCount >= systemTest.maxAttempts;
  const coverUrl = typeof item.coverImage?.fileUrl === "string" ? item.coverImage.fileUrl : "";
  const visibleQuestionTypes = (item.questionTypes ?? []).slice(0, 3);
  const statusClass = resume ? styles.doing : item.attemptsCount > 0 ? styles.done : styles.ready;
  const statusLabel = resume
    ? examinerMode ? "Đang phỏng vấn AI" : "Đang làm"
    : item.attemptsCount > 0
      ? examinerMode ? "Đã thi xong" : "Đã làm"
      : examinerMode ? "Chưa thi" : "Chưa làm";
  return (
    <article className={`${styles.card} ${styles[item.skill.toLowerCase()]} ${examinerMode ? styles.examinerCard : ""} ${systemTest ? styles.systemTestCard : ""}`}>
      <div className={`${styles.cover} ${examinerMode ? styles.examinerCover : ""}`}>
        {examinerMode ? (
          <div className={styles.aiCoverGraphic} aria-hidden="true">
            <div className={styles.aiCoverGlow} />
            <div className={styles.aiCoverVoiceRings}>
              <span className={styles.aiCoverRing1} />
              <span className={styles.aiCoverRing2} />
            </div>
            <div className={styles.aiCoverAvatar}>
              <Robot size={38} weight="fill" className={styles.aiAvatarBot} />
              <div className={styles.aiWaveBars}>
                <i /><i /><i /><i /><i /><i /><i />
              </div>
            </div>
            <span className={styles.aiFormatBadge}>
              <Sparkle size={11} weight="fill" /> AI EXAMINER · {examinerVariant === "FULL_MOCK" ? "3 PARTS" : examinerVariant.replace("_", " ")}
            </span>
          </div>
        ) : (
          <>
            <div className={styles.coverFallback} aria-hidden="true">
              {item.skill === "SPEAKING" ? <Broadcast size={76} weight="duotone" /> : <ChartBar size={76} weight="duotone" />}
              <Icon size={34} weight="fill" />
            </div>
            {coverUrl ? <PracticeCoverImage fileUrl={coverUrl} alt={item.coverImage.altText || ""} className={styles.coverImage} /> : null}
            <span className={styles.format}>{systemTest ? "EXAM" : formatLabel(item)}</span>
          </>
        )}
        <span className={`${styles.cardStatus} ${statusClass}`}>{statusLabel}</span>
        {systemTest ? <span className={styles.systemTestBadge}><Sparkle size={12} weight="fill" aria-hidden="true" />Đề kiểm tra</span> : null}
      </div>
      <div className={styles.cardContent}>
        <h2 title={item.title}>{item.title}</h2>
        {systemTest?.instructions ? <p className={styles.systemTestNote}>{systemTest.instructions}</p> : null}
        {visibleQuestionTypes.length ? (
          <div className={styles.cardQuestionTypes} aria-label="Dạng câu hỏi trong đề">
            {visibleQuestionTypes.map((type) => {
              const option = questionTypeOption(item.skill, type);
              if (!option) return null;
              const TypeIcon = option.icon;
              return <span key={type}><TypeIcon size={12} weight="fill" />{option.label}</span>;
            })}
            {(item.questionTypes?.length ?? 0) > 3 ? <span>+{item.questionTypes.length - 3}</span> : null}
          </div>
        ) : examinerMode ? (
          <div className={styles.cardQuestionTypes} aria-label="Các phần thi trong đề">
            {examinerVariant === "FULL_MOCK" || examinerVariant === "PART_1" ? <span>Part 1: Interview</span> : null}
            {examinerVariant === "FULL_MOCK" || examinerVariant === "PART_2" ? <span>Part 2: Cue Card</span> : null}
            {examinerVariant === "FULL_MOCK" || examinerVariant === "PART_3" ? <span>Part 3: Discussion</span> : null}
          </div>
        ) : null}
      </div>
      <footer className={styles.cardFooter}>
        <span>{item.lastScore == null ? (item.attemptsCount > 0 ? `${item.attemptsCount} lượt đã thi` : examinerMode ? "Chưa có lượt thi" : "0 lượt đã làm") : `Điểm gần nhất: ${item.lastScore}`}</span>
        {(() => {
          const isReady = item.deliveryReady || item.skill === "SPEAKING";
          return (
            <button
              type="button"
              className={examinerMode ? styles.aiCardButton : undefined}
              disabled={starting || !isReady || exhausted}
              onClick={() => onStart(item)}
              title={!isReady ? "Trình làm bài cho kỹ năng này đang được hoàn thiện" : undefined}
            >
              {starting ? (
                <>
                  <CircleNotch size={17} className={styles.spin} />
                  <span>{examinerMode ? "Đang chuẩn bị..." : "Đang mở"}</span>
                </>
              ) : (
                <>
                  {examinerMode ? <Microphone size={15} weight="fill" /> : isReady ? <Play size={16} weight="fill" /> : <Sparkle size={16} />}
                  <span>{examinerMode ? (resume ? "Tiếp tục phỏng vấn" : "Vào phỏng vấn AI") : (exhausted ? "Đã hết lượt" : resume ? "Tiếp tục" : isReady ? "Bắt đầu" : "Sắp mở")}</span>
                  {isReady ? <ArrowRight size={14} weight="bold" /> : null}
                </>
              )}
            </button>
          );
        })()}
      </footer>
    </article>
  );
}
function formatLabel(item: StudentPracticeCatalogItem) {
  if (item.format && item.format !== item.testType) return item.format.replaceAll("_", " ");
  return item.testType === "FULL_TEST" ? `Full ${item.skill.toLowerCase()}` : "Bài lẻ";
}

function CatalogSkeleton() {
  return <div className={styles.catalog} aria-busy="true" aria-label="Đang tải danh mục đề">{Array.from({ length: 8 }, (_, index) => <div key={index} className={styles.skeleton} />)}</div>;
}

function PracticePageSkeleton() {
  return <main className={styles.page} aria-busy="true"><div className={styles.heroSkeleton} /><CatalogSkeleton /></main>;
}
