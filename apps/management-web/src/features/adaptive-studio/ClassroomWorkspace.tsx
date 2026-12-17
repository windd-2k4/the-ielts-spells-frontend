import { useState } from "react";
import { Users, Flag, PencilLine, ArrowRight, BookOpenText, MagnifyingGlass, ChartBar, ClipboardText, ClockCounterClockwise, LockKey, ArrowsClockwise, UserCircle } from "@phosphor-icons/react";
import { Link, useSearchParams } from "react-router-dom";
import {
  adaptiveReasonText,
  hasReachedThreshold,
  isProvisional,
  type AdaptiveLearnerProfile,
} from "@ielts/contracts";
import { apiFetch } from "../../lib/api";
import type { Page } from "../../academic-types";
import { CourseAdaptiveOverrideForm } from "../../components/course/CourseAdaptiveOverrides";
import { useStudioData, percent, type Graph } from "./studio";
import { DataState, Pagination } from "./StudioUi";
import { LearnerRecords } from "./LearnerWorkspace";

export type Classroom = { id: string; code: string; name: string };
type Student = {
  id: string;
  fullName: string;
  weakCount: number;
  provisionalCount: number;
  assessedCount: number;
  reasons: string[];
};
export type ClassroomOverview = {
  learnerCount: number;
  attention: Student[];
  commonMistakes: {
    componentCode: string;
    componentName: string;
    presented: number;
    incorrect: number;
    unanswered: number;
    unansweredRate: number;
  }[];
  graph: Graph;
};
const reasonLabels: Record<string, string> = {
  WEAK_KNOWLEDGE: "Có kiến thức cần luyện",
  PROVISIONAL: "Cần bổ sung bằng chứng sơ bộ",
  INSUFFICIENT_EVIDENCE: "Chưa đủ bằng chứng đánh giá",
};
export const classroomBase = (course: string) =>
  `/admin/courses/${course}/adaptive-learning`;

export function ClassroomOverviewPanel({
  data,
  course,
}: {
  data: ClassroomOverview;
  course: string;
}) {
  const presented = data.commonMistakes.reduce((n, r) => n + r.presented, 0);
  const omitted = data.commonMistakes.reduce((n, r) => n + r.unanswered, 0);
  return (
    <section className="as-class-overview" aria-label="Tổng quan lớp">
      <div className="as-class-summary">
        <div><Users size={22} /><span>Học viên đang học</span><strong>{data.learnerCount}</strong><small>Trong khóa đang chọn</small></div>
        <div><Flag size={22} /><span>Cần chú ý</span><strong>{data.attention.length}</strong><small>Trong tối đa 50 hồ sơ ưu tiên</small></div>
        <div><PencilLine size={22} /><span>Tỷ lệ bỏ trống</span><strong>{presented ? percent(omitted / presented) : "Chưa có dữ liệu"}</strong><small>Trong các kiến thức bên dưới</small></div>
      </div>
      <div className="as-class-grid">
        <section className="as-section">
          <div className="as-section-heading"><span className="as-heading-icon"><Flag size={24} weight="duotone" aria-hidden="true"/></span><div><h2>Học viên cần chú ý</h2><p>Những hồ sơ cần giáo viên xem trước</p></div></div>
          {!data.attention.length ? (
            <p className="as-empty">
              Chưa có học viên cần chú ý trong danh sách.
            </p>
          ) : (
            <div className="as-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Học viên</th>
                    <th>Lý do</th>
                    <th>Hồ sơ</th>
                  </tr>
                </thead>
                <tbody>
                  {data.attention.map((s) => (
                    <tr key={s.id}>
                      <th><span className="as-person"><span className="as-person-initial" aria-hidden="true">{s.fullName.trim().slice(0,1)}</span>{s.fullName}</span></th>
                      <td><span className="as-reason-list">
                        {s.reasons.map((r) => <span key={r} className="as-reason-tag">{reasonLabels[r] ?? r}</span>)}
                        </span>
                      </td>
                      <td>
                        <Link
                          className="as-profile-link"
                          to={`/adaptive-learning/learners?courseId=${course}&learnerId=${s.id}`}
                        >
                          Xem hồ sơ <ArrowRight size={18} aria-hidden="true"/>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="as-section" aria-label="Lỗi phổ biến và tỷ lệ bỏ trống">
          <div className="as-section-heading"><span className="as-heading-icon as-paper-icon"><PencilLine size={24} weight="duotone" aria-hidden="true"/></span><div><h2>Lỗi phổ biến và tỷ lệ bỏ trống</h2><p>Theo kiến thức trong các bài Reading</p></div></div>
          {!data.commonMistakes.length ? (
            <p className="as-empty">Chưa có bằng chứng Reading.</p>
          ) : (
            <div className="as-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Kiến thức</th>
                    <th>Câu sai</th>
                    <th>Bỏ trống</th>
                  </tr>
                </thead>
                <tbody>
                  {data.commonMistakes.map((r) => (
                    <tr key={r.componentCode}>
                      <th>{r.componentName}</th>
                      <td>
                        {r.incorrect}/{r.presented}
                      </td>
                      <td>
                        {r.unanswered}/{r.presented} ·{" "}
                        {percent(r.unansweredRate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      <p className="as-caption as-overview-footnote"><BookOpenText size={19} aria-hidden="true"/>Tổng hợp bằng chứng Reading, kể cả đầu vào và tự luyện. Tỷ lệ bỏ trống là chỉ số riêng, không tham gia mastery.</p>
    </section>
  );
}

export function ClassroomLearners({
  course,
  graph,
  records = false,
  canOverride,
}: {
  course: string;
  graph: Graph;
  records?: boolean;
  canOverride: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const learner = params.get("learnerId") ?? "";
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const roster = useStudioData<Page<Student>>(
    `${classroomBase(course)}/learners?${new URLSearchParams({ q: query, page: String(page), size: "20" })}`,
    revision,
  );
  const endpoint = learner
    ? `${classroomBase(course)}/learners/${learner}`
    : "";
  const profile = useStudioData<AdaptiveLearnerProfile>(
    endpoint || null,
    revision,
  );
  const tab = params.get("tab") ?? (records ? "decisions" : "mastery");
  const tabs = records
    ? [
        ["decisions", "Đề xuất"],
        ["evidence", "Bằng chứng"],
      ]
    : [
        ["mastery", "Năng lực"],
        ["evidence", "Bằng chứng"],
        ["decisions", "Lịch sử quyết định"],
        ...(canOverride ? [["overrides", "Ghi đè"]] : []),
      ];
  async function synchronize() {
    if (!endpoint || busy) return;
    setBusy(true);
    setNotice("");
    try {
      await apiFetch(`${endpoint}/refresh`, { method: "POST" });
      setRevision((r) => r + 1);
      setNotice("Đã đồng bộ bằng chứng.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Chưa đồng bộ được.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="as-section">
      <div className="as-mobile-roster">
        <label>
          Tìm học viên trong khóa
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <label>
          Chọn học viên
          <select
            value={learner}
            onChange={(e) =>
              setParams((p) => {
                p.set("learnerId", e.target.value);
                return p;
              })
            }
          >
            <option value="">Chọn học viên…</option>
            {learner && !roster.data?.content.some((s) => s.id === learner) && (
              <option value={learner}>Hồ sơ đang chọn</option>
            )}
            {roster.data?.content.map((s) => (
              <option value={s.id} key={s.id}>
                {s.fullName}
              </option>
            ))}
          </select>
        </label>
        {roster.data && <Pagination page={roster.data} change={setPage} />}
      </div>
      <div className="as-class-learners">
        <aside aria-label="Danh sách học viên trong khóa">
          <label>
            <span className="as-label-icon"><MagnifyingGlass size={18} aria-hidden="true"/>Tìm học viên</span>
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <DataState {...roster} empty={!roster.data?.content.length}>
            <ul className="as-student-list">
              {roster.data?.content.map((s) => (
                <li key={s.id}>
                  <button
                    aria-pressed={learner === s.id}
                    onClick={() =>
                      setParams((p) => {
                        p.set("learnerId", s.id);
                        return p;
                      })
                    }
                  >
                    <strong>{s.fullName}</strong>
                    <small>
                      {s.reasons.length
                        ? s.reasons.map((r) => reasonLabels[r] ?? r).join(" · ")
                        : "Chưa có cảnh báo"}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
            {roster.data && <Pagination page={roster.data} change={setPage} />}
          </DataState>
        </aside>
        <div className="as-student-profile">
          {!learner ? (
            <div className="as-empty">
              <h2>Chọn học viên trong khóa</h2>
              <p>Xem năng lực, bằng chứng và lịch sử quyết định.</p>
            </div>
          ) : (
            <>
              <div className="as-section-heading">
                <h2><UserCircle size={26} weight="duotone" aria-hidden="true"/>
                  {roster.data?.content.find((s) => s.id === learner)
                    ?.fullName ?? "Hồ sơ học viên"}
                </h2>
                <button disabled={busy} onClick={() => void synchronize()}>
                  <ArrowsClockwise size={19} aria-hidden="true"/>
                  {busy ? "Đang đồng bộ…" : "Đồng bộ bằng chứng"}
                </button>
              </div>
              <nav className="as-subnav" aria-label="Hồ sơ học viên">
                {tabs.map(([key, label]) => (
                  <button
                    key={key}
                    aria-pressed={tab === key}
                    onClick={() =>
                      setParams((p) => {
                        p.set("tab", key);
                        return p;
                      })
                    }
                  >
                    {key==="mastery" ? <ChartBar size={19} aria-hidden="true"/> : key==="evidence" ? <ClipboardText size={19} aria-hidden="true"/> : key==="overrides" ? <LockKey size={19} aria-hidden="true"/> : <ClockCounterClockwise size={19} aria-hidden="true"/>}{label}
                  </button>
                ))}
              </nav>
              {notice && <p role="status">{notice}</p>}
              <DataState {...profile}>
                {profile.data && (
                  <>
                    {tab === "mastery" && (
                      <>
                        <p className="as-caption">
                          Mastery là mức thành thạo ước lượng, không phải band.
                          Chỉ báo hỗ trợ bằng chứng chưa phải xác suất được hiệu
                          chuẩn.
                        </p>
                        <div className="as-table-scroll">
                          <table aria-label="Năng lực học viên">
                            <thead>
                              <tr>
                                <th>Kiến thức</th>
                                <th>Trạng thái</th>
                                <th>Mastery</th>
                                <th>Hỗ trợ bằng chứng</th>
                                <th>Số câu</th>
                              </tr>
                            </thead>
                            <tbody>
                              {graph.components.map((c) => {
                                const state =
                                    profile.data!.knowledgeStates.find(
                                      (s) => s.componentCode === c.code,
                                    ),
                                  known = !!state && state.evidenceCount >= 2;
                                const status = !known
                                  ? "Chưa đánh giá"
                                  : isProvisional(state)
                                    ? "Sơ bộ"
                                    : hasReachedThreshold(
                                          state,
                                          state.masteryProbability,
                                        )
                                      ? "Đạt ngưỡng"
                                      : "Cần luyện";
                                return (
                                  <tr key={c.code}>
                                    <th>{c.name}</th>
                                    <td>{status}</td>
                                    <td>
                                      {known
                                        ? percent(state.masteryProbability)
                                        : "Chưa đánh giá"}
                                    </td>
                                    <td>
                                      {known
                                        ? percent(
                                            state.evidenceSupportScore ??
                                              state.confidence,
                                          )
                                        : "Chưa đánh giá"}
                                    </td>
                                    <td>{state?.evidenceCount ?? "Chưa có"}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <section aria-label="Tỷ lệ bỏ trống theo kiến thức">
                          <h3>Tỷ lệ bỏ trống theo kiến thức</h3>
                          {profile.data.omissionMetrics?.map((m) => (
                            <p key={m.componentCode}>
                              {m.componentName}: {m.unansweredCount}/
                              {m.presentedCount} · {percent(m.unansweredRate)}
                            </p>
                          ))}
                        </section>
                        {profile.data.recommendations.find(
                          (r) => r.status === "ACTIVE",
                        ) && (
                          <section>
                            <h3>Bài đang ưu tiên</h3>
                            <p>
                              {adaptiveReasonText(
                                profile.data.recommendations.find(
                                  (r) => r.status === "ACTIVE",
                                )!,
                              )}
                            </p>
                          </section>
                        )}
                      </>
                    )}
                    {(tab === "evidence" || tab === "decisions") && (
                      <LearnerRecords
                        key={`${course}:${learner}:${tab}`}
                        learnerId={learner}
                        graph={graph}
                        mode={
                          tab === "evidence" ? "evidence" : "recommendations"
                        }
                        revision={revision}
                        endpointRoot={endpoint}
                      />
                    )}
                    {tab === "overrides" && canOverride && (
                      <CourseAdaptiveOverrideForm
                        key={`${course}:${learner}`}
                        courseId={course}
                        learner={learner}
                      />
                    )}
                  </>
                )}
              </DataState>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
