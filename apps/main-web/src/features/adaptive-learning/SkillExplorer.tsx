"use client";

import {
  ArrowsOut,
  ListBullets,
  Graph,
  MagnifyingGlass,
  Minus,
  Plus,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  AdaptiveJourney,
  AdaptiveJourneySkill,
  AdaptiveKnowledgeState,
} from "@ielts/contracts";
import { adaptiveQuestionLabels } from "@ielts/contracts";
import { mastery } from "./journeyData";
import styles from "./LearningJourney.module.css";

export function SkillMeter({
  state,
  threshold,
  label,
}: {
  state?: AdaptiveKnowledgeState;
  threshold: number;
  label?: string;
}) {
  const known = !!state && state.evidenceCount > 0;
  return (
    <div
      className={`${styles.meter} ${known ? (state.masteryProbability >= threshold ? styles.strong : styles.developing) : styles.unknown}`}
    >
      {label && <span>{label}</span>}
      <div className={styles.meterLine}>
        <div className={styles.track} aria-hidden="true">
          <i
            style={{
              width: known ? `${state.masteryProbability * 100}%` : "0%",
            }}
          />
        </div>
        <strong>{known ? mastery(state.masteryProbability) : "—"}</strong>
      </div>
      <small>
        {known
          ? state.masteryProbability >= threshold
            ? "Đạt ngưỡng theo dõi"
            : "Cần củng cố"
          : "Chưa đánh giá"}
      </small>
    </div>
  );
}

export function JourneyDrawer({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      className={styles.drawer}
      ref={dialog}
      aria-labelledby="journey-detail-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className={styles.drawerBody}>
        <header>
          <h2 id="journey-detail-title">{title}</h2>
          <button
            className={styles.iconButton}
            onClick={close}
            aria-label="Đóng chi tiết"
          >
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function SkillDetail({
  skill,
  journey,
  start,
  busy,
  close,
}: {
  skill: AdaptiveJourneySkill;
  journey: AdaptiveJourney;
  start: () => void;
  busy: boolean;
  close: () => void;
}) {
  const state = journey.profile.knowledgeStates.find(
    (s) => s.componentCode === skill.code,
  );
  const targeted = journey.nextPractice?.componentCode === skill.code;
  return (
    <JourneyDrawer title={skill.name} close={close}>
      <section className={styles.detailSection}>
        <p>
          {skill.description?.replace(
            /\b[A-Z][A-Z_]+\b/g,
            (code) => adaptiveQuestionLabels[code] ?? code,
          ) || "Kiến thức được theo dõi từ câu trả lời Reading có ánh xạ."}
        </p>
        <SkillMeter
          state={state}
          threshold={journey.graph.threshold}
          label="Thành thạo ước lượng"
        />
        <dl className={styles.facts}>
          <div>
            <dt>Câu đã đánh giá</dt>
            <dd>{state?.evidenceCount ?? "—"}</dd>
          </div>
          <div>
            <dt>Trả lời đúng</dt>
            <dd>{state?.correctCount ?? "—"}</dd>
          </div>
          <div>
            <dt>Trả lời sai</dt>
            <dd>{state ? state.evidenceCount - state.correctCount : "—"}</dd>
          </div>
        </dl>
        <p className={styles.caption}>
          {state
            ? `${state.evidenceCount < 10 ? "Bằng chứng còn ít; cần thêm câu trả lời để theo dõi rõ hơn. " : ""}Độ tin cậy theo số câu: ${mastery(state.confidence)}. Chỉ báo này chưa phải xác suất được hiệu chuẩn.`
            : "Chưa có bằng chứng không đồng nghĩa với năng lực thấp. Hệ thống chưa đánh giá nội dung này."}
        </p>
      </section>
      <section className={styles.detailSection}>
        <h3>Bước tiếp theo</h3>
        {targeted ? (
          <>
            <p>{journey.nextPractice!.reason}</p>
            <button
              className={styles.primaryButton}
              disabled={busy}
              onClick={start}
            >
              {busy ? "Đang mở bài…" : "Luyện nội dung được đề xuất"}
            </button>
          </>
        ) : (
          <>
            <p>
              Hiện chưa có đề xuất đang ưu tiên riêng cho kiến thức này. Bạn vẫn
              có thể chọn bài Reading để luyện tập.
            </p>
            <Link
              href="/student/practice?skill=READING"
              className={styles.button}
            >
              Chọn bài Reading
            </Link>
          </>
        )}
      </section>
      <section className={styles.detailSection}>
        <h3>Cùng nhìn lại</h3>
        <Link
          href={`/student/journey?view=mistakes&component=${encodeURIComponent(skill.code)}`}
          className={styles.inlineLink}
          onClick={close}
        >
          Xem bằng chứng lỗi sai liên quan →
        </Link>
        <Link
          href={`/student/journey?view=progress&component=${encodeURIComponent(skill.code)}`}
          className={styles.inlineLink}
          onClick={close}
        >
          Xem các kết quả luyện tập đã lưu →
        </Link>
        <p className={styles.caption}>
          Quan hệ và ánh xạ mô tả mô hình hiện tại; không tự suy ra nguyên nhân
          của câu trả lời sai.
        </p>
      </section>
    </JourneyDrawer>
  );
}

export function SkillExplorer({
  journey,
  select,
}: {
  journey: AdaptiveJourney;
  select: (skill: AdaptiveJourneySkill) => void;
}) {
  const [mode, setMode] = useState<"map" | "list">("map");
  useEffect(() => {
    if (window.matchMedia("(max-width: 600px)").matches) setMode("list");
  }, []);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [skill, setSkill] = useState("READING");
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const workspace = useRef<HTMLDivElement>(null);
  const statesByCode = new Map(
    journey.profile.knowledgeStates.map((s) => [s.componentCode, s]),
  );
  const items = journey.graph.components
    .filter((c) => {
      const state = journey.profile.knowledgeStates.find(
        (s) => s.componentCode === c.code,
      );
      return (
        c.skill === skill &&
        c.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()) &&
        (filter === "all" ||
          (filter === "known" ? !!state?.evidenceCount : !state?.evidenceCount))
      );
    })
    .sort((a, b) => {
      const recommended =
        Number(b.code === journey.nextPractice?.componentCode) -
        Number(a.code === journey.nextPractice?.componentCode);
      if (recommended) return recommended;
      const aState = statesByCode.get(a.code),
        bState = statesByCode.get(b.code);
      const assessed =
        Number(!!bState?.evidenceCount) - Number(!!aState?.evidenceCount);
      if (assessed) return assessed;
      return (
        (aState && bState
          ? aState.masteryProbability - bState.masteryProbability
          : 0) || a.name.localeCompare(b.name)
      );
    });
  const codes = new Set(items.map((c) => c.code));
  const nodes = items.map((c, i) => ({
    ...c,
    x: (i % 2) * 330 + 155,
    y: Math.floor(i / 2) * 120 + 65,
  }));
  const positions = new Map(nodes.map((n) => [n.code, n]));
  return (
    <section className={styles.skillExplorer} ref={workspace}>
      <div className={styles.sectionHeading}>
        <div>
          <span className={styles.eyebrow}>Khám phá năng lực</span>
          <h2>Bản đồ kỹ năng của bạn</h2>
          <p>
            Mỗi kiến thức là một điểm để khám phá, không phải cấp độ bị khóa.
          </p>
        </div>
        <div className={styles.viewSwitch}>
          <button
            aria-label="Bản đồ"
            aria-pressed={mode === "map"}
            className={styles.iconButton}
            onClick={() => setMode("map")}
          >
            <Graph size={18} />
          </button>
          <button
            aria-label="Danh sách kỹ năng"
            aria-pressed={mode === "list"}
            className={styles.iconButton}
            onClick={() => setMode("list")}
          >
            <ListBullets size={18} />
          </button>
        </div>
      </div>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <MagnifyingGlass size={17} />
          <input
            placeholder="Tìm kiến thức…"
            aria-label="Tìm kiến thức"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="Kỹ năng"
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
        >
          {[...new Set(journey.graph.components.map((c) => c.skill))].map(
            (code) => (
              <option value={code} key={code}>
                {code === "READING"
                  ? "Reading"
                  : code === "LISTENING"
                    ? "Listening"
                    : code === "WRITING"
                      ? "Writing"
                      : "Speaking"}
              </option>
            ),
          )}
        </select>
        <select
          aria-label="Trạng thái đánh giá"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">Tất cả kiến thức</option>
          <option value="known">Đã đánh giá</option>
          <option value="unknown">Chưa đánh giá</option>
        </select>
      </div>
      {mode === "list" ? (
        <div className={styles.skillList}>
          {items.map((c) => (
            <button
              key={c.code}
              className={styles.skillTile}
              onClick={() => select(c)}
            >
              <span>
                {c.name}
                {journey.nextPractice?.componentCode === c.code && (
                  <small className={styles.recommendedLabel}>
                    Đang đề xuất luyện tập
                  </small>
                )}
              </span>
              <SkillMeter
                state={journey.profile.knowledgeStates.find(
                  (s) => s.componentCode === c.code,
                )}
                threshold={journey.graph.threshold}
              />
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className={styles.mapTools}>
            <button
              className={styles.iconButton}
              aria-label="Thu nhỏ bản đồ"
              onClick={() =>
                setView((v) => ({ ...v, scale: Math.max(0.5, v.scale - 0.15) }))
              }
            >
              <Minus />
            </button>
            <output>{Math.round(view.scale * 100)}%</output>
            <button
              className={styles.iconButton}
              aria-label="Phóng to bản đồ"
              onClick={() =>
                setView((v) => ({ ...v, scale: Math.min(2, v.scale + 0.15) }))
              }
            >
              <Plus />
            </button>
            <button
              className={styles.textButton}
              onClick={() => setView({ x: 0, y: 0, scale: 1 })}
            >
              Đặt lại
            </button>
            <button
              className={styles.iconButton}
              aria-label="Toàn màn hình bản đồ"
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else void workspace.current?.requestFullscreen();
              }}
            >
              <ArrowsOut />
            </button>
          </div>
          <div className={styles.mapCanvas}>
            <svg
              viewBox={`0 0 640 ${Math.max(260, Math.ceil(items.length / 2) * 120 + 20)}`}
              aria-label="Bản đồ Reading, chỉ các đường nối có trong mô hình"
              onPointerDown={(e) => {
                if ((e.target as Element).closest("[data-skill]")) return;
                const svg = e.currentTarget;
                svg.setPointerCapture(e.pointerId);
                const start = {
                  clientX: e.clientX,
                  clientY: e.clientY,
                  x: view.x,
                  y: view.y,
                };
                const move = (event: PointerEvent) => {
                  const ratio = 640 / svg.getBoundingClientRect().width;
                  setView((v) => ({
                    ...v,
                    x: start.x + (event.clientX - start.clientX) * ratio,
                    y: start.y + (event.clientY - start.clientY) * ratio,
                  }));
                };
                const end = () => {
                  svg.removeEventListener("pointermove", move);
                  svg.removeEventListener("pointerup", end);
                  svg.removeEventListener("pointercancel", end);
                };
                svg.addEventListener("pointermove", move);
                svg.addEventListener("pointerup", end);
                svg.addEventListener("pointercancel", end);
              }}
            >
              <g
                transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}
              >
                {journey.graph.relations
                  .filter(
                    (r) =>
                      codes.has(r.prerequisiteCode) && codes.has(r.targetCode),
                  )
                  .map((r) => {
                    const from = positions.get(r.prerequisiteCode)!,
                      to = positions.get(r.targetCode)!;
                    return (
                      <g
                        key={`${r.prerequisiteCode}:${r.targetCode}:${r.relationType}`}
                        className={styles.mapEdge}
                      >
                        <path
                          d={`M${from.x} ${from.y + 40} C${from.x} ${from.y + 70},${to.x} ${to.y - 70},${to.x} ${to.y - 40}`}
                          strokeDasharray={
                            r.relationType === "SUPPORTS" ? "5 4" : undefined
                          }
                        />
                        <title>
                          {from.name}{" "}
                          {r.relationType === "PREREQUISITE"
                            ? "là tiên quyết của"
                            : "hỗ trợ"}{" "}
                          {to.name}
                        </title>
                      </g>
                    );
                  })}
                {nodes.map((c) => {
                  const state = journey.profile.knowledgeStates.find(
                    (s) => s.componentCode === c.code,
                  );
                  const known = !!state?.evidenceCount;
                  const recommended =
                    journey.nextPractice?.componentCode === c.code;
                  return (
                    <g
                      data-skill={c.code}
                      key={c.code}
                      role="button"
                      tabIndex={0}
                      aria-label={`${c.name}, ${known ? mastery(state.masteryProbability) : "chưa đánh giá"}`}
                      onClick={() => select(c)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          select(c);
                        }
                      }}
                      className={`${styles.mapNode} ${known ? (state.masteryProbability >= journey.graph.threshold ? styles.strong : styles.developing) : styles.unknown} ${recommended ? styles.mapRecommended : ""}`}
                      transform={`translate(${c.x} ${c.y})`}
                    >
                      <rect x="-145" y="-42" width="290" height="84" rx="14" />
                      <text y="-14" textAnchor="middle">
                        {c.name.length > 36
                          ? `${c.name.slice(0, 35)}…`
                          : c.name}
                      </text>
                      <rect
                        className={styles.mapTrack}
                        x="-105"
                        y="0"
                        width="210"
                        height="5"
                        rx="2"
                      />
                      {known && (
                        <rect
                          className={styles.mapFill}
                          x="-105"
                          y="0"
                          width={210 * state.masteryProbability}
                          height="5"
                          rx="2"
                        />
                      )}
                      <text
                        className={styles.mapValue}
                        y="26"
                        textAnchor="middle"
                      >
                        {known
                          ? mastery(state.masteryProbability)
                          : "— Chưa đánh giá"}
                        {recommended ? " · Được đề xuất" : ""}
                      </text>
                      <title>{c.name}</title>
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
          <p className={styles.caption}>
            Đường liền: tiên quyết · Nét đứt: hỗ trợ. Chỉ thể hiện quan hệ đã
            lưu; hiện chưa dùng để khóa hoặc chọn bài. Kéo nền để di chuyển.
            Trên điện thoại, dùng danh sách để đọc đầy đủ.
          </p>
        </>
      )}
      {!items.length && (
        <p className={styles.empty}>Không có kiến thức phù hợp bộ lọc này.</p>
      )}
    </section>
  );
}
