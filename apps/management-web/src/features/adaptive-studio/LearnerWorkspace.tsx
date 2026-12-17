import { adaptiveReasonText } from "@ielts/contracts";
import { hasReachedThreshold, isProvisional } from "@ielts/contracts";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { AdaptiveLearnerProfile } from "@ielts/contracts";
import { adaptiveQuestionLabels } from "@ielts/contracts";
import type { Page, StudentSummary, StudentDetail } from "../../academic-types";
import { apiFetch } from "../../lib/api";
import {
  base,
  studio,
  date,
  percent,
  statusLabels,
  useStudioData,
  type Graph,
  type MatrixState,
  type Evidence,
  type Decision,
} from "./studio";
import { DataState, Inspector, Pagination, Technical } from "./StudioUi";

export function LearnerWorkspace({
  graph,
  canManage,
  mode,
}: {
  graph: Graph;
  canManage: boolean;
  mode: "learners" | "evidence" | "recommendations";
}) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const learnerId = params.get("learnerId") ?? "";
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [matrixOrder, setMatrixOrder] = useState("evidence");
  const [view, setView] = useState<"matrix" | "analysis">(
    learnerId ? "analysis" : "matrix",
  );
  const students = useStudioData<Page<StudentSummary>>(
    `/admin/students?${new URLSearchParams({ q: query, page: String(page), size: "20" })}`,
  );
  const ids = students.data?.content.map((s) => s.id).join(",");
  const matrix = useStudioData<MatrixState[]>(
    ids ? `${studio}/matrix?learnerIds=${ids}` : null,
    revision,
  );
  const student = useStudioData<StudentDetail>(
    learnerId ? `/admin/students/${learnerId}` : null,
  );
  const profile = useStudioData<AdaptiveLearnerProfile>(
    learnerId ? `${base}/learners/${learnerId}/refresh` : null,
    revision,
    "POST",
  );
  const matrixComponents = [...graph.components].sort((a, b) =>
    matrixOrder === "name"
      ? a.name.localeCompare(b.name)
      : (matrix.data?.filter(
          (s) => s.componentCode === b.code && s.evidenceCount >= 2,
        ).length ?? 0) -
          (matrix.data?.filter(
            (s) => s.componentCode === a.code && s.evidenceCount >= 2,
          ).length ?? 0) || a.name.localeCompare(b.name),
  );
  function select(id: string) {
    setParams((next) => {
      next.set("learnerId", id);
      return next;
    });
    setView("analysis");
  }
  return (
    <section className="as-section">
      <div className="as-toolbar">
        <input
          aria-label="Tìm học viên"
          placeholder="Tìm tên, email học viên…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
        <select
          aria-label="Chọn học viên"
          value={learnerId}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Chọn học viên…</option>
          {learnerId &&
            !students.data?.content.some((s) => s.id === learnerId) && (
              <option value={learnerId}>
                {student.data?.fullName ?? "Học viên đang chọn"}
              </option>
            )}
          {students.data?.content.map((s) => (
            <option key={s.id} value={s.id}>
              {s.fullName}
            </option>
          ))}
        </select>
        {mode === "learners" && (
          <>
            <button
              aria-pressed={view === "matrix"}
              onClick={() => setView("matrix")}
            >
              Ma trận
            </button>
            <button
              aria-pressed={view === "analysis"}
              disabled={!learnerId}
              onClick={() => setView("analysis")}
            >
              Phân tích học viên
            </button>
          </>
        )}
        <span className="as-spacer" />
        <button
          disabled={profile.loading || matrix.loading}
          onClick={() => setRevision((r) => r + 1)}
        >
          {mode === "learners" && view === "matrix" ? "Làm mới ma trận" : "Đồng bộ bằng chứng"}
        </button>
      </div>
      {mode === "learners" && view === "matrix" ? (
        <>
          <div className="as-section-heading">
            <div>
              <h2>Ma trận thành thạo kiến thức</h2>
              <p>
                Học viên trên trang danh sách hiện tại · Năng lực ước lượng theo
                bằng chứng Reading.
              </p>
            </div>
            <div className="as-legend">
              <select
                aria-label="Sắp xếp hàng ma trận"
                value={matrixOrder}
                onChange={(e) => setMatrixOrder(e.target.value)}
              >
                <option value="evidence">Có bằng chứng trước</option>
                <option value="name">Tên kiến thức A–Z</option>
              </select>
              <span className="as-good-text">Đủ bằng chứng + ≥75%: Đạt ngưỡng</span>
              <span className="as-weak-text">&lt;75% Cần củng cố</span>
              <span>— Chưa đánh giá</span>
            </div>
          </div>
          <DataState
            loading={students.loading || matrix.loading}
            error={students.error || matrix.error}
            empty={!students.data?.content.length}
          >
            <div className="as-table-scroll as-matrix-scroll">
              <table className="as-matrix">
                <thead>
                  <tr>
                    <th>Đơn vị kiến thức</th>
                    {students.data?.content.map((s) => (
                      <th key={s.id}>
                        <button onClick={() => select(s.id)}>
                          {s.fullName}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrixComponents.map((c) => (
                    <tr key={c.code} aria-selected={params.get("component") === c.code}>
                      <th>{c.name}</th>
                      {students.data?.content.map((s) => {
                        const state = matrix.data?.find(
                          (v) =>
                            v.learnerId === s.id &&
                            v.componentCode === c.code &&
                            v.evidenceCount >= 2,
                        );
                        return (
                          <td key={s.id}>
                            <button
                              className={
                                !state
                                  ? "as-heat-unknown"
                                  : hasReachedThreshold(state,state.mastery)
                                    ? "as-heat-good"
                                    : "as-heat-weak"
                              }
                              title={
                                state
                                  ? `${c.name} · ${s.fullName}: ${isProvisional(state) ? "Sơ bộ · " : ""}${percent(state.mastery)} · ${state.evidenceCount} bằng chứng · Chỉ số hỗ trợ bằng chứng ${percent(state.confidence)}`
                                  : `${c.name} · ${s.fullName}: Chưa đánh giá`
                              }
                              onClick={() => navigate(`/adaptive-learning/evidence?scope=global&learnerId=${s.id}&component=${encodeURIComponent(c.code)}`)}
                            >
                              {state ? `${isProvisional(state) ? "Sơ bộ · " : ""}${percent(state.mastery)}` : "Chưa đánh giá"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DataState>
          {students.data && (
            <Pagination page={students.data} change={setPage} />
          )}
          <p className="as-caption">
            Không quy đổi sang IELTS Band. Màu chỉ biểu thị ngưỡng thực tế 75%;
            không tự thêm nhóm phân loại năng lực.
          </p>
        </>
      ) : !learnerId ? (
        <div className="as-state">
          <strong>
            Chọn học viên để xem{" "}
            {mode === "evidence" ? "bằng chứng" : "đề xuất và lịch sử"}
          </strong>
          <p>Tìm theo tên hoặc email trong thanh công cụ.</p>
        </div>
      ) : (
        <>
          <div className="as-learner-strip">
            <strong>{student.data?.fullName ?? "Đang tải học viên…"}</strong>
            <span>Reading · {profile.data?.knowledgeStates[0]?.modelVersion ?? "Chưa đánh giá"}</span>
            <Link to={`/students/${learnerId}`}>Mở hồ sơ học viên →</Link>
            {student.error && <span role="alert">{student.error}</span>}
          </div>
          <nav className="as-subnav">
            <Link to={`/adaptive-learning/learners?scope=global&learnerId=${learnerId}`}>
              Năng lực
            </Link>
            <Link to={`/adaptive-learning/evidence?scope=global&learnerId=${learnerId}`}>
              Bằng chứng
            </Link>
            <Link
              to={`/adaptive-learning/recommendations?scope=global&learnerId=${learnerId}`}
            >
              Đề xuất &amp; lịch sử
            </Link>
            <Link to={`/adaptive-learning/knowledge?scope=global&learnerId=${learnerId}`}>
              Bản đồ cá nhân
            </Link>
          </nav>
          <DataState {...profile}>
            {profile.data &&
              (mode === "learners" ? (
                <LearnerAnalysis
                  profile={profile.data}
                  graph={graph}
                  learnerId={learnerId}
                  canManage={canManage}
                  refreshed={() => setRevision((r) => r + 1)}
                />
              ) : (
                <LearnerRecords
                  key={`${mode}:${learnerId}`}
                  learnerId={learnerId}
                  graph={graph}
                  mode={mode}
                  revision={revision}
                />
              ))}
          </DataState>
        </>
      )}
    </section>
  );
}

function LearnerAnalysis({
  profile,
  graph,
  learnerId,
  canManage,
  refreshed,
}: {
  profile: AdaptiveLearnerProfile;
  graph: Graph;
  learnerId: string;
  canManage: boolean;
  refreshed: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [intervening, setIntervening] = useState(false);
  const [mappingId, setMappingId] = useState("");
  const [reason, setReason] = useState("");
  const [courseId,setCourseId] = useState("");
  const [lockedUntil,setLockedUntil] = useState("");
  const mappings = useStudioData<{
    mappings: {
      id: string;
      componentCode: string;
      title: string;
      active: boolean;
    }[];
  }>(intervening ? `${base}/content-mappings` : null);
  const courses=useStudioData<Page<{id:string;name:string;code:string}>>(intervening ? "/admin/courses?size=100" : null);
  const enrollments=useStudioData<Page<{courseId:string;status:string}>>(intervening ? `/admin/enrollments?studentId=${learnerId}&size=100` : null);
  const eligible = mappings.data?.mappings.filter(
    (m) =>
      m.active &&
      profile.knowledgeStates.some((s) => s.componentCode === m.componentCode),
  );
  async function recalculate() {
    if (
      !window.confirm(
        "Tính lại năng lực từ toàn bộ bằng chứng đã lưu? Lịch sử đề xuất được giữ lại.",
      )
    )
      return;
    setBusy(true);
    setNotice("");
    try {
      await apiFetch(`${base}/learners/${learnerId}/recalculate`, {
        method: "POST",
      });
      refreshed();
      setNotice("Đã tính lại từ bằng chứng đã lưu.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Không tính lại được.");
    } finally {
      setBusy(false);
    }
  }
  const known = profile.knowledgeStates.filter((s) => s.evidenceCount >= 2);
  const active = profile.recommendations.find((r) => r.status === "ACTIVE");
  return (
    <>
      <div className="as-metrics">
        <div>
          <span>Đã có bằng chứng</span>
          <strong>
            {known.length}
            <small> / {graph.components.length} kiến thức</small>
          </strong>
        </div>
        <div>
          <span>Đạt ≥75% khi đủ bằng chứng</span>
          <strong>
            {known.filter((s) => hasReachedThreshold(s,s.masteryProbability)).length}
            <small> kiến thức</small>
          </strong>
        </div>
        <div>
          <span>Cần củng cố &lt;75%</span>
          <strong>
            {known.filter((s) => !hasReachedThreshold(s,s.masteryProbability)).length}
            <small> kiến thức</small>
          </strong>
        </div>
        <div>
          <span>Chưa đánh giá</span>
          <strong>
            {
              graph.components.filter(
                (c) => !known.some((s) => s.componentCode === c.code),
              ).length
            }
            <small> kiến thức</small>
          </strong>
        </div>
      </div>
      <div className="as-analytics-grid">
        <section>
          <div className="as-section-heading">
            <h2>Hồ sơ kiến thức</h2>
            <span>Ngưỡng đề xuất: 75%</span>
          </div>
          <div className="as-bars">
            {graph.components.map((c) => {
              const s = known.find((v) => v.componentCode === c.code);
              return (
                <div key={c.code}>
                  <Link
                    to={`/adaptive-learning/evidence?scope=global&learnerId=${learnerId}&component=${encodeURIComponent(c.code)}`}
                  >
                    {c.name}
                  </Link>
                  <div
                    className={`as-bar ${s ? (hasReachedThreshold(s,s.masteryProbability) ? "as-bar-good" : "as-bar-weak") : ""}`}
                  >
                    <span
                      style={{
                        width: `${(s?.masteryProbability ?? 0) * 100}%`,
                      }}
                    />
                    <i />
                  </div>
                  <strong>{s ? `${isProvisional(s) ? "Sơ bộ · " : ""}${percent(s.masteryProbability)}` : "Chưa đánh giá"}</strong>
                  <small>
                    {s
                      ? `${s.evidenceCount} câu · hỗ trợ bằng chứng ${percent(s.confidence)}`
                      : "Chưa đánh giá"}
                  </small>
                </div>
              );
            })}
          </div>
        </section>
        <section className="as-inspector-section" aria-label="Tỷ lệ bỏ trống theo kiến thức">
          <h2>Câu bỏ trống theo kiến thức</h2>
          <p>Chỉ số riêng trên các câu đã ánh xạ trong bài nộp. Câu bỏ trống không cập nhật mastery.</p>
          {profile.omissionMetrics?.length ? <table><thead><tr><th>Kiến thức</th><th>Tổng câu trong bài nộp</th><th>Bỏ trống</th><th>Tỷ lệ bỏ trống</th></tr></thead><tbody>{profile.omissionMetrics.map(m=><tr key={m.componentCode}><th>{m.componentName}</th><td>{m.presentedCount}</td><td>{m.unansweredCount}</td><td>{percent(m.unansweredRate)}</td></tr>)}</tbody></table> : <p>Chưa có câu hỏi được ánh xạ để thống kê.</p>}
        </section>
        <section className="as-next-practice">
          <h2>Quyết định luyện tập hiện tại</h2>
          {active ? (
            <>
              <h3>{active.title}</h3>
              <p>{adaptiveReasonText(active)}</p>
              <dl>
                <dt>Nguồn quyết định</dt>
                <dd>{statusLabels[active.decisionSource] ?? "Tự động"}</dd>
                <dt>Bắt đầu</dt>
                <dd>{date(active.acceptedAt)}</dd>
              </dl>
            </>
          ) : (
            <p>
              Chưa có đề xuất phù hợp. Cần bằng chứng và hoạt động có nội dung
              khả dụng.
            </p>
          )}
          <Link
            to={`/adaptive-learning/recommendations?scope=global&learnerId=${learnerId}`}
          >
            Xem quyết định &amp; kết quả →
          </Link>
          {canManage && (
            <div className="as-actions">
              <button
                disabled={busy}
                onClick={() => setIntervening(!intervening)}
              >
                Chọn bài ưu tiên
              </button>
              <button disabled={busy} onClick={() => void recalculate()}>
                {busy ? "Đang xử lý…" : "Tính lại bằng chứng"}
              </button>
            </div>
          )}
          {intervening && (
            <form
              className="as-form"
              onSubmit={(e) => {
                e.preventDefault();
                setBusy(true);
                setNotice("");
                void apiFetch(`${base}/learners/${learnerId}/interventions`, {
                  method: "POST",
                  body: JSON.stringify({
                    contentMappingId: mappingId,
                    reason: reason.trim(),
                    courseId,
                    lockedUntil:new Date(lockedUntil).toISOString(),
                  }),
                })
                  .then(() => {
                    refreshed();
                    setIntervening(false);
                    setReason("");
                    setNotice("Đã gửi bài ưu tiên vào Bài tập của học viên.");
                  })
                  .catch((value: unknown) =>
                    setNotice(
                      value instanceof Error
                        ? value.message
                        : "Không gửi được.",
                    ),
                  )
                  .finally(() => setBusy(false));
              }}
            >
              <p>Thay thế đề xuất và tạm khóa lựa chọn tự động. Có thể xem/hủy trong Khóa học → Học viên → Bài luyện ưu tiên.</p>
              <label>Khóa học của học viên<select required value={courseId} onChange={e=>setCourseId(e.target.value)}><option value="">Chọn khóa học…</option>{courses.data?.content.filter(c=>enrollments.data?.content.some(e=>e.courseId===c.id && e.status==="ACTIVE")).map(c=><option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select></label>
              {(courses.error || enrollments.error) && <p role="alert">{courses.error || enrollments.error}</p>}
              <label>Khóa đến (giờ máy của bạn)<input required type="datetime-local" value={lockedUntil} onChange={e=>setLockedUntil(e.target.value)}/></label>
              <DataState {...mappings} empty={!eligible?.length}>
                <label>
                  Hoạt động
                  <select
                    required
                    value={mappingId}
                    onChange={(e) => setMappingId(e.target.value)}
                  >
                    <option value="">Chọn hoạt động…</option>
                    {eligible?.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Lý do
                  <textarea
                    required
                    minLength={5}
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <button className="as-primary" disabled={busy || !mappingId}>
                  Gửi đề xuất
                </button>
              </DataState>
            </form>
          )}
          {notice && <p role="status">{notice}</p>}
          <p className="as-caption">
            Chỉ số hỗ trợ bằng chứng phản ánh số câu và độ ổn định theo phiên bản mô hình; không phải xác suất đã hiệu chuẩn.
          </p>
        </section>
      </div>
    </>
  );
}

export function LearnerRecords({
  learnerId,
  graph,
  mode,
  revision,
  endpointRoot,
}: {
  endpointRoot?: string;
  learnerId: string;
  graph: Graph;
  mode: "evidence" | "recommendations";
  revision: number;
}) {
  const [params] = useSearchParams();
  const [component, setComponent] = useState(params.get("component") ?? "");
  const [status, setStatus] = useState("");
  const [correct, setCorrect] = useState("");
  const [page, setPage] = useState(0);
  const [evidence, setEvidence] = useState<Evidence>();
  const [decision, setDecision] = useState<Decision>();
  const evidenceData = useStudioData<Page<Evidence>>(
    mode === "evidence"
      ? `${endpointRoot ?? `${studio}/learners/${learnerId}`}/evidence?${new URLSearchParams({ component, correct, page: String(page), size: "20" })}`
      : null,
    revision,
  );
  const decisions = useStudioData<Page<Decision>>(
    mode === "recommendations"
      ? `${endpointRoot ?? `${studio}/learners/${learnerId}`}/decisions?${new URLSearchParams({ status, page: String(page), size: "20" })}`
      : null,
    revision,
  );
  const rows = decisions.data?.content ?? [];
  const [historyComponent, setHistoryComponent] = useState("");
  const history = rows
    .filter((r) => !historyComponent || r.componentCode === historyComponent)
    .slice()
    .reverse();
  return (
    <>
      <div className="as-toolbar">
        {mode === "evidence" ? (
          <>
            <select
              aria-label="Lọc kiến thức"
              value={component}
              onChange={(e) => {
                setComponent(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Tất cả kiến thức</option>
              {graph.components.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc kết quả câu hỏi"
              value={correct}
              onChange={(e) => {
                setCorrect(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Mọi kết quả</option>
              <option value="true">Trả lời đúng</option>
              <option value="false">Trả lời sai</option>
            </select>
          </>
        ) : (
          <select
            aria-label="Lọc trạng thái đề xuất"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Tất cả quyết định</option>
            {["ACTIVE", "COMPLETED", "SUPERSEDED", "DISMISSED"].map((s) => (
              <option key={s} value={s}>
                {statusLabels[s]}
              </option>
            ))}
          </select>
        )}
      </div>
      {mode === "recommendations" && !!rows.length && (
        <section className="as-decision-timeline">
          <div className="as-section-heading">
            <h2>Các thời điểm ra quyết định</h2>
            <select
              aria-label="Kiến thức trên lịch sử"
              value={historyComponent}
              onChange={(e) => setHistoryComponent(e.target.value)}
            >
              <option value="">Mọi kiến thức · điểm rời</option>
              {[...new Set(rows.map((r) => r.componentCode))].map((code) => (
                <option key={code} value={code}>
                  {graph.components.find((c) => c.code === code)?.name ??
                    "Kiến thức"}
                </option>
              ))}
            </select>
          </div>
          <div className="as-timeline">
            {history.map((r) => (
              <button key={r.id} onClick={() => setDecision(r)}>
                <span
                  className={
                    (r.evidenceCountAtDecision ?? 0) >= (r.confirmationEvidenceThreshold ?? 5) && r.masteryAtDecision >= 0.75
                      ? "as-good-text"
                      : "as-weak-text"
                  }
                >
                  {percent(r.masteryAtDecision)}
                </span>
                <small>{date(r.createdAt)}</small>
              </button>
            ))}
          </div>
          <p className="as-caption">
            Snapshot thành thạo lúc ra quyết định trong trang hiện tại; không
            phải toàn bộ tiến trình hay dự báo. Hệ thống chưa lưu snapshot sau
            từng câu.
          </p>
        </section>
      )}
      <div
        className={`as-master-detail ${evidence || decision ? "" : "as-detail-closed"}`}
      >
        <div className="as-main-panel">
          <DataState
            loading={
              mode === "evidence" ? evidenceData.loading : decisions.loading
            }
            error={mode === "evidence" ? evidenceData.error : decisions.error}
            empty={
              mode === "evidence"
                ? !evidenceData.data?.content.length
                : !rows.length
            }
          >
            <div className="as-table-scroll">
              <table>
                <thead>
                  {mode === "evidence" ? (
                    <tr>
                      <th>Bài làm</th>
                      <th>Dạng câu</th><th>Nguồn bằng chứng</th>
                      <th>Kiến thức hiện ánh xạ</th>
                      <th>Kết quả</th>
                      <th>Thời điểm</th>
                    </tr>
                  ) : (
                    <tr>
                      <th>Đề xuất luyện tập</th>
                      <th>Thành thạo lúc chọn</th>
                      <th>Trạng thái</th>
                      <th>Nguồn</th>
                      <th>Thời điểm</th>
                    </tr>
                  )}
                </thead>
                <tbody>
                  {mode === "evidence"
                    ? evidenceData.data?.content.map((e) => (
                        <tr
                          key={`${e.attemptId}:${e.questionKey}`}
                          aria-selected={
                            evidence?.attemptId === e.attemptId &&
                            evidence.questionKey === e.questionKey
                          }
                        >
                          <th>
                            <button onClick={() => setEvidence(e)}>
                              {e.title}
                            </button>
                          </th>
                          <td>
                            {adaptiveQuestionLabels[e.questionType] ??
                              "Dạng khác"}
                          </td>
                          <td>{e.source === "PLACEMENT" ? "Test đầu vào" : e.source}</td>
                          <td>
                            {graph.components.find(
                              (c) => c.code === e.componentCode,
                            )?.name ?? "Chưa ánh xạ"}
                          </td>
                          <td>
                            {!e.answered
                              ? "Chưa trả lời"
                              : e.correct == null ? "Chưa có kết quả" : e.correct
                                ? "Đúng"
                                : "Sai"}
                          </td>
                          <td>{date(e.occurredAt)}</td>
                        </tr>
                      ))
                    : rows.map((r) => (
                        <tr key={r.id} aria-selected={decision?.id === r.id}>
                          <th>
                            <button onClick={() => setDecision(r)}>
                              {r.title}
                            </button>
                            <small>{r.componentName}</small>
                          </th>
                          <td>{percent(r.masteryAtDecision)}</td>
                          <td>{statusLabels[r.status] ?? "Đã ghi nhận"}</td>
                          <td>{statusLabels[r.decisionSource] ?? "Tự động"}</td>
                          <td>{date(r.createdAt)}</td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
          </DataState>
          {(mode === "evidence" ? evidenceData.data : decisions.data) && (
            <Pagination
              page={(mode === "evidence" ? evidenceData.data : decisions.data)!}
              change={setPage}
            />
          )}
        </div>
        {evidence && mode === "evidence" && (
          <Inspector
            title="Bằng chứng học tập"
            close={() => setEvidence(undefined)}
          >
            <section className="as-inspector-section">
              <h3>{evidence.title}</h3>
              <dl>
                <dt>Kết quả</dt>
                <dd>
                  {!evidence.answered
                    ? "Chưa trả lời"
                    : evidence.correct
                      ? "Đúng"
                      : "Sai"}
                </dd>
                <dt>Dạng câu</dt>
                <dd>
                  {adaptiveQuestionLabels[evidence.questionType] ?? "Dạng khác"}
                </dd>
                <dt>Thời điểm</dt>
                <dd>{date(evidence.occurredAt)}</dd>
                <dt>Nguồn bằng chứng</dt><dd>{evidence.source === "PLACEMENT" ? "Test đầu vào" : evidence.source}</dd>
              </dl>
              <p>
                Kiến thức hiển thị dựa trên ánh xạ hiện tại. Sự kiện không lưu
                nội dung đáp án hay snapshot năng lực trước/sau từng câu; không
                thể suy ra nguyên nhân lỗi sai từ trường này.
              </p>
              <Link
                to={`/adaptive-learning/questions?testVersionId=${evidence.testVersionId}`}
              >
                Xem câu hỏi của đề →
              </Link>
            </section>
            <Technical>
              <p>Bài làm: {evidence.attemptId}</p>
              <p>Câu hỏi: {evidence.questionKey}</p>
            </Technical>
          </Inspector>
        )}
        {decision && mode === "recommendations" && (
          <Inspector
            title="Giải thích quyết định"
            close={() => setDecision(undefined)}
          >
            <section className="as-inspector-section">
              <h3>{decision.title}</h3>
              <p>{adaptiveReasonText(decision)}</p>
              <dl>
                <dt>Kiến thức</dt>
                <dd>{decision.componentName}</dd>
                <dt>Thành thạo lúc chọn</dt>
                <dd>{percent(decision.masteryAtDecision)}</dd>
                <dt>Khoảng cách tới 75%</dt>
                <dd>
                  {percent(Math.max(0, 0.75 - decision.masteryAtDecision))}
                </dd>
                <dt>Tin cậy lúc chọn</dt>
                <dd>{percent(decision.confidenceAtDecision)}</dd>
                <dt>Priority mapping hiện tại</dt>
                <dd>{decision.currentMappingPriority ?? "—"}</dd>
                <dt>Trạng thái</dt>
                <dd>{statusLabels[decision.status]}</dd>
                <dt>Bắt đầu luyện</dt>
                <dd>{date(decision.acceptedAt)}</dd>
                <dt>Hoàn thành</dt>
                <dd>{date(decision.completedAt)}</dd>
                <dt>Trước / sau luyện</dt>
                <dd>
                  {percent(decision.masteryBefore)} →{" "}
                  {percent(decision.masteryAfter)}
                </dd>
              </dl>
              <p>
                Điểm ưu tiên kết hợp mức yếu đã đủ bằng chứng, trọng số tác động và ôn lại cho kiến thức đã đạt. Kết quả sơ bộ dùng điểm bổ sung bằng chứng riêng. Quan hệ tiên quyết chỉ là metadata; lịch sử cũ có thể dùng chính sách trước.
              </p>
            </section>
            <Technical>
              <p>{decision.modelVersion}</p>
              {decision.reasonDetails && <dl><dt>Chính sách đề xuất</dt><dd>{decision.reasonDetails.policyVersion}</dd><dt>Trọng số tác động</dt><dd>{decision.reasonDetails.impactWeight}</dd><dt>Điểm ưu tiên tại quyết định</dt><dd>{decision.reasonDetails.priorityScore.toFixed(4)}</dd><dt>Ngày chưa luyện</dt><dd>{decision.reasonDetails.daysSincePractice}</dd></dl>}
              <p>Quyết định: {decision.id}</p>
              <p>Bài gốc: {decision.sourceAttemptId ?? "—"}</p>
              <p>Bài luyện: {decision.practiceAttemptId ?? "—"}</p>
            </Technical>
          </Inspector>
        )}
      </div>
      {mode === "evidence" && (
        <p className="as-caption">
          Chỉ câu đã trả lời và có ánh xạ tham gia cập nhật. Câu bỏ trống không
          được tự chuyển thành bằng chứng sai.
        </p>
      )}
    </>
  );
}
