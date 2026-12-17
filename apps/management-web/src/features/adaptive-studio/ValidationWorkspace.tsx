import { useState, type FormEvent } from "react";
import type { Page } from "../../academic-types";
import { apiFetch } from "../../lib/api";
import {
  studio,
  date,
  percent,
  statusLabels,
  useStudioData,
  type Audit,
  type Graph,
  type Policy,
  type Simulation,
} from "./studio";
import { DataState, Inspector, Pagination, Technical } from "./StudioUi";

const tracePercent = (value: number | null | undefined) => value == null ? "—" : `${(value * 100).toLocaleString("vi-VN", {maximumFractionDigits:2})}%`;

export function ValidationWorkspace({
  graph,
  policy,
}: {
  graph: Graph;
  policy: Policy;
}) {
  const [component, setComponent] = useState(graph.components[0]?.code ?? "");
  const [mastery, setMastery] = useState("50");
  const [evidence, setEvidence] = useState("0");
  const [answers, setAnswers] = useState("Đúng, Sai, Đúng, Đúng, Đúng");
  const [version,setVersion] = useState(policy.modelVersion);
  const [questionType,setQuestionType] = useState("TRUE_FALSE_NOT_GIVEN");
  const [recent,setRecent] = useState("");
  const [result, setResult] = useState<Simulation>();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(event: FormEvent) {
    event.preventDefault();
    setError("");
    const parts = answers.trim()
      ? answers.split(/[,;\n]+/).map((s) => s.trim().toLocaleLowerCase())
      : [];
    if (parts.some((p) => !["đúng", "sai", "1", "0"].includes(p))) {
      setError("Nhập Đúng hoặc Sai, phân cách bằng dấu phẩy (tối đa 200 câu).");
      return;
    }
    if (recent.trim() && recent.split(/[,;\n]+/).some(x => !["đúng","sai","1","0"].includes(x.trim().toLocaleLowerCase()))) {
      setError("Kết quả gần đây phải là Đúng hoặc Sai."); return;
    }
    setBusy(true);
    try {
      const value = await apiFetch<Simulation>(`${studio}/simulate`, {
        method: "POST",
        body: JSON.stringify({
          componentCode: component,
          modelVersion: version,
          questionTypes: parts.map(() => questionType),
          initialRecentOutcomes: recent.trim() ? recent.split(/[,;\n]+/).map(x => x.trim() === "1" || x.trim().toLocaleLowerCase() === "đúng") : [],
          initialMastery: Number(mastery) / 100,
          initialEvidenceCount: Number(evidence),
          answers: parts.map((p) => p === "đúng" || p === "1"),
        }),
      });
      setResult(value);
      setStep(value.steps.length - 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không chạy được mô phỏng.");
    } finally {
      setBusy(false);
    }
  }
  const current = result?.steps[step];
  return (
    <section className="as-simulator">
      <aside>
        <h2>Sandbox kiểm định</h2>
        <p>
          Đầu vào giả định do bạn nhập. Chạy cùng hàm cập nhật backend, không
          ghi dữ liệu học viên.
        </p>
        <form className="as-form" onSubmit={run}>
          <label>Phiên bản policy<select value={version} onChange={e=>setVersion(e.target.value)}>{(policy.availableVersions ?? [policy.modelVersion]).map(v=><option key={v}>{v}</option>)}</select></label>
          <label>Dạng câu<select value={questionType} onChange={e=>setQuestionType(e.target.value)}>{["TRUE_FALSE_NOT_GIVEN","YES_NO_NOT_GIVEN","MULTIPLE_CHOICE","SENTENCE_COMPLETION","MATCHING_HEADINGS"].map(t=><option key={t}>{t}</option>)}</select></label>
          <label>Kết quả gần đây ban đầu (Đúng/Sai, tối đa 10 câu)<input value={recent} onChange={e=>setRecent(e.target.value)} /></label>

          <label>
            Đơn vị kiến thức
            <select
              required
              value={component}
              onChange={(e) => setComponent(e.target.value)}
            >
              {graph.components.map((c) => (
                <option value={c.code} key={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Thành thạo ban đầu (%)
            <input
              type="number"
              min="0"
              max="100"
              step=".1"
              required
              value={mastery}
              onChange={(e) => setMastery(e.target.value)}
            />
          </label>
          <label>
            Số bằng chứng ban đầu
            <input
              type="number"
              min="0"
              max="100000"
              required
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
            />
          </label>
          <label>
            Chuỗi câu trả lời
            <textarea
              rows={5}
              value={answers}
              onChange={(e) => setAnswers(e.target.value)}
            />
          </label>
          <div className="as-actions">
            <button
              type="button"
              onClick={() => setAnswers(Array(10).fill("Đúng").join(", "))}
            >
              10 câu đúng
            </button>
            <button
              type="button"
              onClick={() => setAnswers(Array(10).fill("Sai").join(", "))}
            >
              10 câu sai
            </button>
          </div>
          <button className="as-primary" disabled={busy || !component}>
            {busy ? "Đang mô phỏng…" : "Chạy mô phỏng"}
          </button>
          {error && (
            <p role="alert" className="as-error">
              {error}
            </p>
          )}
        </form>
        <dl className="as-inspector-section">
          <dt>Giữ trạng thái cũ</dt>
          <dd>{policy.retainedWeight == null ? "Thay đổi theo bằng chứng" : percent(policy.retainedWeight)}</dd>
          <dt>Trọng số kết quả mới</dt>
          <dd>{policy.evidenceWeight == null ? "Theo policy và dạng câu" : percent(policy.evidenceWeight)}</dd>
          <dt>Ngưỡng đề xuất</dt>
          <dd>{percent(policy.threshold)}</dd>
        </dl>
      </aside>
      <div className="as-simulation-result">
        <div className="as-section-heading">
          <div>
            <h2>Diễn biến thành thạo theo bằng chứng</h2>
            <p>Hệ số học và mức giảm ảnh hưởng đoán mò theo policy được chọn. Chỉ số hỗ trợ bằng chứng không phải xác suất hiệu chuẩn.</p>
          </div>
          <span>{result?.modelVersion ?? version}</span>
        </div>
        {!result ? (
          <div className="as-state">
            <strong>Nhập kịch bản và chạy mô phỏng</strong>
            <p>
              Biểu đồ và bảng trace chỉ xuất hiện sau khi backend tính kết quả.
            </p>
          </div>
        ) : (
          <>
            <div className="as-metrics">
              <div>
                <span>Bước hiện tại</span>
                <strong>{current?.step}</strong>
              </div>
              <div>
                <span>Thành thạo</span>
                <strong>{current && current.evidenceCount >= 2 ? `${current.assessmentStatus === "PROVISIONAL" ? "Sơ bộ · " : ""}${tracePercent(current.mastery)}` : "Chưa đánh giá"}</strong>
              </div>
              <div>
                <span>Chỉ số hỗ trợ bằng chứng</span>
                <strong>{current && current.evidenceCount >= 2 ? tracePercent(current.confidence) : "Chưa đủ bằng chứng"}</strong>
              </div>
              <div>
                <span>Đủ điều kiện xét đề xuất</span>
                <strong>{current?.eligible ? "Có" : "Không"}</strong>
              </div>
            </div>
            <svg
              className="as-trace-chart"
              viewBox="0 0 800 280"
              role="img"
              aria-label="Diễn biến thành thạo theo bước, đường ngang biểu thị ngưỡng 75%"
            >
              <line x1="45" y1="235" x2="770" y2="235" />
              <line x1="45" y1="25" x2="45" y2="235" />
              <line
                className="as-threshold"
                x1="45"
                y1={235 - result.threshold * 200}
                x2="770"
                y2={235 - result.threshold * 200}
              />
              <text x="50" y={225 - result.threshold * 200}>
                Ngưỡng {percent(result.threshold)}
              </text>
              {[0, 0.5, 1].map((p) => (
                <text key={p} x="0" y={240 - p * 200}>
                  {percent(p)}
                </text>
              ))}
              <polyline
                points={result.steps
                  .slice(0, step + 1).filter(s => s.evidenceCount >= 2)
                  .map(
                    (s) =>
                      `${45 + (s.step / Math.max(1, result.steps.length - 1)) * 725},${235 - s.mastery * 200}`,
                  )
                  .join(" ")}
              />
              {result.steps.slice(0, step + 1).filter(s => s.evidenceCount >= 2).map((s) => (
                <circle
                  key={s.step}
                  cx={45 + (s.step / Math.max(1, result.steps.length - 1)) * 725}
                  cy={235 - s.mastery * 200}
                  r="3"
                >
                  <title>
                    Bước {s.step}: {tracePercent(s.mastery)}
                  </title>
                </circle>
              ))}
              <text x="350" y="270">
                Số câu trả lời trong kịch bản
              </text>
            </svg>
            <div className="as-toolbar">
              <button disabled={!step} onClick={() => setStep((s) => s - 1)}>
                Lùi 1 bước
              </button>
              <input
                aria-label="Bước mô phỏng"
                type="range"
                min="0"
                max={result.steps.length - 1}
                value={step}
                onChange={(e) => setStep(Number(e.target.value))}
              />
              <button
                disabled={step >= result.steps.length - 1}
                onClick={() => setStep((s) => s + 1)}
              >
                Tiến 1 bước
              </button>
              <button onClick={() => setStep(result.steps.length - 1)}>
                Đến kết quả cuối
              </button>
            </div>
            <p className="as-caption">
              {result.explanation} Hoạt động ánh xạ ưu tiên:{" "}
              {result.activityTitle ?? "Chưa có"}.
            </p>
            <div className="as-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Bước</th>
                    <th>Kết quả giả định</th>
                    <th>Thành thạo</th>
                    <th>Bằng chứng</th>
                    <th>Hỗ trợ bằng chứng (chưa hiệu chuẩn)</th>
                    <th>Xét đề xuất</th>
                  </tr>
                </thead>
                <tbody>
                  {result.steps.slice(0, step + 1).map((s) => (
                    <tr key={s.step}>
                      <td>{s.step}</td>
                      <td>
                        {s.correct == null
                          ? "Khởi tạo"
                          : s.correct
                            ? "Đúng"
                            : "Sai"}
                      </td>
                      <td>{s.evidenceCount >= 2 ? `${s.assessmentStatus === "PROVISIONAL" ? "Sơ bộ · " : ""}${tracePercent(s.mastery)}` : "Chưa đánh giá"}</td>
                      <td>{s.evidenceCount}</td>
                      <td>{tracePercent(s.confidence)}</td>
                      <td>{s.eligible ? "Có" : "Không"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export function AuditWorkspace() {
  const [type, setType] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Audit>();
  const logs = useStudioData<Page<Audit>>(
    `${studio}/audit?${new URLSearchParams({ type, page: String(page), size: "20" })}`,
  );
  return (
    <section className="as-section">
      <div className="as-toolbar">
        <h2>Nhật ký thay đổi mô hình</h2>
        <span className="as-spacer" />
        <select
          aria-label="Lọc loại đối tượng"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(0);
          }}
        >
          <option value="">Tất cả đối tượng</option>
          <option value="COMPONENT">Đơn vị kiến thức</option>
          <option value="RELATION">Quan hệ</option>
          <option value="QUESTION_MAPPING">Ánh xạ câu hỏi</option>
          <option value="ACTIVITY">Hoạt động</option>
        </select>
      </div>
      <p className="as-caption">
        Nhật ký bắt đầu từ thời điểm triển khai Studio. Không dựng lại lịch sử
        trước đó. Can thiệp học viên được lưu ở lịch sử quyết định.
      </p>
      <div className={`as-master-detail ${selected ? "" : "as-detail-closed"}`}>
        <div className="as-main-panel">
          <DataState {...logs} empty={!logs.data?.content.length}>
            <div className="as-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Thay đổi</th>
                    <th>Thao tác</th>
                    <th>Thời điểm</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.data?.content.map((log) => (
                    <tr key={log.id} aria-selected={log.id === selected?.id}>
                      <th>
                        <button onClick={() => setSelected(log)}>
                          {log.summary}
                        </button>
                      </th>
                      <td>{statusLabels[log.action] ?? "Thay đổi"}</td>
                      <td>{date(log.occurredAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DataState>
          {logs.data && <Pagination page={logs.data} change={setPage} />}
        </div>
        {selected && (
          <Inspector
            title="Chi tiết thay đổi"
            close={() => setSelected(undefined)}
          >
            <section className="as-inspector-section">
              <h3>{selected.summary}</h3>
              <p>{date(selected.occurredAt)}</p>
              <h3>Trước thay đổi</h3>
              <pre>
                {selected.beforeValue
                  ? JSON.stringify(selected.beforeValue, null, 2)
                  : "Chưa có giá trị"}
              </pre>
              <h3>Sau thay đổi</h3>
              <pre>
                {selected.afterValue
                  ? JSON.stringify(selected.afterValue, null, 2)
                  : "Đã gỡ"}
              </pre>
            </section>
            <Technical>
              <p>Người thực hiện: {selected.actorId}</p>
              <p>Đối tượng: {selected.objectKey}</p>
            </Technical>
          </Inspector>
        )}
      </div>
    </section>
  );
}
