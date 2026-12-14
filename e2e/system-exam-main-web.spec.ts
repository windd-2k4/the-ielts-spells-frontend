import { test, expect, qaOrigin, staffSession, silentWav } from "./fixtures";

for (const skill of ["reading", "listening"] as const) {
  for (const system of [true, false]) {
    test(`${skill} ${system ? "system check locks exam interface" : "ordinary test keeps interface choice"} after direct access and reload`, async ({ page }, info) => {
      await staffSession(page, "student");
      await page.addInitScript(() => localStorage.setItem("ielts_attempt_mode_qa-system-exam", "practice"));
      const attempt = { attemptId: "qa-system-exam", assignmentId: system ? "global-assignment" : null, courseId: null,
        testVersionId: "qa-version", title: "Foundation exam interface", attemptOrigin: system ? "ASSIGNMENT" : "SELF_PRACTICE",
        status: "IN_PROGRESS", timerMode: system ? "PRACTICE" : "EXAM", remainingSeconds: 3600, listeningAudioFinished: system,
        listeningReviewSeconds: system ? 120 : 0, responses: [], annotations: [],
        sections: [{ key: "s1", sectionNo: 1, title: "Part 1", contentHtml: "<p>A complete passage for checking the exam interface.</p>",
          audioMode: "FULL_AUDIO", audioUrl: "/audio/system-exam", questionGroups: [{ key: "g1", typeFormat: "TRUE_FALSE_NOT_GIVEN", title: "Questions 1", instructions: "Choose an answer.", answerConfig: {}, sharedOptions: [],
            questions: [{ key: "q1", number: 1, typeFormat: "TRUE_FALSE_NOT_GIVEN", prompt: "The passage is complete.", maxScore: 1, options: [] }] }] }] };
      await page.route(`${qaOrigin}/api/v1/**`, route => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith("/access-plan")) return route.fulfill({ json: { plan: "BASIC" } });
        if (path.includes("/notifications")) return route.fulfill({ json: [] });
        if (path.includes("/audio/")) return route.fulfill({ contentType: "audio/wav", body: silentWav() });
        if (path.includes(`/student/${skill}/attempts/qa-system-exam`)) return route.fulfill({ json: attempt });
        if (path.endsWith("/journey/refresh")) return route.fulfill({ json: { profile: { recommendations: [] }, graph: { components: [] } } });
        throw new Error(`Unexpected exam-interface fixture ${path}`);
      });
      await page.goto(`/student/${skill}/attempts/qa-system-exam?mode=practice`);
      if (system) {
        await expect(page.getByLabel("IELTS Computer-Delivered", { exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Mở cài đặt phòng thi", exact: true }).click();
        await expect(page.getByRole("button", { name: "Chuyển sang Luyện tập", exact: true })).toHaveCount(0);
        await page.reload();
        await expect(page.getByLabel("IELTS Computer-Delivered", { exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Mở cài đặt phòng thi", exact: true }).click();
        await expect(page.getByRole("button", { name: "Chuyển sang Luyện tập", exact: true })).toHaveCount(0);
      } else {
        await expect(page.getByRole("button", { name: "Mở cài đặt giao diện làm bài", exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Mở cài đặt giao diện làm bài", exact: true }).click();
        await page.getByRole("button", { name: "Thi thật", exact: true }).click();
        await expect(page.getByLabel("IELTS Computer-Delivered", { exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Mở cài đặt phòng thi", exact: true }).click();
        await page.getByRole("button", { name: "Chuyển sang Luyện tập", exact: true }).click();
        await expect(page.getByRole("button", { name: "Mở cài đặt giao diện làm bài", exact: true })).toBeVisible();
        await page.reload();
        await expect(page.getByRole("button", { name: "Mở cài đặt giao diện làm bài", exact: true })).toBeVisible();
      }
      await page.screenshot({ path: info.outputPath(`${skill}-${system ? "exam-required" : "normal-choice"}.png`) });
    });
  }
}
