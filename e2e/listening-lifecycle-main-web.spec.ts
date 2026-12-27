import { test, expect, qaOrigin, staffSession, silentWav } from "./fixtures";

test("Listening practice submits when the selected time ends", async ({ page }) => {
  await staffSession(page, "student");
  await page.clock.install();
  let submissions = 0;
  const attempt = { attemptId: "qa-listening-practice-timer", assignmentId: null, courseId: null,
    attemptOrigin: "SELF_PRACTICE", examInterfaceRequired: false, testVersionId: "practice-v1",
    title: "Timed practice", status: "IN_PROGRESS", timerMode: "PRACTICE", remainingSeconds: 2,
    listeningReviewSeconds: null, listeningAudioFinished: false, sections: [], responses: [], annotations: [] };
  const result = { attemptId: attempt.attemptId, status: "GRADED", resultVisible: true,
    correctCount: 0, incorrectCount: 0, unansweredCount: 0, maxScore: 0, autoScore: 0, questions: [] };
  await page.route(`${qaOrigin}/api/v1/**`, route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/access-plan")) return route.fulfill({ json: { plan: "BASIC" } });
    if (path.includes("/notifications")) return route.fulfill({ json: [] });
    if (path.includes(`/attempts/${attempt.attemptId}`)) {
      if (path.endsWith("/submit")) { submissions++; attempt.status = "GRADED"; return route.fulfill({ json: result }); }
      if (path.endsWith("/pause")) return route.fulfill({ status: 204, body: "" });
      return route.fulfill({ json: path.endsWith("/result") ? result : path.endsWith("/reviews") ? [] : attempt });
    }
    throw new Error(`Unexpected practice-timer fixture ${path}`);
  });
  await page.goto(`/student/listening/attempts/${attempt.attemptId}`);
  await expect(page.getByText("Timed practice").first()).toBeVisible();
  await page.clock.runFor(3_000);
  await expect.poll(() => submissions).toBe(1);
  await expect(page).toHaveURL(/\/result$/);
});

for (const skill of ["reading", "listening"] as const) {
for (const status of ["GRADED", "EXPIRED", "IN_PROGRESS"] as const) {
  if (skill === "reading" && status === "IN_PROGRESS") continue;
  test(`${skill === "reading" ? "Reading" : "Listening"} ${status} with no remaining time opens the saved result without audio setup`, async ({ page }) => {
    await staffSession(page, "student");
    let submissions = 0;
    const forbidden: string[] = [];
    const attempt = { attemptId: `qa-${skill}-closed`, assignmentId: "global-assignment", courseId: null,
      attemptOrigin: "ASSIGNMENT", examInterfaceRequired: true, testVersionId: "v1", title: "Listening lifecycle",
      status: status as string, timerMode: "EXAM", remainingSeconds: 0, sections: [], responses: [], annotations: [] };
    const result = { attemptId: attempt.attemptId, status: "GRADED", resultVisible: true, correctCount: 0,
      incorrectCount: 0, unansweredCount: 40, maxScore: 40, autoScore: 0, questions: [], timeSpentSeconds: 2400 };
    await page.route(`${qaOrigin}/api/v1/**`, route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/access-plan")) return route.fulfill({ json: { plan: "BASIC" } });
      if (path.includes("/notifications")) return route.fulfill({ json: [] });
      if (path.endsWith("/journey/refresh")) return route.fulfill({ json: { profile: { recommendations: [] }, graph: { components: [] } } });
      if (path.includes(`/attempts/${attempt.attemptId}`)) {
        if (path.endsWith("/listening-timing") || path.endsWith("/pause") || (status !== "IN_PROGRESS" && path.endsWith("/resume"))) {
          forbidden.push(path); return route.fulfill({ status: 409, json: { message: "Bài làm này không còn ở trạng thái đang làm" } });
        }
        if (path.endsWith("/submit")) { submissions++; attempt.status = "GRADED"; return route.fulfill({ json: result }); }
        return route.fulfill({ json: path.endsWith("/result") ? result : path.endsWith("/reviews") ? [] : attempt });
      }
      throw new Error(`Unexpected closed-attempt fixture ${path}`);
    });
    await page.goto(`/student/${skill}/attempts/${attempt.attemptId}?mode=exam`);
    await expect(page).toHaveURL(new RegExp(`/${skill}/attempts/${attempt.attemptId}/result$`), { timeout: 60000 });
    await expect(page.getByRole("heading", { name: "Kết quả làm bài", exact: true })).toBeVisible();
    expect(submissions).toBe(status === "IN_PROGRESS" ? 1 : 0);
    expect(forbidden).toEqual([]);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Kết quả làm bài", exact: true })).toBeVisible();
    expect(submissions).toBe(status === "IN_PROGRESS" ? 1 : 0);
  });
}
}

test("Listening refresh resumes the playing checkpoint and saved answer without configuring time again", async ({ page }, info) => {
  await staffSession(page, "student");
  let configured = 0;
  const attempt = { attemptId: "qa-listening-refresh", assignmentId: "global-assignment", courseId: null,
    attemptOrigin: "ASSIGNMENT", examInterfaceRequired: true, testVersionId: "v1", title: "Listening refresh",
    status: "IN_PROGRESS", timerMode: "EXAM", remainingSeconds: 2400,
    listeningReviewSeconds: null as number | null, listeningAudioFinished: false,
    responses: [] as Array<{ questionKey: string; answer: Record<string, unknown>; clientRevision: number }>, annotations: [],
    sections: [{ key: "s1", sectionNo: 1, title: "Part 1", contentHtml: "", audioMode: "FULL_AUDIO", audioUrl: "/audio/refresh",
      questionGroups: [{ key: "g1", typeFormat: "FILL_IN_BLANK", title: "Question 1", instructions: "Write one word.", answerConfig: {}, sharedOptions: [],
        questions: [{ key: "q1", number: 1, typeFormat: "FILL_IN_BLANK", prompt: "Name: _____", maxScore: 1, options: [] }] }] }] };
  await page.route(`${qaOrigin}/api/v1/**`, route => {
    const url = new URL(route.request().url()), path = url.pathname;
    if (path.endsWith("/access-plan")) return route.fulfill({ json: { plan: "BASIC" } });
    if (path.includes("/notifications")) return route.fulfill({ json: [] });
    if (path.endsWith("/audio/refresh")) return route.fulfill({ contentType: "audio/wav", body: silentWav() });
    if (path.includes(`/attempts/${attempt.attemptId}`)) {
      if (path.endsWith("/listening-timing")) { configured++; attempt.listeningReviewSeconds = 120; attempt.remainingSeconds = 210; }
      if (path.endsWith("/responses")) attempt.responses = route.request().postDataJSON().responses;
      return route.fulfill({ json: attempt });
    }
    throw new Error(`Unexpected refresh fixture ${path}`);
  });
  await page.goto(`/student/listening/attempts/${attempt.attemptId}?mode=exam`);
  const start = page.getByRole("button", { name: "Bắt đầu làm bài & Phát Audio", exact: true });
  await expect(start).toBeEnabled(); await start.click();
  const audio = page.locator("audio");
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(2);
  await page.getByRole("textbox", { name: "Câu 1", exact: true }).fill("workflow");
  await expect.poll(() => attempt.responses.length).toBe(1);
  const before = await audio.evaluate((element: HTMLAudioElement) => Math.floor(element.currentTime));
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Câu 1", exact: true })).toHaveValue("workflow");
  await expect(start).toHaveCount(0);
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.readyState)).toBeGreaterThanOrEqual(2);
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThanOrEqual(before);
  expect(configured).toBe(1);
  await page.getByRole("button", { name: "Thoát khỏi bài làm", exact: true }).click();
  await expect(page.getByText(/Đồng hồ thi vẫn tiếp tục chạy/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("listening-refresh-checkpoint.png") });
});
