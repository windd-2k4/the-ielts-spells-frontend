import type { PersonalAiProvider } from "@ielts/contracts";

const marks = {
  OPENAI: ["#72efd4", <g key="knot" fill="none" stroke="currentColor" strokeWidth="2.6">
    {Array.from({ length: 6 }, (_, i) => <path key={i} transform={`rotate(${i * 60} 32 32)`} d="M32 39 20 32V19a13 13 0 0 1 25-4L32 23" />)}
  </g>],
  GEMINI: ["#9cbaff", <path key="star" d="M32 3Q34 30 61 32Q34 34 32 61Q30 34 3 32Q30 30 32 3" />],
  ANTHROPIC: ["#ffad85", <g key="sun" stroke="currentColor" strokeWidth="5" strokeLinecap="round">
    {Array.from({ length: 14 }, (_, i) => <path key={i} transform={`rotate(${i * 360 / 14} 32 32)`} d={i % 2 ? "M32 7 32 32" : "M32 11 32 32"} />)}
  </g>],
  NVIDIA: ["#b1ec5b", <path key="eye" fill="none" stroke="currentColor" strokeWidth="4" d="M5 32Q30 2 59 32Q32 62 5 32ZM16 32Q31 15 48 32Q32 49 16 32ZM28 32h8" />],
  OPENROUTER: ["#ccbaff", <path key="route" fill="none" stroke="currentColor" strokeWidth="5" d="M5 32h12l12-17h24m-10-9 11 9-11 9M17 32l12 17h24m-10-9 11 9-11 9" />],
  BEEKNOEE: ["#ffd276", <path key="bee" d="M31 25C6-14-6 41 27 31L16 40 32 58 48 40 37 31C70 41 58-14 33 25ZM24 39H40V43H24Z" fillRule="evenodd" />],
  DEEPSEEK: ["#78baff", <path key="whale" fillRule="evenodd" d="M4 29Q15 17 33 30Q49 40 52 24Q44 17 46 10Q54 12 56 18L63 13Q62 24 56 27Q54 52 30 50Q11 48 4 29ZM14 32a2 2 0 1 0 4 0 2 2 0 1 0-4 0M25 36Q29 44 41 45L35 38Z" />],
} as const;

export function ModelMark({ provider, model }: { provider: PersonalAiProvider; model?: string }) {
  const id = model?.toLowerCase() ?? "";
  const family = id.includes("deepseek") ? "DEEPSEEK" : id.includes("claude") ? "ANTHROPIC"
    : id.includes("gemini") ? "GEMINI" : id.includes("gpt") ? "OPENAI" : provider;
  const [color, mark] = marks[family];
  return <svg width="54" height="54" viewBox="0 0 64 64" style={{ color }} fill="currentColor">{mark}</svg>;
}
