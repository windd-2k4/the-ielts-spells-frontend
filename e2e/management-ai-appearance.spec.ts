import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { staffSession, qaOrigin } from "./fixtures";

// UI fixtures only: never connect to the user's backend or provider accounts.
const origin = process.env.AI_APPEARANCE_ORIGIN ?? "http://127.0.0.1:5398";
const accessPath = "/api/v1/admin/settings/ai/access";
async function prepare(page: Page) {
  let configuration = { enabled: false, encryptionReady: false, dailyRequests: 50, dailyTokens: 100000, concurrentRequests: 2, officialReservedRequests: 10, officialReservedTokens: 20000, revision: 1, consentVersion: "qa" };
  const providers = Object.fromEntries(["GEMINI", "NVIDIA", "OPENAI", "ANTHROPIC", "OPENROUTER"].map(p => [p, { enabled: false, registered: true, keyConfigured: false, keySource: "ENVIRONMENT", models: [], baseUrl: "https://example.test" }]));
  const tasks = Object.fromEntries(["IMPORT", "CHAT", "QUIZ", "WRITING", "SPEAKING", "DICTIONARY", "SPEAKING_FOLLOW_UP"].map(t => [t, []]));
  const writes: unknown[] = [];
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.origin !== qaOrigin) return route.abort("blockedbyclient");
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,PUT,OPTIONS" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    let json: unknown;
    if (url.pathname === "/api/v1/admin/settings/ai") json = { revision: 1, encryptionReady: false, providers, tasks, taskEnabled: Object.fromEntries(Object.keys(tasks).map(t => [t, false])), policy: { requestTimeoutSeconds: 30, totalBudgetSeconds: 60, maxRetries: 0, initialBackoffMs: 100, maxBackoffMs: 500, fallbackTransient: false, fallbackUnavailable: false, fallbackAuth: false, fallbackInvalidResponse: false }, providerDetails: {}, capabilities: {}, requirements: {} };
    else if (url.pathname === accessPath) {
      if (route.request().method() === "PUT") { configuration = route.request().postDataJSON(); writes.push(configuration); }
      json = { configuration, providers: [{ provider: "OPENAI", enabled: false, models: [], minimumAge: 18, termsUrl: "", dataPolicy: "", reviewedAt: null, revision: 1, learningContextEnabled: false }], policies: [] };
    } else if (url.pathname === `${accessPath}/system-pool`) json = { enabled: true, dailyRequests: 500, dailyTokens: 1000000, concurrentRequests: 5, assessmentReservedRequests: 50, assessmentReservedTokens: 20000, revision: 1 };
    else if (url.pathname.startsWith(`${accessPath}/`) && ["usage", "personal-connection-statistics", "audit", "migration", "data-capabilities", "inference-statistics", "system-pool/usage"].includes(url.pathname.slice(accessPath.length + 1))) json = [];
    else return route.fulfill({ status: 501, headers, json: { message: "Unconfigured isolated UI fixture" } });
    return route.fulfill({ headers, json });
  });
  await staffSession(page, "admin");
  await page.goto(`${origin}/settings/ai`);
  await page.getByRole("tab", { name: "Truy cập cá nhân & hạn mức" }).click();
  await expect(page.getByLabel("Yêu cầu / tài khoản / ngày", { exact: true })).toHaveValue("50");
  await expect(page.getByText("Tuổi tối thiểu", { exact: true })).toHaveCount(0);
  return writes;
}

for (const colorScheme of ["light", "dark"] as const) {
  for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    test(`${colorScheme} system theme, ${viewport.width}px: readable AI access form`, async ({ page }, info) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(viewport);
      const writes = await prepare(page);
      if (colorScheme === "dark" && viewport.width === 1366 && process.env.AI_APPEARANCE_BEFORE_CSS) {
        const old = await page.addStyleTag({ content: readFileSync(process.env.AI_APPEARANCE_BEFORE_CSS, "utf8") });
        await page.screenshot({ path: info.outputPath("before.png") });
        await old.evaluate(element => element.remove());
      }
      const colors = await page.locator(".ai-hybrid").evaluate(root => {
        function rgb(value: string) { const hex = value.trim(); return hex.startsWith("#") ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) : value.match(/[\d.]+/g)!.slice(0, 3).map(Number); }
        function luminance(value: string) { const [r, g, b] = rgb(value).map(v => { const s = v / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; }
        const surface = getComputedStyle(root).getPropertyValue("--a-surface");
        return [...root.querySelectorAll("h2,h3,label,p,input:not([type=checkbox]),select,summary,th,td")].filter(e => e.getClientRects().length).map(e => {
          const style = getComputedStyle(e), bg = /^(INPUT|SELECT)$/.test(e.tagName) ? style.backgroundColor : surface;
          const a = luminance(style.color), b = luminance(bg);
          return { text: e.textContent?.slice(0, 50) || e.tagName, color: style.color, background: bg, contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
        });
      });
      expect(colors.length).toBeGreaterThan(20);
      for (const color of colors) expect(color.contrast, JSON.stringify(color)).toBeGreaterThanOrEqual(4.5);
      await info.attach("contrast.json", { body: JSON.stringify(colors, null, 2), contentType: "application/json" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      const field = page.getByLabel("Yêu cầu / tài khoản / ngày", { exact: true });
      expect((await field.boundingBox())!.y).toBeLessThan(viewport.height - 44);
      await expect(page.getByRole("checkbox", { name: "Cho phép kết nối cá nhân", exact: true })).toBeDisabled();
      await page.screenshot({ path: info.outputPath("after.png") });
      await field.focus();
      await page.keyboard.press("Tab");
      await expect(page.getByLabel("Token dành / tài khoản / ngày", { exact: true })).toBeFocused();
      if (viewport.width === 1366 && colorScheme === "dark") {
        await field.fill("45");
        await page.getByRole("button", { name: "Lưu quyền & hạn mức", exact: true }).click();
        await expect(page.getByRole("status")).toHaveText("Đã lưu chính sách truy cập AI.");
        expect(writes).toHaveLength(1);
        expect(writes[0]).toMatchObject({ dailyRequests: 45, enabled: false, encryptionReady: false });
        await expect(field).toHaveValue("45");
      } else expect(writes).toHaveLength(0);
    });
  }
}
