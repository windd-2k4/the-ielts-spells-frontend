// Visual fixtures only: verify the real Studio uses the Management shell tokens.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const output = "D:/KLTN/artifacts/adaptive-studio-colors";
await mkdir(output, { recursive: true });
let supabaseUrl;
for (const file of ["apps/management-web/.env.local", "apps/management-web/.env", "apps/main-web/.env.local"]) {
  try { supabaseUrl ||= (await readFile(file, "utf8")).match(/^(?:VITE|NEXT_PUBLIC)_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m)?.[1]; } catch {}
}
assert(supabaseUrl);
const storageKey = `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
const component = { code: "reading.main-idea", name: "Xác định ý chính", description: "Nhận diện ý chính của đoạn văn.", skill: "READING", active: true, questionTypeMappings: 1, questionMappings: 0, contentMappings: 1, learnersWithEvidence: 1 };
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [], results = [];
try {
  for (const viewport of [{ width: 1536, height: 864 }, { width: 390, height: 844 }]) {
    for (const colorScheme of ["light", "dark"]) {
      const ctx = await browser.newContext({ viewport, colorScheme, reducedMotion: "reduce" });
      const now = Math.floor(Date.now() / 1000), id = "00000000-0000-4000-8000-000000000001";
      const token = `${Buffer.from('{"alg":"test-only"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: id, exp: now + 3600, user_roles: ["admin"] })).toString("base64url")}.qa-only`;
      await ctx.addInitScript(({ storageKey, token, now, id }) => localStorage.setItem(storageKey, JSON.stringify({ access_token: token, refresh_token: "qa-only", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id, email: "colors@example.test", app_metadata: { provider: "email" }, user_metadata: {}, aud: "authenticated", role: "authenticated" } })), { storageKey, token, now, id });
      await ctx.route("**/api/v1/**", route => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith("/knowledge-map")) return route.fulfill({ json: { enabled: true, components: [component], relations: [] } });
        if (path.endsWith("/studio/policy")) return route.fulfill({ json: { modelVersion: "weighted-average-v1", threshold: .75, retainedWeight: .8, evidenceWeight: .2, confidenceEvidenceCap: 10, selectionRule: "Ưu tiên kiến thức cần củng cố.", prerequisitesAffectSelection: false, editable: false } });
        if (path.endsWith("/adaptive-learning")) return route.fulfill({ json: { enabled: true, learnersWithEvidence: 1, processedEvents: 1, activeRecommendations: 1, acceptedRecommendations: 0, knowledgeComponents: 1, mappedQuestionTypes: 1, activeContentMappings: 1 } });
        return route.fulfill({ status: 404, json: { message: "Outside the color regression fixture" } });
      });
      const p = await ctx.newPage();
      p.on("pageerror", error => errors.push(error.message));
      for (const section of ["overview", "knowledge"]) {
        await p.goto(`http://localhost:5174/adaptive-learning/${section}`);
        await p.locator(".as-content").waitFor();
        const colors = await p.evaluate(() => {
          const shell = getComputedStyle(document.querySelector(".admin-shell"));
          const studio = getComputedStyle(document.querySelector(".adaptive-studio"));
          const pairs = [["--canvas", "--a-bg"], ["--surface", "--a-surface"], ["--text", "--a-text"], ["--muted", "--a-muted"], ["--border", "--a-border"], ["--as-brand", "--a-brand"], ["--as-selected", "--a-brand-soft"]];
          return { tokens: pairs.map(([local, shared]) => ({ local, actual: studio.getPropertyValue(local).trim().toLowerCase(), expected: shell.getPropertyValue(shared).trim().toLowerCase() })), background: studio.backgroundColor, text: studio.color, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
        });
        for (const token of colors.tokens) assert.equal(token.actual, token.expected, `${section}/${colorScheme}/${token.local}`);
        assert.equal(colors.overflow, false);
        await p.screenshot({ path: `${output}/${section}-${viewport.width}-${colorScheme}.png` });
        results.push({ section, width: viewport.width, colorScheme, ...colors });
      }
      await ctx.close();
    }
  }
  for (const entry of results.filter(r => r.colorScheme === "light")) {
    const darkPreference = results.find(r => r.section === entry.section && r.width === entry.width && r.colorScheme === "dark");
    assert.equal(entry.background, darkPreference.background);
    assert.equal(entry.text, darkPreference.text);
  }
  assert.deepEqual(errors, []);
  await writeFile(`${output}/results.json`, JSON.stringify({ passed: true, source: "Browser-only visual fixtures; no business-data validation", results, errors }, null, 2));
  console.log("PASS: Studio follows Management colors under both OS preferences, desktop/mobile; 8 screenshots, no overflow/runtime errors.");
} finally { await browser.close(); }
