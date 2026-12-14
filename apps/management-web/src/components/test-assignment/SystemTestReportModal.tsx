import { useEffect, useRef, useState } from "react";
import { ArrowClockwise, ChartBar, Eye, FileXls, SpinnerGap, Trophy, X } from "@phosphor-icons/react";
import type { PageResponse, SystemTestAssignment, SystemTestStudentResult } from "@ielts/contracts";
import { apiBlob, apiFetch } from "../../lib/api";
import { AttemptReviewScreen, type LearningAttempt } from "../student/StudentLearningInsights";

const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-outline-variant/50 px-3 text-xs font-bold transition hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-50";
const bestCell = "bg-primary/5 px-3 py-4 text-center";
const scoreLabel = (score: number | null, max: number | null) => score == null ? "—" : `${score}${max ? `/${max}` : ""}`;
const duration = (seconds: number | null) => seconds == null ? "—" : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
const dateLabel = (value: string) => new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

export function SystemTestReportModal({ assignment, onClose }: { assignment: SystemTestAssignment; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<PageResponse<SystemTestStudentResult> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [review, setReview] = useState<SystemTestStudentResult | null>(null);
  const sectionsCount = assignment.skill === "READING" ? 3 : assignment.skill === "LISTENING" ? 4 : 0;

  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    element?.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; element?.close(); opener?.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    let cancelled = false;
    setRows(null); setLoading(true); setError("");
    apiFetch<PageResponse<SystemTestStudentResult>>(`/admin/system-test-assignments/${assignment.id}/results?page=${page}&size=25`)
      .then(value => { if (!cancelled) setRows(value); })
      .catch(failure => { if (!cancelled) setError(failure instanceof Error ? failure.message : "Chưa tải được báo cáo."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [assignment.id, page, revision]);

  async function exportExcel() {
    if (exporting) return;
    setExporting(true); setExportError("");
    try {
      const blob = await apiBlob(`/admin/system-test-assignments/${assignment.id}/results.xlsx`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = `bao-cao-kiem-tra-${assignment.id}.xlsx`;
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) { setExportError(failure instanceof Error ? failure.message : "Chưa xuất được Excel."); }
    finally { setExporting(false); }
  }

  const reviewItem: LearningAttempt | null = review ? {
    id: review.attemptId, title: assignment.title, skill: assignment.skill, status: review.status,
    origin: "ASSIGNMENT", courseCode: null, courseName: null, attemptNo: review.attemptNo,
    startedAt: review.startedAt, submittedAt: review.submittedAt, lastActivityAt: review.submittedAt,
    score: review.score, maxScore: review.maxScore ?? 0, correctCount: 0, incorrectCount: 0,
    unansweredCount: 0, accuracy: null,
  } : null;

  return <dialog ref={dialog} aria-labelledby="system-report-title" onCancel={event => { event.preventDefault(); if (review) setReview(null); else onClose(); }}
    onKeyDownCapture={event => { if (review && event.key === "Escape" && !document.fullscreenElement) { event.preventDefault(); event.stopPropagation(); setReview(null); } }}
    onClick={event => { if (event.target === event.currentTarget) { const bounds = event.currentTarget.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose(); } }}
    className="m-auto max-h-[94dvh] w-[96vw] max-w-[1600px] overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface p-0 text-on-surface shadow-2xl backdrop:bg-on-background/45 backdrop:backdrop-blur-sm">
    <div className="flex max-h-[94dvh] flex-col">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant/35 p-4 sm:px-6">
        <div className="min-w-0 flex-1"><span className="flex items-center gap-2 text-xs font-bold text-primary"><ChartBar size={17} weight="duotone" />Báo cáo đề kiểm tra · {assignment.skill.charAt(0) + assignment.skill.slice(1).toLowerCase()}</span><h2 id="system-report-title" className="mt-1 text-lg font-extrabold">{assignment.title}</h2><p className="mt-1 text-xs text-on-surface-variant">Chỉ tính lượt đã nộp · {rows ? `${rows.totalElements} học viên` : "Đang tổng hợp"}</p></div>
        <button type="button" autoFocus className={button} aria-label="Đóng báo cáo" onClick={onClose}><X size={18} /></button>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/30 bg-surface-container-low/40 px-4 py-3 sm:px-6"><p className="flex items-center gap-2 text-xs text-on-surface-variant"><Trophy size={17} weight="duotone" className="text-primary" />Nhóm cột nền hồng thuộc lượt điểm cao nhất. Bằng điểm: ưu tiên lượt nhanh hơn.</p><div className="flex gap-2"><button type="button" className={button} disabled={loading} onClick={() => setRevision(value => value + 1)} aria-label="Tải lại báo cáo"><ArrowClockwise size={16} /></button><button type="button" className={`${button} border-primary/25 bg-primary/8 text-primary hover:bg-primary/15`} disabled={exporting || loading || !rows?.totalElements} onClick={() => void exportExcel()}>{exporting ? <SpinnerGap size={17} className="animate-spin" /> : <FileXls size={17} weight="duotone" />}{exporting ? "Đang xuất…" : "Xuất Excel"}</button></div></div>
      {exportError && <p role="alert" className="px-6 py-3 text-sm text-error">{exportError}</p>}
      {loading ? <div role="status" className="flex min-h-64 items-center justify-center gap-2 text-sm"><SpinnerGap size={22} className="animate-spin" />Đang tổng hợp báo cáo…</div> : error ? <div role="alert" className="space-y-3 p-8 text-center"><p className="text-sm text-error">{error}</p><button type="button" className={button} onClick={() => setRevision(value => value + 1)}>Thử lại</button></div> : !rows?.content.length ? <div className="p-10 text-center"><ChartBar size={34} className="mx-auto text-primary/50" /><h3 className="mt-3 font-bold">Chưa có học viên nộp bài</h3><p className="mt-1 text-sm text-on-surface-variant">Kết quả sẽ xuất hiện sau khi học viên hoàn thành và nộp bài.</p></div> : <div className="min-h-0 overflow-auto">
        <table className="w-full min-w-[1120px] border-separate border-spacing-0 text-left text-xs" aria-label="Kết quả học viên">
          <thead className="sticky top-0 z-20 bg-surface"><tr><th colSpan={3} className="border-b border-outline-variant/35 bg-surface-container-low px-4 py-2 font-semibold text-on-surface-variant">Tổng hợp các lượt đã nộp</th><th colSpan={sectionsCount + 4} className="border-b border-l border-primary/15 bg-primary/10 px-4 py-2 font-bold text-primary"><span className="inline-flex items-center gap-2"><Trophy size={15} weight="fill" />Lượt điểm cao nhất</span></th></tr>
          <tr>{["Học viên", "Số lượt làm", "Điểm trung bình", "Điểm cao nhất", "Thời gian", ...Array.from({ length: sectionsCount }, (_, index) => `${assignment.skill === "READING" ? "Passage" : "Part"} ${index + 1}`), "Câu sai / bỏ trống", "Hành động"].map((title, index) => <th scope="col" key={title} className={`whitespace-nowrap border-b border-outline-variant/35 px-3 py-3 font-bold ${index >= 3 ? "bg-primary/10 text-primary" : "bg-surface-container-low text-on-surface-variant"} ${index === 3 ? "border-l border-primary/15" : ""}`}>{title}</th>)}</tr></thead>
          <tbody>{rows.content.map(row => <tr key={row.studentId} className="[&>td]:border-b [&>td]:border-outline-variant/25">
            <td className="sticky left-0 z-10 min-w-44 bg-surface px-4 py-4"><strong className="block text-sm">{row.fullName}</strong><span className="mt-1 block text-[11px] text-on-surface-variant">{row.studentCode || "—"}</span></td>
            <td className="px-3 py-4 text-center font-bold">{row.attemptsCount}</td><td className="px-3 py-4 text-center font-bold">{scoreLabel(row.averageScore, row.maxScore)}</td>
            <td className={`${bestCell} border-l border-primary/15`}><strong className="whitespace-nowrap text-sm text-primary">{scoreLabel(row.score, row.maxScore)}</strong><span className="mt-1 block text-[10px] text-on-surface-variant">Lượt #{row.attemptNo}</span></td>
            <td className={`${bestCell} whitespace-nowrap`}><strong className="font-mono">{duration(row.durationSeconds)}</strong><span className="mt-1 block text-[10px] text-on-surface-variant">{dateLabel(row.submittedAt)}</span></td>
            {Array.from({ length: sectionsCount }, (_, index) => { const section = row.sections.find(item => item.sectionNo === index + 1); return <td key={index + 1} className={`${bestCell} whitespace-nowrap font-semibold`}>{row.score != null && section ? scoreLabel(section.score, section.maxScore) : "—"}</td>; })}
            <td className={`${bestCell} min-w-40 text-left`}>{row.score == null ? <span className="text-on-surface-variant">Chưa chấm</span> : row.wrongQuestions.length ? <><div className="flex flex-wrap gap-1">{(expanded.has(row.studentId) ? row.wrongQuestions : row.wrongQuestions.slice(0, 3)).map(number => <span key={number} className="rounded border border-primary/15 bg-surface px-1.5 py-0.5 font-mono text-primary">{number}</span>)}</div>{row.wrongQuestions.length > 3 && <button type="button" aria-expanded={expanded.has(row.studentId)} aria-label={`${expanded.has(row.studentId) ? "Thu gọn" : "Mở rộng"} câu sai của ${row.fullName}`} onClick={() => setExpanded(current => { const next = new Set(current); if (next.has(row.studentId)) next.delete(row.studentId); else next.add(row.studentId); return next; })} className="mt-1 min-h-9 text-[11px] font-bold text-primary underline underline-offset-2">{expanded.has(row.studentId) ? "Thu gọn" : `+${row.wrongQuestions.length - 3} câu`}</button>}</> : <span className="text-on-surface-variant">Không có</span>}</td>
            <td className={bestCell}><button type="button" className={`${button} whitespace-nowrap border-primary/20 bg-surface text-primary hover:bg-primary/10`} onClick={() => setReview(row)}><Eye size={16} />Xem bài làm cao nhất</button></td>
          </tr>)}</tbody>
        </table>
      </div>}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/30 px-4 py-3 text-xs text-on-surface-variant sm:px-6"><span>Điểm hiển thị theo thang điểm gốc của đề · Thời gian: phút:giây</span>{rows && <div className="flex items-center gap-3"><button type="button" className={button} disabled={loading || rows.first} onClick={() => setPage(value => value - 1)}>Trước</button><span>Trang {rows.page + 1}/{Math.max(1, rows.totalPages)}</span><button type="button" className={button} disabled={loading || rows.last} onClick={() => setPage(value => value + 1)}>Sau</button></div>}</footer>
    </div>
    {review && reviewItem && <AttemptReviewScreen studentId={review.studentId} item={reviewItem} onClose={() => setReview(null)} />}
  </dialog>;
}
