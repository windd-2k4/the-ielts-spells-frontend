import { useId } from "react";
import type { AdaptiveJourney } from "@ielts/contracts";
import styles from "./PlacementReadingRoadmap.module.css";

const stops = [[43, 231], [171, 211], [308, 175], [192, 139], [287, 104], [368, 67]];
const bends = [
  "M43 231 Q82 207 171 211",
  "M171 211 C323 221 366 190 308 175",
  "M308 175 C263 163 137 161 192 139",
  "M192 139 C233 123 352 133 287 104",
  "M287 104 C245 84 350 94 368 67",
];

export function KnowledgeMountain({ items, threshold }: {
  items: AdaptiveJourney["priorities"]; threshold: number;
}) {
  const id = useId();
  const points = items.slice(0, 5).map(item => {
    const measured = item.evidenceCount >= 2 && item.mastery != null;
    return {
      ...item, passed: measured && item.mastery >= threshold,
      label: measured ? Math.round(item.mastery * 100) + "%" : "Chưa đo",
    };
  }).sort((a, b) => Number(b.passed) - Number(a.passed));
  const passed = points.filter(item => item.passed).length;
  const stop = (i: number) => Math.round(i * 5 / points.length);
  const [x, y] = stops[stop(passed)];
  const trail = bends.join(" ");
  return <div className={styles.ascent}>
    <svg viewBox="0 0 500 260" role="img" aria-label={`Spellie đã vượt ${passed} trên ${points.length} mốc kiến thức Reading`}>
      <defs>
        <linearGradient id={id + "sky"} x2="0" y2="1">
          <stop stopColor="#f9e5e4"/><stop offset=".55" stopColor="#fff4df"/><stop offset="1" stopColor="#daeade"/>
        </linearGradient>
        <linearGradient id={id + "slope"} x2=".35" y2="1">
          <stop stopColor="#bed9c7"/><stop offset="1" stopColor="#78ac9f"/>
        </linearGradient>
        <g id={id + "fir"}>
          <path d="M0 0V-14" stroke="#526960" strokeWidth="3"/>
          <path d="M0 -36L-10 -16H-6L-14 -5H14L6 -16H10Z" fill="#39766b"/>
          <path d="M0 -36L-10 -16H-6L-14 -5H0Z" fill="#59968a"/>
        </g>
        <path id={id + "cloud"} d="M0 0 Q0 -12 13 -10 C17 -32 47 -26 46 -12 Q65 -18 69 0Z" fill="#fff" opacity=".87"/>
      </defs>
      <rect width="500" height="260" fill={`url(#${id}sky)`}/>
      <circle cx="122" cy="83" r="47" fill="#fff7de" opacity=".66"/>
      <circle cx="122" cy="83" r="34" fill="#ffd393"/>
      <use href={"#" + id + "cloud"} x="37" y="59"/>
      <use href={"#" + id + "cloud"} x="199" y="78"/>
      <use href={"#" + id + "cloud"} x="419" y="50"/>
      <path fill="#dfbebd" d="M0 148L88 79L142 132L219 89L319 161L443 90L500 124V260H0Z"/>
      <path fill="#fff8ee" d="M59 102L88 79L115 106L96 98L86 105L78 95Z M192 104L219 89L245 108L222 101L213 108L210 101Z"/>
      <path fill="#b0c9be" d="M0 126L87 173L211 113L316 169L500 84V260H0Z"/>
      <path fill={`url(#${id}slope)`} d="M0 222Q68 201 116 166T232 112Q273 97 356 57Q373 48 398 72L500 183V260H0Z"/>
      <path fill="#568e82" opacity=".56" d="M366 55Q401 85 383 136L500 226V183L397 71Q380 54 366 55"/>
      <path fill="#679f90" d="M0 180Q82 175 149 241L0 260Z M321 260Q380 190 500 149V260Z"/>
      {[[24,193,1],[55,198,.72],[127,181,.65],[144,174,.86],[406,154,.7],[429,174,1.2],[457,170,.85],[473,228,1.4],[18,262,1.1],[392,252,.85]].map(([px,py,s]) =>
        <use key={px} href={"#" + id + "fir"} transform={`translate(${px} ${py}) scale(${s})`}/>)}
      <g fill="none" strokeLinecap="round">
        <path d={trail} stroke="#467969" strokeOpacity=".24" strokeWidth="22" transform="translate(0 3)"/>
        <path d={trail} stroke="#fff4db" strokeWidth="20"/>
        <path d={trail} stroke="#c8a986" strokeWidth="2" strokeDasharray="5 6"/>
        {passed > 0 && <path d={bends.slice(0, stop(passed)).join(" ")} stroke="#bd526f" strokeWidth="5"/>}
      </g>
      <path d="M368 65V17" stroke="#734056" strokeWidth="3"/>
      <path d="M369 18L403 22L394 30L403 40L369 36Z" fill="#bc4266"/>
      <path d="M382 22L384 27L390 29L384 30L382 35L380 30L375 28L380 27Z" fill="white"/>
      {points.map((item, i) => {
        const [cx, cy] = stops[stop(i+1)];
        return <g key={item.componentCode}>
          <circle cx={cx} cy={cy} r="13" fill={item.passed ? "#216e59" : "#994462"} stroke="#fff" strokeWidth="3"/>
          <text x={cx} y={cy+5} textAnchor="middle" fontWeight="700" fill="white" fontSize="14">{i+1}</text>
        </g>;
      })}
      <ellipse cx={passed ? x-37 : x} cy={y+5} rx="20" ry="4" fill="#463827" opacity=".2"/>
      <image href={`/images/spellie-v2/spellie_owl_${passed === points.length ? "celebration" : "encouraging"}.webp`}
        x={passed ? x-69 : x-32} y={y-56} width="64" height="64"/>
    </svg>
    <div>
      <strong>Spellie đã vượt {passed}/{points.length} mốc</strong>
      <ol>{points.map((item, i) => <li key={item.componentCode} data-passed={item.passed}>
        <b>{i+1}</b><span>{item.componentName}</span><strong>{item.label}</strong>
      </li>)}</ol>
    </div>
  </div>;
}
