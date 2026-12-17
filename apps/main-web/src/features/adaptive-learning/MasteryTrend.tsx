"use client";
import { useState } from "react";
import { ChartLineUp } from "@phosphor-icons/react";
import type { AdaptiveJourneyDecision } from "@ielts/contracts";
import { journeyApi, useJourneyRequest, type JourneyPage } from "./journeyData";
import { RequestState } from "./MistakeNotebook";
import styles from "./MasteryTrend.module.css";

export function MasteryTrend() {
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState("");
  const history = useJourneyRequest<JourneyPage<AdaptiveJourneyDecision>>(`${journeyApi}/decisions?page=0&size=100`, revision);
  const completed = (history.data?.content ?? []).filter(r => r.status === "COMPLETED" && r.masteryAfter != null && (r.evidenceCountAfter ?? 0) >= 2)
    .sort((a,b) => Date.parse(a.completedAt ?? a.createdAt) - Date.parse(b.completedAt ?? b.createdAt));
  const components = [...new Map(completed.map(r => [r.componentCode, r.componentName])).entries()];
  const code = components.some(([key]) => key === selected) ? selected : components[0]?.[0];
  const points = completed.filter(r => r.componentCode === code);
  const x = (index: number) => points.length < 2 ? 270 : 45 + index * 450 / (points.length - 1);
  const y = (value: number) => 140 - Math.max(0, Math.min(1, value)) * 120;
  return <section className={styles.panel} aria-label="Biểu đồ tiến bộ Reading">
    <header><div><h2><ChartLineUp size={23} weight="duotone" />Diễn biến kiến thức</h2><p>Mastery sau từng bài luyện đã chấm, không phải band IELTS.</p></div>
      {components.length > 0 && <label>Nội dung<select value={code} onChange={e => setSelected(e.target.value)}>{components.map(([key,name]) => <option key={key} value={key}>{name}</option>)}</select></label>}
    </header>
    <RequestState {...history} retry={() => setRevision(v => v + 1)} />
    {history.data && !history.loading && !history.error && (points.length ? <>
      <svg className={styles.chart} viewBox="0 0 540 175" role="img" aria-label={`Diễn biến mastery của ${components.find(([key]) => key === code)?.[1]}`}>
        {[0, .5, 1].map(value => <g key={value}><line x1="45" x2="500" y1={y(value)} y2={y(value)} /><text x="4" y={y(value)+4}>{value*100}%</text></g>)}
        {points.length > 1 && <polyline points={points.map((p,i) => `${x(i)},${y(p.masteryAfter!)}`).join(" ")} />}
        {points.map((point,index) => <circle key={point.id} cx={x(index)} cy={y(point.masteryAfter!)} r="5"><title>{point.componentName}: {Math.round(point.masteryAfter!*100)}% · {new Date(point.completedAt ?? point.createdAt).toLocaleDateString("vi-VN")}</title></circle>)}
        <text x="45" y="167">{new Date(points[0].completedAt ?? points[0].createdAt).toLocaleDateString("vi-VN")}</text>
        {points.length > 1 && <text x="500" y="167" textAnchor="end">{new Date(points.at(-1)!.completedAt ?? points.at(-1)!.createdAt).toLocaleDateString("vi-VN")}</text>}
      </svg>
      <details><summary>Xem {points.length} mốc dữ liệu</summary><ul>{points.map(p => <li key={p.id}>{new Date(p.completedAt ?? p.createdAt).toLocaleDateString("vi-VN")} · {p.title}: <strong>{Math.round(p.masteryAfter!*100)}%</strong></li>)}</ul></details>
      <small>Hiển thị trong 100 quyết định gần nhất. {points.length === 1 ? "Mới có một mốc, chưa đủ để thể hiện xu hướng." : "Mỗi điểm là một kết quả đã ghi nhận; không dự báo kết quả tương lai."}</small>
    </> : <div className={styles.empty}><ChartLineUp size={36} weight="duotone" aria-hidden="true" /><div><strong>Điểm xuất phát đã sẵn sàng</strong><p>Hoàn thành bài luyện đầu tiên để ghi mốc tiến bộ. Cần ít nhất hai mốc cùng kiến thức để vẽ đường diễn biến.</p></div></div>)}
  </section>;
}
