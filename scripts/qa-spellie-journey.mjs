// Defaults to named browser fixtures. JOURNEY_QA_REAL=true forwards to the disposable Spring/PG harness.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const { chromium } = await import(
  pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
);
const real = process.env.JOURNEY_QA_REAL === "true";
const output = `D:/KLTN/artifacts/spellie-journey/${real ? "real" : "redesign"}`;
await mkdir(output, { recursive: true });
const ready = real
  ? JSON.parse(
      await readFile("D:/KLTN/artifacts/adaptive-studio/ready.json", "utf8"),
    )
  : { learnerId: "00000000-0000-4000-8000-000000000001" };
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
let supabaseUrl;
for (const file of [
  "apps/main-web/.env.local",
  "apps/management-web/.env.local",
]) {
  try {
    supabaseUrl ||= (await readFile(file, "utf8")).match(
      /^(?:NEXT_PUBLIC|VITE)_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m,
    )?.[1];
  } catch {}
}
assert(supabaseUrl);
const storageKey = `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
const components = [
  ["reading.main-idea", "Xác định ý chính"],
  ["reading.multiple", "Chọn nhiều đáp án"],
  ["reading.detail", "Tìm vị trí thông tin"],
  ["reading.diagram", "Điền nhãn sơ đồ"],
  ["reading.tfng", "Đúng / Sai / Không có thông tin"],
  ["reading.unknown", "Nhận diện quan điểm tác giả"],
].map(([code, name]) => ({
  code,
  name,
  description: `Theo dõi ${name.toLowerCase()} từ bằng chứng Reading.`,
  skill: "READING",
  active: true,
}));
const states = components
  .slice(0, 5)
  .map((c, i) => ({
    componentCode: c.code,
    componentName: c.name,
    skill: "READING",
    masteryProbability: [0.68, 0.32, 0.4, 0.52, 0.83][i],
    confidence: 0.4,
    evidenceCount: 4,
    correctCount: 2,
    modelVersion: "weighted-average-v1",
    lastEvidenceAt: "2026-12-04T07:00:00Z",
  }));
const recommendation = {
  id: id(2),
  componentCode: components[1].code,
  title: "Luyện chọn nhiều đáp án",
  reason:
    "Kiến thức này có mức thành thạo thấp nhất dưới ngưỡng trong bằng chứng đã lưu.",
  status: "ACTIVE",
  sourceAttemptId: id(3),
  modelVersion: "weighted-average-v1",
  createdAt: "2026-12-04T07:00:00Z",
  href: "/student/practice?skill=READING",
  decisionSource: "AUTOMATIC",
  acceptedAt: null,
  practiceAttemptId: null,
  completedAt: null,
  masteryBefore: null,
  masteryAfter: null,
};
const complete = {
  ...recommendation,
  id: id(7),
  componentCode: components[0].code,
  componentName: components[0].name,
  title: "Luyện xác định ý chính",
  status: "COMPLETED",
  practiceAttemptId: id(8),
  completedAt: "2026-12-04T06:00:00Z",
  masteryBefore: 0.4,
  masteryAfter: 0.68,
  masteryAtDecision: 0.4,
  confidenceAtDecision: 0.2,
};
const fixture = {
  profile: {
    enabled: true,
    learnerId: ready.learnerId,
    knowledgeStates: states,
    recommendations: [recommendation, complete],
    recentMistakes: [
      {
        attemptId: id(3),
        testTitle: "Reading · QA fixture",
        questionKey: "q1",
        questionType: "MULTIPLE_ANSWERS",
        submittedAt: "2026-12-04T07:00:00Z",
      },
    ],
  },
  nextPractice: {
    ...recommendation,
    componentName: components[1].name,
    masteryProbability: 0.32,
    confidence: 0.4,
    evidenceCount: 4,
    durationMinutes: 15,
    difficulty: "MEDIUM",
  },
  graph: {
    components,
    relations: [
      {
        prerequisiteCode: components[0].code,
        targetCode: components[2].code,
        relationType: "SUPPORTS",
      },
    ],
    threshold: 0.75,
    modelVersion: "weighted-average-v1",
  },
};
const page = (content) => ({
  content,
  page: 0,
  size: 20,
  totalElements: content.length,
  totalPages: content.length ? 1 : 0,
  first: true,
  last: true,
});
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [],
  failures = [],
  captures = [],
  checks = [];
async function context(width = 1366, height = 768, theme = "light") {
  const ctx = await browser.newContext({
    viewport: { width, height },
    colorScheme: theme,
    reducedMotion: "reduce",
  });
  const now = Math.floor(Date.now() / 1000),
    token = `${Buffer.from('{"alg":"test-only"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: ready.learnerId, exp: now + 3600, user_roles: ["student"] })).toString("base64url")}.qa-only`;
  await ctx.addInitScript(
    ({ storageKey, token, now, learnerId, theme }) => {
      localStorage.setItem("theme", theme);
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          access_token: token,
          refresh_token: "qa-only",
          token_type: "bearer",
          expires_at: now + 3600,
          expires_in: 3600,
          user: {
            id: learnerId,
            email: "journey@example.test",
            app_metadata: { provider: "email" },
            user_metadata: {},
            aud: "authenticated",
            role: "authenticated",
          },
        }),
      );
    },
    { storageKey, token, now, learnerId: ready.learnerId, theme },
  );
  const state = {
    error: false,
    empty: false,
    disabled: false,
    hidden: false,
    startError: false,
  };
  await ctx.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname;
    if (real) {
      const response = await route.fetch({
        url: `http://localhost:${ready.port}${path}${url.search}`,
        headers: {
          ...route.request().headers(),
          authorization: "Bearer studio-qa-student",
        },
      });
      if (response.status() >= 500)
        failures.push({ path, status: response.status() });
      return route.fulfill({ response });
    }
    if (path.includes("/adaptive-learning")) {
      if (state.error)
        return route.fulfill({
          status: 503,
          json: { message: "Không tải được hành trình. Vui lòng thử lại." },
        });
      if (path.endsWith("/journey/refresh")) {
        const value = structuredClone(fixture);
        value.profile.enabled = !state.disabled;
        if (state.empty) {
          value.profile.knowledgeStates = [];
          value.profile.recentMistakes = [];
          value.profile.recommendations = [];
          value.nextPractice = null;
        }
        return route.fulfill({ json: value });
      }
      if (path.endsWith("/mistakes/review"))
        return route.fulfill({
          json: state.hidden
            ? {
                attemptId: id(3),
                questionKey: "q1",
                questionNo: 0,
                prompt: "",
                answer: {},
                correctAnswers: [],
                explanation: null,
                reasoningSteps: [],
                resultVisible: false,
              }
            : {
                attemptId: id(3),
                questionKey: "q1",
                questionNo: 1,
                prompt: "Which TWO features are mentioned in the passage?",
                answer: { values: ["A", "D"] },
                correctAnswers: ["A", "C"],
                explanation: "The passage mentions A and C. D is not stated.",
                reasoningSteps: [],
                resultVisible: true,
              },
        });
      if (path.endsWith("/mistakes/items"))
        return route.fulfill({
          json: page([
            {
              attemptId: id(3),
              questionKey: "q1",
              questionType: "MULTIPLE_ANSWERS",
              componentCode: components[1].code,
              componentName: components[1].name,
              testTitle: "Reading · QA fixture",
              submittedAt: "2026-12-04T07:00:00Z",
            },
          ]),
        });
      if (path.endsWith("/mistakes"))
        return route.fulfill({json: page([components[1], components[4], components[3], components[2], components[0]].map((c, i) => ({key:c.code,label:c.name,mistakeCount:[4,7,4,1,1][i],latestAt:"2026-12-04T07:00:00Z"})))});
      if (path.endsWith("/decisions"))
        return route.fulfill({
          json: page([
            {
              ...recommendation,
              componentName: components[1].name,
              masteryAtDecision: 0.32,
              confidenceAtDecision: 0.4,
            },
            complete,
          ]),
        });
      if (path.endsWith("/start"))
        return route.fulfill({
          status: 409,
          json: { message: "Chưa có đề Reading phù hợp để luyện." },
        });
    }
    if (path.endsWith("/portal/overview"))
      return route.fulfill({
        json: {
          profile: {
            id: ready.learnerId,
            fullName: "Nguyễn Minh Anh · QA",
            email: "journey@example.test",
            currentBand: null,
            targetBand: 6.5,
            listeningTarget: 6.5,
            readingTarget: 6.5,
            writingTarget: 6.5,
            speakingTarget: 6.5,
            plannedExamDate: null,
            examPlanStatus: "NONE",
            learningSetupComplete: true,
          },
          metrics: {
            assignedTests: 0,
            pendingTests: 0,
            pendingCourseAssignments: 0,
            completedAttempts: 2,
            currentStreakDays: 2,
            lastActivityAt: null,
          },
          enrollments: [],
          upcomingSessions: [],
          recentAttempts: [],
          activityCalendar: [],
          readingAssignments: [],
          courseAssignments: [],
          recommendedCourses: [],
          aiStatus: "AVAILABLE",
        },
      });
    if (path.endsWith("/access-plan"))
      return route.fulfill({
        json: {
          studentId: ready.learnerId,
          plan: "BASIC",
          weeklyLimit: 0,
          revision: 0,
          usedThisWeek: 0,
          remainingThisWeek: 0,
          weekStartsAt: "2026-11-30",
          resetsAt: "2026-12-07",
          features: {},
        },
      });
    if (path.includes("notification"))
      return route.fulfill({
        json: { content: [], unreadCount: 0, totalElements: 0 },
      });
    if (path.endsWith("/portal/preferences"))
      return route.fulfill({
        json: { defaultPracticeSkill: "READING", language: "vi" },
      });
    if (path.endsWith("/portal/attempts")) return route.fulfill({json:[]});
    if (/\/student\/(reading|listening|writing|speaking)\/assignments$/.test(path)) return route.fulfill({json:[]});
    return route.fulfill({ json: page([]) });
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  return { ctx, p, state };
}
async function open(p, view = "today", extra = "") {
  await p.goto(`http://localhost:3000/student/journey?view=${view}${extra}`);
  await p.locator("[data-journey]").waitFor();
  await p
    .getByRole("button", { name: "Làm mới hành trình", exact: true })
    .waitFor({ state: "visible" });
  await p.waitForFunction(() => {
    const root = document.querySelector("[data-journey]");
    return root && !root.querySelector('[role="status"]');
  });
}
async function capture(p, name) {
  await p.screenshot({ path: `${output}/${name}.png` });
  const overflow = await p.evaluate(
    () => document.documentElement.scrollWidth > innerWidth + 1,
  );
  captures.push({ name, overflow });
  assert(!overflow, `${name} overflows`);
}
try {
  const run = await context();
  await open(run.p);
  await run.p
    .getByRole("heading", { name: "Hôm nay mình luyện gì?", exact: true })
    .waitFor();
  await capture(run.p, "today-before-refinement");
  await run.p
    .locator("[data-journey] button")
    .filter({ hasText: real ? "Xác định ý chính" : "Chọn nhiều đáp án" })
    .first()
    .click();
  await run.p.getByRole("dialog").waitFor();
  await capture(run.p, "skill-detail-desktop");
  await run.p.keyboard.press("Escape");
  assert.equal(await run.p.getByRole("dialog").count(), 0);
  checks.push("Skill detail dialog and Escape/focus behavior");
  await open(run.p, "skills");
  await run.p
    .getByRole("button", { name: "Danh sách kỹ năng", exact: true })
    .click();
  await capture(run.p, "skill-list-desktop");
  await open(run.p, "mistakes");
  await run.p
    .locator('button[aria-expanded="false"]')
    .filter({ hasText: "câu cần xem lại" })
    .first()
    .click();
  await run.p
    .getByRole("button", { name: /Mục ôn 1/ })
    .first()
    .click();
  await run.p.getByRole("dialog").waitFor();
  await run.p.getByText("Đáp án đúng", { exact: true }).waitFor();
  await capture(run.p, "mistake-review-desktop");
  await run.p.keyboard.press("Escape");
  checks.push(
    "Grouped notebook expands, real question review is separate from mastery",
  );
  if (!real) {
    run.state.hidden = true;
    await run.p
      .getByRole("button", { name: /Mục ôn 1/ })
      .first()
      .click();
    await run.p
      .getByRole("heading", { name: "Kết quả chưa được phép xem", exact: true })
      .waitFor();
    await capture(run.p, "hidden-review");
    await run.p.keyboard.press("Escape");
    await open(run.p);
    await run.p
      .getByRole("button", { name: "Bắt đầu làm bài", exact: true })
      .click();
    await run.p
      .getByRole("alert")
      .filter({ hasText: "Chưa có đề Reading" })
      .waitFor();
    run.state.error = true;
    await run.p
      .getByRole("button", { name: "Làm mới hành trình", exact: true })
      .click();
    await run.p
      .getByRole("alert")
      .filter({ hasText: "Không tải được hành trình" })
      .waitFor();
    await capture(run.p, "error-state");
    run.state.error = false;
    run.state.empty = true;
    await run.p.getByRole("button", { name: "Thử lại", exact: true }).click();
    await run.p
      .getByRole("heading", {
        name: "Bắt đầu hành trình của riêng bạn",
        exact: true,
      })
      .waitFor();
    await capture(run.p, "empty-state");
    run.state.disabled = true;
    await run.p
      .getByRole("button", { name: "Làm mới hành trình", exact: true })
      .click();
    await run.p
      .getByRole("heading", { name: "Mình vẫn ở đây cùng bạn", exact: true })
      .waitFor();
    await capture(run.p, "disabled-state");
    checks.push(
      "HTTP failure, missing content, no evidence, disabled, revoked review",
    );
  }
  await run.ctx.close();
  for (const theme of ["light", "dark"])
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [768, 1024],
      [390, 844],
    ]) {
      const run = await context(width, height, theme);
      for (const view of [
        "today",
        "skills",
        "practice",
        "mistakes",
        "progress",
      ]) {
        await open(run.p, view);
        if (view === "progress" && !real) {
          const stops = run.p.getByRole("list", {name: "Các chặng luyện tập"}).locator(":scope > li");
          assert.equal(await stops.count(), 2);
          assert.match(await stops.first().innerText(), /Đã hoàn thành/);
          assert.match(await stops.last().innerText(), /Bạn đang ở đây/);
        }
        await capture(run.p, `${view}-${width}-${theme}`);
      }
      await run.p.goto("http://localhost:3000/student/assignments");
      await run.p
        .getByRole("button", { name: "Spellie & Lỗi sai", exact: true })
        .click();
      await run.p
        .getByRole("heading", {
          name: "Bài luyện tiếp theo",
          exact: true,
        })
        .waitFor();
      assert.equal(await run.p.getByRole("heading", { name: "Hôm nay mình luyện gì?", exact: true }).count(), 0);
      await run.p.getByRole("button", {name: "Bắt đầu làm bài", exact: true}).waitFor();
      const nextTitle = await run.p.locator("#journey-next-title").boundingBox();
      assert(nextTitle && nextTitle.y < height - 80, "Next practice must be visible without scrolling");
      assert.equal(await run.p.getByText(/not iterable|is not a function/).count(), 0);
      await capture(run.p, `assignments-${width}-${theme}`);
      await run.ctx.close();
    }
  assert.deepEqual(errors, []);
  assert.deepEqual(failures, []);
  await writeFile(
    `${output}/results.json`,
    JSON.stringify(
      {
        passed: true,
        source: real
          ? "Real Spring HTTP + disposable PostgreSQL"
          : "Explicit browser-only fixtures",
        captures,
        checks,
        errors,
        failures,
      },
      null,
      2,
    ),
  );
  console.log(
    `PASS ${real ? "real API" : "visual fixtures"}: ${captures.length} screenshots; no overflow, runtime errors or HTTP 500.`,
  );
} catch (error) {
  for (const ctx of browser.contexts())
    for (const p of ctx.pages())
      await p.screenshot({ path: `${output}/failure.png` }).catch(() => {});
  await writeFile(
    `${output}/results.json`,
    JSON.stringify(
      {
        passed: false,
        captures,
        checks,
        errors,
        failures,
        error: String(error),
      },
      null,
      2,
    ),
  );
  throw error;
} finally {
  await browser.close();
}
