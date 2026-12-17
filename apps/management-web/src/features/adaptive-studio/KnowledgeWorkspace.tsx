import { isProvisional, hasReachedThreshold } from "@ielts/contracts";
import {
  ArrowsOut,
  MagnifyingGlass,
  Minus,
  Plus,
  Graph as GraphIcon,
  ListBullets,
  ArrowsClockwise,
} from "@phosphor-icons/react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { AdaptiveLearnerProfile } from "@ielts/contracts";
import { apiFetch } from "../../lib/api";
import {
  base,
  studio,
  percent,
  type Component,
  type Graph,
  type Relation,
} from "./studio";
import {
  Inspector,
  ResizeHandle,
  Technical,
  useUnsavedStudioChanges,
} from "./StudioUi";

export function KnowledgeWorkspace({
  graph,
  canManage,
  refresh,
  initialList = false,
  profile,
}: {
  graph: Graph;
  canManage: boolean;
  refresh: () => void;
  initialList?: boolean;
  profile?: AdaptiveLearnerProfile;
}) {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [list, setList] = useState(
    () => initialList || window.matchMedia("(max-width: 900px)").matches,
  );
  const [labels, setLabels] = useState(true);
  const [explorer, setExplorer] = useState(true);
  const [inspector, setInspector] = useState(
    () =>
      window.matchMedia("(min-width: 901px)").matches ||
      !!params.get("component"),
  );
  const [width, setWidth] = useState(320);
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(0);
  const [extraColumns, setExtraColumns] = useState(true);
  const [layout, setLayout] = useState<"grid" | "radial">("grid");
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const [connecting, setConnecting] = useState<string>();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [creating, setCreating] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedStudioChanges(dirty);
  const workspace = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 700, height: 500 });
  useEffect(() => {
    if (!canvas.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setViewport({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, [list]);
  const selected = graph.components.find(
    (c) => c.code === params.get("component"),
  );
  const filtered = useMemo(
    () =>
      graph.components
        .filter(
          (c) =>
            c.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()) &&
            (!filter ||
              (filter === "active"
                ? c.active
                : filter === "missing"
                  ? !c.questionMappings && !c.questionTypeMappings
                  : !c.contentMappings)),
        )
        .sort((a, b) =>
          sort === "name"
            ? a.name.localeCompare(b.name)
            : b.learnersWithEvidence - a.learnersWithEvidence,
        ),
    [graph.components, query, filter, sort],
  );
  const columns = Math.max(1, Math.floor(viewport.width / 250));
  const nodes = useMemo(
    () =>
      filtered.map((component, i) => ({
        ...component,
        x:
          layout === "grid"
            ? 130 + (i % columns) * 250
            : 460 + Math.cos((i / filtered.length) * Math.PI * 2) * 340,
        y:
          layout === "grid"
            ? 65 + Math.floor(i / columns) * 105
            : 420 + Math.sin((i / filtered.length) * Math.PI * 2) * 330,
      })),
    [filtered, layout, columns],
  );
  const nodeMap = new Map(nodes.map((node) => [node.code, node]));
  const canvasHeight = Math.max(
    540,
    layout === "radial" ? 850 : Math.ceil(nodes.length / columns) * 105 + 50,
  );
  const related = new Set(
    graph.relations
      .filter(
        (r) =>
          selected &&
          (r.prerequisiteCode === selected.code ||
            r.targetCode === selected.code),
      )
      .flatMap((r) => [r.prerequisiteCode, r.targetCode]),
  );
  const pick = (code: string) => {
    if (dirty && !window.confirm("Bỏ các thay đổi chưa lưu?")) return;
    setDirty(false);
    setCreating(false);
    setInspector(true);
    setParams(
      (next) => {
        next.set("component", code);
        return next;
      },
      { replace: true },
    );
  };
  async function relation(value: Relation, remove = false) {
    if (remove && !window.confirm("Gỡ quan hệ này khỏi mô hình dùng chung?"))
      return;
    setPending(true);
    setMessage("");
    try {
      await apiFetch(`${studio}/relations`, {
        method: remove ? "DELETE" : "POST",
        body: JSON.stringify(value),
      });
      refresh();
      setMessage(remove ? "Đã gỡ quan hệ." : "Đã lưu quan hệ.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Không lưu được quan hệ.",
      );
    } finally {
      setPending(false);
      setConnecting(undefined);
    }
  }
  function focus(code: string) {
    pick(code);
    const node = nodeMap.get(code);
    if (node)
      setView({
        x: Math.min(0, viewport.width / 2 - node.x),
        y: Math.min(0, viewport.height / 2 - node.y),
        scale: 1,
      });
  }
  return (
    <div className="as-knowledge" ref={workspace}>
      <div className="as-toolbar">
        <button
          className="as-explorer-toggle"
          aria-pressed={explorer}
          onClick={() => setExplorer(!explorer)}
        >
          Explorer
        </button>
        <div className="as-search">
          <MagnifyingGlass size={16} />
          <input
            aria-label="Tìm kiến thức"
            placeholder="Tìm kiến thức…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <select
          aria-label="Độ phủ kiến thức"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(0);
          }}
        >
          <option value="">Tất cả kiến thức</option>
          <option value="active">Đang hoạt động</option>
          <option value="missing">Chưa ánh xạ câu hỏi</option>
          <option value="content">Chưa ánh xạ hoạt động</option>
        </select>
        <span className="as-spacer" />
        <button
          aria-pressed={!list}
          title="Bản đồ"
          onClick={() => setList(false)}
        >
          <GraphIcon size={18} />
        </button>
        <button
          aria-pressed={list}
          title="Bảng dữ liệu"
          onClick={() => setList(true)}
        >
          <ListBullets size={18} />
        </button>
        <button
          aria-pressed={inspector}
          onClick={() => setInspector(!inspector)}
        >
          Chi tiết
        </button>
        {canManage && !profile && (
          <button
            className="as-primary"
            onClick={() => {
              if (dirty && !window.confirm("Bỏ các thay đổi chưa lưu?")) return;
              setCreating(true);
              setInspector(true);
            }}
          >
            <Plus size={15} />
            Thêm kiến thức
          </button>
        )}
      </div>
      {message && (
        <p className="as-notice" role="status">
          {message}
        </p>
      )}
      <div
        className={`as-workspace ${explorer ? "" : "as-no-explorer"} ${inspector ? "" : "as-no-inspector"}`}
        style={{ "--inspector-width": `${width}px` } as CSSProperties}
      >
        {explorer && (
          <aside className="as-explorer">
            <h2>Mô hình kiến thức</h2>
            <details open>
              <summary>
                Reading <span>{filtered.length}</span>
              </summary>
              <p>Phân nhóm theo kỹ năng. Quan hệ được thể hiện trên bản đồ.</p>
              {filtered.map((c) => (
                <button
                  key={c.code}
                  aria-pressed={selected?.code === c.code}
                  onClick={() => focus(c.code)}
                >
                  <span className={`as-dot ${c.active ? "" : "as-dot-off"}`} />
                  {c.name}
                </button>
              ))}
            </details>
          </aside>
        )}
        <div className="as-main-panel">
          {list ? (
            <>
              <div className="as-toolbar">
                <span>{filtered.length} đơn vị kiến thức</span>
                <span className="as-spacer" />
                <select
                  aria-label="Sắp xếp kiến thức"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="name">Tên A–Z</option>
                  <option value="evidence">Nhiều học viên có bằng chứng</option>
                </select>
                <label>
                  <input
                    type="checkbox"
                    checked={extraColumns}
                    onChange={(e) => setExtraColumns(e.target.checked)}
                  />{" "}
                  Cột mở rộng
                </label>
              </div>
              <div className="as-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Đơn vị kiến thức</th>
                      <th>Câu hỏi</th>
                      <th>Dạng câu</th>
                      <th>Hoạt động</th>
                      {extraColumns && (
                        <>
                          <th>Học viên</th>
                          <th>Trạng thái</th>
                        </>
                      )}
                      {profile && <th>Thành thạo</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(page * 20, page * 20 + 20).map((c) => (
                      <tr
                        key={c.code}
                        aria-selected={c.code === selected?.code}
                      >
                        <th>
                          <button onClick={() => pick(c.code)}>{c.name}</button>
                        </th>
                        <td>{c.questionMappings}</td>
                        <td>{c.questionTypeMappings}</td>
                        <td>{c.contentMappings}</td>
                        {extraColumns && (
                          <>
                            <td>{c.learnersWithEvidence}</td>
                            <td>{c.active ? "Hoạt động" : "Tạm tắt"}</td>
                          </>
                        )}
                        {profile && (
                          <td>
                            {profile.knowledgeStates.some(s => s.componentCode===c.code && s.evidenceCount>=2)
                              ? `${isProvisional(profile.knowledgeStates.find(s=>s.componentCode===c.code)) ? "Sơ bộ · " : ""}${percent(profile.knowledgeStates.find(s => s.componentCode===c.code)?.masteryProbability)}`
                              : "Chưa đánh giá"}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!filtered.length && (
                  <p className="as-state">Không có kiến thức phù hợp.</p>
                )}
              </div>
              <footer className="as-pagination">
                <span>Trang {page + 1}</span>
                <button disabled={!page} onClick={() => setPage(page - 1)}>
                  Trước
                </button>
                <button
                  disabled={(page + 1) * 20 >= filtered.length}
                  onClick={() => setPage(page + 1)}
                >
                  Sau
                </button>
              </footer>
            </>
          ) : (
            <>
              <div className="as-graph-tools">
                <button
                  title="Thu nhỏ"
                  onClick={() =>
                    setView((v) => ({
                      ...v,
                      scale: Math.max(0.25, v.scale - 0.15),
                    }))
                  }
                >
                  <Minus />
                </button>
                <output>{Math.round(view.scale * 100)}%</output>
                <button
                  title="Phóng to"
                  onClick={() =>
                    setView((v) => ({
                      ...v,
                      scale: Math.min(3, v.scale + 0.15),
                    }))
                  }
                >
                  <Plus />
                </button>
                <button
                  onClick={() =>
                    setView({
                      x: 0,
                      y: 0,
                      scale: Math.min(1, viewport.height / canvasHeight),
                    })
                  }
                >
                  Vừa khung
                </button>
                <button
                  title="Tự sắp xếp"
                  onClick={() => {
                    setLayout(layout === "grid" ? "radial" : "grid");
                    setView({ x: 0, y: 0, scale: 1 });
                  }}
                >
                  <ArrowsClockwise />
                </button>
                <label>
                  <input
                    type="checkbox"
                    checked={labels}
                    onChange={(e) => setLabels(e.target.checked)}
                  />
                  Nhãn quan hệ
                </label>
                <button
                  title="Toàn màn hình"
                  onClick={() => {
                    if (document.fullscreenElement)
                      void document.exitFullscreen();
                    else void workspace.current?.requestFullscreen();
                  }}
                >
                  <ArrowsOut />
                </button>
              </div>
              <div className="as-canvas" ref={canvas}>
                <svg
                  aria-label="Bản đồ kiến thức Reading; có thể dùng Explorer để chọn bằng bàn phím"
                  viewBox={`0 0 ${viewport.width} ${viewport.height}`}
                  onWheel={(e) =>
                    setView((v) => ({
                      ...v,
                      scale: Math.min(
                        3,
                        Math.max(0.25, v.scale - e.deltaY * 0.001),
                      ),
                    }))
                  }
                  onPointerDown={(e) => {
                    if ((e.target as Element).closest("[data-node]")) return;
                    const svg = e.currentTarget;
                    svg.setPointerCapture(e.pointerId);
                    const start = { ...view };
                    const move = (event: PointerEvent) => {
                      const factor =
                        viewport.width / svg.getBoundingClientRect().width;
                      setView((v) => ({
                        ...v,
                        x: start.x + (event.clientX - e.clientX) * factor,
                        y: start.y + (event.clientY - e.clientY) * factor,
                      }));
                    };
                    const end = () => {
                      svg.removeEventListener("pointermove", move);
                      svg.removeEventListener("pointerup", end);
                    };
                    svg.addEventListener("pointermove", move);
                    svg.addEventListener("pointerup", end);
                  }}
                >
                  <defs>
                    <marker
                      id="as-arrow"
                      markerWidth="8"
                      markerHeight="8"
                      refX="8"
                      refY="4"
                      orient="auto"
                    >
                      <path d="M0 0 L8 4 L0 8" className="as-arrow" />
                    </marker>
                  </defs>
                  <g
                    transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}
                  >
                    {graph.relations.map((r) => {
                      const a = nodeMap.get(r.prerequisiteCode),
                        b = nodeMap.get(r.targetCode);
                      if (!a || !b) return null;
                      return (
                        <g
                          key={`${r.prerequisiteCode}:${r.targetCode}:${r.relationType}`}
                          className={
                            r.prerequisiteCode === selected?.code ||
                            r.targetCode === selected?.code
                              ? "as-edge as-edge-selected"
                              : "as-edge"
                          }
                        >
                          <path
                            d={`M${a.x} ${a.y + 28} C${a.x} ${a.y + 70},${b.x} ${b.y - 70},${b.x} ${b.y - 28}`}
                            markerEnd="url(#as-arrow)"
                            strokeDasharray={
                              r.relationType === "SUPPORTS" ? "5 4" : undefined
                            }
                          />
                          <title>
                            {a.name} → {b.name} ·{" "}
                            {r.relationType === "PREREQUISITE"
                              ? "Tiên quyết"
                              : "Hỗ trợ"}
                          </title>
                          {labels && (
                            <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 5}>
                              {r.relationType === "PREREQUISITE"
                                ? "tiên quyết"
                                : "hỗ trợ"}
                            </text>
                          )}
                        </g>
                      );
                    })}
                    {nodes.map((c) => {
                      const knowledgeState=profile?.knowledgeStates.find(s => s.componentCode===c.code);
                      const mastery=knowledgeState && knowledgeState.evidenceCount>=2 ? knowledgeState.masteryProbability : undefined;
                      return (
                        <g
                          key={c.code}
                          data-node={c.code}
                          tabIndex={0}
                          role="button"
                          aria-label={c.name}
                          className={`as-node ${selected?.code === c.code ? "as-node-selected" : ""} ${related.has(c.code) ? "as-node-related" : ""} ${profile ? (mastery == null ? "as-node-unknown" : hasReachedThreshold(knowledgeState,mastery) ? "as-node-good" : "as-node-weak") : ""}`}
                          transform={`translate(${c.x} ${c.y})`}
                          onClick={() => pick(c.code)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              pick(c.code);
                            }
                          }}
                          onPointerUp={() => {
                            if (connecting && connecting !== c.code)
                              void relation({
                                prerequisiteCode: connecting,
                                targetCode: c.code,
                                relationType: "PREREQUISITE",
                              });
                          }}
                        >
                          <rect
                            x="-112"
                            y="-28"
                            width="224"
                            height="56"
                            rx="7"
                          />
                          <text textAnchor="middle" y="-3">
                            {c.name.length > 28
                              ? `${c.name.slice(0, 27)}…`
                              : c.name}
                          </text>
                          <text
                            className="as-node-meta"
                            textAnchor="middle"
                            y="16"
                          >
                            {profile
                              ? `${percent(mastery)} · ${mastery == null ? "Chưa đánh giá" : isProvisional(knowledgeState) ? "Sơ bộ" : "Thành thạo ước lượng"}`
                              : `Reading · ${c.active ? "Hoạt động" : "Tạm tắt"}`}
                          </text>
                          <title>
                            {c.name}
                            {c.description ? `: ${c.description}` : ""}
                          </title>
                          {canManage && !profile && (
                            <circle
                              aria-label="Kéo để tạo quan hệ tiên quyết"
                              className="as-connect"
                              cx="113"
                              cy="0"
                              r="7"
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                setConnecting(c.code);
                              }}
                            />
                          )}
                        </g>
                      );
                    })}
                  </g>
                </svg>
                {connecting && (
                  <button
                    className="as-connect-hint"
                    onClick={() => setConnecting(undefined)}
                  >
                    Chọn/kéo tới kiến thức đích · Hủy
                  </button>
                )}
                <svg
                  className="as-minimap"
                  viewBox={`0 0 ${Math.max(850, columns * 250)} ${canvasHeight}`}
                  aria-label="Bản đồ thu nhỏ"
                  onClick={() => setView({ x: 0, y: 0, scale: 1 })}
                >
                  {nodes.map((c) => (
                    <rect
                      key={c.code}
                      x={c.x - 65}
                      y={c.y - 20}
                      width="130"
                      height="40"
                      className={
                        c.code === selected?.code ? "as-mini-selected" : ""
                      }
                    />
                  ))}
                </svg>
                <div className="as-canvas-caption">
                  {nodes.length} kiến thức · {graph.relations.length} quan hệ ·
                  Kéo nền để di chuyển
                </div>
              </div>
            </>
          )}
        </div>
        {inspector && (
          <>
            <ResizeHandle onResize={setWidth} />
            <Inspector
              title={creating ? "Thêm đơn vị kiến thức" : "Knowledge inspector"}
              close={() => {
                if (!dirty || window.confirm("Bỏ các thay đổi chưa lưu?")) {
                  setInspector(false);
                  setDirty(false);
                }
              }}
            >
              {creating || selected ? (
                <ComponentInspector
                  key={creating ? "new" : selected!.code}
                  component={creating ? undefined : selected}
                  graph={graph}
                  canManage={canManage && !profile}
                  pending={pending}
                  relation={relation}
                  refresh={refresh}
                  dirty={setDirty}
                  created={() => setCreating(false)}
                  profile={profile}
                />
              ) : (
                <div className="as-state">
                  <GraphIcon size={32} />
                  <strong>Chọn một đơn vị kiến thức</strong>
                  <p>Xem mô tả, quan hệ và độ phủ bằng chứng tại đây.</p>
                </div>
              )}
            </Inspector>
          </>
        )}
      </div>
      <footer className="as-workspace-footer">
        <span>
          {profile
            ? "Màu nút thể hiện dữ liệu riêng của học viên"
            : "Mô hình dùng chung · Màu nút không biểu thị năng lực học viên"}
        </span>
        <span>Quan hệ là metadata, chưa tham gia chọn bài</span>
      </footer>
    </div>
  );
}

function ComponentInspector({
  component,
  graph,
  canManage,
  pending,
  relation,
  refresh,
  dirty,
  created,
  profile,
}: {
  component?: Component;
  graph: Graph;
  canManage: boolean;
  pending: boolean;
  relation: (r: Relation, remove?: boolean) => Promise<void>;
  refresh: () => void;
  dirty: (value: boolean) => void;
  created: () => void;
  profile?: AdaptiveLearnerProfile;
}) {
  const [name, setName] = useState(component?.name ?? "");
  const [description, setDescription] = useState(component?.description ?? "");
  const [active, setActive] = useState(component?.active ?? true);
  const [target, setTarget] = useState("");
  const [kind, setKind] = useState<Relation["relationType"]>("PREREQUISITE");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice("");
    try {
      await apiFetch(
        `${studio}/components${component ? `/${encodeURIComponent(component.code)}` : ""}`,
        {
          method: component ? "PUT" : "POST",
          body: JSON.stringify({ name: name.trim(), description, active }),
        },
      );
      dirty(false);
      setNotice("Đã lưu đơn vị kiến thức.");
      refresh();
      if (!component) created();
    } catch (value) {
      setNotice(value instanceof Error ? value.message : "Không lưu được.");
    } finally {
      setSaving(false);
    }
  }
  const state = profile?.knowledgeStates.find(
    (s) => s.componentCode === component?.code,
  );
  return (
    <>
      <form className="as-form" onSubmit={save} onChange={() => dirty(true)}>
        <label>
          Tên kiến thức
          <input
            required
            maxLength={180}
            value={name}
            readOnly={!canManage}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Mô tả
          <textarea
            maxLength={4000}
            rows={4}
            value={description}
            readOnly={!canManage}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label className="as-checkbox">
          <input
            type="checkbox"
            checked={active}
            disabled={!canManage}
            onChange={(e) => setActive(e.target.checked)}
          />
          Đang hoạt động
        </label>
        {canManage && (
          <button className="as-primary" disabled={saving}>
            {saving ? "Đang lưu…" : "Lưu thay đổi"}
          </button>
        )}
        {notice && <p role="status">{notice}</p>}
      </form>
      {component && (
        <>
          <section className="as-inspector-section">
            <h3>{profile ? "Bằng chứng của học viên" : "Độ phủ liên kết"}</h3>
            {profile ? (
              <dl>
                <dt>Thành thạo ước lượng</dt>
                <dd>{state && state.evidenceCount>=2 ? `${isProvisional(state) ? "Sơ bộ · " : ""}${percent(state.masteryProbability)}` : "Chưa đánh giá"}</dd>
                <dt>Chỉ số hỗ trợ bằng chứng (chưa hiệu chuẩn)</dt>
                <dd>{state && state.evidenceCount>=2 ? percent(state.confidence) : "Chưa đánh giá"}</dd>
                <dt>Bằng chứng</dt>
                <dd>{state?.evidenceCount ?? "—"}</dd>
              </dl>
            ) : (
              <dl>
                <dt>Câu hỏi cụ thể</dt>
                <dd>{component.questionMappings}</dd>
                <dt>Ánh xạ dạng câu</dt>
                <dd>{component.questionTypeMappings}</dd>
                <dt>Hoạt động luyện tập</dt>
                <dd>{component.contentMappings}</dd>
                <dt>Học viên có bằng chứng</dt>
                <dd>{component.learnersWithEvidence}</dd>
              </dl>
            )}
            <Link
              to={`/adaptive-learning/questions?component=${encodeURIComponent(component.code)}`}
            >
              Xem ánh xạ câu hỏi →
            </Link>
            <Link
              to={`/adaptive-learning/activities?component=${encodeURIComponent(component.code)}`}
            >
              Xem hoạt động →
            </Link>
          </section>
          <section className="as-inspector-section">
            <h3>Quan hệ kiến thức</h3>
            {graph.relations
              .filter(
                (r) =>
                  r.prerequisiteCode === component.code ||
                  r.targetCode === component.code,
              )
              .map((r) => (
                <div
                  className="as-relation"
                  key={`${r.prerequisiteCode}:${r.targetCode}:${r.relationType}`}
                >
                  <span>
                    {r.targetCode === component.code ? "← " : "→ "}
                    {
                      graph.components.find(
                        (c) =>
                          c.code ===
                          (r.targetCode === component.code
                            ? r.prerequisiteCode
                            : r.targetCode),
                      )?.name
                    }
                    <small>
                      {r.relationType === "PREREQUISITE"
                        ? "Tiên quyết"
                        : "Hỗ trợ"}
                    </small>
                  </span>
                  {canManage && (
                    <button
                      disabled={pending}
                      onClick={() => void relation(r, true)}
                    >
                      Gỡ
                    </button>
                  )}
                </div>
              ))}
            {!graph.relations.some(
              (r) =>
                r.prerequisiteCode === component.code ||
                r.targetCode === component.code,
            ) && (
              <p>
                Chưa có quan hệ. Kiến thức nền tảng có thể không cần tiên quyết.
              </p>
            )}
            {canManage && (
              <form
                className="as-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void relation({
                    prerequisiteCode: component.code,
                    targetCode: target,
                    relationType: kind,
                  });
                }}
              >
                <label>
                  Kiến thức đích
                  <select
                    required
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    <option value="">Chọn kiến thức…</option>
                    {graph.components
                      .filter((c) => c.code !== component.code)
                      .map((c) => (
                        <option value={c.code} key={c.code}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
                <select
                  aria-label="Loại quan hệ"
                  value={kind}
                  onChange={(e) =>
                    setKind(e.target.value as Relation["relationType"])
                  }
                >
                  <option value="PREREQUISITE">Là tiên quyết của</option>
                  <option value="SUPPORTS">Hỗ trợ</option>
                </select>
                <button disabled={pending}>Thêm quan hệ</button>
              </form>
            )}
          </section>
          <Technical>
            <code>{component.code}</code>
            <p>Reading · {base}</p>
          </Technical>
        </>
      )}
    </>
  );
}
