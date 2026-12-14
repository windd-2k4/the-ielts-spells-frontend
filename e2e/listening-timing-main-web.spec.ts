import { test, expect, qaOrigin, staffSession, silentWav } from "./fixtures";

for (const mode of ["FULL_AUDIO", "PER_PART", "SINGLE_PART", "HYBRID"] as const) {
  test(`Listening ${mode} completes all exam audio, restores the two-minute review and auto-submits saved answers`, async ({ page }) => {
    await staffSession(page, "student");
    await page.clock.install();
    await page.route(`${qaOrigin}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
    await page.route(`${qaOrigin}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
    await page.route(`${qaOrigin}/api/v1/audio/**`, r => r.fulfill({ contentType: "audio/wav", body: silentWav() }));
    const sections = Array.from({ length: mode === "SINGLE_PART" ? 1 : 2 }, (_, i) => ({ key: `s${i + 1}`, sectionNo: i + 1, title: `Part ${i + 1}`, contentHtml: "", audioMode: mode === "FULL_AUDIO" ? "FULL_AUDIO" : "PER_PART", audioUrl: mode === "FULL_AUDIO" ? "/audio/full" : `/audio/part-${i + 1}`, examAudioUrl: mode === "HYBRID" ? "/audio/full" : undefined,
      questionGroups: [{ key: `g${i + 1}`, typeFormat: "TRUE_FALSE_NOT_GIVEN", title: "Questions", instructions: "Choose an answer.", sharedOptions: [], answerConfig: {}, questions: [{ key: `q${i + 1}`, number: i + 1, typeFormat: "TRUE_FALSE_NOT_GIVEN", prompt: "Answer the question.", maxScore: 1, options: [] }] }] }));
    const attempt = { attemptId: "qa-listening-timing", testVersionId: "qa-timing-version", title: `Listening ${mode}`, attemptOrigin: "SELF_PRACTICE", status: "IN_PROGRESS", timerMode: "EXAM", remainingSeconds: 2400, listeningReviewSeconds: null as number | null, listeningAudioFinished: false, sections, responses: [], annotations: [] };
    const requests: string[] = []; let finishes = 0, submissions = 0, pauses = 0;
    let responseSaved = false;
    const result = { attemptId: attempt.attemptId, status: "GRADED", resultVisible: true, submittedAt: "2026-12-12T00:00:00Z", correctCount: 0, incorrectCount: 0, unansweredCount: sections.length, score: 0, maxScore: sections.length, questions: [] };
    await page.route(`${qaOrigin}/api/v1/student/listening/attempts/qa-listening-timing**`, r => {
      const url = new URL(r.request().url()); requests.push(url.pathname);
      if (url.pathname.endsWith("/listening-timing")) {
        expect(url.searchParams.get("reviewSeconds")).toBe("120");
        expect(Number(url.searchParams.get("audioSeconds"))).toBe(mode === "PER_PART" ? 180 : 90);
        attempt.listeningReviewSeconds = 120; attempt.remainingSeconds = Number(url.searchParams.get("audioSeconds")) + 120;
      }
      if (url.pathname.endsWith("/listening-audio-finished")) { finishes++; attempt.listeningAudioFinished = true; attempt.remainingSeconds = 120; }
      if (url.pathname.endsWith("/pause")) pauses++;
      if (url.pathname.endsWith("/responses")) responseSaved = true;
      if (url.pathname.endsWith("/submit")) { submissions++; expect(responseSaved).toBe(true); return r.fulfill({ json: result }); }
      return r.fulfill({ json: url.pathname.endsWith("/result") ? result : url.pathname.endsWith("/reviews") ? [] : attempt });
    });
    await page.goto("/student/listening/attempts/qa-listening-timing?mode=exam");
    await expect(page.getByLabel("Thời lượng làm bài")).toHaveValue("120");
    const start = page.getByRole("button", { name: "Bắt đầu làm bài & Phát Audio", exact: true });
    await expect(start).toBeEnabled(); await start.click();
    const player = page.locator("audio");
    await expect.poll(() => player.evaluate((a: HTMLAudioElement) => !a.paused)).toBe(true);
    const firstUrl = await player.getAttribute("src");
    if (sections.length > 1) {
      await page.getByRole("button", { name: /^Part 2 / }).click();
      expect(await player.getAttribute("src")).toBe(firstUrl);
    }
    if (mode === "PER_PART") {
      await player.evaluate(a => a.dispatchEvent(new Event("ended")));
      await expect.poll(() => player.getAttribute("src")).not.toBe(firstUrl);
      await expect.poll(() => player.evaluate((a: HTMLAudioElement) => !a.paused)).toBe(true);
      expect(finishes).toBe(0);
    }
    await player.evaluate(a => a.dispatchEvent(new Event("ended")));
    await expect.poll(() => finishes).toBe(1);
    await expect(page.getByRole("status").filter({ hasText: "Audio đã kết thúc" })).toBeVisible();
    await player.evaluate(a => a.dispatchEvent(new Event("ended"))); expect(finishes).toBe(1);
    const previousPauses = pauses;
    await page.reload();
    await expect(page.getByRole("status").filter({ hasText: "Audio đã kết thúc" })).toBeVisible();
    await expect(start).toHaveCount(0); expect(pauses).toBe(previousPauses);
    await page.clock.runFor(118_000); expect(submissions).toBe(0);
    await page.getByRole("radio").first().check();
    await page.clock.runFor(3_000);
    await expect.poll(() => submissions).toBe(1);
    await expect(page).toHaveURL(/\/result$/);
    expect(requests.indexOf("/api/v1/student/listening/attempts/qa-listening-timing/responses")).toBeLessThan(requests.indexOf("/api/v1/student/listening/attempts/qa-listening-timing/submit"));
  });
}
