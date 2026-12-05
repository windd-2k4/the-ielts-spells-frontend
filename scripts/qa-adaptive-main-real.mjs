import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const { chromium } = await import(
  pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
);
const folder = "D:/KLTN/artifacts/spellie-journey/real";
await mkdir(folder, { recursive: true });
const ready = JSON.parse(
  await readFile("D:/KLTN/artifacts/adaptive-studio/ready.json", "utf8"),
);
const env = await readFile("apps/main-web/.env.local", "utf8");
const supabaseUrl = env.match(
  /^NEXT_PUBLIC_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m,
)[1];
const key = `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await browser.newContext({
  viewport: { width: 1366, height: 768 },
  reducedMotion: "reduce",
});
const now = Math.floor(Date.now() / 1000),
  token = `${Buffer.from('{"alg":"test-only"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: ready.learnerId, exp: now + 3600, user_roles: ["student"] })).toString("base64url")}.qa-only`;
await ctx.addInitScript(
  ({ key, token, now, id }) =>
    localStorage.setItem(
      key,
      JSON.stringify({
        access_token: token,
        refresh_token: "qa-only",
        token_type: "bearer",
        expires_at: now + 3600,
        expires_in: 3600,
        user: {
          id,
          email: "student@example.test",
          app_metadata: { provider: "email" },
          user_metadata: {},
          aud: "authenticated",
          role: "authenticated",
        },
      }),
    ),
  { key, token, now, id: ready.learnerId },
);
await ctx.route("**/api/v1/**", async (route) => {
  const url = new URL(route.request().url());
  const response = await route.fetch({
    url: `http://localhost:${ready.port}${url.pathname}${url.search}`,
    headers: {
      ...route.request().headers(),
      authorization: "Bearer studio-qa-student",
    },
  });
  await route.fulfill({ response });
});
const p = await ctx.newPage(),
  errors = [];
p.on("pageerror", (error) => errors.push(error.message));
try {
  if (process.env.JOURNEY_QA_RESULT_ONLY === "true") {
    const response = await ctx.request.get(
      `http://localhost:${ready.port}/api/v1/student/adaptive-learning/profile`,
      { headers: { authorization: "Bearer studio-qa-student" } },
    );
    assert.equal(response.status(), 200);
    const profile = await response.json();
    const completed = profile.recommendations.find(
      (r) => r.status === "COMPLETED" && r.practiceAttemptId,
    );
    assert(completed);
    await p.goto(
      `http://localhost:3000/student/reading/attempts/${completed.practiceAttemptId}/result`,
    );
    const action = p.getByRole("link", {
      name: "Xem cập nhật cùng Spellie →",
      exact: true,
    });
    await action.waitFor();
    await p
      .getByText("Bài luyện thích ứng đã hoàn thành", { exact: true })
      .scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${folder}/result-adaptive-outcome.png` });
    await action.click();
    await p
      .getByRole("heading", { name: "Tiến bộ của tôi", exact: true })
      .waitFor();
    await p.getByText(/trước luyện → .*sau luyện/).waitFor();
    assert.deepEqual(errors, []);
    await writeFile(
      `${folder}/result-page-results.json`,
      JSON.stringify(
        {
          passed: true,
          source: "Real Spring/PG harness",
          resultCtaNavigatesToMatchingOutcome: true,
          errors,
        },
        null,
        2,
      ),
    );
    console.log(
      "PASS: Reading result shows the adaptive snapshot and links to the matching Spellie outcome.",
    );
  } else {
    const intervention = await ctx.request.post(
      `http://localhost:${ready.port}/api/v1/admin/adaptive-learning/learners/${ready.learnerId}/interventions`,
      {
        headers: { authorization: "Bearer studio-qa-admin" },
        data: {
          contentMappingId: "a86d0000-0000-4000-8000-000000000001",
          reason: "Kiểm định vòng luyện tập Reading trên dữ liệu QA biệt lập.",
        },
      },
    );
    assert.equal(intervention.status(), 200);
    const portalReady = p.waitForResponse((r) =>
      r.url().endsWith("/portal/overview"),
    );
    await p.goto("http://localhost:3000/student/assignments");
    await portalReady;
    await p.waitForTimeout(300);
    if (
      await p
        .getByRole("heading", {
          name: "Xây mục tiêu IELTS của bạn",
          exact: true,
        })
        .isVisible()
    ) {
      await p.getByRole("combobox").first().selectOption("6.5");
      await p.getByText("Chưa có dự định thi", { exact: true }).click();
      await p
        .getByRole("button", { name: "Lưu và vào góc học tập", exact: true })
        .click();
      await p
        .getByRole("heading", {
          name: "Xây mục tiêu IELTS của bạn",
          exact: true,
        })
        .waitFor({ state: "hidden" });
    }
    const ai = p.getByRole("button", {
      name: "Spellie & Lỗi sai",
      exact: true,
    });
    await ai.waitFor();
    assert.equal(
      await ai.evaluate((el) => !!el.parentElement.querySelector("button")),
      true,
    );
    await ai.click();
    await p
      .getByRole("heading", { name: "Hôm nay mình luyện gì?", exact: true })
      .waitFor();
    await p.screenshot({ path: `${folder}/main-real-1366-light.png` });
    const started = p.waitForResponse(
      (response) =>
        response.url().endsWith("/start") &&
        response.request().method() === "POST",
    );
    await p
      .getByRole("button", {
        name: /Bắt đầu làm bài|Tiếp tục làm bài/,
      })
      .click();
    const start = await started;
    assert.equal(start.status(), 200);
    const { attemptId } = await start.json();
    await p.waitForURL(`**/student/reading/attempts/${attemptId}`);
    const url = `http://localhost:${ready.port}/api/v1/student/reading/attempts/${attemptId}`;
    const headers = { authorization: "Bearer studio-qa-student" };
    const responses = Array.from({ length: 12 }, (_, i) => ({
      questionKey: `q${i + 1}`,
      answer: { value: "i" },
      clientRevision: 1,
    }));
    const saved = await ctx.request.put(`${url}/responses`, {
      headers,
      data: { responses },
    });
    assert.equal(saved.status(), 200);
    const submitted = await ctx.request.post(`${url}/submit`, { headers });
    assert.equal(submitted.status(), 200);
    const profileResponse = await ctx.request.post(
      `http://localhost:${ready.port}/api/v1/student/adaptive-learning/refresh`,
      { headers },
    );
    assert.equal(profileResponse.status(), 200);
    const profile = await profileResponse.json();
    const completed = profile.recommendations.find(
      (r) => r.practiceAttemptId === attemptId,
    );
    assert.equal(completed.status, "COMPLETED");
    assert(completed.completedAt);
    assert.notEqual(completed.masteryAfter, null);
    await p.goto(
      `http://localhost:3000/student/journey?view=progress&attemptId=${attemptId}`,
    );
    await p
      .getByRole("heading", { name: "Tiến bộ của tôi", exact: true })
      .waitFor();
    await p.getByText(/trước luyện → .*sau luyện/).waitFor();
    await p.screenshot({ path: `${folder}/main-real-completed.png` });
    await p.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    await p.screenshot({ path: `${folder}/main-real-390-light.png` });
    assert.deepEqual(errors, []);
    await writeFile(
      `${folder}/main-results.json`,
      JSON.stringify(
        {
          passed: true,
          source: "Real backend + disposable PostgreSQL",
          startedFromUi: true,
          responsesSavedViaHttp: true,
          completedStatus: completed.status,
          masteryBefore: completed.masteryBefore,
          masteryAfter: completed.masteryAfter,
          errors,
        },
        null,
        2,
      ),
    );
    console.log(
      "PASS Main real API: assignment Spellie filter, start navigation, save/submit, completed recommendation and mastery update.",
    );
  }
} catch (error) {
  await p.screenshot({ path: `${folder}/main-failure.png` });
  throw error;
} finally {
  await browser.close();
}
