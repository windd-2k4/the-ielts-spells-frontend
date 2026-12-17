import { readFileSync } from "node:fs";
import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
test.skip(!process.env.TUTOR_READY_FILE, "Requires actual disposable learning-tool backend");
const ready = process.env.TUTOR_READY_FILE ? JSON.parse(readFileSync(process.env.TUTOR_READY_FILE, "utf8")) as { port: number; student: string; empty: string; personal: string; admin: string; attempt: string; version: string } : { port: 0, student: "", empty: "", personal: "", admin: "", attempt: "", version: "" };
const base = `http://127.0.0.1:${ready.port}`, api = `${base}/api/v1/student/ai`;
function token(id: string) { return `${Buffer.from('{"alg":"test-only"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.qa-only`; }
const headers = (id = ready.student) => ({ Authorization: `Bearer ${token(id)}` });
async function session(page: Page, id = ready.student) {
  const now = Math.floor(Date.now() / 1000), user = { id, email: "tools-qa@example.test", aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: { full_name: "Learning Tools QA" } };
  await page.addInitScript(({ user, access, now }) => { localStorage.setItem("sb-127-auth-token", JSON.stringify({ access_token: access, refresh_token: "test-only", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user })); }, { user, access: token(id), now });
  await page.route("**/*", r => [base, "http://127.0.0.1:3347"].includes(new URL(r.request().url()).origin) ? r.continue() : r.abort("blockedbyclient"));
  await page.route("http://127.0.0.1:54329/auth/v1/user**", r => r.fulfill({ json: user }));
  // Auth and portal shell only. Tutor/actions/notebook/SRS/Reading APIs use real Spring and PostgreSQL.
  await page.route(`${base}/api/v1/student/portal/overview`, r => r.fulfill({ json: { profile: { id, fullName: "Learning Tools QA", learningSetupComplete: true }, metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [] } }));
  await page.route(`${base}/api/v1/student/portal/preferences`, r => r.fulfill({ json: { language: "vi", defaultPracticeSkill: "READING" } }));
  await page.route(`${base}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
  await page.route(`${base}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
}
const cards = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
async function open(page: Page, id = ready.student) {
  await session(page,id);await page.goto("/student/ai-tutor");await expect(page.getByRole("checkbox", { name: "Công cụ học tập", exact: true })).toBeEnabled();
  await page.getByRole("checkbox", { name: "Công cụ học tập", exact: true }).check();await page.getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();
}
async function ask(page: Page, text: string) { await page.getByRole("textbox", { name: "Nhắn Spellie", exact: true }).fill(text);await page.getByRole("button", { name: "Gửi tin nhắn", exact: true }).click();await expect(page.getByRole("article", { name: "Phản hồi Spellie", exact: true }).last()).toContainText("Hoàn thành"); }
async function state(request: APIRequestContext, id = ready.student) { const res = await request.get(`${base}/api/v1/student/tutor-tools-qa/state`, { headers: headers(id) });expect(res.ok()).toBeTruthy();return res.json(); }

test("real vocabulary preview, keyboard edit, cancel, confirm, refresh receipt and ordinary regeneration", async ({ page, request }, info) => {
  await open(page);await ask(page,"QA_SAVE Hãy lưu từ resilient sau khi tôi kiểm tra.");
  const first = cards(page,"Lưu từ vào sổ").last();await expect(first).toContainText("resilient");expect((await state(request)).cards).toHaveLength(0);
  await first.getByRole("button", { name: "Điều chỉnh", exact: true }).click();await expect(first.getByRole("textbox", { name: "Từ vựng", exact: true })).toBeFocused();
  await first.getByRole("textbox", { name: "Từ vựng", exact: true }).fill("adaptable");await first.getByRole("textbox", { name: "Nghĩa", exact: true }).fill("có thể thích nghi");
  await first.getByRole("button", { name: "Tạo bản xem trước mới", exact: true }).click();const edited = cards(page,"Lưu từ vào sổ").last();await expect(edited).toContainText("adaptable");expect((await state(request)).cards).toHaveLength(0);
  await edited.scrollIntoViewIfNeeded();await page.screenshot({ path: info.outputPath("tool-vocabulary-preview.png") });
  await edited.getByRole("button", { name: "Hủy thao tác", exact: true }).click();await expect(edited).toContainText("Đã hủy");expect((await state(request)).cards).toHaveLength(0);
  await ask(page,"QA_SAVE Tôi muốn lưu resilient.");const save = cards(page,"Lưu từ vào sổ").last();
  // Real owner transaction commits; lose only its HTTP response, then recover the actual receipt.
  await page.route(`${api}/tool-actions/*/confirm`, async route => { expect((await route.fetch()).ok()).toBeTruthy();await route.abort("failed"); }, { times: 1 });
  await save.getByRole("button", { name: "Xác nhận thực hiện", exact: true }).click();await expect(save).toContainText("Đã lưu thẻ");await expect(save.getByRole("alert")).toHaveCount(0);expect((await state(request)).cards).toHaveLength(1);
  const actionId = await save.getAttribute("data-tool-id");await page.reload();await expect(cards(page,"Lưu từ vào sổ").last().getByRole("link", { name: "Mở trong Sổ từ", exact: true })).toBeVisible();
  const receipt = await (await request.get(`${api}/tool-actions/${actionId}`, { headers: headers() })).json();expect(receipt.status).toBe("SUCCEEDED");
  await cards(page,"Lưu từ vào sổ").last().scrollIntoViewIfNeeded();await page.screenshot({ path: info.outputPath("tools-vocabulary-receipt.png") });
  expect((await request.post(`${api}/tool-actions/${actionId}/confirm`, { headers: headers(), data: { requestId: crypto.randomUUID(), revision: 0 } })).ok()).toBeTruthy();expect((await state(request)).cards).toHaveLength(1);
  await page.getByRole("button", { name: "Tạo lại", exact: true }).last().click();await expect(page.getByRole("article", { name: "Phản hồi Spellie", exact: true }).last()).toContainText("Hoàn thành");expect((await state(request)).cards).toHaveLength(1);
  await page.getByRole("link", { name: "Mở trong Sổ từ", exact: true }).last().click();await expect(page).toHaveURL(/\/student\/flashcards/);await expect(page.getByText("resilient", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: info.outputPath("tools-notebook-saved.png") });
});

test("flashcard uses real new queue; Personal source, expiry, mobile dark, and read-only tools", async ({ page, request }, info) => {
  await open(page,ready.personal);await page.getByRole("combobox", { name: "Nguồn AI ưu tiên", exact: true }).selectOption("PERSONAL");await page.getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();
  await ask(page,"QA_FLASHCARD Hãy tạo flashcard resilient.");const card = cards(page,"Tạo flashcard").last();const id = await card.getAttribute("data-tool-id");
  expect((await state(request,ready.personal)).cards).toHaveLength(0);await request.post(`${base}/api/v1/student/tutor-tools-qa/expire/${id}`, { headers: headers(ready.personal) });await page.reload();await expect(cards(page,"Tạo flashcard").last()).toContainText("Đã hết hạn");await expect(page.getByRole("button", { name: "Xác nhận thực hiện", exact: true })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Công cụ học tập", exact: true }).check();await page.getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();await ask(page,"QA_FLASHCARD Tạo bản xem trước mới.");const next = cards(page,"Tạo flashcard").last();await next.getByRole("button", { name: "Xác nhận thực hiện", exact: true }).click();await expect(next).toContainText("Đã lưu thẻ");expect((await state(request,ready.personal)).reviews).toBe(0);
  await ask(page,"QA_READ_DUE Cho tôi xem từ mới trong hàng đợi.");await expect(cards(page,"Từ đến hạn và từ mới")).toBeVisible();await cards(page,"Từ đến hạn và từ mới").getByText("Dữ liệu đã được kiểm tra quyền", { exact: true }).click();await expect(cards(page,"Từ đến hạn và từ mới")).toContainText("resilient");
  await page.setViewportSize({ width: 390, height: 844 });await cards(page,"Từ đến hạn và từ mới").scrollIntoViewIfNeeded();await page.screenshot({ path: info.outputPath("tools-mobile.png") });await page.evaluate(() => document.documentElement.classList.add("dark"));await page.screenshot({ path: info.outputPath("tools-mobile-dark.png") });expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});

test("actual Reading micro practice and mistake review preserve groups, ownership and source release", async ({ page, request }, info) => {
  await open(page);await ask(page,"QA_PRACTICE Tạo bài Reading 20 câu.");const practice = cards(page,"Tạo bài luyện Reading").last();await expect(practice).toContainText("Yêu cầu 20 câu");await expect(practice).toContainText("Khả dụng: 2 câu");expect((await state(request)).attempts).toHaveLength(0);
  await practice.getByRole("button", { name: "Điều chỉnh", exact: true }).click();await practice.getByRole("spinbutton", { name: "Số câu mong muốn", exact: true }).fill("10");await practice.getByRole("button", { name: "Tạo bản xem trước mới", exact: true }).click();const updated = cards(page,"Tạo bài luyện Reading").last();await expect(updated).toContainText("Yêu cầu 10 câu");await updated.scrollIntoViewIfNeeded();await page.screenshot({ path: info.outputPath("tools-practice-preview.png") });
  await updated.getByRole("button", { name: "Xác nhận thực hiện", exact: true }).click();await expect(updated).toContainText("Đã tạo 2 câu");const href = await updated.getByRole("link", { name: "Mở bài luyện đã tạo", exact: true }).getAttribute("href");await updated.getByRole("link", { name: "Mở bài luyện đã tạo", exact: true }).click();await expect(page).toHaveURL(new RegExp(href!));await expect(page.getByRole("button", { name: "Hoàn thành", exact: true })).toBeVisible();
  await page.getByRole("article").filter({ hasText: "The library opens at ten." }).getByRole("radio", { name: "FALSE", exact: true }).check();
  await page.getByRole("article").filter({ hasText: "The library is blue." }).getByRole("radio", { name: "NOT GIVEN", exact: true }).check();
  await page.getByRole("button", { name: "Hoàn thành", exact: true }).click();await page.getByRole("dialog", { name: "Bạn đã hoàn thành bài thi?", exact: true }).getByRole("button", { name: "Nộp bài", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${href}/result`));await expect(page.getByRole("heading", { name: "Kết quả làm bài", exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("tools-practice-result.png") });
  await page.goto("/student/ai-tutor");await page.getByRole("button", { name: "Cuộc trò chuyện mới", exact: true }).click();await page.getByRole("checkbox", { name: "Công cụ học tập", exact: true }).check();await page.getByRole("checkbox", { name: /Tôi đồng ý gửi/ }).check();
  await ask(page,"QA_REVIEW Tạo lượt ôn câu sai của tôi.");const review = cards(page,"Tạo lượt ôn lỗi sai").last();await expect(review).toContainText("Nhóm câu chứa lỗi sai");await review.getByRole("button", { name: "Xác nhận thực hiện", exact: true }).click();await expect(review).toContainText("Đã tạo 2 câu");expect((await state(request)).attempts).toHaveLength(2);
  const reviewHref = await review.getByRole("link", { name: "Mở bài luyện đã tạo", exact: true }).getAttribute("href");await request.post(`${base}/api/v1/student/tutor-tools-qa/release/${reviewHref!.split("/").pop()}`, { headers: headers() });
});

test("denied source and forged cross-user confirmation do not create resources", async ({ page, request }, info) => {
  await open(page);await ask(page,"QA_PRACTICE Tạo một bài luyện để tôi xem trước.");const card = cards(page,"Tạo bài luyện Reading").last();const id = await card.getAttribute("data-tool-id");
  expect((await request.get(`${api}/tool-actions/${id}`, { headers: headers(ready.empty) })).status()).toBe(404);expect((await request.post(`${api}/tool-actions/${id}/confirm`, { headers: headers(ready.empty), data: { requestId: crypto.randomUUID(), revision: 0 } })).status()).toBe(404);
  const before = await state(request);await request.post(`${base}/api/v1/student/tutor-tools-qa/revoke`, { headers: headers() });await page.reload();await expect(cards(page,"Tạo bài luyện Reading").last()).toContainText("Nguồn không còn được phép xem");await expect(page.getByRole("button", { name: "Xác nhận thực hiện", exact: true })).toHaveCount(0);expect((await state(request)).attempts).toEqual(before.attempts);await page.screenshot({ path: info.outputPath("tools-source-denied.png") });
});
