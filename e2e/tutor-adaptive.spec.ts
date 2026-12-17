import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
test.skip(!process.env.TUTOR_READY_FILE, "Requires opt-in actual disposable Adaptive Tutor backend");
const ready = process.env.TUTOR_READY_FILE ? JSON.parse(readFileSync(process.env.TUTOR_READY_FILE, "utf8")) as { port: number; student: string; empty: string; personal: string; admin: string; component: string; recommendation: string; version: string; attempt: string } : { port: 0, student: "", empty: "", personal: "", admin: "", component: "", recommendation: "", version: "", attempt: "" };
const base = `http://127.0.0.1:${ready.port}`;
function token(id: string) { return `${Buffer.from('{"alg":"test-only"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.qa-only`; }
const headers = (id = ready.student) => ({ Authorization: `Bearer ${token(id)}` });
async function session(page: Page, id = ready.student) {
  const now = Math.floor(Date.now() / 1000), user = { id, email: "adaptive-qa@example.test", aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: { full_name: "Adaptive QA" } };
  await page.addInitScript(({ user, access, now }) => { localStorage.setItem("sb-127-auth-token", JSON.stringify({ access_token: access, refresh_token: "test-only", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user })); }, { user, access: token(id), now });
  await page.route("**/*", r => [base, "http://127.0.0.1:3346"].includes(new URL(r.request().url()).origin) ? r.continue() : r.abort("blockedbyclient"));
  await page.route("http://127.0.0.1:54329/auth/v1/user**", r => r.fulfill({ json: user }));
  // Auth and portal-shell fixtures only; all Adaptive/Tutor/Reading APIs and SSE use actual Spring and PostgreSQL.
  await page.route(`${base}/api/v1/student/portal/overview`, r => r.fulfill({ json: { profile: { id, fullName: "Adaptive QA", learningSetupComplete: true }, metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [] } }));
  await page.route(`${base}/api/v1/student/portal/preferences`, r => r.fulfill({ json: { language: "vi", defaultPracticeSkill: "READING" } }));
  await page.route(`${base}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
  await page.route(`${base}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
}
const panel = (p: Page) => p.getByTestId("tutor-adaptive"), assistant = (p: Page) => p.getByRole("article", { name: "Phản hồi Spellie", exact: true });
async function openAdaptive(page: Page) {
  const button = page.getByRole("button", { name: "Reading thích ứng", exact: true });
  const [changed] = await Promise.all([page.waitForResponse(r => r.request().method() === "PUT" && r.url().endsWith("/context")), button.click()]);
  expect(changed.ok()).toBeTruthy();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByLabel("Thành phần kiến thức", { exact: true })).toHaveValue("");
  await expect(button).toBeEnabled();
}
async function ask(page: Page, text: string) { await page.getByRole("textbox", { name: "Nhắn Spellie", exact: true }).fill(text); await page.getByRole("button", { name: "Gửi tin nhắn", exact: true }).click(); }
let conversation = "";

test("actual mastery, evidence, scoped graph, official reason and System multi-turn", async ({ page, request }, info) => {
  const before = await (await request.get(`${base}/api/v1/student/tutor-adaptive-qa/state`, { headers: headers() })).json();
  await session(page);await page.goto("/student/ai-tutor");await openAdaptive(page);
  await expect(panel(page)).toContainText("2 câu đã đánh giá");await expect(panel(page)).toContainText("Bằng chứng sơ bộ");
  await expect(page.getByRole("combobox", { name: "Model AI", exact: true })).toHaveValue("OPENAI/qa-model");
  await page.screenshot({ path: info.outputPath("adaptive-desktop.png") });
  await panel(page).getByLabel("Thành phần kiến thức", { exact: true }).selectOption(ready.component);
  await panel(page).getByText("Evidence và phiên bản đánh giá", { exact: true }).click();await expect(panel(page)).toContainText("chưa hiệu chuẩn");
  await panel(page).getByText("Quan hệ kiến thức trong phạm vi đang chọn", { exact: true }).click();await expect(panel(page)).toContainText("chưa được dùng để xếp hạng");
  await panel(page).getByText("Quan hệ kiến thức trong phạm vi đang chọn", { exact: true }).scrollIntoViewIfNeeded();await page.screenshot({ path: info.outputPath("adaptive-knowledge.png") });
  const recommendation = panel(page).getByRole("region", { name: "Đề xuất chính thức từ Adaptive", exact: true });
  await recommendation.getByText("Căn cứ xếp hạng đã lưu", { exact: true }).click();await expect(recommendation).toContainText("Priority");
  await recommendation.scrollIntoViewIfNeeded();await page.screenshot({ path: info.outputPath("adaptive-recommendation.png") });
  await recommendation.getByRole("button", { name: "Hỏi về đề xuất này", exact: true }).click();
  await page.getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();await ask(page,"Vì sao hệ thống đề xuất bài này, mastery khác band như thế nào?");await expect(assistant(page).last()).toContainText("Hoàn thành");
  await expect(page.getByText("OPENAI · qa-model · Khóa hệ thống", { exact: true })).toBeVisible();
  await ask(page,"Tôi đã đủ bằng chứng chưa? Không suy diễn nguyên nhân sai.");await expect(assistant(page)).toHaveCount(2);await expect(assistant(page).last()).toContainText("Hoàn thành");
  await openAdaptive(page);await page.getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();await ask(page,"Tóm tắt hồ sơ Reading từ số liệu hiện có.");await expect(assistant(page)).toHaveCount(3);await expect(assistant(page).last()).toContainText("Hoàn thành");
  conversation = new URL(page.url()).searchParams.get("conversation")!;expect(conversation).toBeTruthy();await page.reload();await expect(panel(page)).toBeVisible();await expect(assistant(page)).toHaveCount(3);
  const after = await (await request.get(`${base}/api/v1/student/tutor-adaptive-qa/state`, { headers: headers() })).json();expect(after).toEqual(before);
});

test("empty state, switch Reporting, Personal source, mobile dark and error recovery", async ({ page, request }, info) => {
  await session(page,ready.empty);await page.goto("/student/ai-tutor");await openAdaptive(page);
  await expect(panel(page)).toContainText("Chưa đánh giá");await expect(panel(page)).toContainText("Chưa có bằng chứng để đề xuất");await page.screenshot({ path: info.outputPath("adaptive-empty.png") });
  await panel(page).getByRole("button", { name: "Xem thống kê học tập cá nhân", exact: true }).click();await expect(page.getByTestId("learning-analysis")).toContainText("Chưa có bài làm đủ điều kiện");await openAdaptive(page);
  await page.route(`${base}/api/v1/student/ai/conversations/*/context`, r => r.fulfill({ status: 503, json: { message: "Nguồn Adaptive QA tạm thời chưa sẵn sàng", code: "QA_UNAVAILABLE" } }));
  await panel(page).getByRole("button", { name: "Cập nhật dữ liệu", exact: true }).click();await expect(page.getByRole("alert").filter({ hasText: "Nguồn Adaptive QA tạm thời chưa sẵn sàng" })).toBeVisible();await page.screenshot({ path: info.outputPath("adaptive-error.png") });
  await page.unroute(`${base}/api/v1/student/ai/conversations/*/context`);await openAdaptive(page);
  const personal = await page.context().newPage();await session(personal,ready.personal);await personal.goto("/student/ai-tutor");await openAdaptive(personal);
  await personal.getByRole("combobox", { name: "Nguồn AI ưu tiên", exact: true }).selectOption("PERSONAL");await personal.getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();await ask(personal,"Giải thích mastery từ hồ sơ của tôi.");await expect(assistant(personal).last()).toContainText("Hoàn thành");await expect(personal.getByText("OPENAI · qa-model · Khóa cá nhân", { exact: true })).toBeVisible();
  await personal.setViewportSize({ width: 390, height: 844 });await personal.screenshot({ path: info.outputPath("adaptive-mobile.png") });await personal.evaluate(() => document.documentElement.classList.add("dark"));await personal.screenshot({ path: info.outputPath("adaptive-mobile-dark.png") });await personal.close();
  expect((await request.post(`${base}/api/v1/student/ai/tutor/contexts/resolve`, { headers: headers(ready.personal), data: { type: "ADAPTIVE_PROFILE", resourceId: ready.student } })).status()).toBe(404);
});

test("existing practice navigation and actual submission update mastery; regenerate uses fresh context", async ({ page, request }, info) => {
  expect(conversation).toBeTruthy();await session(page);await page.goto(`/student/ai-tutor?conversation=${conversation}`);await expect(panel(page)).toBeVisible();
  const before = await (await request.get(`${base}/api/v1/student/tutor-adaptive-qa/state`, { headers: headers() })).json();
  await panel(page).getByRole("link", { name: "Mở bài luyện trong Hành trình học", exact: true }).click();await expect(page).toHaveURL(/student\/journey\?view=practice/);
  await page.getByRole("button", { name: "Bắt đầu làm bài", exact: true }).click();await expect(page).toHaveURL(/student\/reading\/attempts\/[a-f0-9-]+/);
  const attempt = page.url().match(/attempts\/([a-f0-9-]+)/)![1];
  // Actual student business endpoints, original controlled QA answers; no forged mastery/priority or helper mutation.
  expect((await request.put(`${base}/api/v1/student/reading/attempts/${attempt}/responses`, { headers: headers(), data: { responses: [{ questionKey: "q1", answer: { value: "FALSE" }, clientRevision: 1 }, { questionKey: "q2", answer: { value: "NOT GIVEN" }, clientRevision: 1 }] } })).ok()).toBeTruthy();
  expect((await request.post(`${base}/api/v1/student/reading/attempts/${attempt}/submit`, { headers: headers() })).ok()).toBeTruthy();
  await expect.poll(async () => { const current = await (await request.get(`${base}/api/v1/student/tutor-adaptive-qa/state`, { headers: headers() })).json();return current.states.find((s: { component_code: string }) => s.component_code === ready.component)?.evidence_count; }, { timeout: 20000 }).toBe(4);
  const after = await (await request.get(`${base}/api/v1/student/tutor-adaptive-qa/state`, { headers: headers() })).json();expect(after.states).not.toEqual(before.states);
  await page.goto(`/student/ai-tutor?conversation=${conversation}`);await expect(panel(page)).toContainText("4 câu đã đánh giá");await expect(assistant(page).last()).toContainText("Dữ liệu đã cập nhật");
  await page.getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();await assistant(page).last().getByRole("button", { name: "Tạo lại", exact: true }).click();await expect(assistant(page).last()).toContainText("Dữ liệu đã thay đổi");await expect(assistant(page).last()).toContainText("Hoàn thành");await page.screenshot({ path: info.outputPath("adaptive-refreshed.png") });
});

test("ownership and authority, quota, then revoked source cannot replay or regenerate", async ({ page, request }, info) => {
  expect((await request.post(`${base}/api/v1/student/ai/tutor/contexts/resolve`, { headers: headers(ready.empty), data: { type: "ADAPTIVE_RECOMMENDATION", resourceId: ready.recommendation, mastery: 1, priority: 999 } })).status()).toBe(404);
  expect((await request.post(`${base}/api/v1/student/ai/tutor/contexts/resolve`, { headers: headers(ready.admin), data: { type: "ADAPTIVE_PROFILE" } })).status()).toBe(403);
  const settings = await (await request.get(`${base}/api/v1/admin/settings/ai/access`, { headers: headers(ready.admin) })).json();
  expect((await request.put(`${base}/api/v1/admin/settings/ai/access`, { headers: headers(ready.admin), data: { ...settings.configuration, dailyRequests: 1 } })).ok()).toBeTruthy();
  await session(page);await page.goto(`/student/ai-tutor?conversation=${conversation}`);await page.getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();await ask(page,"Kiểm tra hạn mức sau các lượt QA.");await expect(assistant(page).last()).toContainText("Chưa tạo được phản hồi");await page.screenshot({ path: info.outputPath("adaptive-quota.png") });
  const latestSettings = await (await request.get(`${base}/api/v1/admin/settings/ai/access`, { headers: headers(ready.admin) })).json();
  expect((await request.put(`${base}/api/v1/admin/settings/ai/access`, { headers: headers(ready.admin), data: { ...settings.configuration, revision: latestSettings.configuration.revision } })).ok()).toBeTruthy();
  expect((await request.post(`${base}/api/v1/student/tutor-adaptive-qa/revoke`, { headers: headers() })).ok()).toBeTruthy();await page.reload();
  await expect(page.getByText(/Ngữ cảnh không còn được phép xem/).first()).toBeVisible();
  expect((await request.post(`${base}/api/v1/student/ai/tutor/contexts/resolve`, { headers: headers(), data: { type: "ADAPTIVE_PROFILE" } })).status()).toBe(404);
  const history = await (await request.get(`${base}/api/v1/student/ai/conversations/${conversation}`, { headers: headers() })).json();
  const last = history.messages.filter((m: { generation: unknown }) => m.generation).at(-1).generation;
  expect(last.learningContext.allowed).toBe(false);expect(last.learningContext.freshness).toBe("DENIED");expect((await request.get(`${base}/api/v1/student/ai/generations/${last.id}/events`, { headers: headers() })).status()).toBe(404);
  expect((await request.post(`${base}/api/v1/student/ai/generations/${last.id}/regenerate`, { headers: headers(), data: { clientRequestId: crypto.randomUUID(), selection: { source: "SYSTEM", provider: "OPENAI", model: "qa-model" }, learningConsentVersion: "learning-context-v1", learningConsentProvider: "OPENAI" } })).status()).toBe(404);
});
