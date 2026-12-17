import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";

test.skip(!process.env.TUTOR_READY_FILE, "Requires opt-in disposable analysis backend");
const file = process.env.TUTOR_READY_FILE;
const ready = file ? JSON.parse(readFileSync(file, "utf8")) as { port: number; student: string; admin: string; reading: { resourceId: string } } : { port: 0, student: "", admin: "", reading: { resourceId: "" } };
const base = `http://127.0.0.1:${ready.port}`;
function token(id: string) { return `${Buffer.from('{"alg":"test-only"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: id })).toString("base64url")}.qa-only`; }
async function session(page: Page) {
  const now = Math.floor(Date.now() / 1000);
  const user = { id: ready.student, email: "analysis-qa@example.test", aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: { full_name: "Analysis QA" } };
  await page.addInitScript(({ user, access, now }) => { localStorage.setItem("sb-127-auth-token", JSON.stringify({ access_token: access, refresh_token: "test-only", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user })); }, { user, access: token(ready.student), now });
  await page.route("**/*", r => [base, "http://127.0.0.1:3344"].includes(new URL(r.request().url()).origin) ? r.continue() : r.abort("blockedbyclient"));
  await page.route("http://127.0.0.1:54329/auth/v1/user**", r => r.fulfill({ json: user }));
  // Only auth and portal shell are fixtures. All context, analytics, Tutor and SSE requests use actual Spring/Postgres.
  await page.route(`${base}/api/v1/student/portal/overview`, r => r.fulfill({ json: { profile: { id: ready.student, fullName: "Analysis QA", learningSetupComplete: true }, metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [] } }));
  await page.route(`${base}/api/v1/student/portal/preferences`, r => r.fulfill({ json: { language: "vi", defaultPracticeSkill: "READING" } }));
  await page.route(`${base}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
  await page.route(`${base}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
}
const cards = (page: Page) => page.getByTestId("learning-analysis");
async function analyze(page: Page, range = "DAYS_30") {
  await page.getByLabel("Khoảng phân tích", { exact: true }).selectOption(range);
  await page.getByRole("button", { name: "Phân tích học tập", exact: true }).click();
  await expect(cards(page)).toBeVisible();
}

test("structured analysis matches real API, source navigation and consent-gated chat", async ({ page, request }, info) => {
  await session(page);await page.goto("/student/ai-tutor");await analyze(page);
  const response = await request.post(`${base}/api/v1/student/ai/tutor/contexts/resolve`, { headers: { Authorization: `Bearer ${token(ready.student)}` }, data: { type: "LEARNING_ANALYSIS", questionKey: "DAYS_30" } });
  expect(response.ok()).toBeTruthy();const c = await response.json();expect(c.data.analysis.attemptCount).toBe(4);
  await expect(cards(page)).toContainText("4 lượt hoàn tất được phép xem");await expect(cards(page)).toContainText("0%");await expect(cards(page)).toContainText("100%");
  await expect(page.getByRole("combobox", { name: "Model AI", exact: true })).toHaveValue("OPENAI/qa-model");
  await page.screenshot({ path: info.outputPath("analysis-desktop.png") });
  await cards(page).getByText("Biểu đồ hoạt động và phân bố lỗi", { exact: true }).click();
  await expect(cards(page).getByRole("img")).toHaveAttribute("aria-label", "4 lượt hoàn tất trong 30 ngày");
  await expect(cards(page).getByRole("table").last()).toContainText("True / False / Not Given");
  await cards(page).getByRole("img").scrollIntoViewIfNeeded();await page.screenshot({ path: info.outputPath("analysis-chart.png") });
  await cards(page).getByText("Biểu đồ hoạt động và phân bố lỗi", { exact: true }).click();
  await page.getByRole("textbox", { name: "Nhắn Spellie", exact: true }).fill("Giải thích số liệu và giới hạn của mẫu");
  await expect(page.getByRole("button", { name: "Gửi tin nhắn", exact: true })).toBeDisabled();
  await page.getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();await page.getByRole("button", { name: "Gửi tin nhắn", exact: true }).click();
  await expect(page.getByRole("article", { name: "Phản hồi Spellie" }).last()).toContainText("Hoàn thành");
  await expect(cards(page)).toContainText("4 lượt hoàn tất được phép xem");
  await page.reload();await expect(cards(page)).toContainText("4 lượt hoàn tất được phép xem");
  await cards(page).getByText("Band hiện có và bài làm nguồn", { exact: true }).click();
  const source = cards(page).getByRole("link", { name: /^Reading ·/ });await expect(source).toHaveAttribute("href", `/student/reading/attempts/${ready.reading.resourceId}/result`);
  await source.click();await expect(page).toHaveURL(new RegExp(`${ready.reading.resourceId}/result`));await expect(page.getByRole("heading", { name: "Kết quả làm bài", exact: true })).toBeVisible();
});

test("range, empty versus zero, mobile and dark states retain backend metrics", async ({ page }, info) => {
  await session(page);await page.goto("/student/ai-tutor");await analyze(page,"DAYS_7");
  await expect(cards(page)).toContainText("Chưa có bài làm đủ điều kiện");await expect(cards(page)).toContainText("Chưa có dữ liệu");
  await page.screenshot({ path: info.outputPath("analysis-empty.png") });
  await analyze(page,"DAYS_30");await expect(cards(page)).toContainText("4 lượt hoàn tất được phép xem");
  await page.setViewportSize({ width: 390, height: 844 });await page.screenshot({ path: info.outputPath("analysis-mobile.png") });
  await page.evaluate(() => document.documentElement.classList.add("dark"));await page.screenshot({ path: info.outputPath("analysis-mobile-dark.png") });
  await cards(page).getByText("Mục tiêu, khóa học và lịch ôn hiện tại", { exact: true }).click();
  await expect(cards(page)).toContainText("tổng 7");await expect(cards(page)).toContainText("đến hạn chưa có lịch");
  await cards(page).getByText("Mục tiêu, khóa học và lịch ôn hiện tại", { exact: true }).click();
  await page.getByLabel("Khoảng phân tích", { exact: true }).focus();await page.keyboard.press("Tab");await expect(page.getByRole("button", { name: "Phân tích học tập", exact: true })).toBeFocused();
});

test("ownership, role and unsupported range denied; loading and recoverable request failure", async ({ page, request }, info) => {
  const headers = { Authorization: `Bearer ${token(ready.student)}` };
  expect((await request.post(`${base}/api/v1/student/ai/tutor/contexts/resolve`, { headers, data: { type: "LEARNING_ANALYSIS", resourceId: ready.admin, questionKey: "DAYS_30" } })).status()).toBe(404);
  expect((await request.post(`${base}/api/v1/student/ai/tutor/contexts/resolve`, { headers: { Authorization: `Bearer ${token(ready.admin)}` }, data: { type: "LEARNING_ANALYSIS", questionKey: "DAYS_30" } })).status()).toBe(403);
  expect((await request.post(`${base}/api/v1/student/ai/tutor/contexts/resolve`, { headers, data: { type: "LEARNING_ANALYSIS", questionKey: "DAYS_365" } })).status()).toBe(404);
  await session(page);await page.goto("/student/ai-tutor");
  await page.route(`${base}/api/v1/student/ai/conversations/*/context`, async route => { await new Promise(resolve => setTimeout(resolve,300));await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "Nguồn QA tạm thời chưa sẵn sàng", code: "QA_UNAVAILABLE" }) }); });
  await page.getByRole("button", { name: "Phân tích học tập", exact: true }).click();await expect(page.getByRole("button", { name: "Đang tải…", exact: true })).toBeDisabled();
  await expect(page.getByRole("alert").filter({ hasText: "Nguồn QA tạm thời chưa sẵn sàng" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Phân tích học tập", exact: true })).toBeEnabled();await expect(cards(page)).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("analysis-error.png") });
  await page.unroute(`${base}/api/v1/student/ai/conversations/*/context`);await analyze(page);await expect(cards(page)).toContainText("4 lượt hoàn tất được phép xem");
});
