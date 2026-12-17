"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ChartBar,
  BookOpenText, Headphones, PencilLine, Microphone, CalendarCheck, ClockCountdown,
  CheckCircle,
  CircleNotch,
  Compass,
  MagnifyingGlass,
  ShareNetwork,
  Warning,
} from "@phosphor-icons/react";
import { useStudentSession } from "@/features/student-auth/StudentSessionProvider";
import { fetchCurrentPlacementTest } from "@/features/placement-test/placementTestApi";
import type {
  SkillReportSection,
  StudentPlacementTestRecord,
} from "@/features/placement-test/placementTestTypes";
import { PlacementReadingRoadmap } from "@/features/placement-test/PlacementReadingRoadmap";
import styles from "./PlacementResultPage.module.css";

import Link from "next/link";
import { MistakeGroups } from "./MistakeGroups";

const skillIcons = [BookOpenText, Headphones, PencilLine, Microphone];

function examStart(date?: string | null) {
  return Date.parse(`${date?.slice(0, 10)}T00:00:00+07:00`);
}

function ExamCountdown({ date }: { date?: string | null }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!date) return;
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [date]);
  const deadline = examStart(date);
  if (!Number.isFinite(deadline)) return <strong className={styles.metricVal}>Chưa đặt</strong>;
  const seconds = Math.ceil((deadline - now) / 1000);
  if (seconds <= 0) return <strong className={styles.metricVal}>{now - deadline < 86400000 ? "Hôm nay" : "Đã qua ngày thi"}</strong>;
  const digits = (n: number) => String(Math.floor(n) % 60).padStart(2, "0");
  return <strong role="timer" className={styles.countdown} title="Đếm ngược đến 0 giờ ngày thi (giờ Việt Nam)">
    {Math.floor(seconds / 86400)} ngày
    <span>{digits(seconds / 3600 % 24)}:{digits(seconds / 60)}:{digits(seconds)}</span>
  </strong>;
}

type ReportStep = "result" | "diagnosis" | "roadmap";

export default function PlacementResultPage() {
  const router = useRouter();
  const { session } = useStudentSession();
  const studentId = session?.user?.id;
  const studentName = session?.user?.user_metadata?.full_name || "Học viên";

  const [placement, setPlacement] = useState<StudentPlacementTestRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [step, setStep] = useState<ReportStep>("result");
  const [selectedSkill, setSelectedSkill] = useState<string>("");

  useEffect(() => {
    if (!studentId) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    void fetchCurrentPlacementTest(studentId)
      .then((data) => {
        if (!isMounted) return;
        if (!data) {
          router.replace("/student/placement-test");
          return;
        }
        if (data.status !== "COMPLETED") {
          router.replace("/student/placement-test/mocktest");
          return;
        }
        setPlacement(data);
      })
      .catch(() => {
        if (isMounted) router.replace("/student/placement-test");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [studentId, router]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <CircleNotch size={32} className="animate-spin text-[#C85F78]" />
      </div>
    );
  }

  if (!placement) return null;

  const estimatedOverall = placement.estimatedOverallBand;
  const targetBand = placement.targetBand;
  const isChallenging =
    estimatedOverall != null && targetBand != null && estimatedOverall < targetBand - 0.5;

  const deadline = examStart(placement.examDate);
  const daysRemaining = Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - Date.now()) / 86400000)) : null;
  const studyHours = placement.studyHoursPerWeek;
  const bandText = (band?: number | null) => (band == null ? "—" : band.toFixed(1));
  const gapValue =
    estimatedOverall != null && targetBand != null ? targetBand - estimatedOverall : null;

  const skillBars = [
    { name: "Reading", band: placement.estimatedReadingBand, accent: true },
    { name: "Listening", band: placement.estimatedListeningBand, accent: false },
    { name: "Writing", band: placement.estimatedWritingBand, accent: false },
    { name: "Speaking", band: placement.estimatedSpeakingBand, accent: false },
  ];

  const scoredSkills = skillBars.filter(
    (s): s is { name: string; band: number; accent: boolean } => s.band != null,
  );
  const minBand = scoredSkills.length ? Math.min(...scoredSkills.map((s) => s.band)) : null;
  const lowestSkillNames =
    minBand != null ? scoredSkills.filter((s) => s.band === minBand).map((s) => s.name) : [];

  const initials =
    studentName
      .trim()
      .split(/\s+/)
      .map((w: string) => w[0]?.toUpperCase())
      .filter(Boolean)
      .slice(-2)
      .join("") || "HV";

  const shortName = studentName.trim().split(/\s+/).slice(-2).join(" ");

  function handleShare() {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  const report = placement.detailedReport;
  const allReportSections: { key: string; label: string; data: SkillReportSection }[] = [
    report?.reading ? { key: "READING", label: "Reading", data: report.reading } : null,
    report?.listening ? { key: "LISTENING", label: "Listening", data: report.listening } : null,
    report?.writingTask1
      ? { key: "WRITING_T1", label: "Writing Task 1", data: report.writingTask1 }
      : null,
    report?.writingTask2
      ? { key: "WRITING_T2", label: "Writing Task 2", data: report.writingTask2 }
      : null,
    report?.speaking ? { key: "SPEAKING", label: "Speaking", data: report.speaking } : null,
  ].filter((x): x is { key: string; label: string; data: SkillReportSection } => x !== null);

  const activeSection =
    allReportSections.find((s) => s.key === selectedSkill) ?? allReportSections[0] ?? null;

  const attempts: Record<string, string | null | undefined> = {
    READING: placement.readingAttemptId, LISTENING: placement.listeningAttemptId,
    WRITING_T1: placement.writingT1AttemptId, WRITING_T2: placement.writingT2AttemptId,
    SPEAKING: placement.speakingAttemptId,
  };
  const skill = activeSection?.key.split("_")[0].toLowerCase();
  const attempt = activeSection && attempts[activeSection.key];
  const review = attempt ? `/student/${skill}/attempts/${encodeURIComponent(attempt)}` : null;
  const chartTop = 18;
  const chartBottom = 140;
  const chartHeight = chartBottom - chartTop;
  const barWidth = 49;
  const slotCenters = [88, 188, 288, 388];

  return (
    <div className={styles.container} data-placement-report="">
      <div className={styles.reportShell}>
        {/* Left Navigation Rail */}
        <aside className={styles.rail} aria-label="Điều hướng báo cáo">
          <div>
            <p className={styles.railLabel}>Báo cáo đầu vào</p>
            <nav className={styles.railNav} role="tablist" aria-label="Các phần báo cáo">
              {(
                [
                  ["result", "1", "Kết quả", ChartBar],
                  ["diagnosis", "2", "Chẩn đoán", MagnifyingGlass],
                  ["roadmap", "3", "Lộ trình", Compass],
                ] as const
              ).map(([id, num, label, StepIcon]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={step === id}
                  className={`${styles.railStep} ${step === id ? styles.railStepActive : ""}`}
                  onClick={() => setStep(id)}
                >
                  <span className={styles.stepBadge}>{num}</span>
                  <span className="flex-1">{label}</span>
                  <StepIcon size={16} weight={step === id ? "duotone" : "regular"} aria-hidden="true" />
                </button>
              ))}
            </nav>
          </div>

          <div className={styles.railFooter}>
            <div className={styles.studentRow}>
              <span className={styles.avatar} aria-hidden="true">
                {initials}
              </span>
              <div className={styles.studentInfo}>
                <strong title={studentName}>{studentName}</strong>
                <span>Học viên</span>
              </div>
            </div>
            <button type="button" className={styles.shareBtn} onClick={handleShare}>
              <ShareNetwork size={14} weight="bold" />
              <span>{copied ? "Đã sao chép link!" : "Chia sẻ kết quả"}</span>
            </button>
          </div>
        </aside>

        {/* Right Report Content */}
        <main className={styles.main}>
          {step === "result" && (
            <>
              <div>
                <div className={styles.statusLine}>
                  <CheckCircle size={15} weight="fill" aria-hidden="true" />
                  <span>Bài đánh giá đã hoàn thành</span>
                </div>
                <h1 className={styles.reportTitle}>{shortName}, đây là kết quả của bạn.</h1>
              </div>

              {/* Middle Split: Overall Band + 4-Skill Vertical Bar Chart */}
              <div className={styles.scoreSplit}>
                <div className={styles.overallCol}>
                  <div>
                    <span className={styles.overallEyebrow}>Overall Band</span>
                    <div className={styles.overallBig}>{bandText(estimatedOverall)}</div>
                    <span className={styles.overallSub}>Điểm đầu vào · Thang IELTS 9.0</span>
                  </div>

                  <div className={styles.targetRow}>
                    <div>
                      <strong>{bandText(targetBand)}</strong>
                      <span>Mục tiêu Overall</span>
                    </div>
                    {gapValue != null && (
                      <span className={styles.gapBadge}>
                        {gapValue > 0 ? `Còn ${gapValue.toFixed(1)} band` : "Đã đạt mục tiêu"}
                      </span>
                    )}
                  </div>
                </div>

                <div className={styles.chartCol}>
                  <div className={styles.chartHead}>
                    <h2>Kết quả từng kỹ năng</h2>
                    <span>· Band IELTS</span>
                  </div>

                  <svg
                    viewBox="0 0 460 170"
                    className={styles.barSvg}
                    role="img"
                    aria-label={skillBars.map(s => s.name + " " + bandText(s.band)).join(", ")}
                  >
                    <defs>
                      <linearGradient id="placementPrimaryBar" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#C85F78" />
                        <stop offset="100%" stopColor="#9C3F56" />
                      </linearGradient>
                      <linearGradient id="placementSoftBar" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#EBC5D0" />
                        <stop offset="100%" stopColor="#DDA5B6" />
                      </linearGradient>
                    </defs>
                    {[0, 3, 6, 9].map((tick) => {
                      const y = chartBottom - (tick / 9) * chartHeight;
                      return (
                        <g key={tick}>
                          <line x1="26" x2="444" y1={y} y2={y} className={styles.gridLine} />
                          <text x="16" y={y + 4} textAnchor="end" className={styles.axisLabel}>
                            {tick}
                          </text>
                        </g>
                      );
                    })}

                    {targetBand != null && (
                      <g>
                        <line
                          x1="26"
                          x2="444"
                          y1={chartBottom - (Math.max(0, Math.min(9, targetBand)) / 9) * chartHeight}
                          y2={chartBottom - (Math.max(0, Math.min(9, targetBand)) / 9) * chartHeight}
                          className={styles.targetLine}
                        />
                        <text
                          x="444"
                          y={chartBottom - (Math.max(0, Math.min(9, targetBand)) / 9) * chartHeight - 5}
                          textAnchor="end"
                          className={styles.targetLineLabel}
                        >
                          Mục tiêu {targetBand.toFixed(1)}
                        </text>
                      </g>
                    )}

                    {skillBars.map((sk, idx) => {
                      const cx = slotCenters[idx];
                      const Icon = skillIcons[idx];
                      const val = sk.band ?? 0;
                      const h = (Math.max(0, Math.min(9, val)) / 9) * chartHeight;
                      const y = chartBottom - h;
                      return (
                        <g key={sk.name}>
                          {sk.band != null && (
                            <rect
                              x={cx - barWidth / 2}
                              y={y}
                              width={barWidth}
                              height={Math.max(2, h)}
                              rx="7"
                              fill={sk.accent ? "url(#placementPrimaryBar)" : "url(#placementSoftBar)"}
                            />
                          )}
                          <text
                            x={cx}
                            y={sk.band != null ? y - 7 : chartBottom - 8}
                            textAnchor="middle"
                            className={styles.barValue}
                          >
                            {sk.band == null ? "—" : sk.band.toFixed(1)}
                          </text>
                          <Icon x={cx - 39} y={chartBottom + 7} size={16} weight="duotone" color="#c05270" />
                          <text x={cx + 8} y={chartBottom + 19} textAnchor="middle" className={styles.barName}>
                            {sk.name}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>

              {/* Bottom 3-Column Metrics */}
              <div className={styles.metricsStrip}>
                <div className={styles.metricItem}>
                  <span className={styles.metricLabel}><ClockCountdown weight="duotone" />Thời gian đến kỳ thi</span>
                  <ExamCountdown date={placement.examDate} />
                  <span className={styles.metricSub}>
                    {placement.examDate
                      ? new Date(placement.examDate).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
                      : "Cập nhật ngày thi trong cài đặt"}
                  </span>
                </div>

                <div className={styles.metricItem}>
                  <span className={styles.metricLabel}><CalendarCheck weight="duotone" />Kế hoạch học</span>
                  <strong className={styles.metricVal}>
                    {studyHours == null ? "Chưa đặt" : `${studyHours} giờ/tuần`}
                  </strong>
                  <span className={styles.metricSub}>Nhịp học đề xuất theo tuần</span>
                </div>

                <div className={styles.metricItem}>
                  <span className={styles.metricLabel}><Warning weight="fill" style={{ color: "#d58a20" }} />Kỹ năng thấp nhất</span>
                  <strong className={styles.metricValHighlight}>
                    {lowestSkillNames.length
                      ? `${lowestSkillNames.join(" & ")} · ${minBand!.toFixed(1)}`
                      : "Đang chờ dữ liệu"}
                  </strong>
                  <span className={styles.metricSub}>Xem gợi ý trong phần chẩn đoán</span>
                </div>
              </div>

              {/* Bottom Callout + Next Step CTA */}
              <div className={styles.bottomBar}>
                <div className={styles.bottomNote}>
                  <img
                    src="/images/spellie-v2/spellie_owl_teacher.webp"
                    width="42"
                    height="42"
                    alt=""
                  />
                  <div>
                    <strong>Spellie đã tổng hợp kết quả và kiến thức cần ưu tiên.</strong>
                    <span>Xem chẩn đoán chi tiết từng kỹ năng trước khi bắt đầu luyện tập.</span>
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.primaryCta}
                  onClick={() => setStep("diagnosis")}
                >
                  <span>Xem chẩn đoán</span>
                  <ArrowRight size={15} weight="bold" />
                </button>
              </div>
            </>
          )}

          {step === "diagnosis" && (
            <div className={styles.diagWrap}>
              <div className={styles.diagHeading}>
                <div><h1 className={styles.reportTitle}>Hiểu điểm mạnh và điểm yếu</h1>
                <p className={styles.reportSubtitle}>Phân tích dựa trên bài đánh giá đầu vào.</p></div>
                {review && <Link prefetch={false} href={review + "/result"} className={styles.secondaryCta}>
                  <BookOpenText size={17} weight="duotone" />Xem lại bài
                </Link>}
              </div>

              {allReportSections.length > 0 ? (
                <>
                  {/* 4-Skill Selector Matrix */}
                  <div className={styles.skillMatrix} role="tablist" aria-label="Chọn kỹ năng phân tích">
                    {allReportSections.map((sec) => {
                      const Icon = skillIcons[skillBars.findIndex(bar => sec.label.startsWith(bar.name))] ?? BookOpenText;
                      const isAct = activeSection?.key === sec.key;
                      return (
                        <button
                          key={sec.key}
                          type="button"
                          role="tab"
                          aria-selected={isAct}
                          className={`${styles.skillCell} ${isAct ? styles.skillCellActive : ""}`}
                          onClick={() => setSelectedSkill(sec.key)}
                        >
                          <span><Icon size={17} weight="duotone" aria-hidden />{sec.label}</span>
                          <strong>{sec.data.band.toFixed(1)}</strong>
                        </button>
                      );
                    })}
                  </div>

                  {activeSection && (
                    <>
                      <div className={styles.diagTopRow}>
                        <div className={styles.diagComment}>
                          <strong>Nhận xét chung</strong>
                          {activeSection.data.overallComment}
                        </div>

                        <section
                          className={styles.feasibilityCallout}
                          aria-labelledby="feasibility-title"
                          style={
                            isChallenging
                              ? { border: "1px solid #FECACA", background: "#FEF2F2" }
                              : { border: "1px solid #A7F3D0", background: "#ECFDF5" }
                          }
                        >
                          <Warning
                            size={18}
                            weight="fill"
                            className={styles.calloutIcon}
                            style={{ color: isChallenging ? "#EF4444" : "#10B981" }}
                          />
                          <div>
                            <h2
                              id="feasibility-title"
                              className={styles.calloutHeading}
                              style={{ color: isChallenging ? "#991B1B" : "#065F46" }}
                            >
                              {estimatedOverall == null
                                ? "Đang chờ dữ liệu chấm"
                                : targetBand == null
                                ? "Chưa thiết lập mục tiêu"
                                : isChallenging
                                ? "Mục tiêu thách thức"
                                : "Mục tiêu khả thi nên có chiến lược"}
                            </h2>
                            <p
                              className={styles.calloutText}
                              style={{ color: isChallenging ? "#7F1D1D" : "#047857" }}
                            >
                              {estimatedOverall == null
                                ? "Hệ thống chưa nhận đủ điểm của các phần thi. Không có band ước lượng nào được tự điền thay cho dữ liệu chấm thật."
                                : targetBand == null
                                ? "Chưa có band mục tiêu để so sánh. Hãy cập nhật mục tiêu học tập."
                                : isChallenging
                                ? `Band hiện tại (${estimatedOverall.toFixed(1)}) còn cách Band mục tiêu (${targetBand.toFixed(1)}). ${studyHours == null ? "Hãy thiết lập thời gian học mỗi tuần" : `Hãy duy trì tối thiểu ${studyHours} giờ học mỗi tuần`} và ưu tiên các kỹ năng có band thấp nhất trong báo cáo.`
                                : `Band hiện tại (${estimatedOverall.toFixed(1)}) đã gần mục tiêu (${targetBand.toFixed(1)}). ${daysRemaining == null ? "Hãy đặt ngày thi để hệ thống tính nhịp học phù hợp." : `Bạn còn ${daysRemaining} ngày để duy trì nhịp học ổn định.`}`}
                            </p>
                          </div>
                        </section>
                      </div>

                      {review && (skill === "reading" || skill === "listening") &&
                        <MistakeGroups key={review} skill={skill} attemptId={attempt!} review={review} />}
                      <div className={styles.criteriaGrid}>
                        {activeSection.data.criteriaAnalysis.map((item) => (
                          <article key={item.criterion} className={styles.criterionCard} data-priority={item.badge === "Sai nhiều nhất"}>
                            <div className={styles.criterionTop}>
                              <strong>{item.criterion}</strong>
                              {item.score != null && (
                                <span className={styles.criterionScore}>{item.score.toFixed(1)}</span>
                              )}
                            </div>
                            {item.score != null && (
                              <div className={styles.criterionBar} aria-hidden="true">
                                <i style={{ width: `${(Math.max(0, Math.min(9, item.score)) / 9) * 100}%` }} />
                              </div>
                            )}
                            {item.badge === "Sai nhiều nhất" && (
                              <span className={styles.badgeRed}>{item.badge}</span>
                            )}
                            {item.badge === "Sai khá nhiều" && (
                              <span className={styles.badgeYellow}>{item.badge}</span>
                            )}
                            <p className={styles.criterionFeedback}>{item.detailedFeedback}</p>
                          </article>
                        ))}
                      </div>

                      {activeSection.data.knowledgeToLearn.length > 0 && (
                        <div className={styles.knowledgeGrid}>
                          {activeSection.data.knowledgeToLearn.map((k) => (
                            <div key={k.title} className={styles.knowledgeCard}>
                              <strong>{k.title}</strong>
                              <p>{k.description}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </>
              ) : (
                <p className={styles.reportDesc}>Chưa có phân tích chi tiết từ hệ thống chấm.</p>
              )}

              <div className={styles.bottomBar}>
                <div className={styles.bottomNote}>
                  <img
                    src="/images/spellie-v2/spellie_owl_reading.webp"
                    width="38"
                    height="38"
                    alt=""
                  />
                  <div>
                    <strong>Học dựa trên kết quả thực tế</strong>
                    <span>Lộ trình hiện áp dụng cho Reading.</span>
                  </div>
                </div>
                <div className={styles.navBtns}>
                  <button
                    type="button"
                    className={styles.secondaryCta}
                    onClick={() => setStep("result")}
                  >
                    <ArrowLeft size={14} weight="bold" />
                    <span>Kết quả</span>
                  </button>
                  <button
                    type="button"
                    className={styles.primaryCta}
                    onClick={() => setStep("roadmap")}
                  >
                    <span>Xem lộ trình</span>
                    <ArrowRight size={15} weight="bold" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === "roadmap" && (
            <div className={styles.diagWrap}>
              <PlacementReadingRoadmap />
              <div className={styles.bottomBar}>
                <span className={styles.reportSubtitle}>
                  Bạn có thể quay lại xem chẩn đoán hoặc bắt đầu bài luyện ngay.
                </span>
                <button
                  type="button"
                  className={styles.secondaryCta}
                  onClick={() => setStep("diagnosis")}
                >
                  <ArrowLeft size={14} weight="bold" />
                  <span>Chẩn đoán</span>
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
