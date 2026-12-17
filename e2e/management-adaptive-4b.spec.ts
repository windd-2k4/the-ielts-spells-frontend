import { readFileSync } from "node:fs";
import { test, expect, qaOrigin, staffSession } from "./fixtures";
const file = process.env.GOAL_GAP_READY_FILE;
test.skip(!file, "Requires disposable Spring/PostgreSQL QA backend");
const ready = file ? JSON.parse(readFileSync(file, "utf8")) : {};

for (const role of ["admin", "teacher"] as const) {
  test(`Adaptive 4b ${role}: real scoped backend`, async ({
    page,
    request,
  }, info) => {
    test.setTimeout(180_000);
    const origin = `http://127.0.0.1:${ready.port}`;
    const headers = {
      Authorization:
        role === "admin"
          ? "Bearer mastery-qa-admin"
          : "Bearer management4b-qa-teacher",
    };
    await staffSession(page, role);
    await page.route(
      (url) =>
        url.origin === qaOrigin &&
        (url.pathname.startsWith("/api/v1/admin/adaptive-learning") ||
          /^\/api\/v1\/admin\/courses\/[^/]+\/adaptive-learning/.test(
            url.pathname,
          )),
      async (route) => {
        if (route.request().method() === "OPTIONS")
          return route.fulfill({
            status: 204,
            headers: {
              "access-control-allow-origin": "*",
              "access-control-allow-headers": "authorization,content-type",
              "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
            },
          });
        const url = new URL(route.request().url());
        const forwarded = { ...route.request().headers(), ...headers };
        delete forwarded.origin;
        const response = await route.fetch({
          url: `${origin}${url.pathname}${url.search}`,
          headers: forwarded,
        });
        expect(response.status()).toBe(200);
        await route.fulfill({
          response,
          headers: {
            ...response.headers(),
            "access-control-allow-origin": "*",
          },
        });
      },
    );
    const root = `${origin}/api/v1/admin/courses/${ready.course}/adaptive-learning`;
    const list = await request.get(
      `${origin}/api/v1/admin/adaptive-learning/classrooms`,
      { headers },
    );
    expect(list.status()).toBe(200);
    expect(
      (await list.json()).some((c: { id: string }) => c.id === ready.course),
    ).toBe(true);
    if (role === "teacher") {
      expect(
        (
          await request.get(`${root}/learners/${ready.unverified}`, { headers })
        ).status(),
      ).toBe(403);
      expect(
        (
          await request.get(
            root.replace(ready.course, "b4000000-0000-4000-8000-000000000099"),
            { headers },
          )
        ).status(),
      ).toBe(403);
      expect(
        (
          await request.get(
            `${origin}/api/v1/admin/adaptive-learning/studio/audit`,
            { headers },
          )
        ).status(),
      ).toBe(403);
    }
    const states = await (
      await request.get(`${root}/learners/${ready.verified}`, { headers })
    ).json();
    const preliminary = states.knowledgeStates.find(
      (s: { evidenceCount: number }) => s.evidenceCount === 2,
    );
    const views =
      role === "admin"
        ? ["overview", "learners", "model", "decisions", "advanced"]
        : ["overview", "learners", "decisions"];
    for (const view of views) {
      await page.goto(
        `/adaptive-learning/${view}?courseId=${ready.course}&learnerId=${ready.verified}`,
        { waitUntil: "domcontentloaded" },
      );
      await expect(
        page.getByRole("heading", {
          name: "Adaptive Learning Studio",
          exact: true,
        }),
      ).toBeVisible();
      if (view === "overview") {
        await expect(
          page.getByRole("heading", {
            name: "Học viên cần chú ý",
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          page.getByRole("region", { name: "Lỗi phổ biến và tỷ lệ bỏ trống" }),
        ).toContainText("1/3");
      }
      if (view === "learners") {
        const table = page.getByRole("table", {
          name: "Năng lực học viên",
          exact: true,
        });
        await expect(table).toBeVisible();
        await expect(table).toContainText("Sơ bộ");
        await expect(table).toContainText("Chưa đánh giá");
        const unknown = table
          .getByRole("row")
          .filter({ hasText: "Chưa đánh giá" })
          .first();
        await expect(unknown).not.toContainText("50%");
      }
      if (view === "model")
        await expect(
          page.getByRole("button", { name: "Ánh xạ câu hỏi", exact: true }),
        ).toBeVisible();
      if (view === "decisions")
        await expect(
          page.getByRole("combobox", {
            name: "Lọc trạng thái đề xuất",
            exact: true,
          }),
        ).toBeVisible();
      if (view === "advanced")
        await expect(
          page.getByRole("heading", {
            name: "weighted-average-v2",
            exact: true,
          }),
        ).toBeVisible();
      for (const viewport of [
        { width: 1366, height: 768 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(viewport);
        if (viewport.width === 390)
          await expect(
            page.getByRole("combobox", { name: "Chọn màn Adaptive Learning" }),
          ).toBeVisible();
        await expect
          .poll(() =>
            page.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
          )
          .toBe(true);
        await page.screenshot({
          path: info.outputPath(`${role}-${view}-${viewport.width}.png`),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1366, height: 768 });
    }
    if (role === "admin") {
      for (const [old, section, tab] of [
        ["components", "model", "components"],
        ["questions", "model", "questions"],
        ["activities", "model", "activities"],
        ["evidence", "decisions", "evidence"],
        ["recommendations", "decisions", "decisions"],
        ["audit", "decisions", "audit"],
        ["policy", "advanced", "policy"],
        ["validation", "advanced", "simulation"],
      ]) {
        await page.goto(
          `/adaptive-learning/${old}?courseId=${ready.course}&learnerId=${ready.verified}`,
          { waitUntil: "domcontentloaded" },
        );
        await expect
          .poll(() => new URL(page.url()).pathname)
          .toBe(`/adaptive-learning/${section}`);
        await expect
          .poll(() => new URL(page.url()).searchParams.get("tab"))
          .toBe(tab);
      }
      await expect(
        page.getByRole("button", { name: "Chạy mô phỏng", exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Chạy mô phỏng", exact: true })
        .click();
      await expect(
        page.locator(".as-simulation-result table tbody tr"),
      ).toHaveCount(6);
      await page.screenshot({
        path: info.outputPath("simulation.png"),
        fullPage: true,
      });
    }
    await page.goto(
      `/adaptive-learning/learners?courseId=${ready.course}&learnerId=${ready.verified}&tab=overrides`,
      { waitUntil: "domcontentloaded" },
    );
    await expect(
      page.getByText("Tối đa 30 ngày", { exact: true }),
    ).toBeVisible();
    const mappings = await (
      await request.get(
        `${root}/learners/${ready.verified}/overrides/context`,
        { headers },
      )
    ).json();
    const mapping = mappings.mappings.find(
      (m: { active: boolean; componentCode: string }) =>
        m.active && m.componentCode === preliminary.componentCode,
    );
    await page.getByLabel("Học liệu", { exact: true }).selectOption(mapping.id);
    const date = new Date(Date.now() + 86400000),
      local = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
    await page
      .getByLabel("Khóa đến (giờ máy của bạn)", { exact: false })
      .fill(local);
    await expect(
      page.getByRole("button", {
        name: "Lưu bài ưu tiên và khóa",
        exact: true,
      }),
    ).toBeDisabled();
    await page
      .getByLabel("Lý do ưu tiên", { exact: true })
      .fill("Ôn lại kiến thức theo hướng dẫn giáo viên");
    await page
      .getByRole("button", { name: "Lưu bài ưu tiên và khóa", exact: true })
      .click();
    await expect(
      page.getByText("Đang khóa đến", { exact: false }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`${role}-override.png`),
      fullPage: true,
    });
    await expect(
      page.getByRole("button", { name: "Hủy ghi đè", exact: true }),
    ).toBeDisabled();
    await page
      .getByLabel("Lý do hủy sớm", { exact: true })
      .fill("Đã đối chiếu với giáo viên");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Hủy ghi đè", exact: true }).click();
    await expect(
      page.getByRole("button", {
        name: "Lưu bài ưu tiên và khóa",
        exact: true,
      }),
    ).toBeVisible();
  });
}
