import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { adaptiveQuestionLabels } from "@ielts/contracts";
import type { Page } from "../../academic-types";
import { apiFetch } from "../../lib/api";
import {
  base,
  studio,
  statusLabels,
  useStudioData,
  type Activity,
  type Graph,
  type Question,
  type TestOption,
} from "./studio";
import {
  DataState,
  Inspector,
  Pagination,
  Technical,
  useUnsavedStudioChanges,
} from "./StudioUi";

export function MappingWorkspace({
  graph,
  mode,
  refresh,
}: {
  graph: Graph;
  mode: "activities" | "questions";
  refresh: () => void;
}) {
  const [params] = useSearchParams();
  const [query, setQuery] = useState("");
  const [component, setComponent] = useState(params.get("component") ?? "");
  const [status, setStatus] = useState("");
  const [version, setVersion] = useState(params.get("testVersionId") ?? "");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<Activity>();
  const [creating, setCreating] = useState(false);
  const [question, setQuestion] = useState<Question>();
  const [dirty, setDirty] = useState(false);
  useUnsavedStudioChanges(dirty);
  const tests = useStudioData<TestOption[]>(`${studio}/tests`);
  const selectedVersion = version || tests.data?.[0]?.versionId || "";
  const activities = useStudioData<Page<Activity>>(
    mode === "activities"
      ? `${studio}/activities?${new URLSearchParams({ q: query, component, status, page: String(page), size: "20" })}`
      : null,
    revision,
  );
  const questions = useStudioData<Page<Question>>(
    mode === "questions" && selectedVersion
      ? `${studio}/questions?${new URLSearchParams({ testVersionId: selectedVersion, q: query, page: String(page), size: "20" })}`
      : null,
    revision,
  );
  const discard = () => !dirty || window.confirm("Bỏ các thay đổi chưa lưu?");
  const changed = () => {
    setRevision((v) => v + 1);
    refresh();
    setDirty(false);
  };
  return (
    <section className="as-section">
      <div className="as-toolbar">
        <input
          aria-label="Tìm kiếm"
          placeholder={
            mode === "activities" ? "Tìm hoạt động…" : "Tìm nội dung câu hỏi…"
          }
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
        {mode === "activities" ? (
          <>
            <select
              aria-label="Lọc đơn vị kiến thức"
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
              aria-label="Trạng thái hoạt động"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Mọi trạng thái</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="INACTIVE">Tạm tắt</option>
            </select>
            <span className="as-spacer" />
            <button
              className="as-primary"
              onClick={() => {
                if (!discard()) return;
                setDirty(false);
                setCreating(true);
                setSelected(undefined);
              }}
            >
              Thêm hoạt động
            </button>
          </>
        ) : (
          <select
            aria-label="Chọn đề Reading đã xuất bản"
            value={selectedVersion}
            onChange={(e) => {
              if (!discard()) return;
              setVersion(e.target.value);
              setQuestion(undefined);
              setPage(0);
              setDirty(false);
            }}
          >
            <option value="">Chọn đề Reading…</option>
            {tests.data?.map((t) => (
              <option key={t.versionId} value={t.versionId}>
                {t.title}
                {t.ready ? "" : " · Chưa sẵn sàng"}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className="as-caption">
        {mode === "activities"
          ? "Hoạt động liên kết nội dung thật. Đề xuất chỉ mở được khi tìm thấy đề Reading đã xuất bản và học viên có quyền luyện tập."
          : "Ánh xạ cụ thể được ưu tiên trước ánh xạ mặc định theo dạng câu. Chỉ hiển thị câu hỏi của đề Reading hiện đã xuất bản. Ánh xạ mới áp dụng cho bằng chứng tiếp theo; dùng Tính lại bằng chứng để dựng lại năng lực từ bài cũ."}
      </p>
      {tests.error && (
        <p className="as-error" role="alert">
          Không tải được danh mục đề: {tests.error}
        </p>
      )}
      <div
        className={`as-master-detail ${selected || creating || question ? "" : "as-detail-closed"}`}
      >
        <div className="as-main-panel">
          {mode === "activities" ? (
            <DataState {...activities} empty={!activities.data?.content.length}>
              <div className="as-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Hoạt động luyện tập</th>
                      <th>Kiến thức</th>
                      <th>Nội dung khả dụng</th>
                      <th>Ưu tiên</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activities.data?.content.map((a) => (
                      <tr key={a.id} aria-selected={a.id === selected?.id}>
                        <th>
                          <button
                            onClick={() => {
                              if (!discard()) return;
                              setDirty(false);
                              setCreating(false);
                              setSelected(a);
                            }}
                          >
                            {a.title}
                          </button>
                          <small>
                            {a.durationMinutes == null
                              ? "Chưa đặt thời lượng"
                              : `${a.durationMinutes} phút`}{" "}
                            ·{" "}
                            {a.difficulty === "EASY"
                              ? "Cơ bản"
                              : a.difficulty === "HARD"
                                ? "Nâng cao"
                                : a.difficulty === "MEDIUM"
                                  ? "Trung bình"
                                  : "Chưa đặt độ khó"}
                          </small>
                        </th>
                        <td>{a.componentName}</td>
                        <td>
                          <span
                            className={
                              a.availability === "NO_CONTENT"
                                ? "as-weak-text"
                                : ""
                            }
                          >
                            {a.availableContents ?? "—"} ·{" "}
                            {statusLabels[a.availability] ?? "Chưa xác định"}
                          </span>
                        </td>
                        <td>{a.priority}</td>
                        <td>{a.active ? "Hoạt động" : "Tạm tắt"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </DataState>
          ) : (
            <DataState
              loading={tests.loading || questions.loading}
              error={questions.error}
              empty={
                !!tests.data &&
                (!selectedVersion || !questions.data?.content.length)
              }
            >
              <div className="as-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Câu</th>
                      <th>Nội dung</th>
                      <th>Dạng câu</th>
                      <th>Kiến thức</th>
                      <th>Ánh xạ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {questions.data?.content.map((q) => (
                      <tr key={q.key} aria-selected={q.key === question?.key}>
                        <td>{q.number}</td>
                        <th>
                          <button
                            onClick={() => {
                              if (!discard()) return;
                              setDirty(false);
                              setQuestion(q);
                            }}
                          >
                            {q.prompt || "Câu hỏi không có prompt riêng"}
                          </button>
                        </th>
                        <td>{adaptiveQuestionLabels[q.type] ?? "Dạng khác"}</td>
                        <td>
                          {graph.components.find(
                            (c) => c.code === q.componentCode,
                          )?.name ?? "Chưa ánh xạ"}
                        </td>
                        <td>
                          {q.explicit
                            ? "Cụ thể"
                            : q.componentCode
                              ? "Theo dạng câu"
                              : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </DataState>
          )}
          {(mode === "activities" ? activities.data : questions.data) && (
            <Pagination
              page={(mode === "activities" ? activities.data : questions.data)!}
              change={setPage}
            />
          )}
        </div>
        {(selected || creating) && (
          <Inspector
            title={creating ? "Thêm hoạt động" : "Chi tiết hoạt động"}
            close={() => {
              if (discard()) {
                setSelected(undefined);
                setCreating(false);
                setDirty(false);
              }
            }}
          >
            <ActivityEditor
              key={selected?.id ?? "new"}
              item={selected}
              graph={graph}
              tests={tests.data ?? []}
              changed={changed}
              dirty={setDirty}
            />
          </Inspector>
        )}
        {question && mode === "questions" && (
          <Inspector
            title={`Ánh xạ câu ${question.number}`}
            close={() => {
              if (discard()) {
                setQuestion(undefined);
                setDirty(false);
              }
            }}
          >
            <QuestionEditor
              key={`${selectedVersion}:${question.key}`}
              question={question}
              version={selectedVersion}
              graph={graph}
              changed={changed}
              dirty={setDirty}
            />
          </Inspector>
        )}
      </div>
    </section>
  );
}

function QuestionEditor({
  question,
  version,
  graph,
  changed,
  dirty,
}: {
  question: Question;
  version: string;
  graph: Graph;
  changed: () => void;
  dirty: (v: boolean) => void;
}) {
  const [component, setComponent] = useState(
    question.explicit ? (question.componentCode ?? "") : "",
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      await apiFetch(
        `${studio}/question-mappings?${new URLSearchParams({ testVersionId: version, questionKey: question.key })}`,
        {
          method: "PUT",
          body: JSON.stringify({ componentCode: component || null }),
        },
      );
      changed();
      setNotice("Đã lưu ánh xạ câu hỏi.");
    } catch (value) {
      setNotice(value instanceof Error ? value.message : "Không lưu được.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="as-inspector-section">
        {question.prompt || "Không có prompt riêng."}
      </p>
      <form className="as-form" onSubmit={save} onChange={() => dirty(true)}>
        <label>
          Đơn vị kiến thức
          <select
            value={component}
            onChange={(e) => setComponent(e.target.value)}
          >
            <option value="">Dùng ánh xạ mặc định theo dạng câu</option>
            {graph.components.map((c) => (
              <option value={c.code} key={c.code}>
                {c.name}
                {c.active ? "" : " · Tạm tắt"}
              </option>
            ))}
          </select>
        </label>
        <p>
          Đánh giá này là bằng chứng theo ánh xạ, chưa xác định nguyên nhân nhận
          thức của lỗi sai.
        </p>
        <button className="as-primary" disabled={busy}>
          {busy ? "Đang lưu…" : "Lưu ánh xạ"}
        </button>
        {notice && <p role="status">{notice}</p>}
      </form>
      <Technical>
        <code>{question.key}</code>
        <p>Phiên bản: {version}</p>
      </Technical>
    </>
  );
}

function questionFilter(href: string) {
  try {
    return (
      new URL(href, "https://local.invalid").searchParams.get(
        "questionTypes",
      ) ?? ""
    );
  } catch {
    return "";
  }
}

function ActivityEditor({
  item,
  graph,
  tests,
  changed,
  dirty,
}: {
  item?: Activity;
  graph: Graph;
  tests: TestOption[];
  changed: () => void;
  dirty: (v: boolean) => void;
}) {
  const [form, setForm] = useState({
    componentCode:
      item?.componentCode ?? graph.components.find((c) => c.active)?.code ?? "",
    title: item?.title ?? "",
    targetType: item?.targetType ?? "PRACTICE_FILTER",
    targetId: item?.targetId ?? "",
    href: item?.href ?? "/student/practice?skill=READING",
    durationMinutes: String(item?.durationMinutes ?? 15),
    difficulty: item?.difficulty ?? "MEDIUM",
    priority: String(item?.priority ?? 0),
    active: item?.active ?? true,
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  function field<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    dirty(true);
    setForm((f) => ({ ...f, [key]: value }));
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      await apiFetch(`${base}/content-mappings${item ? `/${item.id}` : ""}`, {
        method: item ? "PUT" : "POST",
        body: JSON.stringify({
          ...form,
          targetId: form.targetId || null,
          durationMinutes: form.durationMinutes
            ? Number(form.durationMinutes)
            : null,
          priority: Number(form.priority),
        }),
      });
      changed();
      setNotice("Đã lưu hoạt động luyện tập.");
    } catch (value) {
      setNotice(value instanceof Error ? value.message : "Không lưu được.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="as-form" onSubmit={save}>
      <label>
        Tên hoạt động
        <input
          required
          maxLength={180}
          value={form.title}
          onChange={(e) => field("title", e.target.value)}
        />
      </label>
      <label>
        Kiến thức
        <select
          required
          value={form.componentCode}
          onChange={(e) => field("componentCode", e.target.value)}
        >
          {graph.components.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Nguồn nội dung
        <select
          value={form.targetType}
          onChange={(e) =>
            field("targetType", e.target.value as Activity["targetType"])
          }
        >
          <option value="PRACTICE_FILTER">Bộ lọc luyện tập</option>
          <option value="TEST_VERSION">Đề Reading đã xuất bản</option>
          <option value="LEARNING_RESOURCE">Học liệu tham khảo</option>
          <option value="EXERCISE_TEMPLATE">Mẫu bài tập tham khảo</option>
        </select>
      </label>
      {form.targetType === "TEST_VERSION" && (
        <label>
          Phiên bản đề
          <select
            required
            value={form.targetId}
            onChange={(e) => field("targetId", e.target.value)}
          >
            <option value="">Chọn đề…</option>
            {tests.map((t) => (
              <option key={t.versionId} value={t.versionId}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {form.targetType === "PRACTICE_FILTER" && (
        <label>
          Dạng câu luyện tập
          <select
            value={questionFilter(form.href)}
            onChange={(e) =>
              field(
                "href",
                `/student/practice?skill=READING${e.target.value ? `&questionTypes=${e.target.value}` : ""}`,
              )
            }
          >
            <option value="">Tất cả dạng câu Reading</option>
            {Object.entries(adaptiveQuestionLabels).map(([code, label]) => (
              <option value={code} key={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="as-form-pair">
        <label>
          Thời lượng (phút)
          <input
            type="number"
            min="1"
            max="300"
            value={form.durationMinutes}
            onChange={(e) => field("durationMinutes", e.target.value)}
          />
        </label>
        <label>
          Độ ưu tiên
          <input
            type="number"
            min="-100"
            max="100"
            required
            value={form.priority}
            onChange={(e) => field("priority", e.target.value)}
          />
        </label>
      </div>
      <label>
        Độ khó
        <select
          value={form.difficulty}
          onChange={(e) =>
            field(
              "difficulty",
              e.target.value as NonNullable<Activity["difficulty"]>,
            )
          }
        >
          <option value="EASY">Cơ bản</option>
          <option value="MEDIUM">Trung bình</option>
          <option value="HARD">Nâng cao</option>
        </select>
      </label>
      <label className="as-checkbox">
        <input
          type="checkbox"
          checked={form.active}
          onChange={(e) => field("active", e.target.checked)}
        />
        Đang hoạt động
      </label>
      <p>
        Thời lượng và độ khó là metadata. Priority chỉ phân xử khi cùng mức
        thành thạo; không đổi trọng số cập nhật.
      </p>
      <details>
        <summary>Cấu hình liên kết nâng cao</summary>
        <label>
          Đường dẫn nội bộ
          <input
            required
            value={form.href}
            onChange={(e) => field("href", e.target.value)}
          />
        </label>
        {form.targetType !== "TEST_VERSION" && (
          <label>
            ID nội dung (nếu có)
            <input
              value={form.targetId}
              onChange={(e) => field("targetId", e.target.value)}
            />
          </label>
        )}
      </details>
      <button className="as-primary" disabled={busy}>
        {busy ? "Đang lưu…" : "Lưu hoạt động"}
      </button>
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}
