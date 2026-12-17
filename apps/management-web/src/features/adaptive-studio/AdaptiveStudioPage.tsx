import { ArrowClockwise, Graph as GraphIcon, SquaresFour, Student, TreeStructure, ClipboardText, SlidersHorizontal } from "@phosphor-icons/react";
import { LearningIllustration } from "@ielts/ui";
import { useState } from "react";
import {
  Navigate,
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import type { AdaptiveLearnerProfile } from "@ielts/contracts";
import { useAuth } from "../../auth/AuthContext";
import { base, studio, useStudioData, type Graph, type Policy } from "./studio";
import { DataState } from "./StudioUi";
import { KnowledgeWorkspace } from "./KnowledgeWorkspace";
import { MappingWorkspace } from "./MappingWorkspace";
import { LearnerWorkspace } from "./LearnerWorkspace";
import { AuditWorkspace, ValidationWorkspace } from "./ValidationWorkspace";
import { MasteryPolicyPanel } from "./MasteryPolicyPanel";
import {
  ClassroomOverviewPanel,
  ClassroomLearners,
  classroomBase,
  type Classroom,
  type ClassroomOverview,
} from "./ClassroomWorkspace";
import "./studio.css";

const sections = [
  ["overview", "Tổng quan lớp", SquaresFour],
  ["learners", "Học viên", Student],
  ["model", "Mô hình kiến thức", TreeStructure],
  ["decisions", "Đề xuất & bằng chứng", ClipboardText],
  ["advanced", "Nâng cao", SlidersHorizontal],
] as const;
const legacy: Record<string, [string, string]> = {
  knowledge: ["model", "knowledge"],
  components: ["model", "components"],
  questions: ["model", "questions"],
  activities: ["model", "activities"],
  evidence: ["decisions", "evidence"],
  recommendations: ["decisions", "decisions"],
  audit: ["decisions", "audit"],
  validation: ["advanced", "simulation"],
  policy: ["advanced", "policy"],
};
export default function AdaptiveStudioPage() {
  const { section } = useParams();
  const navigate = useNavigate();
  const { roles } = useAuth();
  const admin = roles.includes("admin"),
    globalRead = admin || roles.includes("admissions");
  const canOverride = admin || roles.includes("teacher");
  const [params, setParams] = useSearchParams();
  const [revision, setRevision] = useState(0);
  const old = section ? legacy[section] : undefined;
  const current = old?.[0] ?? section ?? "overview";
  const globalScope =
    globalRead &&
    params.get("scope") === "global" &&
    ["learners", "decisions"].includes(current);
  const courses = useStudioData<Classroom[]>(
    `${base}/classrooms${!params.get("courseId") && params.get("learnerId") ? `?learnerId=${params.get("learnerId")}` : ""}`,
    revision,
  );
  const course = globalScope
    ? ""
    : (params.get("courseId") ?? courses.data?.[0]?.id ?? "");
  const needsCourse =
    ["overview", "learners", "decisions"].includes(current) &&
    !(current === "decisions" && params.get("tab") === "audit");
  const selectedProfile = useStudioData<AdaptiveLearnerProfile>(
    globalRead && current === "model" && params.get("learnerId")
      ? `${base}/learners/${params.get("learnerId")}`
      : null,
    revision,
  );
  const overview = useStudioData<ClassroomOverview>(
    course && needsCourse ? classroomBase(course) : null,
    revision,
  );
  const graph = useStudioData<Graph>(
    globalRead && (["model", "advanced"].includes(current) || globalScope)
      ? `${base}/knowledge-map`
      : null,
    revision,
  );
  const policy = useStudioData<Policy>(
    globalRead && current === "advanced" ? `${studio}/policy` : null,
    revision,
  );
  const recommendationPolicy = useStudioData<{
    version: string;
    parameters: unknown;
    overrideMaximumDays: number;
  }>(
    admin && current === "advanced" ? `${studio}/recommendation-policy` : null,
    revision,
  );
  const visible = sections.filter(
    ([key]) => globalRead || !["model", "advanced"].includes(key),
  );
  const tab =
    params.get("tab") ??
    (current === "model"
      ? "components"
      : current === "advanced"
        ? "policy"
        : "decisions");
  if (old) {
    const query = new URLSearchParams(params);
    query.set("tab", old[1]);
    return <Navigate replace to={`/adaptive-learning/${old[0]}?${query}`} />;
  }
  if (!section || !visible.some(([key]) => key === current))
    return (
      <Navigate
        replace
        to={`/adaptive-learning/overview${params.size ? `?${params}` : ""}`}
      />
    );
  function target(key: string) {
    const query = new URLSearchParams(params);
    query.delete("tab");
    return `/adaptive-learning/${key}${query.size ? `?${query}` : ""}`;
  }
  const mainGraph = globalScope ? graph.data : overview.data?.graph;
  return (
    <div className="adaptive-studio">
      <header className="as-page-header">
        <div className="as-page-title">
          <span className="as-studio-icon">
            <GraphIcon size={24} />
          </span>
          <div>
            <h1>Adaptive Learning Studio</h1>
            <p>Reading · Mastery không phải band IELTS</p>
          </div>
        </div>
        <div className="as-header-actions"><LearningIllustration className="as-academic-mark"/><button
          onClick={() => setRevision((r) => r + 1)}
          disabled={courses.loading || overview.loading || graph.loading}
        >
          <ArrowClockwise size={16} />
          Làm mới
        </button></div>
      </header>
      <nav className="as-navigation" aria-label="Các khu vực Adaptive Learning">
        {visible.map(([key, label, Icon]) => (
          <Link
            key={key}
            to={target(key)}
            aria-current={current === key ? "page" : undefined}
          >
            <Icon size={21} weight="duotone" aria-hidden="true"/>{label}
          </Link>
        ))}
      </nav>
      <label className="as-mobile-navigation">
        Màn hình
        <select
          aria-label="Chọn màn Adaptive Learning"
          value={current}
          onChange={(e) => navigate(target(e.target.value))}
        >
          {visible.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {needsCourse && (
        <div className="as-toolbar as-class-filter">
          <label>
            Khóa học / lớp
            <select
              aria-label="Khóa học / lớp"
              value={globalScope ? "global" : course}
              onChange={(e) =>
                setParams((p) => {
                  p.delete("learnerId");
                  p.delete("tab");
                  if (e.target.value === "global") {
                    p.set("scope", "global");
                    p.delete("courseId");
                  } else {
                    p.delete("scope");
                    p.set("courseId", e.target.value);
                  }
                  return p;
                })
              }
            >
              <option value="">Chọn khóa Reading…</option>
              {globalRead && ["learners", "decisions"].includes(current) && (
                <option value="global">
                  Toàn hệ thống — ma trận và hồ sơ cũ
                </option>
              )}
              {courses.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </label>
          <p className="as-caption">
            Một khóa học là một lớp. Chỉ hiển thị dữ liệu trong phạm vi được cấp
            quyền.
          </p>
        </div>
      )}
      <DataState loading={courses.loading} error={courses.error}>
        {needsCourse && !course && !globalScope && (
          <div className="as-state">
            Chọn khóa Reading để xem dữ liệu lớp. Chưa có khóa phù hợp với quyền
            hiện tại.
          </div>
        )}
        {current === "overview" && course && (
          <DataState {...overview}>
            {overview.data && (
              <ClassroomOverviewPanel data={overview.data} course={course} />
            )}
          </DataState>
        )}
        {current === "learners" && course && (
          <DataState {...overview}>
            {mainGraph && (
              <ClassroomLearners
                key={course}
                course={course}
                graph={mainGraph}
                canOverride={canOverride}
              />
            )}
          </DataState>
        )}
        {current === "decisions" && (
          <>
            {admin && (
              <nav className="as-subnav">
                <Link
                  to={`/adaptive-learning/decisions?${new URLSearchParams({ ...Object.fromEntries(params), tab: "decisions" })}`}
                >
                  Đề xuất và bằng chứng
                </Link>
                <Link
                  to={`/adaptive-learning/decisions?${new URLSearchParams({ ...Object.fromEntries(params), tab: "audit" })}`}
                >
                  Nhật ký hệ thống
                </Link>
              </nav>
            )}
            {tab === "audit" ? (
              admin ? (
                <AuditWorkspace />
              ) : (
                <p role="alert">Nhật ký hệ thống dành cho quản trị viên.</p>
              )
            ) : (
              course && (
                <DataState {...overview}>
                  {mainGraph && (
                    <ClassroomLearners
                      key={course}
                      course={course}
                      graph={mainGraph}
                      canOverride={canOverride}
                      records
                    />
                  )}
                </DataState>
              )
            )}
          </>
        )}
        {globalScope && tab !== "audit" && (
          <DataState {...graph}>
            {graph.data && (
              <LearnerWorkspace
                graph={graph.data}
                canManage={admin}
                mode={
                  current === "learners"
                    ? "learners"
                    : tab === "evidence"
                      ? "evidence"
                      : "recommendations"
                }
              />
            )}
          </DataState>
        )}
        {current === "model" && globalRead && (
          <DataState
            loading={graph.loading || selectedProfile.loading}
            error={graph.error || selectedProfile.error}
          >
            {graph.data && (
              <>
                <nav className="as-subnav" aria-label="Mô hình kiến thức">
                  {[
                    ["components", "Kiến thức"],
                    ...(admin
                      ? [
                          ["questions", "Ánh xạ câu hỏi"],
                          ["activities", "Hoạt động"],
                        ]
                      : []),
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      aria-pressed={
                        tab === key ||
                        (key === "components" && tab === "knowledge")
                      }
                      onClick={() =>
                        setParams((p) => {
                          p.set("tab", key);
                          return p;
                        })
                      }
                    >
                      {label}
                    </button>
                  ))}
                </nav>
                {(tab === "components" || tab === "knowledge") && (
                  <KnowledgeWorkspace
                    key={tab}
                    graph={graph.data}
                    canManage={admin}
                    refresh={() => setRevision((r) => r + 1)}
                    initialList={tab !== "knowledge"}
                    profile={selectedProfile.data}
                  />
                )}
                {(tab === "questions" || tab === "activities") && admin && (
                  <MappingWorkspace
                    graph={graph.data}
                    mode={tab}
                    refresh={() => setRevision((r) => r + 1)}
                  />
                )}
              </>
            )}
          </DataState>
        )}
        {current === "advanced" && globalRead && (
          <DataState {...policy}>
            {policy.data && (
              <>
                <nav className="as-subnav" aria-label="Nâng cao">
                  <button
                    aria-pressed={tab === "policy"}
                    onClick={() =>
                      setParams((p) => {
                        p.set("tab", "policy");
                        return p;
                      })
                    }
                  >
                    Quy tắc
                  </button>
                  {admin && (
                    <button
                      aria-pressed={tab === "simulation"}
                      onClick={() =>
                        setParams((p) => {
                          p.set("tab", "simulation");
                          return p;
                        })
                      }
                    >
                      Mô phỏng
                    </button>
                  )}
                </nav>
                {tab === "simulation" && admin ? (
                  <DataState {...graph}>
                    {graph.data && (
                      <ValidationWorkspace
                        graph={graph.data}
                        policy={policy.data}
                      />
                    )}
                  </DataState>
                ) : (
                  <>
                    <MasteryPolicyPanel policy={policy.data} />
                    {admin && (
                      <DataState {...recommendationPolicy}>
                        {recommendationPolicy.data && (
                          <details className="as-section">
                            <summary>
                              Chính sách đề xuất ·{" "}
                              {recommendationPolicy.data.version}
                            </summary>
                            <p>
                              Giới hạn khóa giáo viên:{" "}
                              {recommendationPolicy.data.overrideMaximumDays}{" "}
                              ngày. Trọng số theo tần suất dữ liệu hệ thống,
                              không phải mức tác động đã đo lên band.
                            </p>
                            <pre>
                              {JSON.stringify(
                                recommendationPolicy.data.parameters,
                                null,
                                2,
                              )}
                            </pre>
                          </details>
                        )}
                      </DataState>
                    )}
                  </>
                )}
              </>
            )}
          </DataState>
        )}
      </DataState>
    </div>
  );
}
