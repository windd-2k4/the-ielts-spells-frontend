import { readFileSync } from "node:fs";
import { test, expect, type Page, type Route } from "@playwright/test";

test.skip(!process.env.AI_MIGRATION_READY_FILE, "Requires disposable real Spring/PostgreSQL migration fixture");
const ready = process.env.AI_MIGRATION_READY_FILE ? JSON.parse(readFileSync(process.env.AI_MIGRATION_READY_FILE, "utf8")) as { port: number; student: string; other: string; admin: string } : { port: 0, student: "", other: "", admin: "" };
const backend = `http://127.0.0.1:${ready.port}`, qa = "http://127.0.0.1:54329";
function token(id: string, role = "student") { return `${Buffer.from('{"alg":"test-only"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: id, user_roles: [role], exp: Math.floor(Date.now() / 1000) + 86400 })).toString("base64url")}.disposable-qa`; }
const headers = (id = ready.student, role = "student") => ({ Authorization: `Bearer ${token(id, role)}` });
async function session(page: Page, role: "student" | "admin") {
  const id = role === "admin" ? ready.admin : ready.student, now = Math.floor(Date.now() / 1000);
  const user = { id, email: "migration-qa@example.test", aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: { full_name: "Migration QA" } };
  await page.addInitScript(({ user, access, now }) => localStorage.setItem("sb-127-auth-token", JSON.stringify({ access_token: access, refresh_token: "test-only", token_type: "bearer", expires_in: 86400, expires_at: now + 86400, user })), { user, access: token(id, role), now });
  await page.route("**/*", route => ["http://127.0.0.1:3357", "http://127.0.0.1:5392", "http://127.0.0.1:3359", backend].includes(new URL(route.request().url()).origin) ? route.continue() : new URL(route.request().url()).origin === qa ? route.fulfill({ status: 501, json: { message: "Unconfigured disposable shell endpoint" } }) : route.abort("blockedbyclient"));
  await page.route(`${qa}/auth/v1/user**`, route => route.fulfill({ json: user }));
  const forward = async (route: Route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" } });
    const url = new URL(route.request().url()), requestHeaders: Record<string, string> = { ...route.request().headers(), authorization: `Bearer ${token(id, role)}` }; delete requestHeaders.origin;
    const response = await route.fetch({ url: `${backend}${url.pathname}${url.search}`, headers: requestHeaders });
    await route.fulfill({ response, headers: { ...response.headers(), "access-control-allow-origin": "*" } });
  };
  await page.route(`${qa}/api/v1/student/ai/**`, forward);
  await page.route(`${qa}/api/v1/admin/settings/ai**`, forward);
  // Authentication and surrounding navigation only; every AI access request above uses real Spring/PG.
  await page.route(`${qa}/api/v1/student/portal/overview`, r => r.fulfill({ json: { profile: { id, fullName: "Migration QA", learningSetupComplete: true }, metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [] } }));
  await page.route(`${qa}/api/v1/student/portal/preferences`, r => r.fulfill({ json: { language: "vi", defaultPracticeSkill: "READING" } }));
  await page.route(`${qa}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
  await page.route(`${qa}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
}

test("Main separates data consent, persists source and records actual personal inference", async ({ page, request }, info) => {
  const rollouts = await (await request.get(`${backend}/api/v1/admin/settings/ai/access/migration`, { headers: headers(ready.admin, "admin") })).json();
  const mentorRollout = rollouts.find((r: { feature: string }) => r.feature === "MENTOR");
  expect((await request.put(`${backend}/api/v1/admin/settings/ai/access/migration/MENTOR`, { headers: headers(ready.admin, "admin"), data: { enabled: true, revision: mentorRollout.revision } })).ok()).toBeTruthy();
  await session(page, "student");await page.goto("http://127.0.0.1:3357/student/settings/ai-connections");
  await expect(page.getByRole("heading", { name: "Kết nối AI", exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: /Tôi đồng ý gửi nội dung kiểm tra/ }).check();
  await page.getByRole("button", { name: "Kiểm tra kết nối & model", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Đã kiểm tra suy luận thực tế");
  const mentor = page.locator('div[class*="preference"]').filter({ has: page.getByText("AI Mentor", { exact: true }) });
  await mentor.getByRole("checkbox").check();await mentor.getByRole("button", { name: "Đồng ý gửi dữ liệu · OPENAI", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu đồng ý gửi dữ liệu");
  await page.locator("#source-MENTOR").selectOption("PERSONAL");await expect(page.getByRole("status")).toContainText("Đã lưu lựa chọn nguồn AI");
  const response = await request.post(`${backend}/api/v1/ai-mentor/chat`, { headers: headers(), data: { userMessage: "Explain curious", mode: "VOCAB" } });
  expect(response.ok()).toBeTruthy();expect((await response.json()).aiAccess.source).toBe("PERSONAL");
  const metadata = await (await request.get(`${backend}/api/v1/student/ai/connections`, { headers: headers() })).text();expect(metadata).not.toContain("fake-personal-good-canary");
  await mentor.scrollIntoViewIfNeeded();await page.screenshot({ path: info.outputPath("main-personal-data-consent.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });await page.evaluate(() => window.scrollTo(0, 0));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath("main-connections-mobile.png") });
});

test("Mobile Flutter settings reads the same live account source model and quota", async ({ page, request }, info) => {
  await request.put(`${backend}/api/v1/student/ai/data-consents`, { headers: headers(), data: { feature: "MENTOR", provider: "OPENAI", dataClasses: ["CHAT"], consentVersion: "learning-ai-v2" } });
  await request.put(`${backend}/api/v1/student/ai/preferences`, { headers: headers(), data: { feature: "MENTOR", source: "PERSONAL", provider: "OPENAI", consentVersion: "personal-ai-v1" } });
  await page.setViewportSize({ width: 390, height: 844 });await page.goto("http://127.0.0.1:3359");
  await expect(page.getByRole("group")).toContainText("Mentor: Khóa cá nhân");
  await expect(page.getByRole("group")).toContainText("Model ưu tiên: OPENAI / qa-model");
  await expect(page.getByRole("group")).toContainText("Hạn mức nội bộ hôm nay:");
  await page.screenshot({ path: info.outputPath("mobile-shared-personal-source.png") });
});

test("Management shows actual inference metadata and rollback preserves Personal choice", async ({ page, request }, info) => {
  expect((await request.post(`${backend}/api/v1/admin/settings/ai/test`, { headers: headers(ready.admin, "admin"), data: { provider: "OPENAI", model: "qa-model" } })).ok()).toBeTruthy();
  await session(page, "admin");await page.goto("http://127.0.0.1:5392/settings/ai");
  await page.getByRole("tab", { name: "Truy cập cá nhân & hạn mức" }).click();
  await expect(page.getByRole("heading", { name: "Hạn mức dùng chung của System", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Inference và lỗi · 7 ngày", exact: true })).toBeVisible();
  const control = page.getByRole("checkbox", { name: /AI Mentor ·/ });await control.click();
  await expect(page.getByRole("status")).toContainText("Đã lưu chính sách truy cập AI");
  await expect(control).not.toBeChecked();
  const before = await (await request.get(`${backend}/api/v1/student/ai/usage`, { headers: headers() })).json();
  const denied = await request.post(`${backend}/api/v1/ai-mentor/chat`, { headers: headers(), data: { userMessage: "Explain curious" } });
  expect(denied.status()).toBe(503);expect((await denied.json()).code).toBe("MIGRATION_DISABLED");
  const after = await (await request.get(`${backend}/api/v1/student/ai/usage`, { headers: headers() })).json();expect(after.requestsToday).toBe(before.requestsToday);
  expect((await (await request.get(`${backend}/api/v1/student/ai/preferences`, { headers: headers() })).json()).find((p: { feature: string }) => p.feature === "MENTOR").source).toBe("PERSONAL");
  await page.screenshot({ path: info.outputPath("management-rollout-and-usage.png"), fullPage: true });
  await page.getByRole("heading", { name: "Inference và lỗi · 7 ngày", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("management-inference-statistics.png") });
});

test("Mobile displays blocked Personal after rollback and another owner has no connection", async ({ page, request }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });await page.goto("http://127.0.0.1:3359");
  await expect(page.getByRole("group")).toContainText("Nguồn đã chọn chưa sẵn sàng");await expect(page.getByRole("group")).toContainText("Mentor: Khóa cá nhân");
  await expect(page.getByRole("group")).not.toContainText(/\bnull\b/);
  await page.screenshot({ path: info.outputPath("mobile-rollout-blocked.png") });
  const other = await (await request.get(`${backend}/api/v1/student/ai/connections`, { headers: headers(ready.other) })).json();expect(other.connections).toEqual([]);
  const rollouts = await (await request.get(`${backend}/api/v1/admin/settings/ai/access/migration`, { headers: headers(ready.admin, "admin") })).json();
  const mentor = rollouts.find((r: { feature: string }) => r.feature === "MENTOR");
  expect((await request.put(`${backend}/api/v1/admin/settings/ai/access/migration/MENTOR`, { headers: headers(ready.admin, "admin"), data: { enabled: true, revision: mentor.revision } })).ok()).toBeTruthy();
});
