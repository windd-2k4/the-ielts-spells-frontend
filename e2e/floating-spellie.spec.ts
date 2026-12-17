import { test, expect, type Page } from "@playwright/test";
import { staffSession, qaOrigin } from "./fixtures";

// UI regression only: synthetic auth and API fixtures, no provider or financial traffic.
const origin = process.env.FLOATING_TUTOR_ORIGIN ?? "http://127.0.0.1:3350";
const now = "2026-12-17T09:00:00Z";
const conversation = { id: "floating-conversation", title: "Cuộc trò chuyện kiểm thử", archived: false, revision: 0, createdAt: now, updatedAt: now };
const generation = { id: "assistant-message", conversationId: conversation.id, userMessageId: "user-message", status: "COMPLETED", source: "SYSTEM", provider: "OPENAI", model: "ui-fixture-model", usageRequestId: "ui-usage", inputTokens: 10, outputTokens: 10, contextTruncated: false, errorCode: null, eventSequence: 1, createdAt: now, finishedAt: now, toolsEnabled: false };

async function setup(page: Page, signedIn = false, rejectMessage = false, available = true) {
  const calls: { path: string; method: string; body: Record<string, unknown> | null }[] = [];
  let text = "";
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === origin) return route.continue();
    if (url.origin !== qaOrigin) return route.abort("blockedbyclient");
    const path = url.pathname;
    if (/billing|invoice|payment|sepay/i.test(path)) throw new Error("Financial requests are outside this UI test");
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" } });
    const json = (data: unknown, status = 200) => route.fulfill({ status, json: data, headers: { "access-control-allow-origin": "*" } });
    const body = request.postData() ? request.postDataJSON() as Record<string, unknown> : null;
    calls.push({ path, method: request.method(), body });
    if (path === "/api/v1/student/portal/overview") return json({ profile: { id: "11111111-1111-4111-8111-111111111111", fullName: "Floating chat QA", learningSetupComplete: true }, metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [] });
    if (path === "/api/v1/student/portal/preferences") return json({ language: "vi", defaultPracticeSkill: "READING" });
    if (path === "/api/v1/student/access-plan") return json({ plan: "BASIC" });
    if (path.startsWith("/api/v1/student/notifications")) return json([]);
    if (path === "/api/v1/student/ai/tutor/contexts") return json([]);
    if (path === "/api/v1/student/ai/tutor/options") return json({ enabled: true, maxInputChars: 4000, maxOutputTokens: 1024, policy: "SYSTEM_PREFERRED", options: available ? [{ source: "SYSTEM", provider: "OPENAI", model: "ui-fixture-model" }] : [] });
    if (path === "/api/v1/student/ai/usage") return json({ requestsToday: 0, reservedTokensToday: 0, activeRequests: 0, dailyRequestLimit: 20, dailyTokenLimit: 20000, concurrencyLimit: 2 });
    if (path === "/api/v1/student/ai/tutor/tools") return json({ enabled: false, models: [], tools: [], collections: [] });
    if (path === "/api/v1/student/ai/conversations") return request.method() === "POST" ? json(conversation) : json({ content: text ? [conversation] : [], page: 0, size: 30, totalElements: text ? 1 : 0, totalPages: 1, first: true, last: true });
    if (path.endsWith(`/${conversation.id}/messages`)) {
      if (rejectMessage) return json({ code: "SYSTEM_QUOTA_EXCEEDED", message: "Đã hết hạn mức kiểm thử giao diện." }, 429);
      text = String(body?.text ?? ""); return json(generation);
    }
    if (path.endsWith(`/conversations/${conversation.id}`)) return json({ conversation, context: null, earlierMessagesAvailable: false, messages: text ? [
      { id: "user-message", role: "user", content: text, feedback: null, position: 1, createdAt: now, generation: null },
      { id: "assistant-message", role: "assistant", content: "Đây là phản hồi fixture để kiểm tra giao diện chat nổi.", feedback: null, position: 2, createdAt: now, generation },
    ] : [] });
    throw new Error(`Unexpected fixture request: ${request.method()} ${path}`);
  });
  if (signedIn) await staffSession(page, "student");
  return calls;
}

test("guest can open chat, sign in or close with Escape without AI requests", async ({ page }) => {
  const calls = await setup(page);
  await page.goto(`${origin}/student/login`);
  const launcher = page.getByRole("button", { name: "Mở chat với Spellie" });
  await expect(launcher).toBeVisible();
  expect(calls.filter(c => c.path.startsWith("/api/v1/student/ai/"))).toHaveLength(0);
  await launcher.click();
  const panel = page.getByRole("dialog", { name: "Spellie AI Tutor" });
  await expect(panel.getByRole("link", { name: "Đăng nhập để trò chuyện" })).toBeVisible();
  await expect(panel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(launcher).toBeFocused();
  expect(calls.filter(c => c.path.startsWith("/api/v1/student/ai/"))).toHaveLength(0);
});

test("signed-in compact chat preserves drafts and uses the existing conversation contract", async ({ page }, info) => {
  const calls = await setup(page, true);
  await page.goto(origin);
  await page.waitForLoadState("networkidle");
  expect(calls.filter(c => c.path.startsWith("/api/v1/student/ai/"))).toHaveLength(0);
  await page.screenshot({ path: info.outputPath("floating-spellie-launcher-desktop.png"), animations: "disabled" });
  const launcher = page.getByRole("button", { name: "Mở chat với Spellie" });
  await launcher.click();
  const panel = page.getByRole("dialog", { name: "Spellie AI Tutor" });
  const input = panel.getByRole("textbox", { name: "Nhắn Spellie" });
  await expect(input).toBeVisible();
  await expect(panel.getByRole("textbox", { name: "Nhắn Spellie" })).toBeVisible();
  await expect(panel.getByText("Đang tải cuộc trò chuyện…", { exact: true })).toBeHidden();
  await expect(panel.getByRole("combobox")).toHaveCount(0);
  await input.fill("Explain one IELTS vocabulary word.");
  await panel.getByRole("button", { name: "Thu nhỏ chat Spellie" }).click();
  await launcher.click();
  await expect(input).toHaveValue("Explain one IELTS vocabulary word.");
  await input.press("Enter");
  await expect(panel.getByText("Đây là phản hồi fixture để kiểm tra giao diện chat nổi.", { exact: true })).toBeVisible();
  expect(calls.filter(c => c.path.endsWith("/messages") && c.method === "POST")).toEqual([expect.objectContaining({ body: expect.objectContaining({ text: "Explain one IELTS vocabulary word.", selection: { source: "SYSTEM", provider: "OPENAI", model: "ui-fixture-model" } }) })]);
  await expect(panel.getByRole("link", { name: "Mở trang chat đầy đủ" })).toHaveAttribute("href", `/student/ai-tutor?conversation=${conversation.id}`);
  expect(new URL(page.url()).pathname).toBe("/");
});

test("the global widget disappears in players and returns closed on review routes", async ({ page }) => {
  await setup(page);
  await page.goto(origin);
  await page.getByRole("button", { name: "Mở chat với Spellie" }).click();
  // Exercise the root pathname observer without starting a real assessment.
  for (const path of ["/student/reading/attempts/qa", "/student/listening/attempts/qa", "/student/writing/attempts/qa", "/student/speaking/attempts/qa/examiner", "/student/placement-test/mocktest"]) {
    await page.evaluate(path => history.pushState(null, "", path), path);
    await expect(page.locator("[data-floating-spellie]")).toHaveCount(0);
  }
  await page.evaluate(() => history.pushState(null, "", "/student/reading/attempts/qa/result"));
  await expect(page.getByRole("button", { name: "Mở chat với Spellie" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Spellie AI Tutor" })).toHaveCount(0);
});

test("full workspace and floating chat have independent labeled composers", async ({ page }) => {
  await setup(page, true);
  await page.goto(`${origin}/student/ai-tutor`);
  const mainInput = page.locator("main").getByRole("textbox", { name: "Nhắn Spellie" });
  await expect(mainInput).toBeVisible();
  await mainInput.fill("Bản nháp trong trang chat đầy đủ");
  await page.getByRole("button", { name: "Mở chat với Spellie" }).click();
  const floatingInput = page.getByRole("dialog", { name: "Spellie AI Tutor" }).getByRole("textbox", { name: "Nhắn Spellie" });
  await expect(floatingInput).toBeVisible();
  await floatingInput.fill("Bản nháp trong cửa sổ nổi");
  expect(await floatingInput.getAttribute("id")).not.toBe(await mainInput.getAttribute("id"));
  await expect(mainInput).toHaveValue("Bản nháp trong trang chat đầy đủ");
});

test("quota errors keep the draft and do not show an invented assistant response", async ({ page }) => {
  await setup(page, true, true);
  await page.goto(origin);
  await page.getByRole("button", { name: "Mở chat với Spellie" }).click();
  const panel = page.getByRole("dialog", { name: "Spellie AI Tutor" });
  await expect(panel.getByRole("textbox", { name: "Nhắn Spellie" })).toBeVisible();
  await expect(panel.getByText("Đang tải cuộc trò chuyện…", { exact: true })).toBeHidden();
  await expect(panel.getByRole("combobox")).toHaveCount(0);
  const input = panel.getByRole("textbox", { name: "Nhắn Spellie" });
  await input.fill("Keep this question after quota rejection.");
  await input.press("Enter");
  await expect(panel.getByRole("alert")).toContainText("Bạn đã dùng hết lượt trò chuyện");
  await expect(input).toHaveValue("Keep this question after quota rejection.");
  await expect(panel.getByRole("article", { name: "Phản hồi Spellie" })).toHaveCount(0);
});

for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test(`compact chat fits ${viewport.width}px in light and dark themes`, async ({ page }, info) => {
    const calls = await setup(page, true);
    await page.setViewportSize(viewport);
    await page.goto(origin);
    await expect(page.getByRole("button", { name: "Mở chat với Spellie" })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`floating-spellie-launcher-${viewport.width}.png`), animations: "disabled" });
    await page.getByRole("button", { name: "Mở chat với Spellie" }).click();
    const panel = page.getByRole("dialog", { name: "Spellie AI Tutor" });
    await expect(panel.getByRole("textbox", { name: "Nhắn Spellie" })).toBeVisible();
    await expect(panel.getByRole("textbox", { name: "Nhắn Spellie" })).toBeVisible();
  await expect(panel.getByText("Đang tải cuộc trò chuyện…", { exact: true })).toBeHidden();
  await expect(panel.getByRole("combobox")).toHaveCount(0);
    for (const mode of ["light", "dark"]) {
      await page.evaluate(mode => document.documentElement.classList.toggle("dark", mode === "dark"), mode);
      const box = await panel.boundingBox(), send = await panel.getByRole("button", { name: "Gửi tin nhắn" }).boundingBox();
      expect(box).not.toBeNull(); expect(send).not.toBeNull();
      expect(box!.width).toBeLessThanOrEqual(360); expect(box!.height).toBeLessThanOrEqual(520);
      await expect(panel).not.toContainText(/Khóa hệ thống|Khóa cá nhân|ui-fixture-model|nội bộ hôm nay|Công cụ học tập|consent/);
      await expect(panel.getByRole("link", { name: "Cài đặt kết nối AI" })).toHaveAttribute("href", "/student/settings/ai-connections");
      expect(calls.filter(c => c.path.endsWith("/tutor/tools"))).toHaveLength(0);
      expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
      expect(send!.y + send!.height).toBeLessThanOrEqual(box!.y + box!.height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(`floating-spellie-${viewport.width}-${mode}.png`), animations: "disabled" });
    }
  });
}


test("unavailable chat shows a simple message without configuration details", async ({ page }) => {
  await setup(page, true, false, false);
  await page.goto(origin);
  await page.getByRole("button", { name: "Mở chat với Spellie" }).click();
  const panel = page.getByRole("dialog", { name: "Spellie AI Tutor" });
  await expect(panel.getByText("Spellie chưa sẵn sàng trò chuyện. Bạn thử lại hoặc liên hệ trung tâm nhé.")).toBeVisible();
  await expect(panel.getByRole("combobox")).toHaveCount(0);
  await expect(panel).not.toContainText(/model|consent|hạn mức|nguồn AI/i);
  await expect(panel.getByRole("button", { name: "Gửi tin nhắn" })).toBeDisabled();
});
