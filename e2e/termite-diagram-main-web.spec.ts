import { test, expect, qaOrigin, staffSession } from "./fixtures";

const diagram = `<svg xmlns="http://www.w3.org/2000/svg" width="1872" height="673" viewBox="0 0 1872 673"><rect width="1872" height="673" fill="white"/><text x="1040" y="280" font-size="30">Questions 8-11</text><text x="1040" y="355" font-size="28">34 tunnels · 35 air</text><text x="1040" y="430" font-size="28">36 moisture · 37 evaporation</text></svg>`;
const imageUrl = `data:image/svg+xml;base64,${Buffer.from(diagram).toString("base64")}`;

for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test(`Termite diagram stays readable and answerable at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await staffSession(page, "student");
    await page.route(`${qaOrigin}/api/v1/student/access-plan`, route => route.fulfill({ json: { plan: "BASIC" } }));
    await page.route(`${qaOrigin}/api/v1/student/notifications**`, route => route.fulfill({ json: [] }));
    await page.route(`${qaOrigin}/api/v1/student/portal/overview`, route => route.fulfill({ json: {
      profile: { id: "11111111-1111-4111-8111-111111111111", fullName: "QA Student", learningSetupComplete: true },
      metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [],
    } }));
    await page.route(`${qaOrigin}/api/v1/student/portal/preferences`, route => route.fulfill({ json: {} }));
    await page.route(`${qaOrigin}/api/v1/student/adaptive-learning/journey/refresh`, route => route.fulfill({ json: { profile: { recommendations: [] }, graph: { components: [] } } }));

    const questions = [8, 9, 10, 11].map(number => ({ key: `q${number}`, number, typeFormat: "DIAGRAM_LABELING", prompt: `Label ${number}`, maxScore: 1, options: [] }));
    const group = { key: "diagram", typeFormat: "DIAGRAM_LABELING", title: "Questions 8-11", instructions: "Write ONE WORD ONLY.", sharedOptions: [], answerConfig: {
      illustration: { fileUrl: imageUrl, altText: "Termite Mounds", crop: { x: 958, y: 243, width: 886, height: 382, sourceWidth: 1872, sourceHeight: 673 }, sourceQuestionStart: 34 },
    }, questions };
    const attempt = { attemptId: "termite-qa", testVersionId: "v2", title: "R14_Termite Mounds", status: "IN_PROGRESS", timerMode: "PRACTICE", remainingSeconds: 3600, durationMinutes: 20, annotations: [], responses: [], sections: [
      { key: "s1", sectionNo: 1, title: "Termite Mounds", contentHtml: "<p>Termite mounds regulate air and moisture.</p>", questionGroups: [group] },
    ], showResultAfterSubmit: true };
    const result = { attemptId: attempt.attemptId, status: "GRADED", submittedAt: new Date().toISOString(), resultVisible: true, correctCount: 4, incorrectCount: 0, unansweredCount: 0, score: 4, maxScore: 4,
      questions: questions.map(question => ({ questionKey: question.key, questionNo: question.number, answer: { value: "tunnels" }, answered: true, correct: true, score: 1, maxScore: 1, correctAnswers: ["tunnels"], explanation: "Evidence from the passage.", evidenceSpans: [] })),
    };
    await page.route(`${qaOrigin}/api/v1/student/reading/attempts/termite-qa**`, route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/responses")) return route.fulfill({ json: attempt });
      if (path.endsWith("/result")) return route.fulfill({ json: result });
      if (path.endsWith("/reviews")) return route.fulfill({ json: [] });
      return route.fulfill({ json: attempt });
    });
    await page.goto("/student/reading/attempts/termite-qa?mode=practice");
    const image = page.getByRole("img", { name: "Termite Mounds" });
    await expect(image).toBeVisible();
    await expect(page.getByText("Số 34–37 trên hình tương ứng câu 8–11 bên dưới.")).toBeVisible();
    const region = page.getByRole("region", { name: /Sơ đồ Termite Mounds/ });
    await expect(region).toBeVisible();
    const imageFrame = await region.evaluate(el => ({ visibleWidth: el.clientWidth, contentWidth: el.scrollWidth, cropWidth: el.firstElementChild?.getBoundingClientRect().width ?? 0 }));
    expect(imageFrame.contentWidth).toBe(imageFrame.visibleWidth);
    expect(imageFrame.cropWidth).toBeLessThanOrEqual(imageFrame.visibleWidth + 1);
    if (viewport.width === 390) expect(imageFrame.cropWidth).toBeLessThan(886);
    const input = page.getByRole("textbox", { name: /câu 8/i });
    await expect(input).toBeVisible();
    await input.fill("tunnels");
    await expect(input).toHaveValue("tunnels");
    await page.screenshot({ path: `test-results/termite-diagram-${viewport.width}.png`, fullPage: true });
    await page.goto("/student/reading/attempts/termite-qa/explanations");
    await expect(page.getByRole("region", { name: /Sơ đồ Termite Mounds/ })).toBeVisible();
    await expect(page.getByText("Số 34–37 trên hình tương ứng câu 8–11 bên dưới.")).toBeVisible();
  });
}
