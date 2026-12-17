import { BookOpenText, Headphones, Microphone, PenNib, ChartBar } from "@phosphor-icons/react";
import type { StudentPlacementTestRecord } from "./placementTestTypes";
import styles from "./PlacementScoreChart.module.css";

/** A comparison of recorded scores, never a prediction or a growth curve. */
export function PlacementScoreChart({ placement }: { placement: StudentPlacementTestRecord }) {
  const skills = [
    { name: "Reading", band: placement.estimatedReadingBand, Icon: BookOpenText, color: "#894C5B" },
    { name: "Listening", band: placement.estimatedListeningBand, Icon: Headphones, color: "#486AA9" },
    { name: "Writing", band: placement.estimatedWritingBand, Icon: PenNib, color: "#9A5B22" },
    { name: "Speaking", band: placement.estimatedSpeakingBand, Icon: Microphone, color: "#7957A2" },
  ];

  const target = placement.targetBand;
  const cx = 86;
  const cy = 86;
  const maxR = 58;
  const angles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

  const pointAt = (band: number, idx: number) => {
    const r = (Math.max(0, Math.min(9, band)) / 9) * maxR;
    return `${cx + r * Math.cos(angles[idx])},${cy + r * Math.sin(angles[idx])}`;
  };

  const currentPoly = skills
    .map((s, i) => pointAt(s.band ?? 0, i))
    .join(" ");

  const targetPoly =
    target != null ? skills.map((_, i) => pointAt(target, i)).join(" ") : null;

  return (
    <section className={styles.chart} aria-label="Biểu đồ kết quả đầu vào">
      <header className={styles.chartHeader}>
        <h2>
          <ChartBar size={20} weight="duotone" />
          Điểm xuất phát của bạn
        </h2>
        <div className={styles.legend}>
          <span className={styles.legendItem}>
            <i className={styles.dotCurrent} />
            Hiện tại
          </span>
          {target != null && (
            <span className={styles.legendItem}>
              <i className={styles.dotTarget} />
              Mục tiêu ({target.toFixed(1)})
            </span>
          )}
        </div>
      </header>

      <div className={styles.body}>
        {/* 4-Skill Radar Polygon */}
        <div className={styles.radarWrap}>
          <svg viewBox="0 0 172 172" className={styles.radarSvg} role="img" aria-label="Biểu đồ radar 4 kỹ năng IELTS">
            {[3, 6, 9].map((level) => (
              <polygon
                key={level}
                points={skills.map((_, i) => pointAt(level, i)).join(" ")}
                className={styles.radarGrid}
              />
            ))}
            {angles.map((angle, i) => (
              <line
                key={i}
                x1={cx}
                y1={cy}
                x2={cx + maxR * Math.cos(angle)}
                y2={cy + maxR * Math.sin(angle)}
                className={styles.radarAxis}
              />
            ))}
            {targetPoly && <polygon points={targetPoly} className={styles.targetPoly} />}
            <polygon points={currentPoly} className={styles.currentPoly} />
            {skills.map((s, i) => {
              const r = (Math.max(0, Math.min(9, s.band ?? 0)) / 9) * maxR;
              const px = cx + r * Math.cos(angles[i]);
              const py = cy + r * Math.sin(angles[i]);
              const lx = cx + (maxR + 16) * Math.cos(angles[i]);
              const ly = cy + (maxR + 16) * Math.sin(angles[i]) + 3;
              return (
                <g key={s.name}>
                  {s.band != null && <circle cx={px} cy={py} r="3.5" className={styles.radarDot} />}
                  <text x={lx} y={ly} textAnchor="middle" className={styles.radarLabel}>
                    {s.name.slice(0, 1)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Compact Skill Bars */}
        <div className={styles.rows}>
          {skills.map(({ name, band, Icon, color }) => (
            <div className={styles.row} key={name}>
              <span className={styles.skillName}>
                <Icon size={17} weight="duotone" aria-hidden="true" style={{ color }} />
                {name}
              </span>
              <div
                className={styles.track}
                role="meter"
                aria-label={`Band ${name} đầu vào`}
                aria-valuemin={0}
                aria-valuemax={9}
                aria-valuenow={band ?? undefined}
                aria-valuetext={band == null ? "Chưa có kết quả" : band.toFixed(1)}
              >
                {band != null && (
                  <i
                    style={{
                      width: `${(Math.max(0, Math.min(9, band)) / 9) * 100}%`,
                      background: color,
                    }}
                  />
                )}
                {target != null && (
                  <b
                    className={styles.targetTick}
                    style={{ left: `${(Math.max(0, Math.min(9, target)) / 9) * 100}%` }}
                    title={`Mục tiêu: ${target.toFixed(1)}`}
                  />
                )}
              </div>
              <strong className={styles.scoreVal}>{band == null ? "—" : band.toFixed(1)}</strong>
            </div>
          ))}
        </div>
      </div>

      <footer className={styles.chartFooter}>
        Kết quả bài test đầu vào. Tiến bộ Reading được theo dõi riêng sau mỗi bài luyện đã chấm.
      </footer>
    </section>
  );
}
