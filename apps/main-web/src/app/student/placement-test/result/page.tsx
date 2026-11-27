"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CaretRight,
  CircleNotch,
  ShareNetwork,
  Warning,
} from "@phosphor-icons/react";
import { useStudentSession } from "@/features/student-auth/StudentSessionProvider";
import { fetchCurrentPlacementTest } from "@/features/placement-test/placementTestApi";
import type { StudentPlacementTestRecord } from "@/features/placement-test/placementTestTypes";
import { PlacementStamp } from "@/features/placement-test/PlacementStamp";
import { PlacementReportSection } from "@/features/placement-test/PlacementReportSection";
import styles from "./PlacementResultPage.module.css";

export default function PlacementResultPage() {
  const router = useRouter();
  const { session } = useStudentSession();
  const studentId = session?.user?.id;
  const studentName = session?.user?.user_metadata?.full_name || "Học viên";

  const [placement, setPlacement] = useState<StudentPlacementTestRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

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
        <CircleNotch size={32} className="animate-spin text-[#894C5B]" />
      </div>
    );
  }

  if (!placement) return null;

  const estimatedOverall = placement.estimatedOverallBand;
  const targetBand = placement.targetBand;
  const isChallenging = estimatedOverall != null && estimatedOverall < targetBand - 0.5;

  const daysRemaining = placement.examDate
    ? Math.max(0, Math.ceil((new Date(placement.examDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : null;

  const studyHours = placement.studyHoursPerWeek;
  const bandText = (band?: number | null) => band == null ? "—" : band.toFixed(1);

  function handleShare() {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  const report = placement.detailedReport;

  return (
    <div className={styles.container}>
      {/* Top Header (Ảnh 5) */}
      <div className={styles.reportHeader}>
        <div className={styles.stampPosition}>
          <PlacementStamp type={isChallenging ? "CHALLENGING" : "FEASIBLE"} />
        </div>

        <span className={styles.topBrand}>
          The IELTS Spells Academic &middot; {new Date().toLocaleDateString("vi-VN")}
        </span>
        <h1 className={styles.reportTitle}>Báo cáo kết quả bài test</h1>
        <h2 className={styles.studentName}>{studentName}</h2>

        <p className={styles.reportDesc}>
          Dưới đây là bản phân tích trình độ dựa trên bài test đầu vào - bao gồm điểm ước lượng, đánh giá khả năng đạt target, phân tích lỗi chi tiết, và chiến lược ôn thi được thiết kế riêng cho bạn.
        </p>

        <button type="button" className={styles.shareBtn} onClick={handleShare}>
          <ShareNetwork size={16} weight="bold" />
          <span>{copied ? "Đã sao chép link!" : "Chia sẻ kết quả"}</span>
        </button>
      </div>

      {/* Score Overview Card (Ảnh 5) */}
      <div className={styles.scoreCard}>
        {/* Estimated Overall */}
        <div className={styles.scoreSide}>
          <div className={styles.scoreLabel}>Estimated overall band score</div>
          <div className={styles.estimatedOverallNumber}>{bandText(estimatedOverall)}</div>
          <div className={styles.skillsBreakdownGrid}>
            <div className={styles.skillPill}>
              <span>Reading</span>
              <span className={styles.skillPillVal}>
                {bandText(placement.estimatedReadingBand)}
              </span>
            </div>
            <div className={styles.skillPill}>
              <span>Listening</span>
              <span className={styles.skillPillVal}>
                {bandText(placement.estimatedListeningBand)}
              </span>
            </div>
            <div className={styles.skillPill}>
              <span>Writing</span>
              <span className={styles.skillPillVal}>
                {bandText(placement.estimatedWritingBand)}
              </span>
            </div>
            <div className={styles.skillPill}>
              <span>Speaking</span>
              <span className={styles.skillPillVal}>
                {bandText(placement.estimatedSpeakingBand)}
              </span>
            </div>
          </div>
        </div>

        <CaretRight size={28} weight="bold" className={styles.arrowBetween} />

        {/* Target Band */}
        <div className={styles.scoreSide}>
          <div className={styles.scoreLabel}>Target band</div>
          <div className={styles.targetBandNumber}>{bandText(targetBand)}</div>
          <div className={styles.targetMetaInfo}>
            <span>
              Số ngày còn lại: <strong>{daysRemaining == null ? "Chưa đặt lịch" : `${daysRemaining} ngày`}</strong>
            </span>
            <span>
              Thời gian học: <strong>{studyHours} giờ/tuần</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Feasibility Assessment (Ảnh 5) */}
      <section className={styles.feasibilitySection} aria-labelledby="feasibility-title">
        <h3 id="feasibility-title" className={styles.feasibilityTitle}>
          Đánh giá khả thi
        </h3>
        <div
          className={styles.feasibilityCallout}
          style={
            isChallenging
              ? { border: "1px solid #FEE2E2", background: "#FEF2F2" }
              : { border: "1px solid #D1FAE5", background: "#ECFDF5" }
          }
        >
          <Warning
            size={22}
            weight="fill"
            className={styles.calloutIcon}
            style={{ color: isChallenging ? "#EF4444" : "#10B981" }}
          />
          <div>
            <h4
              className={styles.calloutHeading}
              style={{ color: isChallenging ? "#991B1B" : "#065F46" }}
            >
              {estimatedOverall == null ? "Đang chờ dữ liệu chấm" : isChallenging ? "Mục tiêu thách thức" : "Mục tiêu khả thi nên có chiến lược"}
            </h4>
            <p
              className={styles.calloutText}
              style={{ color: isChallenging ? "#7F1D1D" : "#047857" }}
            >
              {estimatedOverall == null
                ? "Hệ thống chưa nhận đủ điểm của các phần thi. Không có band ước lượng nào được tự điền thay cho dữ liệu chấm thật."
                : isChallenging
                  ? `Band hiện tại (${estimatedOverall.toFixed(1)}) còn cách Band mục tiêu (${targetBand.toFixed(1)}). Hãy duy trì tối thiểu ${studyHours} giờ học mỗi tuần và ưu tiên các kỹ năng có band thấp nhất trong báo cáo.`
                  : `Band hiện tại (${estimatedOverall.toFixed(1)}) đã gần mục tiêu (${targetBand.toFixed(1)}). ${daysRemaining == null ? "Hãy đặt ngày thi để hệ thống tính nhịp học phù hợp." : `Bạn còn ${daysRemaining} ngày để duy trì nhịp học ổn định.`}`}
            </p>
          </div>
        </div>
      </section>

      {/* Detailed Analysis & Knowledge to Learn (Ảnh 6, 7, 8, 9, 10) */}
      <section aria-labelledby="detailed-title">
        <h3 id="detailed-title" className={styles.detailedSectionTitle}>
          Phân tích chi tiết &amp; Kiến thức cần học
        </h3>

        {report?.reading && <PlacementReportSection data={report.reading} defaultOpen={true} />}
        {report?.listening && <PlacementReportSection data={report.listening} />}
        {report?.writingTask1 && <PlacementReportSection data={report.writingTask1} />}
        {report?.writingTask2 && <PlacementReportSection data={report.writingTask2} />}
        {report?.speaking && <PlacementReportSection data={report.speaking} />}
        {!report && <p className={styles.reportDesc}>Chưa có phân tích chi tiết từ hệ thống chấm.</p>}
      </section>
    </div>
  );
}
