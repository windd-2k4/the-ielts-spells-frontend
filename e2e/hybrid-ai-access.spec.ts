import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { staffSession, qaOrigin } from "./fixtures";

// Only the surrounding portal/auth shell is a browser fixture. AI requests go to real Spring/PostgreSQL.
test.skip(!process.env.HYBRID_AI_READY_FILE, "Requires the opt-in disposable HybridAiBrowserTests server");
const file = process.env.HYBRID_AI_READY_FILE;
const ready = file ? JSON.parse(readFileSync(file, "utf8")) as { port: number; student: string; admin: string } : { port: 0, student: "", admin: "" };
const base = `http://127.0.0.1:${ready.port}`;

async function session(page: Page, role: "student" | "admin") {
  await page.route("**/*", async route => {
    const origin = new URL(route.request().url()).origin;
    if (["http://127.0.0.1:3338", "http://127.0.0.1:5382"].includes(origin)) return route.continue();
    if (origin === qaOrigin) return route.fulfill({ status: 501, json: { message: "Unconfigured test shell service" } });
    return route.abort("blockedbyclient");
  });
  await staffSession(page, role);
  await page.route(`${qaOrigin}/api/v1/${role === "student" ? "student/ai/**" : "admin/settings/ai**"}`, async route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: {
      "access-control-allow-origin": "*", "access-control-allow-headers": "authorization,content-type",
      "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    } });
    const url = new URL(route.request().url());
    const headers = { ...route.request().headers(), authorization: `Bearer ${role === "student" ? "hybrid-qa-" + ready.student : "hybrid-admin-" + ready.admin}` };
    delete headers.origin;
    const response = await route.fetch({ url: `${base}${url.pathname}${url.search}`, headers });
    await route.fulfill({ response, headers: { ...response.headers(), "access-control-allow-origin": "*" } });
  });
  if (role === "student") {
    await page.route(`${qaOrigin}/api/v1/student/portal/overview`, r => r.fulfill({ json: {
      profile: { id: ready.student, fullName: "Hybrid AI QA", learningSetupComplete: true }, metrics: {}, enrollments: [], upcomingSessions: [], recentAttempts: [], activityCalendar: [], readingAssignments: [], courseAssignments: [], recommendedCourses: [],
    } }));
    await page.route(`${qaOrigin}/api/v1/student/portal/preferences`, r => r.fulfill({ json: { language: "vi", defaultPracticeSkill: "READING" } }));
    await page.route(`${qaOrigin}/api/v1/student/access-plan`, r => r.fulfill({ json: { plan: "BASIC" } }));
    await page.route(`${qaOrigin}/api/v1/student/notifications**`, r => r.fulfill({ json: [] }));
  }
}

test("student connections persist, use actual personal credential, revoke and delete", async ({ page }, info) => {
  await session(page, "student");
  await page.goto("http://127.0.0.1:3338/student/settings/ai-connections");
  await expect(page.getByRole("heading", { name: "Kết nối AI", exact: true })).toBeVisible();
  await expect(page.getByText("Chưa có kết nối cá nhân với nhà cung cấp này.")).toBeVisible();
  await page.getByLabel("API key", { exact: true }).fill("fake-browser-personal-canary");
  await page.getByRole("button", { name: "Lưu kết nối", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu khóa mã hóa");
  await page.reload();
  await expect(page.getByText("••••nary", { exact: false }).first()).toBeVisible();
  await page.getByRole("checkbox", { name: /Tôi đồng ý gửi nội dung kiểm tra/ }).check();
  await page.getByRole("button", { name: "Kiểm tra kết nối & model", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Đã kiểm tra suy luận thực tế với OPENAI / qa-model, dùng khóa cá nhân");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath("student-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByRole("heading", { name: "Khóa API cá nhân" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath("student-mobile.png") });
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.screenshot({ path: info.outputPath("student-mobile-dark.png") });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole("combobox", { name: "Nguồn AI của Spellie AI Tutor" }).selectOption("PERSONAL");
  await expect(page.getByRole("status")).toContainText("Đã lưu lựa chọn nguồn AI");
  await page.getByRole("button", { name: "Vô hiệu hóa", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Đã tắt kết nối");
  await expect(page.getByRole("button", { name: "Kiểm tra kết nối & model", exact: true })).toBeDisabled();
  page.once("dialog", d => d.accept());
  await page.getByRole("button", { name: "Xóa kết nối", exact: true }).click();
  await expect(page.getByText("Chưa có kết nối cá nhân với nhà cung cấp này.")).toBeVisible();
  expect(await page.evaluate(() => Object.values(localStorage).join(" "))).not.toContain("fake-browser-personal-canary");
});

test("AI administration configures hybrid policies and shows real usage metadata", async ({ page }, info) => {
  await session(page, "admin");
  await page.goto("http://127.0.0.1:5382/settings/ai");
  await page.getByRole("tab", { name: "Truy cập cá nhân & hạn mức" }).click();
  await expect(page.getByRole("heading", { name: "Truy cập AI cá nhân", exact: true })).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Yêu cầu / tài khoản / ngày", exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("admin-desktop.png") });
  await page.getByRole("spinbutton", { name: "Yêu cầu / tài khoản / ngày", exact: true }).fill("45");
  await page.getByRole("button", { name: "Lưu quyền & hạn mức", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu chính sách truy cập AI");
  const editor = page.locator("details").filter({ has: page.locator("summary", { hasText: /^Spellie AI Tutor$/ }) });
  await editor.locator("summary").click();
  await editor.getByRole("combobox").selectOption("PERSONAL_PREFERRED");
  await editor.getByRole("button", { name: "Lưu chính sách chức năng" }).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu chính sách truy cập AI");
  await page.reload();
  await page.getByRole("tab", { name: "Truy cập cá nhân & hạn mức" }).click();
  await expect(page.getByRole("spinbutton", { name: "Yêu cầu / tài khoản / ngày", exact: true })).toHaveValue("45");
  await expect(page.getByRole("row").filter({ hasText: "Spellie AI Tutor" }).first()).toContainText("Ưu tiên cá nhân");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#admin-sidebar")).not.toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath("admin-mobile.png") });
  if (file) writeFileSync(join(dirname(file), "done"), "Browser QA completed");
});
