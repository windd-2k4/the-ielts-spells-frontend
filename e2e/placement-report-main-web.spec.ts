import { test, expect, staffSession, qaOrigin } from "./fixtures";

for (const width of [1366, 390]) {
  test(`Placement report, review and Reading milestones at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 });
    await staffSession(page, "student");
    const examDate = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
    const section = { band: 6.5, overallComment: "Bạn đạt 27/40 câu Reading. Hãy ưu tiên củng cố phần hoàn thành tóm tắt.",
      criteriaAnalysis: [{ criterion: "Hoàn thành tóm tắt", badge: "Sai nhiều nhất", detailedFeedback: "Đối chiếu ý trong đoạn văn với chỗ trống trước khi nộp bài." }],
      knowledgeToLearn: [{ title: "Hoàn thành tóm tắt", description: "Kiểm tra loại từ và giới hạn số từ." }] };
    const priorities = ["Hoàn thành tóm tắt", "Chọn đáp án từ thông tin trong bài đọc", "Chọn nhiều đáp án trong bài đọc", "Tìm vị trí thông tin trong bài đọc", "Xác định thông tin đúng, sai và không được đề cập"].map((componentName, i) =>
      ({ componentName, componentCode: String(i), evidenceCount: 10, mastery: [.46, .87, .92, .97, .97][i] }));
    await page.route(qaOrigin + "/api/v1/student/**", route => {
      const path = new URL(route.request().url()).pathname;
      const json = (value: unknown) => route.fulfill({ json: value });
      if (path.endsWith("/placement-tests/current")) return json({
        status: "COMPLETED", estimatedOverallBand: 6.5, targetBand: 7.5, examDate, studyHoursPerWeek: 10,
        estimatedReadingBand: 6.5, estimatedListeningBand: 6.5, estimatedWritingBand: 6, estimatedSpeakingBand: 6,
        readingAttemptId: "r1", listeningAttemptId: "l1", writingT1AttemptId: "w1", writingT2AttemptId: "w2", speakingAttemptId: "s1",
        detailedReport: { reading: section, listening: section, writingTask1: { ...section, band: 6 }, writingTask2: { ...section, band: 6 }, speaking: { ...section, band: 6 } },
      });
      if (path.endsWith("/goal-gap")) return json({ bandStatus: "VERIFIED", readingBand: 6.5, targetBand: 7.5, gap: 1, daysRemaining: 60, examDate });
      if (path.endsWith("/journey/refresh")) return json({ profile: { enabled: true, recommendations: [] }, graph: { threshold: .75 }, priorities,
        nextPractice: { id: "next", title: "Luyện Hoàn thành tóm tắt", durationMinutes: 12, reason: "Cần luyện thêm." } });
      if (path.endsWith("/attempts/r1")) return json({ sections: [{ questionGroups: ["SUMMARY_COMPLETION", "TRUE_FALSE_NOT_GIVEN", "MULTIPLE_CHOICE"].map((typeFormat, i) =>
        ({ typeFormat, questions: Array.from({ length: [7,4,2][i] }, (_, k) => ({ key: "q" + ([1,8,12][i] + k) })) })) }] });
      if (path.endsWith("/attempts/r1/result")) return json({ resultVisible: true, questions: Array.from({ length: 13 }, (_, i) =>
        ({ questionKey: "q" + (i+1), questionNo: i+1, answered: i !== 1, correct: false })) });
      if (path.endsWith("/portal/overview")) return json({ profile: { fullName: "QA Student", learningSetupComplete: true }, metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [] });
      if (path.includes("/notifications")) return json([]);
      if (path.endsWith("/access-plan")) return json({ plan: "BASIC" });
      if (path.endsWith("/portal/preferences")) return json({ language: "vi" });
      if (path.endsWith("/ai/usage")) return json({ requestsToday: 0, activeRequests: 0 });
      return route.fallback();
    });
    const capture = async (name: string) => {
      await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(img => img.decode().catch(() => {}))); });
      await page.screenshot({ path: info.outputPath(name + ".png"), fullPage: true, animations: "disabled" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    };
    await page.goto("/student/placement-test/result");
    const timer = page.getByRole("timer");
    await expect(timer).toContainText("ngày");
    await expect(timer).not.toHaveText((await timer.innerText()).trim());
    await capture("result");
    await page.getByRole("tab", { name: /Chẩn đoán/ }).click();
    await expect(page.getByRole("link", { name: "Xem lại bài" })).toHaveAttribute("href", "/student/reading/attempts/r1/result");
    await expect(page.getByRole("link", { name: "Xem giải thích câu 8", exact: true })).toHaveAttribute("href", "/student/reading/attempts/r1/explanations#question-q8");
    await expect(page.getByRole("region", { name: "Câu cần xem lại" }).locator("[data-priority=true]")).toHaveCount(1);
    await capture("diagnosis");
    await page.getByRole("tab", { name: /Writing Task 2/ }).click();
    await expect(page.getByRole("link", { name: "Xem lại bài" })).toHaveAttribute("href", "/student/writing/attempts/w2/result");
    await page.getByRole("tab", { name: /Lộ trình/ }).click();
    await expect(page.getByText("Spellie đã vượt 4/5 mốc")).toBeVisible();
    await capture("roadmap");
  });
}
