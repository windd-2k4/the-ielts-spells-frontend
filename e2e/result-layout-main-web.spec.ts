import { test, expect, qaOrigin, staffSession } from "./fixtures";

for (const { skill, count, correct } of [
  { skill: "listening", count: 40, correct: 29 },
  { skill: "reading", count: 40, correct: 29 },
  { skill: "reading", count: 39, correct: 35 },
] as const) {
  test(`${skill} ${count}-question results show both summary cards and the complete skills table in the laptop viewport`, async ({ page }, testInfo) => {
    await staffSession(page, "student");
    await page.route(`${qaOrigin}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
    await page.route(`${qaOrigin}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
    const formats = ["MULTIPLE_CHOICE", "MATCHING_INFORMATION", "NOTE_COMPLETION", "TABLE_COMPLETION", "FLOW_CHART_COMPLETION", "DIAGRAM_LABELING"];
    const questions = Array.from({ length: count }, (_, i) => ({ key: `q${i + 1}`, number: i + 1, typeFormat: formats[i % formats.length], prompt: `Question ${i + 1}`, options: [], maxScore: 1 }));
    const attempt = { attemptId: "qa-result-layout", title: `FINAL TEST - FOUNDATION | ${skill === "reading" ? "Reading" : "Listening"}`, status: "GRADED", annotations: [], attemptOrigin: "SELF_PRACTICE", responses: [], sections: [{ key: "s1", title: "Part 1", contentHtml: "<p>Review passage.</p>", questionGroups: formats.map((typeFormat, index) => ({ key: `g${index}`, typeFormat, questions: questions.filter(q => q.typeFormat === typeFormat), answerConfig: {}, sharedOptions: [] })) }] };
    if (count === 39) attempt.sections.push(...[2, 3].map(n => ({ ...attempt.sections[0], key: `s${n}`, title: `Passage ${n}`, questionGroups: [] })));
    const result = { attemptId: attempt.attemptId, status: "GRADED", resultVisible: true, submittedAt: "2026-12-11T11:47:00Z", timeSpentSeconds: 227, correctCount: correct, incorrectCount: count - correct, unansweredCount: 0, score: correct, maxScore: count, questions: questions.map((q, i) => ({ questionKey: q.key, questionNo: q.number, answered: true, correct: i < correct, score: i < correct ? 1 : 0, maxScore: 1, correctAnswers: ["answer"] })) };
    await page.route(`${qaOrigin}/api/v1/student/${skill}/attempts/qa-result-layout**`, r => r.fulfill({ json: r.request().url().endsWith("/result") ? result : r.request().url().endsWith("/reviews") ? [] : attempt }));
    await page.route(`${qaOrigin}/api/v1/student/adaptive-learning/journey/refresh`, r => r.fulfill({ json: { profile: { recommendations: [] }, graph: { components: [] } } }));
    await page.goto(`/student/${skill}/attempts/qa-result-layout/result`);
    const score = page.getByRole("region", { name: "Bảng điểm IELTS" });
    const summary = page.getByRole("region", { name: "Tổng kết bài làm" });
    const breakdown = page.getByRole("region", { name: "Phân tích theo dạng bài" });
    await expect(score).toBeVisible(); await expect(summary).toContainText("03:47");
    await expect(breakdown.getByRole("row")).toHaveCount(7);
    await expect(breakdown.locator("tbody th svg")).toHaveCount(6);
    const icons = await breakdown.locator("tbody th svg").evaluateAll(nodes => nodes.map(node => node.innerHTML));
    expect(new Set(icons).size).toBe(6);
    await expect(score).toContainText(count === 39 ? "8.0" : "6.5");
    if (count === 39) await expect(score).toContainText("Band tham khảo từ 39 câu");
    await expect(score).toContainText("Estimated band");
    await expect(score).toContainText("Correct");
    await expect(score).toContainText("Accuracy");
    await expect(score.getByRole("progressbar", { name: "Answer accuracy" })).toHaveAttribute("aria-valuenow", String(Math.round(correct * 100 / count)));
    await expect(summary.getByRole("link", { name: "Xem đáp án và giải thích" })).toHaveAttribute("href", `/student/${skill}/attempts/qa-result-layout/explanations#question-q1`);
    for (const viewport of [{ width: 1366, height: 768 }, { width: 1280, height: 720 }]) {
      await page.setViewportSize(viewport);
      const boxes = await Promise.all([score.boundingBox(), summary.boundingBox(), breakdown.boundingBox()]);
      for (const box of boxes) { expect(box!.y).toBeGreaterThanOrEqual(0); expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height); }
      const lastRow = await breakdown.locator("tbody tr").last().boundingBox();
      expect(lastRow!.y + lastRow!.height).toBeLessThanOrEqual(viewport.height);
      expect(boxes[0]!.height).toBeLessThan(300);
      await page.screenshot({ path: testInfo.outputPath(`${skill}-result-${viewport.width}.png`), animations: "disabled" });
    }
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.screenshot({ path: testInfo.outputPath(`${skill}-result-dark.png`), animations: "disabled" });
    await page.evaluate(() => document.documentElement.classList.remove("dark"));
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(score).toBeVisible(); await expect(summary).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: testInfo.outputPath(`${skill}-result-mobile.png`), fullPage: true });
    await page.getByRole("button", { name: "Xem chi tiết", exact: true }).click();
    await expect(page.locator("#detailed-explanations")).toContainText(`Câu ${count}`);
    await page.getByRole("button", { name: `Sai (${count - correct})`, exact: true }).click();
    await expect(page.locator("#detailed-explanations")).toContainText(`Câu ${correct + 1}`);
  });
}
