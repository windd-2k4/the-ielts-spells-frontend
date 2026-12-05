import {
  ArrowClockwise,
  Graph as GraphIcon,
  ArrowUpRight,
} from "@phosphor-icons/react";
import { useState } from "react";
import {
  Link,
  NavLink,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import type { AdaptiveLearnerProfile } from "@ielts/contracts";
import { useAuth } from "../../auth/AuthContext";
import {
  base,
  studio,
  percent,
  useStudioData,
  type Graph,
  type Overview,
  type Policy,
} from "./studio";
import { DataState } from "./StudioUi";
import { KnowledgeWorkspace } from "./KnowledgeWorkspace";
import { MappingWorkspace } from "./MappingWorkspace";
import { LearnerWorkspace } from "./LearnerWorkspace";
import { AuditWorkspace, ValidationWorkspace } from "./ValidationWorkspace";
import "./studio.css";

const sections = [
  ["overview", "Tổng quan", false],
  ["knowledge", "Bản đồ kiến thức", false],
  ["components", "Đơn vị kiến thức", false],
  ["questions", "Ánh xạ câu hỏi", true],
  ["activities", "Hoạt động", true],
  ["learners", "Năng lực học viên", false],
  ["evidence", "Bằng chứng", false],
  ["recommendations", "Đề xuất & lịch sử", false],
  ["validation", "Mô phỏng", true],
  ["policy", "Quy tắc", false],
  ["audit", "Nhật ký", true],
] as const;

export default function AdaptiveStudioPage() {
  const { section } = useParams();
  const { roles } = useAuth();
  const canManage = roles.includes("admin");
  const visible = sections.filter((s) => !s[2] || canManage);
  const [revision, setRevision] = useState(0);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const graph = useStudioData<Graph>(`${base}/knowledge-map`, revision);
  const overview = useStudioData<Overview>(base, revision);
  const policy = useStudioData<Policy>(`${studio}/policy`, revision);
  const learnerId = params.get("learnerId");
  const learner = useStudioData<AdaptiveLearnerProfile>(
    section === "knowledge" && learnerId
      ? `${base}/learners/${learnerId}`
      : null,
    revision,
  );
  const refresh = () => setRevision((v) => v + 1);
  if (!visible.some((s) => s[0] === section))
    return <Navigate to="/adaptive-learning/overview" replace />;
  return (
    <div className="adaptive-studio">
      <header className="as-page-header">
        <div className="as-page-title">
          <span className="as-studio-icon">
            <GraphIcon size={25} />
          </span>
          <div>
            <p>THE IELTS SPELLS / ACADEMIC WORKSPACE</p>
            <h1>Adaptive Learning Studio</h1>
          </div>
        </div>
        <div className="as-header-actions">
          <span
            className={`as-engine-state ${graph.data?.enabled ? "as-engine-on" : ""}`}
          >
            {graph.data
              ? graph.data.enabled
                ? "Đang vận hành · Reading"
                : "Tạm tắt"
              : "Đang kiểm tra…"}
          </span>
          <button
            onClick={refresh}
            disabled={graph.loading || overview.loading || policy.loading}
          >
            <ArrowClockwise size={16} />
            Làm mới
          </button>
        </div>
      </header>
      <nav className="as-navigation" aria-label="Các khu vực Adaptive Learning">
        {visible.map(([key, label]) => (
          <NavLink
            key={key}
            to={`/adaptive-learning/${key}${learnerId ? `?learnerId=${learnerId}` : ""}`}
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <select
        className="as-mobile-navigation"
        aria-label="Khu vực Studio"
        value={section}
        onChange={(e) =>
          navigate(
            `/adaptive-learning/${e.target.value}${learnerId ? `?learnerId=${learnerId}` : ""}`,
          )
        }
      >
        {visible.map(([key, label]) => (
          <option value={key} key={key}>
            {label}
          </option>
        ))}
      </select>
      {!canManage && (
        <p className="as-caption">
          Chế độ xem theo quyền tuyển sinh. Chỉnh sửa mô hình và mô phỏng dành
          cho quản trị viên.
        </p>
      )}
      <DataState
        loading={
          (graph.loading && !graph.data) || (policy.loading && !policy.data)
        }
        error={graph.error || policy.error}
      >
        {graph.data && policy.data && (
          <div className="as-content" key={section}>
            {section === "overview" && (
              <DataState {...overview}>
                {overview.data && (
                  <OverviewWorkspace
                    graph={graph.data}
                    overview={overview.data}
                  />
                )}
              </DataState>
            )}
            {(section === "knowledge" || section === "components") && (
              <DataState loading={learner.loading} error={learner.error}>
                <KnowledgeWorkspace
                  graph={graph.data}
                  canManage={canManage}
                  refresh={refresh}
                  initialList={section === "components"}
                  profile={learner.data}
                />
              </DataState>
            )}
            {(section === "questions" || section === "activities") && (
              <MappingWorkspace
                graph={graph.data}
                mode={section}
                refresh={refresh}
              />
            )}
            {(section === "learners" ||
              section === "evidence" ||
              section === "recommendations") && (
              <LearnerWorkspace
                graph={graph.data}
                canManage={canManage}
                mode={section}
              />
            )}
            {section === "validation" && (
              <ValidationWorkspace graph={graph.data} policy={policy.data} />
            )}
            {section === "audit" && <AuditWorkspace />}
            {section === "policy" && (
              <section className="as-policy">
                <div>
                  <p className="as-eyebrow">Mô hình đang vận hành</p>
                  <h2>{policy.data.modelVersion}</h2>
                  <p>
                    Tham số chỉ đọc, lấy trực tiếp từ thuật toán backend. Thay
                    đổi trọng số cần kiểm định và triển khai phiên bản thuật
                    toán.
                  </p>
                  <div className="as-formula">
                    p mới = {policy.data.retainedWeight} × p cũ +{" "}
                    {policy.data.evidenceWeight} × kết quả
                  </div>
                  <dl>
                    <dt>Trọng số trạng thái cũ</dt>
                    <dd>{percent(policy.data.retainedWeight)}</dd>
                    <dt>Trọng số bằng chứng mới</dt>
                    <dd>{percent(policy.data.evidenceWeight)}</dd>
                    <dt>Ngưỡng xét đề xuất</dt>
                    <dd>&lt; {percent(policy.data.threshold)}</dd>
                    <dt>Độ tin cậy</dt>
                    <dd>min(n / {policy.data.confidenceEvidenceCap}, 1)</dd>
                    <dt>Quan hệ tiên quyết tham gia chọn bài</dt>
                    <dd>
                      {policy.data.prerequisitesAffectSelection
                        ? "Có"
                        : "Chưa áp dụng"}
                    </dd>
                  </dl>
                </div>
                <aside>
                  <h2>Quy tắc quyết định</h2>
                  <p>{policy.data.selectionRule}</p>
                  <ol>
                    <li>
                      Chỉ dùng bài Reading đã chấm và được phép công bố kết quả.
                    </li>
                    <li>
                      Câu đã trả lời, có ánh xạ mới cập nhật năng lực. Nhiều câu
                      cùng kiến thức được cập nhật theo thứ tự.
                    </li>
                    <li>
                      Chưa có bằng chứng hiển thị “—”; prior nội bộ 50% không
                      phải kết quả đánh giá.
                    </li>
                    <li>
                      Đề xuất liên kết bài luyện thật. Hoàn thành bài luyện cập
                      nhật năng lực và kết quả đề xuất.
                    </li>
                  </ol>
                  <p>
                    Chưa hỗ trợ Listening, Writing, Speaking, RAG Tutor, dự báo
                    hoặc lộ trình dài hạn. Các dạng câu Reading chỉ là proxy
                    theo ánh xạ, không chứng minh nguyên nhân lỗi sai.
                  </p>
                </aside>
              </section>
            )}
          </div>
        )}
      </DataState>
    </div>
  );
}

function OverviewWorkspace({
  graph,
  overview,
}: {
  graph: Graph;
  overview: Overview;
}) {
  const assessed = graph.components.filter(
    (c) => c.questionMappings || c.questionTypeMappings,
  ).length;
  const activities = graph.components.filter((c) => c.contentMappings).length;
  const evidence = graph.components.filter(
    (c) => c.learnersWithEvidence,
  ).length;
  return (
    <section className="as-section">
      <div className="as-metrics">
        <div>
          <span>Mô hình kiến thức</span>
          <strong>
            {graph.components.length}
            <small> đơn vị</small>
          </strong>
          <Link to="/adaptive-learning/knowledge">
            {
              graph.relations.filter((r) => r.relationType === "PREREQUISITE")
                .length
            }{" "}
            quan hệ tiên quyết <ArrowUpRight />
          </Link>
        </div>
        <div>
          <span>Phủ câu hỏi</span>
          <strong>
            {assessed}
            <small> / {graph.components.length} kiến thức</small>
          </strong>
          <span>Cụ thể hoặc theo dạng câu</span>
        </div>
        <div>
          <span>Hoạt động đang bật</span>
          <strong>{overview.activeContentMappings}</strong>
          <Link to="/adaptive-learning/activities">
            Kiểm tra nội dung khả dụng <ArrowUpRight />
          </Link>
        </div>
        <div>
          <span>Học viên có bằng chứng</span>
          <strong>{overview.learnersWithEvidence}</strong>
          <span>{overview.processedEvents} bài Reading đã xử lý</span>
        </div>
      </div>
      <div className="as-overview-grid">
        <section>
          <div className="as-section-heading">
            <div>
              <h2>Độ phủ mô hình kiến thức</h2>
              <p>Chọn ô để xử lý ánh xạ hoặc xem dữ liệu liên quan.</p>
            </div>
            <span>Reading</span>
          </div>
          <div className="as-table-scroll">
            <table className="as-coverage">
              <thead>
                <tr>
                  <th>Đơn vị kiến thức</th>
                  <th>Câu hỏi cụ thể</th>
                  <th>Theo dạng câu</th>
                  <th>Hoạt động</th>
                  <th>HV có bằng chứng</th>
                </tr>
              </thead>
              <tbody>
                {graph.components.map((c) => (
                  <tr key={c.code}>
                    <th>
                      <Link
                        to={`/adaptive-learning/components?component=${encodeURIComponent(c.code)}`}
                      >
                        {c.name}
                      </Link>
                    </th>
                    {[
                      c.questionMappings,
                      c.questionTypeMappings,
                      c.contentMappings,
                      c.learnersWithEvidence,
                    ].map((value, i) => (
                      <td key={i}>
                        <Link
                          className={
                            value ? "as-coverage-present" : "as-coverage-empty"
                          }
                          to={`/adaptive-learning/${i < 2 ? "questions" : i === 2 ? "activities" : "learners"}?component=${encodeURIComponent(c.code)}`}
                        >
                          {value || "Chưa có"}
                        </Link>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <aside className="as-quality">
          <h2>Chất lượng dữ liệu</h2>
          <p>Những khoảng trống cần xử lý trong mô hình.</p>
          <Link to="/adaptive-learning/components">
            <strong>{graph.components.length - assessed}</strong>
            <span>Kiến thức chưa có ánh xạ câu hỏi</span>
            <ArrowUpRight />
          </Link>
          <Link to="/adaptive-learning/activities">
            <strong>{graph.components.length - activities}</strong>
            <span>Kiến thức chưa có hoạt động</span>
            <ArrowUpRight />
          </Link>
          <Link to="/adaptive-learning/learners">
            <strong>{graph.components.length - evidence}</strong>
            <span>Kiến thức chưa có bằng chứng</span>
            <ArrowUpRight />
          </Link>
          <div className="as-queue-summary">
            <h3>Hàng đợi luyện tập</h3>
            <dl>
              <dt>Đề xuất đang ưu tiên</dt>
              <dd>{overview.activeRecommendations}</dd>
              <dt>Đề xuất đã được tiếp nhận</dt>
              <dd>{overview.acceptedRecommendations}</dd>
            </dl>
            <Link to="/adaptive-learning/recommendations">
              Xem theo học viên →
            </Link>
          </div>
          <p className="as-caption">
            Kiến thức không có tiên quyết có thể là kiến thức nền tảng. Không
            xem đây là lỗi dữ liệu.
          </p>
        </aside>
      </div>
    </section>
  );
}
