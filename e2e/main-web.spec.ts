import { test, expect, qaOrigin, staffSession } from "./fixtures";

for (const mode of ["FULL_AUDIO", "PER_PART", "HYBRID"]) {
  const separate = mode === "HYBRID";
  test(`PW-LISTENING-REVIEW-${mode} source, timestamp and section navigation`, async ({ page }, testInfo) => {
    await staffSession(page, "student");
    const audioRequests: string[] = [];
    const wav = Buffer.alloc(44 + 400 * 8000 * 2);
    wav.write("RIFF"); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8);
    wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
    wav.write("data", 36); wav.writeUInt32LE(wav.length - 44, 40);
    const sections = [1, 2].map(no => ({
      key: `section-${no}`, sectionNo: no, title: `QA Section ${no}`, contentHtml: `<p>Evidence from section ${no}.</p>`,
      audioUrl: mode === "PER_PART" ? `/qa/part${no}.wav` : "/qa/full.wav", audioMode: mode === "PER_PART" ? "PER_PART" : "FULL_AUDIO",
      ...(separate ? { reviewAudio: { url: `/qa/part${no}.wav`, filename: `Part ${no}` } } : {}),
      questionGroups: [{ key: `group-${no}`, title: `Question ${no}`, typeFormat: "MULTIPLE_CHOICE", instructions: "Choose A or B.",
        answerConfig: { questionTimestamps: { [no]: "02:00" }, ...(separate ? { reviewAudioSeparate: true, questionReviewTimestamps: { [no]: "01:13" } } : {}) }, sharedOptions: [],
        questions: [{ key: `q-${no}`, number: no, typeFormat: "MULTIPLE_CHOICE", prompt: `Question in section ${no}`, maxScore: 1,
          options: [{ key: `a-${no}`, code: "A", text: "First" }, { key: `b-${no}`, code: "B", text: "Second" }] }] }],
    }));
    const questions = [1, 2].map(no => ({ questionKey: `q-${no}`, questionNo: no, answer: {}, answered: false, correct: false, score: 0, maxScore: 1,
      correctAnswers: [`a-${no}`], explanation: `Explanation ${no}`, solution: null, evidenceSpan: null,
      evidenceSpans: [{ id: `e-${no}`, start: 0, end: 24, quote: `Evidence from section ${no}.`, prefix: null, suffix: null, paragraphKey: null, label: null, mode: "DIRECT_QUOTE" }] }));
    await page.route(`${qaOrigin}/api/v1/student/access-plan`, route => route.fulfill({ json: { plan: "BASIC", weeklyLimit: 0, weeklyUsed: 0 } }));
    await page.route(`${qaOrigin}/api/v1/student/notifications**`, route => route.fulfill({ json: route.request().url().includes("preferences") ? {} : [] }));
    await page.route(`${qaOrigin}/api/v1/student/listening/attempts/qa-review`, route => route.fulfill({ json: { attemptId: "qa-review", title: "QA Listening Review", status: "GRADED", remainingSeconds: 0, sections, responses: [], annotations: [], showResultAfterSubmit: true } }));
    await page.route(`${qaOrigin}/api/v1/student/listening/attempts/qa-review/result`, route => route.fulfill({ json: { attemptId: "qa-review", status: "GRADED", resultVisible: true, correctCount: 0, incorrectCount: 0, unansweredCount: 2, questions } }));
    await page.route(`${qaOrigin}/api/v1/qa/*.wav`, async route => { audioRequests.push(new URL(route.request().url()).pathname); await route.fulfill({ contentType: "audio/wav", body: wav }); });
    await page.goto("/student/listening/attempts/qa-review/explanations");
    await expect(page.getByRole("heading", { name: "QA Listening Review", exact: true })).toBeVisible();
    await expect.poll(() => audioRequests.length).toBeGreaterThan(0);
    expect(audioRequests[0]).toBe(separate || mode === "PER_PART" ? "/api/v1/qa/part1.wav" : "/api/v1/qa/full.wav");
    await expect.poll(() => page.locator("audio").evaluate((audio: HTMLAudioElement) => audio.readyState)).toBeGreaterThanOrEqual(1);
    await page.getByTitle(separate ? "Phát audio từ 01:13" : "Phát audio từ 02:00", { exact: true }).first().click();
    await expect.poll(() => page.locator("audio").evaluate((audio: HTMLAudioElement) => Math.floor(audio.currentTime))).toBeGreaterThanOrEqual(separate ? 73 : 120);
    await page.getByRole("navigation", { name: "Chọn phần bài thi" }).getByRole("button", { name: "Part 2", exact: true }).click();
    await expect(page.getByText("Question in section 2", { exact: true })).toBeVisible();
    if (separate || mode === "PER_PART") await expect.poll(() => audioRequests.at(-1)).toBe("/api/v1/qa/part2.wav");
    await page.screenshot({ path: testInfo.outputPath("desktop.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: testInfo.outputPath("mobile.png") });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  });
}

test("PW-MAIN-01 login validates empty fields before authentication", async ({ page }) => {
  await page.goto("/student/login");
  await page.locator('button[type="submit"]').first().click();
  await expect(page.locator("#login-email")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#login-password")).toHaveAttribute("aria-invalid", "true");
});

test("PW-MAIN-02 password visibility preserves entered text", async ({ page }) => {
  await page.goto("/student/login");
  await page.locator("#login-password").fill("qa-password");
  await page.getByRole("button", { name: "Hiện mật khẩu", exact: true }).first().click();
  await expect(page.locator("#login-password")).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Ẩn mật khẩu", exact: true }).first().click();
  await expect(page.locator("#login-password")).toHaveValue("qa-password");
  await expect(page.locator("#login-password")).toHaveAttribute("type", "password");
});

test("PW-MAIN-03 registration rejects mismatched confirmation locally", async ({ page }) => {
  await page.goto("/student/register");
  await page.locator("#reg-name").fill("QA Learner");
  await page.locator("#reg-email").fill("qa@example.test");
  await page.locator("#reg-password").fill("Qa-password-123");
  await page.locator("#reg-confirm-password").fill("Different-123");
  await page.locator("#reg-confirm-password").press("Enter");
  await expect(page.locator("#reg-confirm-password")).toHaveAttribute("aria-invalid", "true");
});

test("PW-MAIN-04 rejected login displays an error and permits retry", async ({ page }) => {
  let attempts = 0;
  await page.route(`${qaOrigin}/auth/v1/token**`, async route => {
    attempts++;
    await route.fulfill({ status: 400, json: { error_code: "invalid_credentials", msg: "Invalid login credentials" } });
  });
  await page.goto("/student/login");
  await page.locator("#login-email").fill("qa@example.test");
  await page.locator("#login-password").fill("wrong-password");
  await page.locator("#login-password").press("Enter");
  await expect.poll(() => attempts).toBe(1);
  await expect(page.locator('button[type="submit"]').first()).toBeEnabled();
  await expect(page.getByRole("alert").filter({ hasText: "Email hoặc mật khẩu chưa đúng" })).toBeVisible();
});

test("PW-MAIN-05 student login remains usable at mobile width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/student/login");
  await expect(page.locator("#login-email")).toBeVisible();
  await expect(page.locator("#login-password")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test("PW-MAIN-06 consultation submits the normalized payload to a fixture", async ({ page }) => {
  let payload: Record<string, unknown> | undefined;
  await page.route(`${qaOrigin}/api/v1/public/leads`, async route => {
    payload = route.request().postDataJSON();
    await route.fulfill({ status: 201, json: { id: "22222222-2222-4222-8222-222222222222" } });
  });
  await page.goto("/#consultation");
  await page.locator("#consultation-fullName").fill("QA Learner");
  await page.locator("#consultation-phone").fill("090 123 4567");
  await page.locator("#consultation-email").fill("qa@example.test");
  await page.locator("#consultation form button[type=submit]").click();
  await expect(page.getByRole("heading", { name: "Đăng Ký Thành Công!" })).toBeVisible();
  expect(payload).toMatchObject({ fullName: "QA Learner", phone: "0901234567", email: "qa@example.test" });
});

test("PW-MAIN-07 failed consultation keeps data and never shows success", async ({ page }) => {
  await page.route(`${qaOrigin}/api/v1/public/leads`, route => route.fulfill({ status: 503, json: { message: "QA service unavailable" } }));
  await page.goto("/#consultation");
  await page.locator("#consultation-fullName").fill("QA Learner");
  await page.locator("#consultation-phone").fill("0901234567");
  await page.locator("#consultation form button[type=submit]").click();
  await expect(page.getByText("QA service unavailable", { exact: true })).toBeVisible();
  await expect(page.locator("#consultation-fullName")).toHaveValue("QA Learner");
  await expect(page.getByRole("heading", { name: "Đăng Ký Thành Công!" })).toHaveCount(0);
});
