import { test, expect, qaOrigin } from "./fixtures";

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
