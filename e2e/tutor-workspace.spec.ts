import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test, expect, type Page } from "@playwright/test";

test.skip(!process.env.TUTOR_READY_FILE, "Requires opt-in TutorBrowserTests disposable backend");
const file = process.env.TUTOR_READY_FILE;
const ready = file ? JSON.parse(readFileSync(file, "utf8")) as { port: number; student: string; admin: string; otherConversation: string } : { port: 0, student: "", admin: "", otherConversation: "" };
const base = `http://127.0.0.1:${ready.port}`;
function token(id: string, role: string) {
  return `${Buffer.from('{"alg":"test-only"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600, user_roles: [role] })).toString("base64url")}.qa-only`;
}
async function session(page: Page) {
  const now = Math.floor(Date.now() / 1000);
  const user = { id: ready.student, email: "tutor-qa@example.test", aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: { full_name: "Tutor QA" } };
  await page.addInitScript(({ user, access, now }) => { localStorage.setItem("sb-127-auth-token", JSON.stringify({ access_token: access, refresh_token: "test-only", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user })); }, { user, access: token(ready.student, "student"), now });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if ([base, "http://127.0.0.1:3342"].includes(url.origin)) return route.continue();
    return route.abort("blockedbyclient");
  });
  await page.route("http://127.0.0.1:54329/auth/v1/user**", r => r.fulfill({ json: user }));
  // Portal shell fixtures only. Tutor APIs including SSE connect directly to Spring, never route.fetch/buffer.
  await page.route(`${base}/api/v1/student/portal/overview`, r => r.fulfill({ json: { profile: { id: ready.student, fullName: "Tutor QA", learningSetupComplete: true }, metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [] } }));
  await page.route(`${base}/api/v1/student/portal/preferences`, r => r.fulfill({ json: { language: "vi", defaultPracticeSkill: "READING" } }));
  await page.route(`${base}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
  await page.route(`${base}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
}
const assistant = (page: Page) => page.getByRole("article", { name: "Phản hồi Spellie" });
async function ask(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Nhắn Spellie", exact: true }).fill(text);
  await page.getByRole("button", { name: "Gửi tin nhắn", exact: true }).click();
}

test("ordinary multi-turn chat, direct live SSE, persistence, cancellation, regeneration and responsive workspace", async ({ page }, info) => {
  await session(page); await page.goto("/student/ai-tutor");
  await expect(page.getByRole("heading", { name: "Hôm nay mình học gì cùng nhau?" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("welcome-desktop.png") });
  await page.getByRole("combobox", { name: "Model AI" }).selectOption("OPENAI/qa-slow");
  await ask(page, "Explain the word improve.");
  await expect(assistant(page).last()).toContainText("Hello");
  await expect(page.getByRole("button", { name: "Dừng phản hồi", exact: true })).toBeVisible();
  await expect(assistant(page).last()).not.toContainText("nâng cao");
  await expect(assistant(page).last()).toContainText("Hoàn thành");
  await page.getByRole("combobox", { name: "Model AI" }).selectOption("OPENAI/qa-model");
  const composer = page.getByRole("textbox", { name: "Nhắn Spellie", exact: true });
  await composer.fill("Show another example."); await composer.press("Shift+Enter"); await expect(composer).toHaveValue("Show another example.\n"); await composer.press("Enter");
  await expect(assistant(page)).toHaveCount(2); await expect(assistant(page).last()).toContainText("Hoàn thành");
  const firstUrl = page.url(); await page.reload();
  await expect(assistant(page)).toHaveCount(2); await expect(page.getByRole("article", { name: "Tin nhắn của bạn" })).toHaveCount(2);
  await assistant(page).last().getByRole("button", { name: "Phản hồi hữu ích", exact: true }).click();
  await expect(assistant(page).last().getByRole("button", { name: "Phản hồi hữu ích", exact: true })).toHaveAttribute("aria-pressed", "true");
  await assistant(page).last().getByRole("button", { name: "Tạo lại", exact: true }).click();
  await expect(assistant(page)).toHaveCount(3); await expect(assistant(page).last()).toContainText("Hoàn thành");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await assistant(page).last().getByRole("button", { name: "Sao chép phản hồi", exact: true }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Hello");
  await page.getByRole("combobox", { name: "Model AI" }).selectOption("OPENAI/qa-slow");
  await ask(page, "SLOW_REPLY please."); await expect(assistant(page)).toHaveCount(4); await expect(assistant(page).last()).toContainText("Hello");
  const scroll = page.locator('[class*="TutorWorkspace_messages"]');
  await scroll.evaluate(el => { el.scrollTop = 0; });
  await expect(assistant(page).last()).toContainText("IELTS example");
  expect(await scroll.evaluate(el => el.scrollTop)).toBeLessThan(5);
  await page.getByRole("button", { name: "Dừng phản hồi", exact: true }).click();
  await expect(assistant(page).last()).toContainText("Đã dừng");
  await expect(assistant(page).last()).toContainText("Hello");
  const partial = await assistant(page).last().textContent(); await page.waitForTimeout(900); expect(await assistant(page).last().textContent()).toBe(partial);
  await page.getByRole("button", { name: "Tin nhắn mới nhất", exact: true }).click();
  await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: info.outputPath("chat-desktop.png") });
  await page.getByRole("button", { name: "Cuộc trò chuyện mới", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hôm nay mình học gì cùng nhau?" })).toBeVisible();
  await ask(page, "A fresh question."); await expect(assistant(page).last()).toContainText("Hoàn thành");
  await page.goto(firstUrl); await expect(assistant(page)).toHaveCount(4);
  page.once("dialog", d => d.accept("Vocabulary practice")); await page.getByRole("button", { name: "Đổi tên hội thoại" }).click();
  await expect(page.getByRole("heading", { name: "Vocabulary practice", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath("chat-mobile.png") });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Mở lịch sử hội thoại" }).click(); await expect(page.getByRole("textbox", { name: "Tìm hội thoại" })).toBeVisible();
  await page.keyboard.press("Escape"); await expect(page.getByRole("button", { name: "Mở lịch sử hội thoại" })).toBeFocused();
  await page.evaluate(() => document.documentElement.classList.add("dark")); await page.screenshot({ path: info.outputPath("chat-mobile-dark.png") });
  await page.setViewportSize({ width: 1366, height: 768 }); await page.getByRole("button", { name: "Lưu trữ hội thoại" }).click();
  await expect(page.getByText("Hội thoại đã lưu trữ. Khôi phục để tiếp tục trò chuyện.")).toBeVisible();
  await page.getByRole("button", { name: "Khôi phục hội thoại" }).click();
  page.once("dialog", d => d.accept()); await page.getByRole("button", { name: "Xóa hội thoại", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hôm nay mình học gì cùng nhau?" })).toBeVisible();
});

test("Personal consent, provider 401/429, internal quota and cross-user access", async ({ page, request }) => {
  await session(page); await page.goto("/student/ai-tutor");
  await page.getByRole("combobox", { name: "Nguồn AI ưu tiên" }).selectOption("PERSONAL");
  await expect(page.getByRole("combobox", { name: "Nguồn AI ưu tiên" })).toHaveValue("PERSONAL");
  const actualRequest = page.waitForRequest(r => r.method() === "POST" && r.url().endsWith("/messages"));
  await ask(page, "Explain a phrasal verb."); await expect(assistant(page).last()).toContainText("Hoàn thành");
  expect((await actualRequest).postDataJSON().selection.source).toBe("PERSONAL");
  await expect(page.getByText(/OPENAI · qa-model · Khóa cá nhân/)).toBeVisible();
  for (const [signal, label] of [["SIMULATE_401", "Khóa không hợp lệ"], ["SIMULATE_429", "Nhà cung cấp đang giới hạn lượt gọi"]]) {
    await page.getByRole("button", { name: "Cuộc trò chuyện mới", exact: true }).click();
    await ask(page, signal); await expect(assistant(page).last()).toContainText(label);
    await expect(page.getByRole("textbox", { name: "Nhắn Spellie", exact: true })).toHaveValue(signal);
    await expect(page.getByRole("combobox", { name: "Nguồn AI ưu tiên" })).toHaveValue("PERSONAL");
    if (signal === "SIMULATE_401") {
      // A provider 401 revokes that credential version. Reconnect and renew
      // consent before independently probing 429; never fall back to System.
      const ownerHeaders = { authorization: `Bearer ${token(ready.student, "student")}` };
      const metadata = await (await request.get(`${base}/api/v1/student/ai/connections`, { headers: ownerHeaders })).json();
      const connection = metadata.connections.find((c: { provider: string }) => c.provider === "OPENAI");
      expect((await request.put(`${base}/api/v1/student/ai/connections/OPENAI`, { headers: ownerHeaders, data: { apiKey: "fake-personal-tutor-canary-reconnected", revision: connection.revision } })).ok()).toBeTruthy();
      expect((await request.put(`${base}/api/v1/student/ai/preferences`, { headers: ownerHeaders, data: { feature: "TUTOR", source: "PERSONAL", provider: "OPENAI", consentVersion: "personal-ai-v1" } })).ok()).toBeTruthy();
      await page.reload();
      await page.getByRole("combobox", { name: "Nguồn AI ưu tiên" }).selectOption("PERSONAL");
    }
  }
  const headers = { authorization: `Bearer ${token(ready.admin, "admin")}` };
  const accessResponse = await request.get(`${base}/api/v1/admin/settings/ai/access`, { headers }); expect(accessResponse.ok()).toBeTruthy();
  const access = await accessResponse.json();
  const quotaResponse = await request.put(`${base}/api/v1/admin/settings/ai/access`, { headers, data: { ...access.configuration, dailyRequests: 1, officialReservedRequests: 0 } }); expect(quotaResponse.ok()).toBeTruthy();
  // Explicit learner choice, rather than an automatic Personal -> System fallback.
  await page.getByRole("combobox", { name: "Nguồn AI ưu tiên" }).selectOption("SYSTEM");
  await page.getByRole("button", { name: "Cuộc trò chuyện mới", exact: true }).click();
  await ask(page, "Quota check"); await expect(assistant(page).last()).toContainText("Hết hạn mức");
  await page.goto(`/student/ai-tutor?conversation=${ready.otherConversation}`);
  await expect(page.getByRole("alert").first()).toContainText("Không tìm thấy");
  await expect(page.getByText("Private other-user conversation")).toHaveCount(0);
});

test("disconnect recovery reads persisted events without another AI request", async ({ page, request }) => {
  const headers = { authorization: `Bearer ${token(ready.student, "student")}` };
  const adminHeaders = { authorization: `Bearer ${token(ready.admin, "admin")}` };
  const state = await (await request.get(`${base}/api/v1/admin/settings/ai/access`, { headers: adminHeaders })).json();
  expect((await request.put(`${base}/api/v1/admin/settings/ai/access`, { headers: adminHeaders, data: { ...state.configuration, dailyRequests: 100 } })).ok()).toBeTruthy();
  await session(page); await page.goto("/student/ai-tutor");
  await page.route(`${base}/api/v1/student/ai/generations/*/events*`, route => route.abort("connectionfailed"));
  const before = await (await request.get(`${base}/api/v1/student/ai/usage`, { headers })).json();
  await page.getByRole("combobox", { name: "Model AI" }).selectOption("OPENAI/qa-slow");
  await ask(page, "A recovery example.");
  await expect(page.getByRole("button", { name: "Kết nối lại phản hồi", exact: true })).toBeVisible();
  await page.unroute(`${base}/api/v1/student/ai/generations/*/events*`);
  await page.getByRole("button", { name: "Kết nối lại phản hồi", exact: true }).click();
  await expect(assistant(page).last()).toContainText("Hoàn thành");
  const after = await (await request.get(`${base}/api/v1/student/ai/usage`, { headers })).json();
  expect(after.requestsToday).toBe(before.requestsToday + 1);
  await page.getByRole("combobox", { name: "Model AI" }).selectOption("OPENAI/qa-model");
  await page.getByRole("button", { name: "Cuộc trò chuyện mới", exact: true }).click();
  await ask(page, "UNSAFE_MARKDOWN"); await expect(assistant(page).last()).toContainText("Hoàn thành");
  await expect(assistant(page).last().locator("script, img, a[href^='javascript:']")).toHaveCount(0);
  expect(await page.evaluate(() => "tutorUnsafe" in window)).toBe(false);
  expect(await page.evaluate(() => Object.values(localStorage).join(" "))).not.toContain("fake-personal-tutor-canary");
  if (file) writeFileSync(join(dirname(file), "done"), "Tutor browser assertions completed");
});
