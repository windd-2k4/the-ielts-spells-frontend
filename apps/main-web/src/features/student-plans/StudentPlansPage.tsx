"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowClockwise, BookOpenText, ChartLineUp, CheckCircle, CircleNotch, ClipboardText, Clock, FolderOpen, Key, Microphone, PencilLine, Sparkle } from "@phosphor-icons/react";
import type { StudentPlanUpgradeRequest } from "@ielts/contracts";
import { apiFetch } from "@/lib/api";
import { useStudentPlan } from "./StudentPlanProvider";
import styles from "./StudentPlans.module.css";

const features = [
  { key: "SPEAKING_EXAMINER", name: "AI Speaking Examiner", detail: "Luyện phỏng vấn với giám khảo AI theo cấu trúc IELTS.", icon: Microphone },
  { key: "SPEAKING_EVALUATION", name: "AI Speaking", detail: "Nhận đánh giá và phản hồi cho bài nói đã nộp.", icon: Sparkle },
  { key: "WRITING_EVALUATION", name: "Writing Evaluation", detail: "Nhận đánh giá và gợi ý cải thiện bài viết.", icon: PencilLine },
] as const;
const comparison = [
  ["Học tập trong khóa đã ghi danh", "Theo quyền khóa học", "Theo quyền khóa học"],
  ["Luyện tập, bài tập và học liệu", "Theo quyền được cấp", "Theo quyền được cấp"],
  ...features.map(feature => [feature.name, "Không bao gồm", "Bao gồm"]),
  ["Quỹ lượt cho ba tính năng AI Pro", "Không bao gồm", "Mặc định 7 lượt/tuần dùng chung"],
];
const contextLabels: Record<string, string> = { examiner: "AI Speaking Examiner", speaking: "AI Speaking", writing: "Writing Evaluation" };
const formatDate = (value: string) => new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });

export function StudentPlansPage() {
  const { data, loading, error, refresh } = useStudentPlan();
  const search = useSearchParams();
  const [request, setRequest] = useState<StudentPlanUpgradeRequest | null>(null);
  const [requestLoading, setRequestLoading] = useState(true), [requestError, setRequestError] = useState("");
  const [sending, setSending] = useState(false), [retry, setRetry] = useState(0);
  const selectedFeature = search.get("feature") ?? "";
  const context = Object.hasOwn(contextLabels, selectedFeature) ? contextLabels[selectedFeature] : undefined;
  useEffect(() => {
    let current = true; setRequestLoading(true); setRequestError("");
    void apiFetch<{ request: StudentPlanUpgradeRequest | null }>("/student/access-plan/upgrade-request")
      .then(value => { if (current) setRequest(value.request); })
      .catch(value => { if (current) setRequestError(value instanceof Error ? value.message : "Không tải được trạng thái yêu cầu."); })
      .finally(() => { if (current) setRequestLoading(false); });
    return () => { current = false; };
  }, [retry]);
  async function submit() {
    if (sending || requestLoading || request?.status === "PENDING" || data?.plan !== "BASIC") return;
    setSending(true); setRequestError("");
    try {
      setRequest(await apiFetch<StudentPlanUpgradeRequest>("/student/access-plan/upgrade-request", { method: "POST" }));
    } catch (value) { setRequestError(value instanceof Error ? value.message : "Chưa gửi được yêu cầu. Bạn có thể thử lại."); }
    finally { setSending(false); }
  }
  const pro = data?.plan === "PRO";
  return <div className={styles.page}>
    <header className={styles.heading}>
      <div>
        <div className={styles.titleRow}><Link href="/student/practice" className={styles.back} aria-label="Góc luyện tập"><ArrowLeft size={19} /></Link><h1>Gói học tập</h1></div>
        <p>Chọn công cụ phù hợp để tiến bộ mỗi ngày.</p>
      </div>
      <div className={styles.headingActions}>
        {data && <span className={styles.currentBadge}>Gói hiện tại: <strong>{pro ? "Pro" : "Cơ bản"}</strong></span>}
        <Link href="/student/settings?tab=subscriptions" className={styles.settingsLink}>Khóa học của tôi<ArrowRight size={15} /></Link>
      </div>
    </header>
    {context && <p className={styles.context}><Sparkle size={15} />{context} là một trong ba quyền lợi của gói Pro.</p>}
    {loading ? <div className={styles.notice} role="status"><CircleNotch className={styles.spin} size={18} />Đang tải gói và số lượt của bạn…</div> : error || !data ? <div className={styles.error} role="alert"><p>{error || "Chưa tải được gói học tập."}</p><button onClick={refresh}><ArrowClockwise size={17} />Thử lại</button></div> : pro && <section className={styles.current} aria-label="Gói hiện tại">
      <span><Sparkle size={16} /><strong>{data.remainingThisWeek}</strong> / {data.weeklyLimit} lượt AI còn lại</span>
      <small>Đã dùng {data.usedThisWeek} lượt · Đặt lại {formatDate(data.resetsAt)} (giờ Việt Nam)</small>
    </section>}

    <section className={styles.plans} aria-label="Gói học tập và API cá nhân">
      <article className={styles.basic} aria-labelledby="basic-title">
        <div className={styles.planTop}>
          <div className={styles.planIdentity}><span className={styles.planIcon}><BookOpenText size={23} weight="duotone" /></span><h2 id="basic-title">Cơ bản</h2></div>
          {data?.plan === "BASIC" && <span className={styles.badge}>Đang sử dụng</span>}
        </div>
        <h3>Nền tảng cho nhịp học mỗi ngày</h3>
        <p className={styles.planIntro}>Học, luyện tập và theo dõi hành trình của bạn.</p>
        <span className={styles.neutralButton}>{data?.plan === "BASIC" ? "Gói hiện tại của bạn" : "Quyền học tập nền tảng"}</span>
        <div className={styles.price} aria-label="Gói Cơ bản: 0 đồng"><strong>0<span>đ</span></strong><small>Miễn phí</small></div>
        <p className={styles.offerNote}>Các quyền khóa học và học liệu do trung tâm cấp.</p>
        <ul className={styles.benefits}>
          <li><BookOpenText size={19} /><span>Học trong các khóa đã ghi danh</span></li>
          <li><ClipboardText size={19} /><span>Luyện tập và hoàn thành bài được giao</span></li>
          <li><FolderOpen size={19} /><span>Sử dụng học liệu theo quyền được cấp</span></li>
          <li><ChartLineUp size={19} /><span>Theo dõi kết quả học tập</span></li>
        </ul>
      </article>

      <article className={styles.pro} aria-labelledby="pro-title">
        <div className={styles.planTop}>
          <div className={styles.planIdentity}><span className={styles.planIcon}><Sparkle size={23} weight="duotone" /></span><h2 id="pro-title">Pro</h2></div>
          <span className={styles.badge}>{pro ? "Đang sử dụng" : "Giai đoạn phát triển"}</span>
        </div>
        <h3>Phản hồi AI, rõ hướng cải thiện</h3>
        <p className={styles.planIntro}>Giữ quyền học tập hiện có, thêm ba công cụ AI.</p>
        {pro ? <Link className={styles.primaryButton} href="/student/practice">Tiếp tục luyện tập<ArrowRight size={18} /></Link> : <button className={styles.primaryButton} onClick={() => void submit()} disabled={loading || !data || sending || requestLoading || Boolean(requestError) || request?.status === "PENDING"}>
          {sending ? <CircleNotch size={18} className={styles.spin} /> : request?.status === "PENDING" ? <Clock size={18} /> : <Sparkle size={18} weight="fill" />}
          {sending ? "Đang gửi yêu cầu…" : requestLoading ? "Đang kiểm tra yêu cầu…" : request?.status === "PENDING" ? "Đã yêu cầu · Chờ Admin" : "Yêu cầu nâng cấp Pro"}
        </button>}
        <div className={styles.price} aria-label="Gói Pro: giá tham khảo 19.000 đồng, hiện tại 0 đồng trong giai đoạn phát triển"><del>19.000đ</del><strong>0<span>đ</span></strong><span className={styles.freeBadge}>Miễn phí phát triển</span></div>
        <p className={styles.offerNote}>Miễn phí trong giai đoạn phát triển. Liên hệ để được cấp Pro.</p>
        <ul className={styles.benefits}>
          {features.map(feature => <li key={feature.key}><feature.icon size={20} /><span><strong>{feature.name}</strong><small>{feature.detail}</small></span></li>)}
        </ul>
        <div className={styles.quota}><Clock size={18} /><div><strong>{pro ? data.weeklyLimit : 7} lượt AI / tuần dùng chung</strong><p>{pro ? "Theo hạn mức được cấp" : "Hạn mức mặc định"} · Admin có thể điều chỉnh.</p></div></div>
      </article>
      <article className={styles.personal} aria-labelledby="personal-title">
        <div className={styles.planTop}>
          <div className={styles.planIdentity}><span className={styles.planIcon}><Key size={23} weight="duotone" /></span><h2 id="personal-title">API cá nhân</h2></div>
        </div>
        <h3>Dùng khóa AI của bạn</h3>
        <p className={styles.planIntro}>Chọn nhà cung cấp và kết nối bằng API key riêng.</p>
        <Link className={styles.primaryButton} href="/student/settings/ai-connections">Cấu hình API cá nhân<ArrowRight size={18} /></Link>
        <div className={styles.price}><strong>∞</strong><small>câu hỏi với Spellie</small></div>
        <p className={styles.offerNote}>Nhà cung cấp áp dụng hạn mức và phí riêng.</p>
        <ul className={styles.benefits}>
          <li><Sparkle size={20} /><span><strong>Spellie AI Tutor</strong><small>Trò chuyện bằng khóa riêng mà không trừ lượt hỏi của hệ thống.</small></span></li>
          <li><PencilLine size={20} /><span><strong>Writing Evaluation</strong><small>Chấm bài tự luyện với model hỗ trợ đề của bạn.</small></span></li>
          <li><Microphone size={20} /><span><strong>AI Speaking</strong><small>Nhận phản hồi cho bài nói tự luyện qua Gemini.</small></span></li>
        </ul>
        <div className={styles.quota}><Key size={18} /><div><strong>Tùy chọn theo từng tính năng</strong><p>Chuyển giữa khóa cá nhân và khóa hệ thống trong phần cài đặt.</p></div></div>
      </article>
    </section>

    <div aria-live="polite">
      {requestError && <div className={styles.error} role="alert"><p>{requestError}</p><button disabled={sending} onClick={() => setRetry(value => value + 1)}><ArrowClockwise size={17} />Thử lại trạng thái</button></div>}
      {!pro && request?.status === "PENDING" && <div className={styles.requestNotice} role="status"><CheckCircle size={23} weight="fill" /><div><strong>Yêu cầu nâng cấp đã được ghi nhận</strong><p>Gửi lúc {formatDate(request.requestedAt)}. Bạn vẫn có thể học và luyện tập trong khi chờ Admin xử lý.</p><button type="button" disabled={requestLoading} onClick={() => { setRetry(value => value + 1); refresh(); }}><ArrowClockwise size={16} />{requestLoading ? "Đang kiểm tra…" : "Kiểm tra trạng thái"}</button></div></div>}
      {!pro && request?.status === "REJECTED" && <p className={styles.notice}>Yêu cầu trước chưa được chấp thuận. Bạn có thể liên hệ trung tâm hoặc gửi yêu cầu mới.</p>}
    </div>
    <section className={styles.comparison} aria-labelledby="comparison-title"><h2 id="comparison-title">So sánh quyền lợi</h2><p>Pro bổ sung công cụ AI; quyền truy cập khóa học vẫn theo ghi danh.</p><div className={styles.tableScroll}><table><caption className={styles.srOnly}>Quyền lợi của hai gói học tập</caption><thead><tr><th scope="col">Quyền lợi</th><th scope="col">Cơ bản</th><th scope="col">Pro</th></tr></thead><tbody>{comparison.map(row => <tr key={row[0]}><th scope="row">{row[0]}</th><td>{row[1]}</td><td>{row[0].startsWith("Quỹ") && pro ? `${data.weeklyLimit} lượt/tuần dùng chung` : row[2]}</td></tr>)}</tbody></table></div></section>
    {pro && <section className={styles.usage} aria-label="Chi tiết lượt đã dùng">{features.map(feature => <div key={feature.key}><feature.icon size={20} /><span>{feature.name}</span><strong>{data.features[feature.key].used} lượt đã dùng</strong></div>)}</section>}
    <section className={styles.notes} aria-label="Cách tính lượt"><h2>Cách tính lượt AI</h2><p>Mỗi phiên hoặc bài làm tính một lượt. Thử lại cùng bài không trừ thêm. Speaking Examiner đã bao gồm phần chấm Speaking tự động. Đổi gói hoặc hạn mức không xóa số lượt đã dùng trong tuần.</p></section>
  </div>;
}
