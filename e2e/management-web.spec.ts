import { test, expect, qaOrigin, staffSession, pageOf } from "./fixtures";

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
