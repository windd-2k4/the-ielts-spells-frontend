import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test, expect, type Page } from "@playwright/test";

test.skip(!process.env.TUTOR_READY_FILE, "Requires opt-in TutorBrowserTests disposable context backend");
const file = process.env.TUTOR_READY_FILE;
const ready = file ? JSON.parse(readFileSync(file, "utf8")) as { port: number; student: string; admin: string; otherAttempt: string; reading: { resourceId: string; testVersionId: string }; listening: { resourceId: string }; writing: { resourceId: string }; speaking: { resourceId: string } } : { port: 0, student: "", admin: "", otherAttempt: "", reading: { resourceId: "", testVersionId: "" }, listening: { resourceId: "" }, writing: { resourceId: "" }, speaking: { resourceId: "" } };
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
  // Explicit QA media fixture: 120 seconds of original silence, not a claimed source recording/STT result.
  const wave = Buffer.alloc(44 + 8000 * 120, 128); wave.write("RIFF", 0); wave.writeUInt32LE(wave.length - 8, 4); wave.write("WAVEfmt ", 8); wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22); wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(8000, 28); wave.writeUInt16LE(1, 32); wave.writeUInt16LE(8, 34); wave.write("data", 36); wave.writeUInt32LE(wave.length - 44, 40);
  await page.route("http://127.0.0.1:3342/qa-only-audio.mp3", r => r.fulfill({ contentType: "audio/wav", body: wave }));
}
test.beforeAll(async ({ request }) => {
  const headers = { Authorization: `Bearer ${token(ready.admin, "admin")}` };
  const current = await (await request.get(`${base}/api/v1/admin/settings/ai/access`, { headers })).json();
  expect((await request.put(`${base}/api/v1/admin/settings/ai/access`, { headers, data: { ...current.configuration, dailyRequests: 100 } })).ok()).toBeTruthy();
  for (const feature of ["TUTOR", "MISTAKE_EXPLANATION"]) {
    const policy = current.policies.find((p: { feature: string }) => p.feature === feature);
    expect((await request.put(`${base}/api/v1/admin/settings/ai/access/policies/${feature}`, { headers, data: { ...policy, policy: "PERSONAL_PREFERRED" } })).ok()).toBeTruthy();
  }
});
const dialog = (page: Page) => page.getByRole("dialog", { name: "Spellie giải thích ngữ cảnh" });
const assistant = (page: Page) => page.getByRole("article", { name: "Phản hồi Spellie" });
async function ask(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Nhắn Spellie", exact: true }).fill(text);
  await page.getByRole("button", { name: "Gửi tin nhắn", exact: true }).click();
}
async function launch(page: Page) {
  await page.getByRole("button", { name: "Hỏi Spellie", exact: true }).first().click();
  await expect(dialog(page).getByText(/Đang tham chiếu:/)).toBeVisible();
  await dialog(page).getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();
}

test("Reading review, exact evidence, follow-up, question switch and workspace refresh", async ({ page }, info) => {
  await session(page); await page.goto(`/student/reading/attempts/${ready.reading.resourceId}/explanations#question-q1`);
  await launch(page); await ask(page, "Vì sao đáp án của tôi sai?");
  await expect(assistant(page).last()).toContainText("Hoàn thành");
  await expect(assistant(page).last().getByText("Dẫn chứng đã đối chiếu nguồn")).toBeVisible();
  await expect(assistant(page).last().locator("blockquote")).toHaveText("The library opens at nine.");
  const source = assistant(page).last().getByRole("link", { name: /Mở nguồn/ });
  await expect(source).toHaveAttribute("href", new RegExp(`${ready.reading.resourceId}/explanations#question-q1`));
  await page.screenshot({ path: info.outputPath("reading-sidebar-desktop.png") });
  await source.click(); await expect(page.locator("mark").filter({ hasText: "The library opens at nine." }).first()).toBeVisible();
  await launch(page); await ask(page, "Hãy giải thích paraphrase trong câu này."); await expect(assistant(page)).toHaveCount(2); await expect(assistant(page).last()).toContainText("Hoàn thành");
  await dialog(page).getByRole("button", { name: "Đóng Spellie", exact: true }).click();
  await page.getByRole("button", { name: "Xem giải thích câu 2", exact: true }).click();
  await launch(page); await expect(dialog(page).locator("summary")).toContainText("Câu 2");
  await dialog(page).locator("summary").click();
  const options = dialog(page).getByRole("combobox", { name: "Chọn tài nguyên học tập" });
  await options.selectOption({ label: "READING Context QA · Reading" });
  await dialog(page).getByRole("combobox", { name: "Chọn câu hỏi ngữ cảnh" }).selectOption({ label: "Câu 2" });
  await expect(dialog(page).locator("summary")).toContainText("Câu 2");
  const workspace = await dialog(page).getByRole("link", { name: "Mở trong AI Tutor Workspace" }).getAttribute("href");
  expect(workspace).toContain("conversation="); await page.goto(workspace!); await page.reload();
  await expect(page.locator("summary")).toContainText("Câu 2"); await expect(assistant(page).first()).toContainText("Câu 1");
  await page.screenshot({ path: info.outputPath("context-workspace-desktop.png") });
});

test("Listening transcript without timestamps, Writing and Speaking published feedback", async ({ page }, info) => {
  await session(page);
  for (const [skill, ref, screenshot] of [["listening", ready.listening, "listening-sidebar.png"], ["writing", ready.writing, "writing-sidebar.png"], ["speaking", ready.speaking, "speaking-sidebar.png"]] as const) {
    await page.goto(`/student/${skill}/attempts/${ref.resourceId}/${skill === "listening" ? "explanations#question-q1" : "result"}`);
    await launch(page); await ask(page, "Giải thích nhận xét và chỉ rõ giới hạn dữ liệu.");
    await expect(assistant(page).last()).toContainText("Hoàn thành");
    if (skill === "listening") await expect(assistant(page).last()).toContainText("Chưa có timestamp nguồn hợp lệ");
    if (skill === "speaking") { await expect(assistant(page).last()).toContainText("không suy luận phát âm"); await expect(assistant(page).last()).toContainText("Extend your answer with a reason."); }
    await page.screenshot({ path: info.outputPath(screenshot) });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: info.outputPath("context-sidebar-mobile.png") });
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.screenshot({ path: info.outputPath("context-sidebar-mobile-dark.png") });
  await page.keyboard.press("Escape"); await expect(dialog(page)).toHaveCount(0);
});

test("Mistake Notebook opens the original wrong question in the shared Tutor", async ({ page }, info) => {
  await session(page); await page.goto("/student/journey?view=mistakes");
  await expect(page.getByRole("heading", { name: "Sổ tay lỗi sai", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /1 câu cần xem lại/ }).first().click();
  await page.getByRole("button", { name: /Mục ôn 1/ }).click();
  await launch(page); await ask(page, "Giải thích câu sai, không suy đoán chắc chắn nguyên nhân tôi sai.");
  await expect(assistant(page).last()).toContainText("Hoàn thành");
  await expect(assistant(page).last().locator("blockquote")).toHaveText("The library opens at nine.");
  await page.screenshot({ path: info.outputPath("mistake-notebook-sidebar.png") });
});

test("Context ownership, forged mode, Personal policy, provider failures, quota and Stop", async ({ page, request }, info) => {
  await session(page);
  const studentHeaders = { Authorization: `Bearer ${token(ready.student, "student")}` };
  const adminHeaders = { Authorization: `Bearer ${token(ready.admin, "admin")}` };
  const other = await request.post(`${base}/api/v1/student/ai/tutor/contexts/resolve`, { headers: adminHeaders, data: { type: "READING_QUESTION", resourceId: ready.reading.resourceId, questionKey: "q1", mode: "PRACTICE", resultVisible: true } });
  expect(other.status()).toBe(403);
  expect(ready.otherAttempt).toMatch(/^[0-9a-f-]{36}$/);
  const cross = await request.post(`${base}/api/v1/student/ai/tutor/contexts/resolve`, { headers: studentHeaders, data: { type: "READING_QUESTION", resourceId: ready.otherAttempt, questionKey: "q1", mode: "PRACTICE", resultVisible: true } });
  expect(cross.status()).toBe(404);
  await page.goto(`/student/reading/attempts/${ready.reading.resourceId}/explanations#question-q1`); await launch(page);
  await dialog(page).getByRole("combobox", { name: "Nguồn AI ưu tiên" }).selectOption("PERSONAL");
  await dialog(page).getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check(); await ask(page, "Explain with my approved personal source.");
  await expect(assistant(page).last()).toContainText("Hoàn thành"); await expect(dialog(page).getByText(/OPENAI · qa-model · Khóa cá nhân/)).toBeVisible();
  for (const [marker, label] of [["SIMULATE_401", "Khóa không hợp lệ"], ["SIMULATE_429", "Nhà cung cấp đang giới hạn lượt gọi"]]) {
    await page.reload(); await launch(page);
    await dialog(page).getByRole("combobox", { name: "Nguồn AI ưu tiên" }).selectOption("PERSONAL"); await dialog(page).getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();
    await ask(page, marker); await expect(assistant(page).last()).toContainText(label);
  }
  await page.reload(); await launch(page);
  await dialog(page).getByRole("combobox", { name: "Nguồn AI ưu tiên" }).selectOption("SYSTEM");
  await dialog(page).getByRole("combobox", { name: "Model AI" }).selectOption("OPENAI/qa-slow");
  await dialog(page).getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check(); await ask(page, "SLOW_REPLY context");
  await expect(assistant(page).last()).toContainText("Hello"); await dialog(page).getByRole("button", { name: "Dừng phản hồi" }).click();
  await expect(assistant(page).last()).toContainText("Đã dừng");
  const config = await (await request.get(`${base}/api/v1/admin/settings/ai/access`, { headers: adminHeaders })).json();
  const changed = await request.put(`${base}/api/v1/admin/settings/ai/access`, { headers: adminHeaders, data: { ...config.configuration, dailyRequests: 1 } }); expect(changed.ok()).toBeTruthy();
  await ask(page, "Quota exhausted"); await expect(assistant(page).last()).toContainText("Hết hạn mức hệ thống");
  expect((await request.get(`${base}/api/v1/student/ai/usage`, { headers: studentHeaders })).ok()).toBeTruthy();
  await page.screenshot({ path: info.outputPath("context-quota-state.png") });
  const started = await request.post(`${base}/api/v1/student/reading/catalog/${ready.reading.testVersionId}/attempts`, { headers: studentHeaders });
  expect(started.ok()).toBeTruthy(); const live = await started.json();
  expect((await request.post(`${base}/api/v1/student/reading/attempts/${live.attemptId}/resume?mode=EXAM`, { headers: studentHeaders })).ok()).toBeTruthy();
  const blocked = await request.post(`${base}/api/v1/student/ai/tutor/contexts/resolve`, { headers: studentHeaders, data: { type: "READING_QUESTION", resourceId: ready.reading.resourceId, questionKey: "q1", mode: "PRACTICE", resultVisible: true } });
  expect(blocked.status()).toBe(404); expect(await blocked.text()).not.toContain("The library opens at nine.");
  if (file) writeFileSync(join(dirname(file), "done"), "Context browser assertions completed");
});
