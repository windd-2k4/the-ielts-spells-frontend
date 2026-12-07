import { test, expect, qaOrigin, staffSession, silentWav } from "./fixtures";

// Isolated UI regressions. Real published tests are audited separately against the API.

test("Listening exam waits for Start, keeps full audio across Parts and restores progress", async ({ page }) => {
  await staffSession(page, "student");
  const sections = [1, 2].map(n => ({ key: `s${n}`, sectionNo: n, title: `Part ${n}`, contentHtml: "",
    audioMode: "PER_PART", audioUrl: `/audio/part-${n}`, examAudioUrl: "/audio/full",
    questionGroups: [{ key: `g${n}`, typeFormat: "NOTE_COMPLETION", title: `Questions ${n}`,
      instructions: "Write ONE WORD ONLY.", answerConfig: {}, sharedOptions: [],
      questions: [{ key: `q${n}`, number: n, typeFormat: "NOTE_COMPLETION", prompt: "Answer", maxScore: 1, options: [] }] }] }));
  const attempt = { attemptId: "qa-exam", testVersionId: "qa-version", title: "QA Listening exam", status: "IN_PROGRESS",
    remainingSeconds: 2400, sections, responses: [], annotations: [], showResultAfterSubmit: true };
  const calls: string[] = [];
  await page.route(`${qaOrigin}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
  await page.route(`${qaOrigin}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
  await page.route(`${qaOrigin}/api/v1/audio/**`, r => r.fulfill({ contentType: "audio/wav", body: silentWav() }));
  await page.route(`${qaOrigin}/api/v1/student/listening/attempts/qa-exam**`, r => {
    calls.push(new URL(r.request().url()).pathname);
    return r.fulfill({ json: attempt });
  });
  await page.goto("/student/listening/attempts/qa-exam?mode=exam");
  const start = page.getByRole("button", { name: "Bắt đầu làm bài & Phát Audio", exact: true });
  await expect(start).toBeEnabled();
  await expect.poll(() => calls.some(c => c.endsWith("/pause"))).toBe(true);
  await expect(page.getByRole("button", { name: /Thời gian còn lại 40:00/ })).toBeVisible();
  await start.click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => !a.paused)).toBe(true);
  await page.locator("audio").evaluate((a: HTMLAudioElement) => { a.currentTime = 35; a.dispatchEvent(new Event("timeupdate")); });
  await page.getByRole("button", { name: /^Part 2 / }).click();
  await expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThanOrEqual(35);
  await expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => a.paused)).toBe(false);
  await page.reload();
  await expect(start).toBeEnabled();
  await start.click();
  await expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThanOrEqual(35);
  await expect(page.getByText("Đã trả lời 0/1 câu. Bạn có thể chuyển Part và quay lại kiểm tra.")).toBeVisible();
});

test("Listening diagram displays all descriptive choices in exam mode", async ({ page }) => {
  await staffSession(page, "student");
  const group = { key: "diagram", title: "Education House", typeFormat: "DIAGRAM_LABELING", instructions: "Choose A–I.",
    answerConfig: {}, sharedOptions: [{ key: "opt-a", code: "A", text: "fresh air is removed" }, { key: "opt-b", code: "B", text: "fresh air is pulled in" }],
    questions: [{ key: "q21", number: 21, typeFormat: "DIAGRAM_LABELING", prompt: "Cooling Tower", maxScore: 1, options: [] }] };
  await page.route(`${qaOrigin}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
  await page.route(`${qaOrigin}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
  await page.route(`${qaOrigin}/api/v1/audio/**`, r => r.fulfill({ contentType: "audio/wav", body: silentWav() }));
  await page.route(`${qaOrigin}/api/v1/student/listening/attempts/qa-diagram**`, r => r.fulfill({ json: {
    attemptId: "qa-diagram", testVersionId: "qa-v", title: "QA diagram", status: "IN_PROGRESS", remainingSeconds: 2400,
    sections: [{ key: "s3", sectionNo: 3, title: "Part 3", contentHtml: "", audioMode: "FULL_AUDIO", audioUrl: "/audio/full", questionGroups: [group] }], responses: [], annotations: [] } }));
  await page.goto("/student/listening/attempts/qa-diagram?mode=exam");
  await page.getByRole("button", { name: "Bắt đầu làm bài & Phát Audio", exact: true }).click();
  await expect(page.getByText("fresh air is removed", { exact: true })).toBeVisible();
  await expect(page.getByText("fresh air is pulled in", { exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "Câu 21 chọn B", exact: true }).check();
  await expect(page.getByRole("radio", { name: "Câu 21 chọn B", exact: true })).toBeChecked();
});
