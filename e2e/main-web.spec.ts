import { test, expect, qaOrigin, staffSession, silentWav } from "./fixtures";

for (const skill of ["reading", "listening", "speaking", "writing"] as const) {
  test(`Vocabulary selection in ${skill} review saves context and retries errors`, async ({ page }, testInfo) => {
    await staffSession(page, "student");
    if (skill === "speaking") {
      await page.route(`${qaOrigin}/api/v1/student/ai/usage`, route => route.fulfill({
        json: { requestsToday: 0, reservedTokensToday: 0, activeRequests: 0, dailyRequestLimit: 20, dailyTokenLimit: 20000, concurrencyLimit: 2 },
      }));
    }
    await page.route(`${qaOrigin}/api/v1/student/vocabulary`, r => r.fulfill({ json: { topics: [{ id: "deck-selected", name: "Bộ từ đã chọn", cardCount: 0 }], cards: [], summary: { total: 0 } } }));
    await page.route(`${qaOrigin}/api/v1/student/attempts/qa-vocabulary/annotations`, r => r.fulfill({ json: [] }));
    await page.route(`${qaOrigin}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
    await page.route(`${qaOrigin}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
    await page.route(`${qaOrigin}/api/v1/student/portal/overview`, r => r.fulfill({ json: {
      profile: { id: "qa-student", fullName: "QA Student", learningSetupComplete: true }, metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [],
    } }));
    await page.route(`${qaOrigin}/api/v1/student/portal/preferences`, r => r.fulfill({ json: { language: "vi", defaultPracticeSkill: "READING" } }));
    const text = "We suggest you bring a hat because the open area does not have much shade.";
    const section = { key: "s1", sectionNo: 1, title: "Part 1", contentHtml: `<p>${text}</p>`, questionGroups: [] };
    const common = { attemptId: "qa-vocabulary", status: "SUBMITTED", resultVisible: true, aiEligible: false, evaluations: [], responses: [], submittedAt: "2026-12-01T10:00:00Z" };
    await page.route(`${qaOrigin}/api/v1/student/${skill}/attempts/qa-vocabulary**`, r => {
      const result = skill === "speaking" ? { ...common,
        parts: [{ id: "p1", partNo: 1, questions: [{ id: "q1", questionKey: "q1", prompt: "Describe an outdoor activity." }] }],
        responses: [{ questionKey: "q1", transcript: text }] }
        : skill === "writing" ? { ...common, attemptOrigin: "SELF_PRACTICE",
          tasks: [{ taskKey: "t1", taskNo: 1, minWords: 150, promptHtml: "<p>Describe an activity.</p>", sampleBand8Answer: `<p>${text}</p>` }],
          responses: [{ taskKey: "t1", text, wordCount: 16 }] }
        : r.request().url().endsWith("/result") ? { ...common, questions: [] }
        : { ...common, title: "QA vocabulary", sections: [section], annotations: [] };
      return r.fulfill({ json: result });
    });
    const payloads: Array<{ term: string; exampleSentence: string; sourceLabel: string }> = [];
    await page.route(`${qaOrigin}/api/v1/student/vocabulary/cards`, async r => {
      payloads.push(r.request().postDataJSON());
      if (payloads.length === 1) return r.fulfill({ status: 503, json: { message: "Chưa lưu được từ, vui lòng thử lại." } });
      return r.fulfill({ json: { id: "card1", ...payloads.at(-1) } });
    });
    await page.goto(`/student/${skill}/attempts/qa-vocabulary/${skill === "reading" || skill === "listening" ? "explanations" : "result"}`);
    const root = page.locator("[data-vocabulary-selection]").filter({ hasText: "We suggest" }).first();
    await expect(root.locator("p").filter({ hasText: "We suggest" }).first()).toBeVisible();
    const selectTerm = () => root.evaluate(element => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const start = node.textContent?.indexOf("bring a hat") ?? -1;
        if (start < 0) continue;
        const range = document.createRange();
        range.setStart(node, start); range.setEnd(node, start + "bring a hat".length);
        const selection = window.getSelection()!;
        selection.removeAllRanges(); selection.addRange(range);
        document.dispatchEvent(new Event("selectionchange"));
        break;
      }
    });
    await selectTerm();
    const save = page.getByRole("button", { name: "Thêm từ đã chọn vào flashcard", exact: true });
    await expect(save).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`${skill}-vocabulary-desktop.png`) });
    await save.click();
    const picker = page.getByRole("dialog", { name: "Lưu vào bộ từ vựng" });
    await picker.getByLabel("Bộ từ vựng", { exact: true }).selectOption("deck-selected");
    const confirmSave = picker.getByRole("button", { name: "Lưu từ", exact: true });
    await confirmSave.click();
    await expect(page.getByRole("alert").filter({ hasText: "Chưa lưu được từ" })).toBeVisible();
    await expect(confirmSave).toBeEnabled();
    await confirmSave.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Đã lưu “bring a hat”" })).toBeVisible();
    expect(payloads).toHaveLength(2);
    expect(payloads[1]).toMatchObject({ term: "bring a hat", topicId: "deck-selected" });
    expect(payloads[1].exampleSentence).toContain(text);
    expect(payloads[1].sourceLabel.toLowerCase()).toContain(skill);
    await expect(save).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await root.locator("p").filter({ hasText: "We suggest" }).first().scrollIntoViewIfNeeded();
    await selectTerm();
    await expect(save).toBeVisible();
    const bounds = await page.getByRole("toolbar", { name: "Công cụ văn bản" }).boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
    await page.screenshot({ path: testInfo.outputPath(`${skill}-vocabulary-mobile.png`) });
    await page.keyboard.press("Escape");
    await expect(save).toBeHidden();
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await selectTerm();
    await expect(save).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`${skill}-vocabulary-dark.png`) });
  });
}

for (const kind of ["legacy", "structured", "summary"]) {
test(`PW-FLOW-16-20 ${kind} drag, click, replace, clear and persist`, async ({ page }, testInfo) => {
  const structured = kind !== "legacy";
  const isSummary = kind === "summary";
  await staffSession(page, "student");
  const choices = ["a short paragraph", "a picture", "the answers", "the competition rules", "the papers", "a title", "your prize"];
  const instructions = "Complete the flow-chart below. Choose FIVE correct letters, A–G, next to questions 16–20.";
  const group = { key: "flow", title: "Questions 16–20", typeFormat: isSummary ? "SUMMARY_COMPLETION" : "FLOW_CHART_COMPLETION",
    instructions: structured ? instructions : instructions + " " + choices.map((text, index) => `${String.fromCharCode(65 + index)} ${text}`).join(" "),
    answerConfig: { gapFillTitle: "Baytown Gazette competition", gapFillTemplate: "Buy the Baytown Gazette and check [[1]]\n↓\nCut out and complete the form\n↓\nChoose [[2]]\n↓\nPut [[3]] on the back\n↓\nAdd [[4]] on a separate sheet\n↓\nSecure [[5]] and submit your entry" },
    sharedOptions: structured ? choices.map((text, index) => ({ key: `opt${index}`, code: String.fromCharCode(65 + index), text })) : [], questions: [16, 17, 18, 19, 20].map(number => ({ key: `q${number}`, number, typeFormat: "FLOW_CHART_COMPLETION", prompt: "", maxScore: 1, options: [] })) };
  const attempt = { attemptId: "qa-flow", testVersionId: "flow-version", title: "QA Baytown flow chart", status: "IN_PROGRESS", remainingSeconds: 1800,
    sections: [{ key: "s2", sectionNo: 2, title: "Section 2", contentHtml: "<p>QA transcript</p>", audioMode: "FULL_AUDIO", audioUrl: "/audio/qa-full", questionGroups: [group] }], responses: [] as unknown[], annotations: [], showResultAfterSubmit: true };
  const correct = ["D", "B", "F", "A", "E"];
  const expectedValues = isSummary ? correct.map(code => "opt" + (code.charCodeAt(0) - 65)) : correct;
  await page.route(`${qaOrigin}/api/v1/student/access-plan`, route => route.fulfill({ json: { plan: "BASIC", weeklyLimit: 0, weeklyUsed: 0 } }));
  await page.route(`${qaOrigin}/api/v1/audio/qa-full`, route => route.fulfill({ contentType: "audio/wav", body: silentWav() }));
  await page.route(`${qaOrigin}/api/v1/student/notifications**`, route => route.fulfill({ json: route.request().url().includes("preferences") ? {} : [] }));
  await page.route(`${qaOrigin}/api/v1/student/listening/attempts/qa-flow**`, async route => {
    if (route.request().url().endsWith("/result")) return route.fulfill({ json: { resultVisible: true, questions: group.questions.map((question, index) => ({ questionKey: question.key, questionNo: question.number, correct: true, score: 1, maxScore: 1, correctAnswers: [correct[index]], explanation: "QA explanation", evidenceSpans: [] })) } });
    if (route.request().url().endsWith("/responses")) {
      // The real endpoint upserts a delta; it does not replace every saved answer.
      const merged = new Map((attempt.responses as Array<{ questionKey: string }>).map(item => [item.questionKey, item]));
      for (const item of route.request().postDataJSON().responses as Array<{ questionKey: string }>) merged.set(item.questionKey, item);
      attempt.responses = [...merged.values()];
    }
    return route.fulfill({ json: attempt });
  });
  await page.goto("/student/listening/attempts/qa-flow?mode=exam");
  await page.getByRole("button", { name: "Bắt đầu làm bài & Phát Audio", exact: true }).click();
  if (!isSummary) await expect(page.locator("[data-flow-step]")).toHaveCount(6);
  const bank = page.getByRole("group", { name: "Danh sách lựa chọn", exact: true });
  await expect(bank.getByRole("button")).toHaveCount(7);
  const choice = (code: string) => bank.getByRole("button", { name: isSummary ? choices[code.charCodeAt(0) - 65] : new RegExp("^" + code + "\\.") });
  await choice("D").click();
  await page.getByRole("button", { name: "Điền đáp án câu 16", exact: true }).click();
  await expect(choice("D")).toBeDisabled();
  await choice("B").dragTo(page.getByRole("button", { name: "Điền đáp án câu 17", exact: true }));
  await expect(page.getByRole("button", { name: "Câu 17: a picture", exact: true })).toBeVisible();
  await choice("F").dragTo(page.getByRole("button", { name: "Câu 17: a picture", exact: true }));
  await expect(choice("B")).toBeEnabled();
  await page.getByRole("button", { name: "Xóa đáp án câu 17", exact: true }).click();
  await expect(choice("F")).toBeEnabled();
  await choice("B").dragTo(page.getByRole("button", { name: "Điền đáp án câu 17", exact: true }));
  for (const [code, number] of [["F", 18], ["A", 19], ["E", 20]] as const) {
    await choice(code).click();
    await page.getByRole("button", { name: `Điền đáp án câu ${number}`, exact: true }).click();
  }
  await expect.poll(() => attempt.responses.length).toBe(5);
  const saved = attempt.responses as Array<{ questionKey: string; answer: { value: string } }>;
  for (let index = 0; index < 5; index++) expect(saved.find(item => item.questionKey === `q${index + 16}`)?.answer.value).toBe(expectedValues[index]);
  await page.reload();
  await page.getByRole("button", { name: "Bắt đầu làm bài & Phát Audio", exact: true }).click();
  await expect(page.getByRole("button", { name: "Câu 16: the competition rules", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Câu 16: the competition rules", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("flow-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Xóa đáp án câu 20", exact: true }).click();
  await choice("E").focus();
  await choice("E").press("Enter");
  await page.getByRole("button", { name: "Điền đáp án câu 20", exact: true }).press("Enter");
  await expect(page.getByRole("button", { name: "Câu 20: the papers", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Câu 16: the competition rules", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("flow-mobile.png") });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.setViewportSize({ width: 1366, height: 768 });
  attempt.status = "GRADED";
  await page.goto("/student/listening/attempts/qa-flow/explanations");
  if (!isSummary) {
    await expect(page.locator("[data-flow-step]")).toHaveCount(6);
    await expect(page.getByRole("complementary", { name: "Danh sách lựa chọn" }).locator(":scope > div")).toHaveCount(7);
  }
});
}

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
      key: `section-${no}`, sectionNo: no, title: `QA Section ${no}`, contentHtml: `<p>Câu ${no} · 01:13 (mốc theo Section ${no})<br>Evidence from section ${no}.</p>`,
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
    await page.route(`${qaOrigin}/api/v1/qa/*.wav`, async route => { audioRequests.push(new URL(route.request().url()).pathname); if (route.request().url().includes("part2")) await new Promise(resolve => setTimeout(resolve, 600)); await route.fulfill({ contentType: "audio/wav", body: wav }); });
    await page.goto("/student/listening/attempts/qa-review/explanations");
    await expect(page.getByRole("heading", { name: "QA Listening Review", exact: true })).toBeVisible();
    await expect.poll(() => audioRequests.length).toBeGreaterThan(0);
    expect(audioRequests[0]).toBe(separate || mode === "PER_PART" ? "/api/v1/qa/part1.wav" : "/api/v1/qa/full.wav");
    await expect.poll(() => page.locator("audio").evaluate((audio: HTMLAudioElement) => audio.readyState)).toBeGreaterThanOrEqual(1);
    await page.getByRole("button", { name: "Xem giải thích câu 1", exact: true }).first().click();
    await expect.poll(() => page.locator("audio").evaluate((audio: HTMLAudioElement) => Math.floor(audio.currentTime))).toBeGreaterThanOrEqual(separate ? 73 : 120);
    await page.getByRole("navigation", { name: "Chọn phần bài thi" }).getByRole("button", { name: "Part 2", exact: true }).click();
    await expect(page.getByText("Question in section 2", { exact: true })).toBeVisible();
    if (separate || mode === "PER_PART") await expect.poll(() => audioRequests.at(-1)).toBe("/api/v1/qa/part2.wav");
    await page.getByRole("button", { name: "Xem giải thích câu 2", exact: true }).first().click();
    await expect.poll(() => page.locator("audio").evaluate((audio: HTMLAudioElement) => Math.floor(audio.currentTime))).toBeGreaterThanOrEqual(separate ? 73 : 120);
    await expect(page.locator("mark[data-evidence-mark]")).toContainText("Evidence from section 2.");
    await expect(page.locator("[data-source-timing-label]")).toBeHidden();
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

test("PW-STUDENT-VISIT counts a direct review visit and throttles repeated interactions", async ({ page }) => {
  await staffSession(page, "student");
  let visits = 0;
  await page.route(`${qaOrigin}/api/v1/student/portal/visit`, route => {
    expect(route.request().method()).toBe("POST");
    visits++;
    return route.fulfill({ status: 204 });
  });
  await page.route(`${qaOrigin}/api/v1/student/access-plan`, route => route.fulfill({ json: { plan: "BASIC" } }));
  await page.route(`${qaOrigin}/api/v1/student/notifications**`, route => route.fulfill({ json: [] }));
  await page.route(`${qaOrigin}/api/v1/student/attempts/qa-visit/annotations`, route => route.fulfill({ json: [] }));
  await page.route(`${qaOrigin}/api/v1/student/reading/attempts/qa-visit**`, route => route.fulfill({ json: {
    attemptId: "qa-visit", status: "SUBMITTED", title: "QA Visit", resultVisible: true, questions: [],
    sections: [{ key: "s1", sectionNo: 1, title: "Review", contentHtml: "<p>Sample passage</p>", questionGroups: [] }],
    annotations: [], responses: [],
  } }));
  await page.goto("/student/reading/attempts/qa-visit/explanations");
  await expect.poll(() => visits).toBe(1);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByText("Sample passage", { exact: true }).first()).toBeVisible();
  expect(visits).toBe(1);
});
