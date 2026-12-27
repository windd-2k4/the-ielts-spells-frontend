import { test, expect, qaOrigin, staffSession, pageOf } from "./fixtures";

test("PW-SUMMARY-LETTERS preview grades the five Foundation Summary letters without publishing", async ({ page }) => {
  await staffSession(page);
  const writes: string[] = [];
  const savedAnswerKeys: string[][] = [];
  const words = ["fast", "isolated", "emotional", "worrying", "many", "hard", "combined", "thorough"];
  const sharedOptions = words.map((text, i) => ({ id: `foundation-option-${i}`, code: String.fromCharCode(65 + i), text }));
  const questions = ["D", "H", "F", "B", "C"].map((code, i) => ({
    id: `foundation-q-${31 + i}`, number: 31 + i, typeFormat: "SUMMARY_COMPLETION", prompt: `Summary blank ${i + 1}`,
    options: [], correctAnswers: [sharedOptions.find(option => option.code === code)!.id], acceptableAnswers: [],
    explanation: `Foundation answer ${code}`, isComplete: true, hasError: false,
  }));
  const multipleQuestions = [24, 25].map(number => ({
    id: `foundation-q-${number}`, number, typeFormat: "MULTIPLE_ANSWERS", prompt: "Which TWO health issues are mentioned?",
    options: ["A", "D", "E"].map(label => ({ id: `q${number}-${label}`, label, text: label === "D" ? "depression" : label === "E" ? "mental state" : "heart problems" })),
    correctAnswers: [`q${number}-D`, `q${number}-E`], explanation: "Choose D and E in either order.", isComplete: true, hasError: false,
  }));
  const draft = {
    id: "8d72896d-cc34-413f-80ed-ce7813fbd64f", title: "FINAL TEST - FOUNDATION | Reading", code: "SUMMARY-REGRESSION",
    skill: "READING", testType: "SINGLE_SKILL", durationMinutes: 20, status: "DRAFT", version: "v1.0", draftRevision: 1,
    createdBy: "11111111-1111-4111-8111-111111111111", updatedAt: "2026-12-11T00:00:00Z", tags: [],
    builderContent: { format: "PASSAGE_3", expectedQuestions: 7, passages: [{
      id: "foundation-passage-3", passageNo: 3, title: "Changes in reading habits", content: "<p>Reading comprehension and digital screens.</p>",
      questionGroups: [{ id: "foundation-summary", title: "Questions 31–35", startQuestionNo: 31, endQuestionNo: 35,
        typeFormat: "SUMMARY_COMPLETION", instructions: "Write the correct letter, A–H.", answerSource: "OPTION_BANK",
        sharedOptions, questions, gapFillTitle: "Studies on digital screen use", gapFillTemplate: "Some [[1]] trends. Understanding was [[2]]. Information was [[3]] to recall. Readers spot [[4]] words and miss [[5]] content.",
      }, { id: "foundation-multiple", title: "Questions 24–25", startQuestionNo: 24, endQuestionNo: 25,
        typeFormat: "MULTIPLE_ANSWERS", instructions: "Choose TWO letters.", requiredAnswerCount: 2,
        questions: multipleQuestions,
      }],
    }] },
  };
  await page.route(`${qaOrigin}/api/v1/admin/test-bank/${draft.id}**`, async route => {
    if (route.request().method() !== "GET") writes.push(route.request().method() + " " + new URL(route.request().url()).pathname);
    if (route.request().method() === "PUT") {
      savedAnswerKeys.push(route.request().postDataJSON().builderContent.passages[0].questionGroups[0].questions.flatMap((question: { correctAnswers: string[] }) => question.correctAnswers));
    }
    await route.fulfill({ json: draft });
  });
  await page.goto(`/test-builder/reading/${draft.id}`);
  await expect(page.getByRole("textbox", { name: "Tên đề Reading" })).toHaveValue(draft.title);
  await page.getByRole("button", { name: "Xem trước", exact: true }).click();
  const preview = page.getByRole("dialog");
  for (const [number, answer] of [[31, " d "], [32, "H"], [33, "F"], [34, "B"], [35, "C"]] as const) {
    await preview.getByRole("textbox", { name: `Trả lời câu ${number}`, exact: true }).fill(answer);
  }
  await preview.getByRole("checkbox", { name: "D. depression", exact: true }).check();
  await preview.getByRole("checkbox", { name: "E. mental state", exact: true }).check();
  await preview.getByRole("button", { name: "Nộp bài xem trước" }).click();
  await expect(preview.getByText("Trả lời đúng", { exact: true })).toHaveCount(7);
  await expect(preview.getByText("Câu trả lời chưa đúng", { exact: true })).toHaveCount(0);
  await preview.getByRole("button", { name: "Đóng xem trước" }).click();
  await page.getByRole("button", { name: "Xem trước", exact: true }).click();
  await preview.getByRole("textbox", { name: "Trả lời câu 31", exact: true }).fill("A");
  await preview.getByRole("button", { name: "Nộp bài xem trước" }).click();
  await expect(preview.getByText("Câu trả lời chưa đúng", { exact: true })).toHaveCount(1);
  await expect(preview.getByText("Chưa trả lời", { exact: true })).toHaveCount(6);
  await preview.getByRole("button", { name: "Đóng xem trước" }).click();
  await page.getByRole("button", { name: "Xem trước", exact: true }).click();
  await preview.getByRole("checkbox", { name: "D. depression", exact: true }).check();
  await preview.getByRole("checkbox", { name: "A. heart problems", exact: true }).check();
  await preview.getByRole("button", { name: "Nộp bài xem trước" }).click();
  await expect(preview.getByText("Trả lời đúng", { exact: true })).toHaveCount(1);
  await expect(preview.getByText("Câu trả lời chưa đúng", { exact: true })).toHaveCount(1);
  await expect(preview.getByText("Chưa trả lời", { exact: true })).toHaveCount(5);
  await preview.getByRole("button", { name: "Đóng xem trước" }).click();
  await page.getByRole("button", { name: "Xem trước", exact: true }).click();
  await preview.getByRole("checkbox", { name: "E. mental state", exact: true }).check();
  await preview.getByRole("checkbox", { name: "D. depression", exact: true }).check();
  await preview.getByRole("button", { name: "Nộp bài xem trước" }).click();
  await expect(preview.getByText("Trả lời đúng", { exact: true })).toHaveCount(2);
  await expect(preview.getByText("Câu trả lời chưa đúng", { exact: true })).toHaveCount(0);
  await preview.getByRole("button", { name: "Đóng xem trước" }).click();
  await expect(page.locator("header").getByText("DRAFT", { exact: true })).toBeVisible();
  expect(writes.every(write => write === `PUT /api/v1/admin/test-bank/${draft.id}`)).toBe(true);
  for (const saved of savedAnswerKeys) expect(saved).toEqual(questions.flatMap(question => question.correctAnswers));
});

test("PW-MGMT-01 anonymous users are redirected from courses to login", async ({ page }) => {
  await page.goto("/courses");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Đăng nhập tài khoản" })).toBeVisible();
});

test("PW-MGMT-02 public staff registration remains unavailable", async ({ page }) => {
  await page.goto("/register");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText("Tài khoản nội bộ được cấp và phân quyền bởi Ban Quản Trị.")).toBeVisible();
});

test("PW-MGMT-03 password toggle and remember-session choice work", async ({ page }) => {
  await page.goto("/login");
  await page.locator("#login-password").fill("qa-password");
  await page.getByRole("button", { name: /Hiện mật khẩu/ }).click();
  await expect(page.locator("#login-password")).toHaveAttribute("type", "text");
  await page.getByLabel("Ghi nhớ đăng nhập").uncheck();
  expect(await page.evaluate(() => localStorage.getItem("ielts-spells-remember-session"))).toBe("false");
});

test("PW-MGMT-04 failed authentication returns an actionable error", async ({ page }) => {
  await page.route(`${qaOrigin}/auth/v1/token**`, route => route.fulfill({ status: 400, json: { error_code: "invalid_credentials", msg: "Invalid login credentials" } }));
  await page.goto("/login");
  await page.locator("#login-email").fill("qa@example.test");
  await page.locator("#login-password").fill("wrong-password");
  await page.getByRole("button", { name: "ĐĂNG NHẬP", exact: true }).click();
  await expect(page.locator('[role="alert"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "ĐĂNG NHẬP", exact: true })).toBeEnabled();
});

test("PW-MGMT-05 reset-password confirmation uses a fixture without sending email", async ({ page }) => {
  await page.route(`${qaOrigin}/auth/v1/recover**`, route => route.fulfill({ json: {} }));
  await page.goto("/forgot-password");
  await page.locator('input[type="email"]').fill("qa@example.test");
  await page.getByRole("button", { name: "Gửi liên kết" }).click();
  await expect(page.getByRole("heading", { name: "Kiểm tra hộp thư" })).toBeVisible();
});

test("PW-MGMT-06 student role cannot open the staff portal", async ({ page }) => {
  await staffSession(page, "student");
  await page.goto("/courses");
  await expect(page.getByRole("heading", { name: "Tài khoản chưa được cấp quyền" })).toBeVisible();
});

test("PW-MGMT-07 empty course list is distinct from an API failure", async ({ page }) => {
  await staffSession(page);
  await page.route(`${qaOrigin}/api/v1/admin/enrollments**`, route => route.fulfill({ json: pageOf([]) }));
  await page.route(`${qaOrigin}/api/v1/admin/courses**`, route => route.fulfill({ json: pageOf([]) }));
  await page.goto("/courses");
  await expect(page.getByText(/Chưa có khóa học|Không tìm thấy khóa học/).first()).toBeVisible();
});

test("PW-MGMT-08 course API failure stays visible and can be retried", async ({ page }) => {
  await staffSession(page);
  await page.route(`${qaOrigin}/api/v1/admin/enrollments**`, route => route.fulfill({ json: pageOf([]) }));
  let fail = true;
  await page.route(`${qaOrigin}/api/v1/admin/courses**`, route => route.fulfill(fail ? { status: 503, json: { message: "QA courses unavailable" } } : { json: pageOf([]) }));
  await page.goto("/courses");
  await expect(page.getByText("QA courses unavailable", { exact: true })).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: /Thử lại/ }).click();
  await expect(page.getByText(/Chưa có khóa học|Không tìm thấy khóa học/).first()).toBeVisible();
});


test("System test assignments need no course and preserve configured instructions and limits", async ({ page }, info) => {
  await staffSession(page, "admin");
  const saved: Record<string, unknown>[] = [];
  const testBank = { id: "global-bank", code: "GLOBAL-1", title: "Kiểm tra toàn học viện", skill: "READING", status: "PUBLISHED", testType: "FULL_TEST", sectionsCount: 3, totalQuestions: 40, durationMinutes: 60, tags: [], publishedVersion: { id: "global-version", versionLabel: "v1", publishedAt: "2026-12-01T00:00:00Z" } };
  await page.route(`${qaOrigin}/api/v1/admin/courses**`, r => r.fulfill({ json: pageOf([]) }));
  await page.route(`${qaOrigin}/api/v1/admin/test-bank**`, r => r.fulfill({ json: pageOf([testBank]) }));
  await page.route(`${qaOrigin}/api/v1/admin/system-test-assignments`, r => {
    if (r.request().method() === "POST") { saved.push(r.request().postDataJSON()); return r.fulfill({ json: { id: "global-assignment", title: testBank.title, skill: "READING", ...saved.at(-1) } }); }
    return r.fulfill({ json: saved.map((item, index) => ({ id: `global-${index}`, title: testBank.title, skill: "READING", archivedAt: null, ...item })) });
  });
  await page.goto("/test-assignments?testId=global-bank&skill=READING");
  await page.getByRole("button", { name: "Thiết lập 1 đề", exact: true }).click();
  await page.getByRole("button", { name: "Đề kiểm tra Toàn bộ học viên · Ghim nổi bật trong Luyện đề.", exact: true }).click();
  await expect(page.getByRole("button", { name: "Quản lý đề kiểm tra toàn hệ thống", exact: true })).toHaveCount(0);
  const panel = page.getByRole("region", { name: "Thiết lập bài giao", exact: true });
  await expect(panel).toContainText("Bao gồm học viên mới");
  await expect(panel.getByLabel("Khóa học / lớp")).toHaveCount(0);
  await panel.getByRole("combobox", { name: "Số lượt làm", exact: true }).selectOption("3");
  await expect(panel).toContainText("Bắt buộc cho đề kiểm tra");
  await panel.getByRole("textbox", { name: "Ghi chú kiểm tra", exact: true }).fill("Không dùng tài liệu. Hoàn thành trước hạn.");
  await panel.getByRole("button", { name: "Giao nhanh Chỉ chọn khóa học và deadline, không gắn với session.", exact: true }).click();
  await expect(panel.getByRole("combobox", { name: "Khóa học / lớp" })).toBeVisible();
  await panel.getByRole("button", { name: "Đề kiểm tra Toàn bộ học viên · Ghim nổi bật trong Luyện đề.", exact: true }).click();
  await expect(panel.getByRole("textbox", { name: "Ghi chú kiểm tra", exact: true })).toHaveValue("Không dùng tài liệu. Hoàn thành trước hạn.");
  await expect(panel.getByRole("combobox", { name: "Số lượt làm", exact: true })).toHaveValue("3");
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.screenshot({ path: info.outputPath("global-check-inline-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("complementary", { name: "Thanh điều hướng quản trị", exact: true })).not.toBeInViewport();
  await expect(panel.getByRole("button", { name: "Đề kiểm tra Toàn bộ học viên · Ghim nổi bật trong Luyện đề.", exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("global-check-inline-mobile.png") });
  await page.setViewportSize({ width: 1366, height: 768 });
  await panel.getByRole("button", { name: "Kiểm tra trước khi giao", exact: true }).click();
  const confirmation = page.getByRole("region", { name: "Xác nhận bài giao", exact: true });
  await expect(confirmation).toContainText("3 lượt");
  await expect(confirmation).toContainText("Toàn bộ học viên");
  await page.screenshot({ path: info.outputPath("global-check-confirmation.png") });
  await confirmation.getByRole("button", { name: "Giao 1 đề", exact: true }).click();
  await expect(page.getByText("Đã giao 1 đề cho toàn bộ học viên.", { exact: true })).toBeVisible();
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ testVersionId: "global-version", maxAttempts: 3, mode: "EXAM", instructions: "Không dùng tài liệu. Hoàn thành trước hạn." });
  expect(saved[0]).not.toHaveProperty("courseId");
});

for (const skill of ["READING", "LISTENING"] as const) {
  test(`System report ${skill} shows the best attempt in a modal and exports all results`, async ({ page }, info) => {
    await staffSession(page, "admin");
    const testBank = { id: "report-bank", code: "REPORT-1", title: `Foundation ${skill}`, skill, status: "PUBLISHED", testType: "FULL_TEST", totalQuestions: 40, durationMinutes: 60, tags: [], publishedVersion: { id: "report-version", versionLabel: "v1" } };
    const assignment = { id: "report-assignment", title: testBank.title, skill, testVersionId: "report-version", closesAt: "2099-12-31T12:00:00Z", maxAttempts: 3, mode: "EXAM", coverImage: { fileUrl: `${qaOrigin}/api/v1/files/report-cover/preview`, altText: "Foundation cover" } };
    const row = { studentId: "report-student", fullName: "Nguyễn Minh Anh", studentCode: "HV-001", attemptsCount: 3, averageScore: 28.33, attemptId: "best-attempt", attemptNo: 2, status: "GRADED", score: 35, maxScore: 40, startedAt: "2026-12-13T09:00:00Z", submittedAt: "2026-12-13T09:42:15Z", durationSeconds: 2535,
      sections: Array.from({ length: skill === "READING" ? 3 : 4 }, (_, index) => ({ sectionNo: index + 1, score: index === 0 ? 8 : 9, maxScore: 10 })), wrongQuestions: [2, 5, 9, 14, 28] };
    let fail = true;
    let detailReads = 0;
    await page.route(`${qaOrigin}/api/v1/admin/courses**`, r => r.fulfill({ json: pageOf([]) }));
    await page.route(`${qaOrigin}/api/v1/admin/test-bank**`, r => r.fulfill({ json: pageOf([testBank]) }));
    await page.route(`${qaOrigin}/api/v1/admin/system-test-assignments`, r => r.fulfill({ json: [assignment] }));
    await page.route(`${qaOrigin}/api/v1/files/report-cover/preview`, r => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="180"><rect width="300" height="180" fill="#f4dce4"/><text x="30" y="90" fill="#8f4458" font-size="28">FOUNDATION</text></svg>' }));
    await page.route(`${qaOrigin}/api/v1/admin/system-test-assignments/report-assignment/results?**`, r => r.fulfill(fail ? { status: 503, json: { message: "Chưa tải được báo cáo kiểm thử" } } : { json: pageOf([row]) }));
    await page.route(`${qaOrigin}/api/v1/admin/system-test-assignments/report-assignment/results.xlsx`, r => r.fulfill({ contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", body: "PK fixture download; workbook contents are checked by the real backend test" }));
    await page.route(`${qaOrigin}/api/v1/admin/students/report-student/learning-insights/attempts/best-attempt`, r => {
      detailReads++;
      return r.fulfill({ json: { id: row.attemptId, title: "Bài làm cao nhất đã lưu", skill, status: "GRADED", origin: "ASSIGNMENT", attemptNo: 2, startedAt: row.startedAt, submittedAt: row.submittedAt, lastActivityAt: row.submittedAt, durationSeconds: 2535, allowedDurationSeconds: 3600, score: 35, maxScore: 40, correctCount: 35, incorrectCount: 5, unansweredCount: 0, sections: [], questions: [] } });
    });
    await page.goto(`/test-assignments?testId=report-bank&skill=${skill}`);
    await page.getByRole("button", { name: "Thiết lập 1 đề", exact: true }).click();
    await page.getByRole("button", { name: "Đề kiểm tra Toàn bộ học viên · Ghim nổi bật trong Luyện đề.", exact: true }).click();
    const history = page.getByRole("region", { name: "Đề kiểm tra đã giao", exact: true });
    await expect(history.getByRole("img", { name: "Foundation cover" })).toBeVisible();
    await history.getByRole("button", { name: "Xem báo cáo", exact: true }).click();
    const modal = page.locator("dialog");
    await expect(modal.getByRole("alert")).toContainText("Chưa tải được báo cáo kiểm thử");
    fail = false;
    await modal.getByRole("button", { name: "Thử lại", exact: true }).click();
    const table = modal.getByRole("table", { name: "Kết quả học viên" });
    await expect(table).toContainText("28.33/40");
    await expect(table).toContainText("35/40");
    await expect(table).toContainText("42:15");
    await expect(table.getByRole("columnheader", { name: skill === "READING" ? "Passage 3" : "Part 4", exact: true })).toBeVisible();
    await expect(table.getByText("28", { exact: true })).toHaveCount(0);
    await table.getByRole("button", { name: "Mở rộng câu sai của Nguyễn Minh Anh" }).click();
    await expect(table.getByText("28", { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`report-${skill}-desktop.png`) });
    const download = page.waitForEvent("download");
    await modal.getByRole("button", { name: "Xuất Excel", exact: true }).click();
    expect((await download).suggestedFilename()).toBe("bao-cao-kiem-tra-report-assignment.xlsx");
    await table.getByRole("button", { name: "Xem bài làm cao nhất", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Bài làm cao nhất đã lưu", exact: true })).toBeVisible();
    expect(detailReads).toBeGreaterThan(0);
    await page.keyboard.press("Escape");
    await expect(table).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: info.outputPath(`report-${skill}-mobile.png`) });
    await modal.getByRole("button", { name: "Đóng báo cáo", exact: true }).click();
    await expect(modal).toHaveCount(0);
    await expect(history.getByRole("button", { name: "Xem báo cáo", exact: true })).toBeFocused();
  });
}

test("PW-DASHBOARD shows current metrics and links to practice codes", async ({ page }) => {
  await staffSession(page);
  await page.route(`${qaOrigin}/api/v1/admin/dashboard**`, route => route.fulfill({ json: {
    updatedAt: new Date().toISOString(), courseFilterOptions: [],
    kpis: { activeStudents: { value: 31, formattedValue: "31" }, pendingGradingCount: { value: 4, formattedValue: "4 bài" } },
    trend: { points: [], benchmarkTargetScore: null },
  } }));
  let egressLoads = 0;
  await page.route(`${qaOrigin}/api/v1/admin/dashboard/egress`, route => {
    egressLoads++;
    if (egressLoads === 3) return route.fulfill({ status: 503, json: { message: "Chưa cấu hình Supabase Usage" } });
    return route.fulfill({ json: {
      remainingGb: egressLoads === 1 ? 243 : 242.165, quotaGb: 250, fetchedAt: new Date().toISOString(),
    } });
  });
  await page.route(`${qaOrigin}/api/v1/admin/library/dashboard`, route => route.fulfill({ json: {
    summary: { resources: 5, tests: 16, media: 20, awaitingReview: 7, inUse: 23 },
    recentResources: [], draftTests: [],
  } }));
  await page.route(`${qaOrigin}/api/v1/admin/test-bank/access-codes/counts`, route =>
    route.fulfill({ json: { total: 12, available: 8 } }));
  await page.route(`${qaOrigin}/api/v1/admin/test-bank/access-codes?**`, route => route.fulfill({ json: pageOf([]) }));
  await page.route(`${qaOrigin}/api/v1/admin/test-bank?**`, route => route.fulfill({ json: pageOf([]) }));
  await page.route(`${qaOrigin}/api/v1/practice-collections`, route => route.fulfill({ json: [] }));
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: /Học viên hoạt động/ })).toContainText("31");
  await expect(page.getByRole("link", { name: /Bài đang chờ chấm/ })).toContainText("4 bài");
  const codes = page.getByRole("link", { name: /Mã mở ngân hàng đề/ });
  await expect(codes).toContainText("12 mã");
  await expect(codes).toContainText("8 mã còn hạn");
  await expect(page.getByText("Đang sử dụng", { exact: true }).locator("..")).toContainText("23");
  await expect(page.getByText("Chờ rà soát", { exact: true }).locator("..")).toContainText("7");
  const egress = page.getByRole("button", { name: /Egress còn lại/ });
  await expect(egress).toContainText("243 GB");
  await egress.click();
  await expect(egress).toContainText("242,165 GB");
  await egress.click();
  await expect(egress).toContainText("Chưa cấu hình Supabase Usage");
  await expect(egress).toContainText("—");
  await page.getByRole("button", { name: "Làm mới dữ liệu" }).click();
  await expect(egress).toContainText("242,165 GB");
  for (const [width, height] of [[1366, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.allSettled(document.getAnimations().filter(animation => animation instanceof CSSTransition)
        .map(animation => animation.finished));
    });
    await page.screenshot({ path: `test-results/dashboard/${width}.png` });
  }
  await codes.click();
  await expect(page.getByRole("dialog", { name: "Mã mở ngân hàng đề" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
