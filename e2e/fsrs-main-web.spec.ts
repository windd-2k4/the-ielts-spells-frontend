import { test, expect, qaOrigin, staffSession } from "./fixtures";
import type { VocabularyReviewRating, VocabularyStudyCard, VocabularyCard } from "../packages/contracts/src/vocabulary";

const topicId = "22222222-2222-4222-8222-222222222222";
const now = "2026-12-11T03:00:00Z";
const ratings: VocabularyReviewRating[] = ["AGAIN", "HARD", "GOOD", "EASY"];
test.beforeEach(async ({ page }) => {
  await page.route(`${qaOrigin}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
  await page.route(`${qaOrigin}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
  await page.route(`${qaOrigin}/api/v1/student/portal/overview`, r => r.fulfill({ json: {
    profile: { id: "11111111-1111-4111-8111-111111111111", fullName: "QA Student", learningSetupComplete: true },
    metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [],
  } }));
  await page.route(`${qaOrigin}/api/v1/student/portal/preferences`, r => r.fulfill({ json: { language: "vi", defaultPracticeSkill: "READING" } }));
});
const oldCard = (id: string, term: string): VocabularyCard => ({
  id, topicId, term, meaning: "kiên cường", exampleSentence: "She remained resilient in difficult times.",
  note: "Ghi chú cũ vẫn còn", partOfSpeech: "adjective", sourceLabel: "Listening · Part 1", masteryStatus: "MASTERED",
  createdAt: "2020-01-01T00:00:00Z", lastReviewedAt: "2020-01-02T00:00:00Z",
});
const studyCard = (card: VocabularyCard, state: "NEW" | "REVIEW" = "NEW"): VocabularyStudyCard => ({
  card, state, reviewCount: state === "NEW" ? 0 : 4, stability: state === "NEW" ? null : 10,
  difficulty: state === "NEW" ? null : 5, retrievability: state === "NEW" ? null : .9,
  dueAt: state === "NEW" ? null : now,
  options: ratings.map((rating, i) => ({ rating, dueAt: new Date(Date.parse(now) + [60_000, 330_000, 600_000, 16 * 86400_000][i]).toISOString() })),
});

test("FSRS review requires recall, preserves legacy cards, retries once and finishes without cycling", async ({ page }, testInfo) => {
  await staffSession(page, "student");
  const cards = ["Resilient", "Adaptable", "Persistent", "Confident"].map((term, i) => oldCard(`card-${i}`, term));
  const queue = cards.map((card, i) => studyCard(card, i === 0 ? "REVIEW" : "NEW"));
  await page.route(`${qaOrigin}/api/v1/student/vocabulary`, r => r.fulfill({ json: {
    summary: { total: 5, notLearned: 1, familiar: 0, mastered: 4 },
    topics: [{ id: topicId, name: "Từ vựng cũ", cardCount: 5, masteredCount: 4 }],
    cards: [...cards, { ...oldCard("missing", "Untranslated"), meaning: null }],
  } }));
  await page.route(`${qaOrigin}/api/v1/student/vocabulary/study**`, r => r.fulfill({ json: {
    desiredRetention: .9, dailyNewLimit: 20, newRemainingToday: 20, dueCount: queue.some(c => c.state === "REVIEW") ? 1 : 0,
    newCount: queue.filter(c => c.state === "NEW").length, missingMeaningCount: 1,
    nextDueAt: "2026-12-11T03:01:00Z", serverNow: now, cards: queue,
  } }));
  const bodies: Array<{ reviewId: string; rating: VocabularyReviewRating; expectedReviewCount: number }> = [];
  await page.route(`${qaOrigin}/api/v1/student/vocabulary/cards/*/reviews`, async r => {
    const body = r.request().postDataJSON(); bodies.push(body);
    if (bodies.length === 1) {
      await new Promise(resolve => setTimeout(resolve, 300));
      return r.fulfill({ status: 503, json: { message: "Mạng gián đoạn. Hãy thử lại." } });
    }
    const item = queue.shift()!;
    return r.fulfill({ json: { ...item, reviewCount: item.reviewCount + 1, dueAt: item.options.find(o => o.rating === body.rating)!.dueAt } });
  });
  await page.goto(`/student/flashcards?study=${topicId}`);
  await expect(page.getByRole("heading", { name: "Resilient", exact: true })).toBeVisible();
  await expect(page.getByText("Mục tiêu ghi nhớ 90%", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Quên/ })).toBeDisabled();
  await page.keyboard.press("1");
  expect(bodies).toHaveLength(0);
  await page.keyboard.press("Space");
  const again = page.getByRole("button", { name: /Quên/ });
  await expect(again).toBeEnabled();
  await expect(page.getByText("1 từ chưa có nghĩa", { exact: false })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("fsrs-desktop.png") });
  await again.click();
  await expect(again).toBeDisabled();
  await page.keyboard.press("1");
  await expect(page.getByRole("alert").filter({ hasText: "Mạng gián đoạn" })).toBeVisible();
  expect(bodies).toHaveLength(1);
  await again.click();
  await expect(page.getByRole("heading", { name: "Adaptable", exact: true })).toBeVisible();
  expect(bodies[1].reviewId).toBe(bodies[0].reviewId);
  expect(bodies[1].expectedReviewCount).toBe(4);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Xem nghĩa của từ" }).click();
  await page.screenshot({ path: testInfo.outputPath("fsrs-mobile.png") });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.screenshot({ path: testInfo.outputPath("fsrs-dark.png") });
  await page.keyboard.press("2");
  await expect(page.getByRole("heading", { name: "Persistent", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Xem nghĩa của từ" }).click();
  await page.keyboard.press("3");
  await expect(page.getByRole("heading", { name: "Confident", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Xem nghĩa của từ" }).click();
  await page.keyboard.press("4");
  await expect(page.getByRole("heading", { name: "Đã hoàn thành lượt ôn" })).toBeVisible();
  expect(bodies.slice(1).map(b => b.rating)).toEqual(ratings);
  await page.getByRole("button", { name: "Tải lượt đến hạn" }).click();
  await expect(page.getByRole("button", { name: "Xem nghĩa của từ" })).toBeHidden();
  await page.getByRole("button", { name: "Từ vựng cũ" }).click();
  await expect(page).toHaveURL(/\/student\/flashcards$/);
  await expect(page.getByRole("cell", { name: "Resilient adjective", exact: false })).toBeVisible();
  await expect(page.getByText("Ghi chú cũ vẫn còn").first()).toBeVisible();
});

test("FSRS queue failures stay errors and an empty daily allowance does not show fake cards", async ({ page }) => {
  await staffSession(page, "student");
  await page.route(`${qaOrigin}/api/v1/student/vocabulary`, r => r.fulfill({ json: {
    summary: { total: 0, notLearned: 0, familiar: 0, mastered: 0 }, topics: [], cards: [],
  } }));
  let failing = true;
  await page.route(`${qaOrigin}/api/v1/student/vocabulary/study**`, r => failing
    ? r.fulfill({ status: 503, json: { message: "Chưa tải được thẻ đến hạn." } })
    : r.fulfill({ json: { desiredRetention: .9, dailyNewLimit: 20, newRemainingToday: 0, dueCount: 0, newCount: 8, missingMeaningCount: 0,
      nextDueAt: "2026-12-12T03:00:00Z", serverNow: now, cards: [] } }));
  await page.goto(`/student/flashcards?study=${topicId}`);
  await expect(page.getByRole("heading", { name: "Chưa tải được phiên học" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hiện chưa có thẻ cần ôn" })).toBeHidden();
  failing = false;
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hiện chưa có thẻ cần ôn" })).toBeVisible();
  await expect(page.getByText(/Đã đạt giới hạn từ mới hôm nay/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Xem nghĩa của từ" })).toBeHidden();
});
