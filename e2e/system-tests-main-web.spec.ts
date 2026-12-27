import { test, expect, qaOrigin, staffSession, pageOf } from "./fixtures";

test("System checks are pinned, display instructions and start an assignment instead of self practice", async ({ page }, info) => {
  await staffSession(page, "student");
  let exhausted = false;
  const calls: string[] = [];
  const practiceDurations: string[] = [];
  await page.route(`${qaOrigin}/api/v1/**`, route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith("/practice-access")) return route.fulfill({ json: { hasAccess: true, className: "QA", expiresAt: null } });
    if (path.endsWith("/practice-collections")) return route.fulfill({ json: [] });
    if (path.endsWith("/system-test-assignments")) return route.fulfill({ json: [{
      id: "global-check", testVersionId: "v1", title: "Kiểm tra đầu tháng", skill: "READING", instructions: "Làm bài độc lập. Không dùng tài liệu.",
      mode: "PRACTICE", opensAt: null, closesAt: "2099-12-31T12:00:00Z", maxAttempts: 2, durationMinutes: 60,
      showResultAfterSubmit: true, archivedAt: null, attemptsCount: exhausted ? 2 : 0, activeAttemptId: null,
    }] });
    if (path.endsWith("/assignments/global-check/attempts")) { calls.push(path); return route.fulfill({ json: { attemptId: "global-attempt" } }); }
    if (path.endsWith("/catalog/v2/attempts")) { practiceDurations.push(url.searchParams.get("durationMinutes") ?? ""); return route.fulfill({ json: { attemptId: "practice-attempt" } }); }
    if (path.endsWith("/attempts/practice-attempt") || path.endsWith("/attempts/practice-attempt/resume")) return route.fulfill({ json: { attemptId: "practice-attempt", title: "Đề tự luyện khác", testVersionId: "v2", attemptOrigin: "SELF_PRACTICE", status: "IN_PROGRESS", timerMode: "PRACTICE", remainingSeconds: 900, sections: [], responses: [], annotations: [] } });
    if (path.endsWith("/attempts/practice-attempt/pause")) return route.fulfill({ status: 204, body: "" });
    if (path.endsWith("/files/global-cover/preview")) return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="#eee3d4"/><path d="M200 250V50L350 130V250" fill="#a48b6b"/></svg>' });
    if (path.endsWith("/practice-tests")) {
      const item = { testId: "t1", testVersionId: "v1", code: "CHECK-1", title: "Kiểm tra đầu tháng", skill: "READING", testType: "FULL_TEST", format: "FULL_TEST", durationMinutes: 60, sectionsCount: 3, totalItems: 40, questionTypes: ["TRUE_FALSE_NOT_GIVEN"], tags: [], coverImage: { fileUrl: `${qaOrigin}/api/v1/files/global-cover/preview`, altText: "Ảnh đề kiểm tra" }, publishedAt: "2026-12-01T00:00:00Z", attemptsCount: exhausted ? 2 : 0, activeAttemptId: null, lastScore: null, deliveryReady: true,
        systemTest: { id: "global-check", maxAttempts: 2, mode: "PRACTICE", closesAt: "2099-12-31T12:00:00Z", instructions: "Làm bài độc lập. Không dùng tài liệu." } };
      return route.fulfill({ json: pageOf([item, { ...item, testId: "t2", testVersionId: "v2", title: "Đề tự luyện khác", systemTest: null, attemptsCount: 0 }]) });
    }
    if (path.endsWith("/access-plan")) return route.fulfill({ json: { plan: "BASIC" } });
    if (path.includes("/notifications")) return route.fulfill({ json: [] });
    if (path.endsWith("/portal/overview")) return route.fulfill({ json: { profile: { id: "qa", fullName: "New learner", learningSetupComplete: true }, metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [] } });
    if (path.includes("/portal/preferences")) return route.fulfill({ json: {} });
    if (path.endsWith("/journey/refresh")) return route.fulfill({ json: { profile: { recommendations: [] }, graph: { components: [] } } });
    if (path.endsWith("/attempts/global-attempt") || path.endsWith("/attempts/global-attempt/resume")) return route.fulfill({ json: { attemptId: "global-attempt", title: "Kiểm tra đầu tháng", testVersionId: "v1", status: "IN_PROGRESS", timerMode: "EXAM", remainingSeconds: 3600, sections: [], responses: [], annotations: [] } });
    throw new Error(`Unconfigured system-check fixture ${path}`);
  });
  await page.goto("/student/practice?skill=READING&collection=ALL_TESTS");
  const catalog = page.locator('[aria-label="Danh sách đề Reading"]');
  const pinned = catalog.getByRole("article").filter({ has: page.getByRole("heading", { name: "Kiểm tra đầu tháng", exact: true }) });
  await expect(catalog.getByRole("heading")).toHaveText(["Kiểm tra đầu tháng", "Đề tự luyện khác"]);
  await expect(page.getByRole("region", { name: "Đề kiểm tra toàn hệ thống" })).toHaveCount(0);
  await expect(pinned).toContainText("Không dùng tài liệu");
  await expect(pinned).not.toContainText("Hạn làm:");
  await expect(pinned).not.toContainText("lượt đã dùng");
  const badge = pinned.getByText("Đề kiểm tra", { exact: true });
  const cover = pinned.getByRole("img", { name: "Ảnh đề kiểm tra", exact: true });
  await expect(cover).toBeVisible();
  const badgeBox = await badge.boundingBox();
  const coverBox = await cover.boundingBox();
  expect(badgeBox).not.toBeNull();
  expect(coverBox).not.toBeNull();
  expect(badgeBox!.y).toBeGreaterThanOrEqual(coverBox!.y);
  expect(badgeBox!.y + badgeBox!.height).toBeLessThanOrEqual(coverBox!.y + coverBox!.height);
  const ordinary = catalog.getByRole("article").filter({ has: page.getByRole("heading", { name: "Đề tự luyện khác", exact: true }) });
  await ordinary.getByRole("button", { name: "Bắt đầu", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Chọn cách luyện", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Luyện tập có hướng dẫn/ })).not.toHaveAttribute("aria-disabled", "true");
  await expect(page.getByLabel("Thời gian làm bài")).toHaveValue("");
  await page.getByLabel("Thời gian làm bài").selectOption("15");
  await page.getByRole("button", { name: "Bắt đầu làm bài" }).click();
  await expect(page).toHaveURL(/reading\/attempts\/practice-attempt/);
  expect(practiceDurations).toEqual(["15"]);
  await page.goto("/student/practice?skill=READING&collection=ALL_TESTS");
  await page.screenshot({ path: info.outputPath("system-check-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(pinned.getByRole("button", { name: "Bắt đầu", exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("system-check-mobile.png") });
  await pinned.getByRole("button", { name: "Bắt đầu", exact: true }).click();
  await expect(page).toHaveURL(/reading\/attempts\/global-attempt\?mode=exam/);
  expect(calls).toEqual(["/api/v1/student/reading/assignments/global-check/attempts"]);
  exhausted = true;
  await page.goto("/student/practice?skill=READING&collection=ALL_TESTS");
  await expect(pinned.getByRole("button", { name: "Đã hết lượt" })).toBeDisabled();
  await page.reload();
  await expect(pinned).toContainText("2 lượt đã thi");
});
