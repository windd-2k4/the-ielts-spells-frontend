import type { Locator, Page, Route } from "@playwright/test";
import { test, expect, qaOrigin, staffSession, silentWav } from "./fixtures";

const passage = "Resilient students learn words and remember useful phrases.";
async function selectWord(locator: Locator, word: string) {
  await locator.evaluate((root, word) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const start = node.textContent?.indexOf(word) ?? -1;
      if (start < 0) continue;
      const range = document.createRange(); range.setStart(node, start); range.setEnd(node, start + word.length);
      const selection = window.getSelection()!; selection.removeAllRanges(); selection.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
      root.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
      document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); return;
    }
    throw new Error(`Missing selected text: ${word}`);
  }, word);
}
async function setup(page: Page, mode = "PRACTICE") {
  await staffSession(page, "student");
  await page.route(`${qaOrigin}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
  await page.route(`${qaOrigin}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
  await page.route(`${qaOrigin}/api/v1/student/portal/overview`, r => r.fulfill({ json: {
    profile: { id: "11111111-1111-4111-8111-111111111111", fullName: "QA Student", learningSetupComplete: true }, metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [],
  } }));
  await page.route(`${qaOrigin}/api/v1/student/portal/preferences`, r => r.fulfill({ json: {} }));
  await page.route(`${qaOrigin}/api/v1/student/adaptive-learning/journey/refresh`, r => r.fulfill({ json: { profile: { recommendations: [] }, graph: { components: [] } } }));
  const marks: Array<Record<string, unknown>> = [];
  const attempt = { attemptId: "qa-annotations", testVersionId: "v1", title: "Annotation regression", status: "IN_PROGRESS", timerMode: mode, remainingSeconds: 3600, durationMinutes: 60, annotations: marks, responses: [],
    sections: [{ key: "s1", sectionNo: 1, title: "Section 1", contentHtml: `<p>${passage}</p>`, questionGroups: [{ key: "g1", typeFormat: "TRUE_FALSE_NOT_GIVEN", title: "Question 1", instructions: "Choose the answer.", answerConfig: {}, sharedOptions: [], questions: [{ key: "q1", number: 1, typeFormat: "TRUE_FALSE_NOT_GIVEN", prompt: "Resilient students remember words.", maxScore: 1, options: [] }] }] }], showResultAfterSubmit: true };
  const result = { attemptId: attempt.attemptId, status: "GRADED", submittedAt: new Date().toISOString(), resultVisible: true, correctCount: 1, incorrectCount: 0, unansweredCount: 0, score: 1, maxScore: 1,
    questions: [{ questionKey: "q1", questionNo: 1, answer: {}, answered: true, correct: true, score: 1, maxScore: 1, correctAnswers: ["TRUE"], explanation: "Resilient students learn.", evidenceSpans: [{ id: "e1", sectionKey: "s1", quote: "Resilient students", mode: "DIRECT_QUOTE" }] }] };
  async function store(r: Route) {
    const id = new URL(r.request().url()).pathname.split("/").at(-1)!;
    if (r.request().method() === "PUT") {
      const value = { ...r.request().postDataJSON(), id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      const existing = marks.findIndex(item => item.id === id);
      if (existing >= 0) marks.splice(existing, 1, value); else marks.push(value);
      return r.fulfill({ json: value });
    }
    if (r.request().method() === "DELETE") { const index = marks.findIndex(item => item.id === id); if (index >= 0) marks.splice(index, 1); return r.fulfill({ status: 204 }); }
    return r.fulfill({ json: marks });
  }
  await page.route(`${qaOrigin}/api/v1/student/attempts/qa-annotations/annotations**`, store);
  await page.route(`${qaOrigin}/api/v1/student/reading/attempts/qa-annotations**`, r => {
    if (r.request().url().includes("/annotations/")) return store(r);
    if (r.request().url().endsWith("/result")) return r.fulfill({ json: result });
    if (r.request().url().endsWith("/reviews")) return r.fulfill({ json: [] });
    if (r.request().url().includes("/progress-review")) return r.fulfill({ status: 204 });
    return r.fulfill({ json: attempt });
  });
  await page.route(`${qaOrigin}/api/v1/student/vocabulary/cards`, r => r.fulfill({ json: { id: "vocab", ...r.request().postDataJSON() } }));
  await page.route(`${qaOrigin}/api/v1/student/vocabulary`, r => r.fulfill({ json: { topics: [{ id: "deck-a", name: "Reading", cardCount: 3 }, { id: "deck-b", name: "Listening", cardCount: 0 }], cards: [], summary: { total: 3 } } }));
  return { attempt, marks, result };
}

test("Reading paragraph evidence highlights only the verified quotation in its explanation", async ({ page }) => {
  const { attempt, result } = await setup(page);
  const excerpt = "The Romans were land-based people, who learned to build ships from the Greeks and the Egyptians.";
  const source = `Ships use computers today. ${excerpt} Trade grew.`;
  attempt.status = "GRADED";
  attempt.sections[0].contentHtml = `<p>${source}</p>`;
  result.questions[0].explanation = 'FALSE Định vị: “The Romans... learned to build ships from the Greeks and the Egyptians.” Giải thích: Đề đảo ngược chiều.';
  result.questions[0].evidenceSpans = [{ id: "e1", sectionKey: "s1", quote: source, mode: "DIRECT_QUOTE" }];
  await page.goto("/student/reading/attempts/qa-annotations/explanations");
  await expect(page.locator("mark[data-evidence-mark]")).toHaveText(excerpt);
  await expect(page.locator("div[data-annotation-surface=s1]")).toContainText(source);
  await page.reload();
  await expect(page.locator("mark[data-evidence-mark]")).toHaveText(excerpt);
});

test("Reading practice and review share icon tools, restore marks and preserve evidence", async ({ page }, testInfo) => {
  const { attempt, marks } = await setup(page);
  await page.goto("/student/reading/attempts/qa-annotations?mode=practice");
  const text = page.getByText(passage, { exact: true });
  await expect(text).toBeVisible();
  await selectWord(text, "Resilient");
  const toolbar = page.getByRole("toolbar", { name: "Công cụ văn bản" });
  await expect(toolbar.getByRole("button", { name: "Tra từ điển", exact: true })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "Thêm từ đã chọn vào flashcard" })).toBeVisible();
  await toolbar.getByRole("button", { name: "Tô vàng", exact: true }).click();
  await expect.poll(() => marks.length).toBe(1);
  await selectWord(text, "Resilient");
  await toolbar.getByRole("button", { name: "Gạch chân đoạn đã chọn" }).click();
  await expect.poll(() => marks.length).toBe(2);
  await selectWord(text, "learn");
  await toolbar.getByRole("button", { name: "Ghi chú cho đoạn đã chọn" }).click();
  await page.locator("textarea").fill("Ghi chú của lượt làm gần nhất");
  await page.getByRole("button", { name: "Lưu ghi chú", exact: true }).click();
  await expect.poll(() => marks.length).toBe(3);
  await page.reload();
  await expect(page.locator("mark[data-reading-annotation]")).toHaveCount(3);
  attempt.status = "GRADED";
  await page.goto("/student/reading/attempts/qa-annotations/explanations");
  await expect(page.locator("mark[data-evidence-mark]")).toBeVisible();
  await expect.poll(() => page.evaluate(() => CSS.highlights.get("student-mark-yellow")?.size ?? 0)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => CSS.highlights.get("student-mark-underline")?.size ?? 0)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Đánh dấu và ghi chú (3)" }).click();
  await expect(page.getByRole("dialog")).toContainText("Ghi chú của lượt làm gần nhất");
  await page.getByRole("button", { name: "Đóng ghi chú", exact: true }).click();
  const reviewText = page.locator("[data-annotation-surface=s1] p").filter({ hasText: "Resilient" }).first();
  await selectWord(reviewText, "useful");
  await toolbar.getByRole("button", { name: "Gạch ngang đoạn đã chọn" }).click();
  await expect.poll(() => marks.length).toBe(4);
  await page.reload();
  await expect.poll(() => page.evaluate(() => CSS.highlights.get("student-mark-strikethrough")?.size ?? 0)).toBeGreaterThan(0);
  await selectWord(reviewText, "phrases");
  await page.screenshot({ path: testInfo.outputPath("review-tools-desktop.png") });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await reviewText.scrollIntoViewIfNeeded(); await selectWord(reviewText, "phrases");
  await expect(toolbar).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("review-tools-mobile.png") });
  await page.keyboard.press("Escape");
  await page.goto("/student/reading/attempts/qa-annotations/result");
  await page.getByText("Bài đọc, transcript và đánh dấu của lượt làm bài", { exact: true }).click();
  await expect.poll(() => page.evaluate(() => CSS.highlights.get("student-mark-strikethrough")?.size ?? 0)).toBeGreaterThan(0);
});

test("Dragging question text opens the toolbar on the first selection", async ({ page }) => {
  await setup(page);
  await page.goto("/student/reading/attempts/qa-annotations?mode=practice");
  const question = page.locator("[data-question-annotation-surface]").filter({ hasText: "Resilient students remember words." });
  await expect(question).toBeVisible();
  const points = await question.evaluate(element => {
    const node = [...element.childNodes].find(child => child.nodeType === Node.TEXT_NODE && child.textContent?.includes("Resilient students"));
    if (!node) throw new Error("Question text node missing");
    const text = node.textContent ?? "";
    const start = text.indexOf("Resilient");
    const from = document.createRange(); from.setStart(node, start); from.setEnd(node, start + 1);
    const to = document.createRange(); to.setStart(node, start + 18); to.setEnd(node, start + 19);
    const a = from.getBoundingClientRect(); const b = to.getBoundingClientRect();
    return { from: { x: a.left + 1, y: a.top + a.height / 2 }, to: { x: b.left + 1, y: b.top + b.height / 2 } };
  });
  await page.mouse.move(points.from.x, points.from.y);
  await page.mouse.down();
  await page.mouse.move(points.to.x, points.to.y, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("toolbar", { name: "Công cụ văn bản" })).toBeVisible();
});

test("Real exam exposes all text tools except dictionary and never sends a lookup", async ({ page }) => {
  await setup(page, "EXAM");
  const calls: string[] = [];
  await page.route(`${qaOrigin}/api/v1/dictionary/**`, r => { calls.push(r.request().url()); return r.fulfill({ status: 500 }); });
  await page.goto("/student/reading/attempts/qa-annotations?mode=exam");
  await expect(page.getByText(passage, { exact: true })).toBeVisible();
  await selectWord(page.getByText(passage, { exact: true }), "Resilient");
  const toolbar = page.getByRole("toolbar", { name: "Công cụ văn bản" });
  for (const name of ["Tô vàng", "Gạch chân đoạn đã chọn", "Gạch ngang đoạn đã chọn", "Ghi chú cho đoạn đã chọn", "Thêm từ đã chọn vào flashcard"]) await expect(toolbar.getByRole("button", { name, exact: true })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "Tra từ điển" })).toHaveCount(0);
  await page.keyboard.press("t");
  await expect(page.getByRole("dialog", { name: "Tra từ vựng nhanh" })).toHaveCount(0);
  await toolbar.getByRole("button", { name: "Thêm từ đã chọn vào flashcard" }).click();
  const picker = page.getByRole("dialog", { name: "Lưu vào bộ từ vựng" });
  await expect(picker.getByRole("button", { name: "Tra từ điển bị khóa trong chế độ thi thật" })).toBeDisabled();
  await expect(picker.getByRole("button", { name: "Nghe phát âm bị khóa trong chế độ thi thật" })).toBeDisabled();
  await expect(picker.getByLabel("Phiên âm IPA")).toHaveCount(0);
  await picker.getByRole("button", { name: "Hủy", exact: true }).click();
  expect(calls).toHaveLength(0);
});

test("Reading exam question opens text tools after a real mouse selection", async ({ page }) => {
  const { marks } = await setup(page, "EXAM");
  await page.goto("/student/reading/attempts/qa-annotations?mode=exam");
  const prompt = page.getByText("Resilient students remember words.", { exact: true });
  await expect(prompt).toBeVisible();
  const bounds = await prompt.evaluate(element => {
    const text = element.firstChild;
    if (!text) throw new Error("Question text is missing");
    const start = document.createRange();
    start.setStart(text, 0); start.setEnd(text, 1);
    const end = document.createRange();
    end.setStart(text, 9); end.setEnd(text, 10);
    return { start: start.getBoundingClientRect().toJSON(), end: end.getBoundingClientRect().toJSON() };
  });
  await page.mouse.move(bounds.start.x + 1, bounds.start.y + bounds.start.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.end.right - 1, bounds.end.y + bounds.end.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toContain("Resilient");
  const toolbar = page.getByRole("toolbar", { name: "Công cụ văn bản" });
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole("button", { name: "Tô vàng", exact: true }).click();
  await expect.poll(() => marks.some(mark => String(mark.selectedText).includes("Resilient"))).toBe(true);
  await expect(prompt.locator("mark[data-reading-annotation]")).toContainText("Resilient");
});

test("Listening form text opens text tools on localhost", async ({ page }) => {
  await setup(page, "EXAM");
  const marks: Array<Record<string, unknown>> = [];
  const attempt = { attemptId: "qa-listening-highlight", testVersionId: "v1", title: "Listening annotation regression", status: "IN_PROGRESS", timerMode: "EXAM", remainingSeconds: 2400, annotations: marks, responses: [], showResultAfterSubmit: true,
    sections: [{ key: "s1", sectionNo: 1, title: "Part 1", contentHtml: "", audioMode: "PER_PART", audioUrl: "/audio/part-1", questionGroups: [{ key: "g1", typeFormat: "NOTE_COMPLETION", title: "Customer information", instructions: "Write ONE WORD ONLY.", answerConfig: { gapFillTemplate: "Destination: Sydney\nMoving from: [[1]], Western Australia" }, sharedOptions: [], questions: [{ key: "q1", number: 1, typeFormat: "NOTE_COMPLETION", prompt: "Moving from: _____", maxScore: 1, options: [] }] }] }] };
  await page.route(`${qaOrigin}/api/v1/audio/**`, r => r.fulfill({ contentType: "audio/wav", body: silentWav() }));
  await page.route(`${qaOrigin}/api/v1/student/listening/attempts/qa-listening-highlight**`, r => {
    if (r.request().method() === "PUT" && r.request().url().includes("/annotations/")) {
      const value = { ...r.request().postDataJSON(), id: new URL(r.request().url()).pathname.split("/").at(-1), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      marks.push(value);
      return r.fulfill({ json: value });
    }
    return r.fulfill({ json: attempt });
  });
  await page.goto("/student/listening/attempts/qa-listening-highlight?mode=exam");
  await page.getByRole("button", { name: "Bắt đầu làm bài & Phát Audio", exact: true }).click();
  const text = page.getByText("Destination: Sydney", { exact: true });
  await expect(text).toBeVisible();
  await selectWord(text, "Destination");
  const toolbar = page.getByRole("toolbar", { name: "Công cụ văn bản" });
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole("button", { name: "Tô vàng", exact: true }).click();
  await expect.poll(() => marks.some(mark => mark.selectedText === "Destination")).toBe(true);
  await expect(text.locator("mark[data-reading-annotation]")).toContainText("Destination");

  await page.evaluate(() => {
    const surfaces = [...document.querySelectorAll<HTMLElement>("[data-question-annotation-surface]")];
    const before = surfaces.find(element => element.textContent?.includes("Moving from:"));
    const after = surfaces.find(element => element.textContent?.includes("Western Australia"));
    if (!before?.firstChild || !after?.firstChild) throw new Error("Gap text surfaces missing");
    const range = document.createRange();
    range.setStart(before.firstChild, 0);
    range.setEnd(after.firstChild, Math.min(8, after.firstChild.textContent?.length ?? 0));
    const selection = window.getSelection()!;
    selection.removeAllRanges(); selection.addRange(range);
    document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  });
  await expect(toolbar).toHaveCount(1);
  await toolbar.getByRole("button", { name: "Tô vàng", exact: true }).click();
  await expect.poll(() => marks.filter(mark => String(mark.selectedText).includes("Moving from:") || String(mark.selectedText).includes("Wester")).length).toBe(2);

  await page.evaluate(() => {
    const instruction = [...document.querySelectorAll<HTMLElement>("[data-question-annotation-surface]")]
      .find(element => element.textContent?.includes("Write ONE WORD ONLY."));
    if (!instruction?.firstChild) throw new Error("Group instruction surface missing");
    const range = document.createRange();
    range.setStart(instruction.firstChild, 0);
    range.setEnd(instruction.firstChild, 5);
    const selection = window.getSelection()!;
    selection.removeAllRanges(); selection.addRange(range);
    document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  });
  await expect(toolbar).toBeVisible();
  await selectWord(page.getByRole("heading", { name: "Customer information" }), "Customer");
  await expect(toolbar).toHaveCount(1);
  await toolbar.getByRole("button", { name: "Tô vàng", exact: true }).click();
  await expect.poll(() => marks.some(mark => mark.selectedText === "Customer")).toBe(true);
});

test("Matching option text can be selected without choosing the option", async ({ page }) => {
  const { attempt } = await setup(page, "EXAM");
  const group = attempt.sections[0].questionGroups[0];
  group.typeFormat = "MATCHING_INFORMATION";
  group.instructions = "Match each statement with a paragraph.";
  group.sharedOptions = [{ key: "option-a", code: "A", text: "Paragraph A" }, { key: "option-b", code: "B", text: "Paragraph B" }];
  group.questions[0].typeFormat = "MATCHING_INFORMATION";
  await page.goto("/student/reading/attempts/qa-annotations?mode=exam");
  const option = page.getByRole("button", { name: /A\. Paragraph A/ }).first();
  await expect(option).toBeVisible();
  const text = option.getByText("A. Paragraph A", { exact: true });
  const bounds = await text.boundingBox();
  if (!bounds) throw new Error("Matching option text missing");
  await page.mouse.move(bounds.x + 6, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width - 6, bounds.y + bounds.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toContain("Paragraph");
  await expect(option).not.toHaveClass(/Active/);
  await expect(page.getByRole("toolbar", { name: "Công cụ văn bản" })).toBeVisible();
  await text.dispatchEvent("dragstart", { dataTransfer: await page.evaluateHandle(() => new DataTransfer()) });
  await expect(option).not.toHaveClass(/Active/);
  await option.locator("[data-answer-drag-handle]").dispatchEvent("dragstart", { dataTransfer: await page.evaluateHandle(() => new DataTransfer()) });
  await expect(option).toHaveClass(/Active/);
});

test("Dictionary tools use shared dictionary and Libre translation endpoints, including flashcard meaning", async ({ page }) => {
  const { attempt } = await setup(page); attempt.status = "GRADED";
  const lookups: string[] = [];
  const saved: Array<Record<string, unknown>> = [];
  await page.route(`${qaOrigin}/api/v1/dictionary/lookup**`, r => {
    lookups.push(r.request().url());
    return r.fulfill({ json: { headword: "Resilient", ipa: "/rɪˈzɪliənt/", partOfSpeech: "adjective", summary: "kiên cường", meanings: [], ieltsDefinitions: [] } });
  });
  await page.route(`${qaOrigin}/api/v1/dictionary/translate`, r => {
    expect(r.request().postDataJSON()).toMatchObject({ text: "useful phrases", includeIeltsTip: false, sourceLang: "en", targetLang: "vi" });
    return r.fulfill({ json: { translatedText: "cụm từ hữu ích", provider: "LIBRETRANSLATE" } });
  });
  await page.route(`${qaOrigin}/api/v1/student/vocabulary/cards`, r => { saved.push(r.request().postDataJSON()); return r.fulfill({ json: { id: "vocab", ...saved.at(-1) } }); });
  await page.goto("/student/reading/attempts/qa-annotations/explanations");
  const text = page.locator("[data-annotation-surface=s1] p").first();
  await expect(text).toBeVisible(); await selectWord(text, "Resilient");
  await page.getByRole("toolbar").getByRole("button", { name: "Tra từ điển", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Tra từ vựng nhanh" });
  await expect(dialog).toContainText("kiên cường");
  const initialLookups = lookups.length;
  await dialog.getByRole("button", { name: "Lưu vào Sổ từ vựng", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Lưu vào bộ từ vựng" });
  await expect(picker.getByLabel("Phiên âm IPA")).toContainText("/rɪˈzɪliənt/");
  await picker.getByLabel("Bộ từ vựng", { exact: true }).selectOption("deck-b");
  await picker.getByRole("button", { name: "Lưu từ", exact: true }).click();
  await expect(picker).toBeHidden();
  expect(saved).toHaveLength(1); expect(saved[0]).toMatchObject({ term: "Resilient", meaning: "kiên cường", topicId: "deck-b" });
  expect(saved[0]).not.toHaveProperty("phonetic");
  await page.keyboard.press("Escape");
  await selectWord(text, "useful phrases");
  await page.getByRole("toolbar").getByRole("button", { name: "Tra từ điển", exact: true }).click();
  await expect(dialog).toContainText("cụm từ hữu ích");
  expect(lookups).toHaveLength(initialLookups);
});

test("Vocabulary IPA follows dictionary results, clears after word edits and never invents missing phonetics", async ({ page }, testInfo) => {
  await setup(page);
  let fail = true;
  await page.route(`${qaOrigin}/api/v1/dictionary/lookup**`, r => {
    const word = new URL(r.request().url()).searchParams.get("word");
    if (word === "Resilient") return r.fulfill({ json: { ipa: "/rɪˈzɪliənt/", summary: "kiên cường", meanings: [], ieltsDefinitions: [] } });
    if (word === "resourceful") return r.fulfill({ json: { ipa: null, phoneticUk: "/rɪˈsɔːsfəl/", summary: "tháo vát", meanings: [], ieltsDefinitions: [] } });
    return fail ? r.fulfill({ status: 503, json: { message: "Chưa tra được từ, hãy thử lại." } })
      : r.fulfill({ json: { ipa: null, phoneticUs: "/ˌʌnˈsɝːtən/", summary: null, meanings: [], ieltsDefinitions: [] } });
  });
  await page.route(`${qaOrigin}/api/v1/dictionary/translate`, r => r.fulfill({ json: { translatedText: r.request().postDataJSON().text === "uncertain" ? "không chắc chắn" : "cụm từ hữu ích" } }));
  await page.goto("/student/reading/attempts/qa-annotations?mode=practice");
  const text = page.getByText(passage, { exact: true }); await expect(text).toBeVisible(); await selectWord(text, "Resilient");
  await page.getByRole("toolbar").getByRole("button", { name: "Thêm từ đã chọn vào flashcard" }).click();
  const picker = page.getByRole("dialog", { name: "Lưu vào bộ từ vựng" });
  const term = picker.getByLabel("Từ / cụm từ", { exact: true });
  const ipa = picker.getByLabel("Phiên âm IPA");
  const lookup = picker.getByRole("button", { name: "Dịch từ bằng từ điển" });
  await expect(ipa).toHaveCount(0);
  await lookup.click(); await expect(ipa).toContainText("/rɪˈzɪliənt/");
  await term.fill("resourceful"); await expect(ipa).toHaveCount(0);
  await lookup.click(); await expect(ipa).toContainText("/rɪˈsɔːsfəl/");
  await page.screenshot({ path: testInfo.outputPath("vocabulary-ipa-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath("vocabulary-ipa-mobile.png") });
  await term.fill("useful phrases"); await expect(ipa).toHaveCount(0);
  await lookup.click(); await expect(ipa).toContainText("Chưa có phiên âm IPA");
  await term.fill("uncertain"); await expect(ipa).toHaveCount(0);
  await lookup.click(); await expect(picker).toContainText("Chưa tra được từ"); await expect(ipa).toHaveCount(0);
  fail = false; await lookup.click();
  await expect(ipa).toContainText("/ˌʌnˈsɝːtən/");
  await expect(picker.getByLabel("Nghĩa", { exact: true })).toHaveValue("không chắc chắn");
});

for (const skill of ["speaking", "writing"] as const) {
  test(`${skill} review saves highlights and notes to the attempt and restores them`, async ({ page }) => {
    const { marks } = await setup(page);
    const common = { attemptId: "qa-annotations", status: "SUBMITTED", resultVisible: true, aiEligible: false, evaluations: [], submittedAt: "2026-12-01T10:00:00Z" };
    await page.route(`${qaOrigin}/api/v1/student/${skill}/attempts/qa-annotations**`, r => r.fulfill({ json: skill === "speaking"
      ? { ...common, parts: [{ id: "p1", partNo: 1, questions: [{ id: "q1", questionKey: "q1", prompt: "Describe an activity." }] }], responses: [{ questionKey: "q1", transcript: passage }] }
      : { ...common, attemptOrigin: "SELF_PRACTICE", tasks: [{ taskKey: "t1", taskNo: 1, minWords: 150, promptHtml: "<p>Describe an activity.</p>" }], responses: [{ taskKey: "t1", text: passage, wordCount: 9 }] }
    }));
    await page.goto(`/student/${skill}/attempts/qa-annotations/result`);
    const text = page.locator("[data-vocabulary-selection] p").filter({ hasText: passage }).first();
    await expect(text).toBeVisible(); await selectWord(text, "Resilient");
    const toolbar = page.getByRole("toolbar", { name: "Công cụ văn bản" });
    await toolbar.getByRole("button", { name: "Tô vàng", exact: true }).click();
    await expect.poll(() => marks.length).toBe(1);
    await selectWord(text, "useful");
    await toolbar.getByRole("button", { name: "Ghi chú cho đoạn đã chọn" }).click();
    await page.getByRole("dialog").getByRole("textbox").fill("Ghi chú được lưu theo lượt làm bài");
    await page.getByRole("button", { name: "Lưu ghi chú", exact: true }).click();
    await expect.poll(() => marks.length).toBe(2);
    await page.reload(); await expect(text).toBeVisible();
    await expect.poll(() => page.evaluate(() => CSS.highlights.get("student-mark-yellow")?.size ?? 0)).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => CSS.highlights.get("student-mark-note")?.size ?? 0)).toBeGreaterThan(0);
    expect(marks.every(mark => String(mark.sectionKey).startsWith(`surface:${skill}:`))).toBe(true);
    await page.getByRole("button", { name: "Đánh dấu và ghi chú (2)" }).click();
    await expect(page.getByRole("dialog")).toContainText("Ghi chú được lưu theo lượt làm bài");
  });
}

test("Vocabulary destination picker retries loading, cancels without saving and creates a deck once across save retries", async ({ page }, testInfo) => {
  await setup(page, "EXAM");
  let loadingFails = true, created = 0;
  const saves: Array<Record<string, unknown>> = [];
  await page.route(`${qaOrigin}/api/v1/student/vocabulary`, r => loadingFails
    ? r.fulfill({ status: 503, json: { message: "Chưa tải được danh sách bộ từ." } })
    : r.fulfill({ json: { topics: [], cards: [], summary: { total: 0 } } }));
  await page.route(`${qaOrigin}/api/v1/student/vocabulary/topics`, r => {
    created++; expect(r.request().postDataJSON()).toEqual({ name: "Reading mới" });
    return r.fulfill({ json: { id: "new-deck", name: "Reading mới", cardCount: 0 } });
  });
  await page.route(`${qaOrigin}/api/v1/student/vocabulary/cards`, r => {
    saves.push(r.request().postDataJSON());
    return saves.length === 1 ? r.fulfill({ status: 503, json: { message: "Chưa lưu được từ, hãy thử lại." } })
      : r.fulfill({ json: { id: "saved-card", ...saves.at(-1) } });
  });
  await page.goto("/student/reading/attempts/qa-annotations?mode=exam");
  const text = page.getByText(passage, { exact: true }); await expect(text).toBeVisible();
  const open = async () => { await selectWord(text, "Resilient"); await page.getByRole("toolbar").getByRole("button", { name: "Thêm từ đã chọn vào flashcard" }).click(); };
  await open();
  const picker = page.getByRole("dialog", { name: "Lưu vào bộ từ vựng" });
  await expect(picker).toContainText("Chưa tải được danh sách bộ từ.");
  expect(saves).toHaveLength(0);
  loadingFails = false;
  await picker.getByRole("button", { name: "Tải lại bộ từ" }).click();
  await expect(picker.getByLabel("Tên bộ từ mới")).toBeVisible();
  await picker.getByRole("button", { name: "Hủy", exact: true }).click();
  await expect(picker).toBeHidden(); expect(created).toBe(0); expect(saves).toHaveLength(0);
  await open();
  await picker.getByLabel("Tên bộ từ mới").fill(" Reading mới ");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath("create-deck-mobile.png") });
  await picker.getByRole("button", { name: "Tạo bộ và lưu từ" }).click();
  await expect(picker).toContainText("Chưa lưu được từ, hãy thử lại.");
  await expect(picker.getByLabel("Bộ từ vựng", { exact: true })).toHaveValue("new-deck");
  await picker.getByRole("button", { name: "Lưu từ", exact: true }).click();
  await expect(picker).toBeHidden(); expect(created).toBe(1); expect(saves).toHaveLength(2);
  expect(saves[1]).toMatchObject({ topicId: "new-deck", term: "Resilient", sourceLabel: "Reading · s1", exampleSentence: passage });
});

test("Vocabulary picker remembers the last saved deck, permits changing it and translates before saving", async ({ page }, testInfo) => {
  await setup(page);
  const saves: Array<Record<string, unknown>> = [];
  let lookupFails = true;
  await page.route(`${qaOrigin}/api/v1/student/vocabulary/cards`, r => { saves.push(r.request().postDataJSON()); return r.fulfill({ json: { id: "card", ...saves.at(-1) } }); });
  await page.route(`${qaOrigin}/api/v1/dictionary/lookup**`, r => lookupFails
    ? r.fulfill({ status: 503, json: { message: "Chưa dịch được từ, vui lòng thử lại." } })
    : r.fulfill({ json: { headword: "Resilient", summary: "kiên cường", partOfSpeech: "adjective", meanings: [], ieltsDefinitions: [] } }));
  await page.goto("/student/reading/attempts/qa-annotations?mode=practice");
  const text = page.getByText(passage, { exact: true });
  const open = async () => { await expect(text).toBeVisible(); await selectWord(text, "Resilient"); await page.getByRole("toolbar").getByRole("button", { name: "Thêm từ đã chọn vào flashcard" }).click(); };
  const picker = page.getByRole("dialog", { name: "Lưu vào bộ từ vựng" });
  await open();
  await expect(picker.getByLabel("Bộ từ vựng", { exact: true })).toHaveValue("deck-a");
  await expect(picker.getByRole("button", { name: "Lưu từ", exact: true })).toBeEnabled();
  await picker.getByLabel("Bộ từ vựng", { exact: true }).selectOption("deck-b");
  await picker.getByRole("button", { name: "Lưu từ", exact: true }).click(); await expect(picker).toBeHidden();
  await page.reload(); await open();
  await expect(picker.getByLabel("Bộ từ vựng", { exact: true })).toHaveValue("deck-b");
  await expect(picker.locator("select option").nth(1)).toHaveAttribute("value", "deck-b");
  await picker.getByLabel("Bộ từ vựng", { exact: true }).selectOption("deck-a");
  await picker.getByRole("button", { name: "Hủy", exact: true }).click(); await expect(picker).toBeHidden();
  await open(); await expect(picker.getByLabel("Bộ từ vựng", { exact: true })).toHaveValue("deck-b");
  await picker.getByRole("button", { name: "Dịch từ bằng từ điển" }).click();
  await expect(picker).toContainText("Chưa dịch được từ");
  lookupFails = false;
  await picker.getByRole("button", { name: "Dịch từ bằng từ điển" }).click();
  await expect(picker.getByLabel("Nghĩa", { exact: true })).toHaveValue("kiên cường");
  await page.screenshot({ path: testInfo.outputPath("recent-deck-dictionary-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath("recent-deck-dictionary-mobile.png") });
  await picker.getByRole("button", { name: "Lưu từ", exact: true }).click(); await expect(picker).toBeHidden();
  expect(saves).toHaveLength(2);
  expect(saves[1]).toMatchObject({ term: "Resilient", topicId: "deck-b", meaning: "kiên cường", partOfSpeech: "adjective" });
});

for (const mode of ["PRACTICE", "EXAM"] as const) {
  test(`Vocabulary draft editing in ${mode} preserves edits on retry and saves the edited fields`, async ({ page }, testInfo) => {
    await setup(page, mode);
    const saves: Array<Record<string, unknown>> = [];
    const lookups: string[] = [];
    await page.route(`${qaOrigin}/api/v1/student/vocabulary/cards`, r => {
      saves.push(r.request().postDataJSON());
      return saves.length === 1 ? r.fulfill({ status: 503, json: { message: "Chưa lưu được bản sửa, hãy thử lại." } }) : r.fulfill({ json: { id: "edited-card", ...saves.at(-1) } });
    });
    await page.route(`${qaOrigin}/api/v1/dictionary/lookup**`, r => {
      lookups.push(r.request().url());
      expect(new URL(r.request().url()).searchParams.get("word")).toBe("resourceful");
      return r.fulfill({ json: { summary: "tháo vát", partOfSpeech: "adjective", meanings: [], ieltsDefinitions: [] } });
    });
    await page.goto(`/student/reading/attempts/qa-annotations?mode=${mode.toLowerCase()}`);
    const text = page.getByText(passage, { exact: true }); await expect(text).toBeVisible();
    const open = async () => { await selectWord(text, "Resilient"); await page.getByRole("toolbar").getByRole("button", { name: "Thêm từ đã chọn vào flashcard" }).click(); };
    await open();
    const picker = page.getByRole("dialog", { name: "Lưu vào bộ từ vựng" });
    const term = picker.getByLabel("Từ / cụm từ", { exact: true });
    const meaning = picker.getByLabel("Nghĩa", { exact: true });
    const example = picker.getByLabel("Câu ví dụ", { exact: true });
    await expect(term).toHaveValue("Resilient"); await expect(example).toHaveValue(passage);
    await term.fill("cancelled draft");
    await picker.getByRole("button", { name: "Hủy", exact: true }).click(); await expect(picker).toBeHidden();
    expect(saves).toHaveLength(0);
    await open(); await expect(term).toHaveValue("Resilient");
    await term.fill("   "); await expect(picker.getByRole("button", { name: "Lưu từ", exact: true })).toBeDisabled();
    await term.fill(" resourceful ");
    if (mode === "PRACTICE") {
      await picker.getByRole("button", { name: "Dịch từ bằng từ điển" }).click();
      await expect(meaning).toHaveValue("tháo vát");
    } else await expect(picker.getByRole("button", { name: "Tra từ điển bị khóa trong chế độ thi thật" })).toBeDisabled();
    await meaning.fill(" tháo vát, giỏi xoay xở ");
    await example.fill(" She is a resourceful student. ");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: testInfo.outputPath(`editable-vocabulary-${mode.toLowerCase()}.png`) });
    await picker.getByRole("button", { name: "Lưu từ", exact: true }).click();
    await expect(picker).toContainText("Chưa lưu được bản sửa");
    await expect(term).toHaveValue(" resourceful "); await expect(meaning).toHaveValue(" tháo vát, giỏi xoay xở "); await expect(example).toHaveValue(" She is a resourceful student. ");
    if (mode === "EXAM") { await meaning.fill(""); await example.fill(""); }
    await picker.getByRole("button", { name: "Lưu từ", exact: true }).click(); await expect(picker).toBeHidden();
    await expect(page.getByRole("status")).toContainText("resourceful");
    expect(saves).toHaveLength(2);
    expect(saves[1]).toMatchObject({ term: "resourceful", topicId: "deck-a", meaning: mode === "EXAM" ? null : "tháo vát, giỏi xoay xở", exampleSentence: mode === "EXAM" ? null : "She is a resourceful student.", sourceLabel: "Reading · s1" });
    expect(lookups).toHaveLength(mode === "EXAM" ? 0 : 1);
  });
}

for (const mode of ["PRACTICE", "EXAM"] as const) {
  test(`Vocabulary speaker in ${mode} reads the edited word and respects exam restrictions`, async ({ page }, testInfo) => {
    await page.addInitScript(() => {
      const probe = { calls: [] as Array<{ text: string; lang: string }>, cancellations: 0, current: null as SpeechSynthesisUtterance | null, fail: false };
      Object.assign(window, { vocabularySpeechProbe: probe });
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: {
        cancel: () => { probe.cancellations++; },
        speak: (utterance: SpeechSynthesisUtterance) => {
          probe.current = utterance; probe.calls.push({ text: utterance.text, lang: utterance.lang });
          if (probe.fail) utterance.onerror?.({ error: "audio-busy" } as SpeechSynthesisErrorEvent);
        },
      } });
    });
    await setup(page, mode);
    await page.goto(`/student/reading/attempts/qa-annotations?mode=${mode.toLowerCase()}`);
    const text = page.getByText(passage, { exact: true }); await expect(text).toBeVisible();
    await selectWord(text, "Resilient"); await page.getByRole("toolbar").getByRole("button", { name: "Thêm từ đã chọn vào flashcard" }).click();
    const picker = page.getByRole("dialog", { name: "Lưu vào bộ từ vựng" });
    const term = picker.getByLabel("Từ / cụm từ", { exact: true });
    const calls = () => page.evaluate(() => (window as any).vocabularySpeechProbe.calls);
    const cancellations = () => page.evaluate(() => (window as any).vocabularySpeechProbe.cancellations as number);
    if (mode === "EXAM") {
      await expect(picker.getByRole("button", { name: "Nghe phát âm bị khóa trong chế độ thi thật" })).toBeDisabled();
      await term.fill("resourceful");
      await expect(picker.getByRole("button", { name: "Nghe phát âm bị khóa trong chế độ thi thật" })).toBeDisabled();
      expect(await calls()).toHaveLength(0); expect(await cancellations()).toBe(0);
      return;
    }
    const listen = picker.getByRole("button", { name: "Nghe phát âm", exact: true });
    await term.fill("   "); await expect(listen).toBeDisabled();
    await term.fill(" resourceful "); await listen.click();
    expect(await calls()).toEqual([{ text: "resourceful", lang: "en-US" }]);
    const stop = picker.getByRole("button", { name: "Dừng phát âm", exact: true });
    await expect(stop).toHaveAttribute("aria-pressed", "true");
    let before = await cancellations(); await stop.click(); expect(await cancellations()).toBe(before + 1);
    await listen.click(); before = await cancellations();
    await term.fill("resilience"); expect(await cancellations()).toBe(before + 1); await expect(listen).toBeVisible();
    await listen.click();
    await page.evaluate(() => (window as any).vocabularySpeechProbe.current.onend?.(new Event("end")));
    await expect(listen).toBeVisible();
    await page.evaluate(() => { (window as any).vocabularySpeechProbe.fail = true; });
    await listen.click(); await expect(picker).toContainText("Chưa phát được âm thanh");
    await page.evaluate(() => { (window as any).vocabularySpeechProbe.fail = false; });
    await listen.click(); await expect(stop).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: testInfo.outputPath("vocabulary-speaker-mobile.png") });
    before = await cancellations();
    await picker.getByRole("button", { name: "Hủy", exact: true }).click(); await expect(picker).toBeHidden();
    expect(await cancellations()).toBe(before + 1);
  });
}
