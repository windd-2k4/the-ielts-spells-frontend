import { test, expect, qaOrigin, staffSession, silentWav } from "./fixtures";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1872" height="473"><rect width="1872" height="473" fill="white"/><text x="230" y="220" font-size="70">A B C D E F G H I</text></svg>`;
const imageUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const crop = { x: 195, y: 106, width: 540, height: 314, sourceWidth: 1872, sourceHeight: 473 };

test("published map groups show complete images and answer slots on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await staffSession(page, "student");
  const group = { key: "map", typeFormat: "MATCHING_FEATURES", title: "Library map", instructions: "Choose A–I.",
    answerConfig: { illustration: { fileUrl: imageUrl, altText: "Library map", crop } },
    sharedOptions: [{ key: "option-a", code: "A", text: "A" }, { key: "option-b", code: "B", text: "B" }],
    questions: [{ key: "q6", number: 6, typeFormat: "MATCHING_FEATURES", prompt: "Children's room", maxScore: 1, options: [] }] };
  const city = { key: "city", typeFormat: "DIAGRAM_LABELING", title: "City Bookshop", instructions: "Choose A–I.",
    answerConfig: { illustration: { fileUrl: imageUrl, altText: "City Bookshop", crop,
      additionalViews: [{ fileUrl: imageUrl, crop: { ...crop, y: 205, height: 200 } }] } },
    sharedOptions: [{ key: "city-a", code: "A", text: "A" }],
    questions: [{ key: "q1", number: 1, typeFormat: "DIAGRAM_LABELING", prompt: "Art books", maxScore: 1, options: [] }] };
  const sections = [{ key: "s1", sectionNo: 1, title: "Part 1", contentHtml: "", audioMode: "PER_PART", audioUrl: "/audio/part-1", questionGroups: [group, city] }];
  const attempt = { attemptId: "qa-maps", testVersionId: "qa-v", title: "Maps", status: "IN_PROGRESS", remainingSeconds: 2400,
    sections, responses: [], annotations: [], showResultAfterSubmit: true };
  const result = { attemptId: "qa-maps", status: "GRADED", resultVisible: true, correctCount: 0, incorrectCount: 0, unansweredCount: 2,
    questions: [1, 6].map(n => ({ questionKey: `q${n}`, questionNo: n, answer: {}, answered: false, correct: false,
      score: 0, maxScore: 1, correctAnswers: ["A"], explanation: "Map evidence.", evidenceSpans: [] })) };
  await page.route(`${qaOrigin}/api/v1/student/access-plan`, route => route.fulfill({ json: { plan: "BASIC" } }));
  await page.route(`${qaOrigin}/api/v1/student/notifications**`, route => route.fulfill({ json: [] }));
  await page.route(`${qaOrigin}/api/v1/audio/**`, route => route.fulfill({ contentType: "audio/wav", body: silentWav() }));
  await page.route(`${qaOrigin}/api/v1/student/listening/attempts/qa-maps**`, route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ json: path.endsWith("/result") ? result : attempt });
  });

  await page.goto("/student/listening/attempts/qa-maps?mode=exam");
  await page.getByRole("button", { name: "Bắt đầu làm bài & Phát Audio", exact: true }).click();
  await expect(page.getByRole("img", { name: "Library map" })).toBeVisible();
  await expect(page.getByRole("img", { name: "City Bookshop", exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "City Bookshop (phần 2)", exact: true })).toBeVisible();
  const regions = page.getByRole("region", { name: /Sơ đồ (Library map|City Bookshop)/ });
  expect(await regions.count()).toBe(3);
  for (const region of await regions.all()) {
    const size = await region.evaluate(element => ({ width: element.clientWidth, scrollWidth: element.scrollWidth }));
    expect(size.scrollWidth).toBe(size.width);
  }
  await page.getByRole("button", { name: /A\. A/ }).first().click();
  await page.getByRole("button", { name: /Câu 6: chọn đáp án/ }).click();
  await expect(page.getByRole("button", { name: /Câu 6: A/ })).toBeVisible();
  await page.screenshot({ path: "test-results/published-map-mobile.png", fullPage: true });
  await page.goto("/student/listening/attempts/qa-maps/explanations");
  await expect(page.getByRole("img", { name: "Library map" })).toBeVisible();
  await expect(page.getByRole("img", { name: "City Bookshop (phần 2)", exact: true })).toBeVisible();
});
