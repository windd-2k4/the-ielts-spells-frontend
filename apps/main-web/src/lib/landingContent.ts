import { normalizeLandingContent, type LandingItem, type LandingPageContent, type LandingSection } from "@ielts/contracts/landing-cms";

export type PublicLandingContent = LandingPageContent;
export type PublicLandingSection = LandingSection;
export type PublicLandingItem = LandingItem;

const apiUrl = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8081/api/v1").replace(/\/$/, "");
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export function parseLandingContent(value: unknown): PublicLandingContent | null {
  if (!isRecord(value) || !Array.isArray(value.sections)) return null;
  return normalizeLandingContent(value);
}

export function resolveLandingMedia(path: string): string {
  if (!path) return path;
  if (path === "/logo.png") return "/logo.jpg";
  const landingFile = path.match(/\/(?:api\/v1\/)?admin\/library\/files\/([0-9a-f-]+)\/content(?:[?#].*)?$/i);
  if (landingFile) return `${apiUrl}/public/landing-media/${landingFile[1]}`;
  if (/^(https?:|blob:|data:)/i.test(path)) return path;
  if (path.startsWith("/api/v1/")) return `${apiUrl.replace(/\/api\/v1$/, "")}${path}`;
  return path;
}

export async function getPublicLandingContent(): Promise<PublicLandingContent | null> {
  try {
    const response = await fetch(`${apiUrl}/public/home`, { cache: "no-store" });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    if (!isRecord(payload) || !isRecord(payload.landingPage) || !isRecord(payload.landingPage.content)) return null;
    return parseLandingContent(payload.landingPage.content);
  } catch {
    return null;
  }
}
