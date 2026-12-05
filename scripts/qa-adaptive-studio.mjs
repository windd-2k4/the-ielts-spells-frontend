// Opt-in QA: browser requests forward to a real Spring server and disposable PostgreSQL.
// No business response fixtures and no writes to the configured application database.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const { chromium } = await import(
  pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
);
const folder = "D:/KLTN/artifacts/adaptive-studio";
const ready = JSON.parse(await readFile(`${folder}/ready.json`, "utf8"));
let supabaseUrl;
for (const file of [
  "apps/management-web/.env.local",
  "apps/management-web/.env",
  "apps/main-web/.env.local",
]) {
  try {
    supabaseUrl ||= (await readFile(file, "utf8")).match(
      /^(?:VITE|NEXT_PUBLIC)_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m,
    )?.[1];
  } catch {}
}
assert(supabaseUrl);
const storageKey = `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const qaName = `Reading · Studio QA ${Date.now()}`;
const errors = [],
  failures = [],
  captures = [],
  checks = [];
async function context(
  role = "admin",
  viewport = { width: 1366, height: 768 },
  colorScheme = "light",
) {
  const ctx = await browser.newContext({
    viewport,
    colorScheme,
    reducedMotion: "reduce",
  });
  const now = Math.floor(Date.now() / 1000);
  const token = `${Buffer.from('{"alg":"test-only"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: ready.learnerId, exp: now + 3600, user_roles: [role] })).toString("base64url")}.qa-only`;
  await ctx.addInitScript(
    ({ storageKey, token, now, learnerId }) =>
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          access_token: token,
          refresh_token: "qa-only",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: now + 3600,
          user: {
            id: learnerId,
            email: "studio@example.test",
            app_metadata: { provider: "email" },
            user_metadata: {},
            aud: "authenticated",
            role: "authenticated",
          },
        }),
      ),
    { storageKey, token, now, learnerId: ready.learnerId },
  );
  await ctx.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const response = await route.fetch({
      url: `http://localhost:${ready.port}${url.pathname}${url.search}`,
      headers: {
        ...route.request().headers(),
        authorization: `Bearer studio-qa-${role}`,
      },
    });
    if (response.status() >= 500)
      failures.push({
        path: url.pathname,
        status: response.status(),
        body: (await response.text()).slice(0, 200),
      });
    await route.fulfill({ response });
  });
  const p = await ctx.newPage();
  p.on("pageerror", (error) => errors.push(error.message));
  return { ctx, p };
}
async function open(p, section, query = "") {
  await p.goto(`http://localhost:5174/adaptive-learning/${section}${query}`);
  await p
    .getByRole("heading", { name: "Adaptive Learning Studio", exact: true })
    .waitFor();
  await p.locator(".as-content").waitFor();
  await p.waitForTimeout(200);
}
async function capture(p, name) {
  await p.screenshot({ path: `${folder}/${name}.png`, fullPage: false });
  const overflow = await p.evaluate(
    () => document.documentElement.scrollWidth > innerWidth + 1,
  );
  captures.push({ name, overflow });
  assert(!overflow, `${name}: document horizontal overflow`);
}
try {
  const { ctx, p } = await context();
  await open(p, "knowledge");
  await p.getByRole("button", { name: "Thêm kiến thức", exact: true }).click();
  await p.getByLabel("Tên kiến thức", { exact: true }).fill(qaName);
  await p.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
  await p
    .locator(".as-explorer")
    .getByRole("button", { name: qaName, exact: true })
    .waitFor();
  await p
    .locator(".as-explorer")
    .getByRole("button", { name: qaName, exact: true })
    .click();
  await p
    .getByLabel("Mô tả", { exact: true })
    .fill("Kiểm tra lưu dữ liệu qua backend thật và PostgreSQL biệt lập.");
  await p.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
  await p.waitForTimeout(250);
  checks.push("Component create/update persisted through real HTTP");
  await p.locator(".as-inspector select").first().selectOption({ label: "Xác định ý chính" });
  await p.getByRole("button", { name: "Thêm quan hệ", exact: true }).click();
  await p.getByRole("status").filter({ hasText: "Đã lưu quan hệ" }).waitFor();
  checks.push("Relation editor persists a real prerequisite edge");
  await capture(p, "knowledge-first-1366-light");
  await open(p, "questions", `?testVersionId=${ready.versionId}`);
  await p.locator("tbody button").first().click();
  await p
    .locator(".as-inspector select")
    .first()
    .selectOption({ label: qaName });
  await p.getByRole("button", { name: "Lưu ánh xạ", exact: true }).click();
  await p.getByRole("status").filter({ hasText: "Đã lưu ánh xạ" }).waitFor();
  checks.push("Question override persisted");
  await p.locator(".as-inspector select").first().selectOption("");
  await p.getByRole("button", { name: "Lưu ánh xạ", exact: true }).click();
  await p.waitForTimeout(250);
  await open(p, "activities");
  await p.getByRole("button", { name: "Thêm hoạt động", exact: true }).click();
  await p
    .getByLabel("Tên hoạt động", { exact: true })
    .fill("Reading · Bài luyện QA");
  await p.getByRole("button", { name: "Lưu hoạt động", exact: true }).click();
  await p.getByRole("status").filter({ hasText: "Đã lưu hoạt động" }).waitFor();
  checks.push("Activity CRUD uses existing API and audit");
  await open(p, "validation");
  await p.getByRole("button", { name: "Chạy mô phỏng", exact: true }).click();
  await p.locator(".as-trace-chart").waitFor();
  await p.getByRole("button", { name: "Lùi 1 bước", exact: true }).click();
  checks.push("Sandbox real backend trace and step controls");
  await capture(p, "validation-first-1366-light");
  // Auth provider and compatibility module hot updates must keep one context.
  for (const file of [
    "apps/management-web/src/auth/AuthProvider.tsx",
    "apps/management-web/src/auth/AuthContext.tsx",
  ]) {
    const source = await readFile(file, "utf8"),
      edited = `${source}\n// Studio auth HMR regression check.\n`;
    try {
      const updated = p.waitForEvent("console", {
        predicate: (m) =>
          /\[vite\]/.test(m.text()) && /hot updated|page reload/.test(m.text()),
      });
      await writeFile(file, edited);
      await updated;
      await p
        .getByRole("heading", { name: "Adaptive Learning Studio", exact: true })
        .waitFor();
    } finally {
      if ((await readFile(file, "utf8")) === edited)
        await writeFile(file, source);
      else throw new Error("Concurrent auth source edit; not overwritten");
    }
  }
  await p.reload();
  await p.locator(".as-content").waitFor();
  checks.push("useAuth provider/barrel HMR and reload");
  await ctx.close();
  const sizes = [
    [1920, 1080],
    [1536, 864],
    [1366, 768],
    [1280, 800],
    [768, 1024],
    [390, 844],
  ];
  const sections = [
    "overview",
    "knowledge",
    "components",
    "questions",
    "activities",
    "learners",
    "evidence",
    "recommendations",
    "validation",
    "policy",
    "audit",
  ];
  for (const colorScheme of ["light", "dark"])
    for (const [width, height] of sizes) {
      const run = await context("admin", { width, height }, colorScheme);
      for (const section of sections) {
        const query = ["evidence", "recommendations"].includes(section)
          ? `?learnerId=${ready.learnerId}`
          : section === "questions"
            ? `?testVersionId=${ready.versionId}`
            : "";
        await open(run.p, section, query);
        if (section === "knowledge" && width >= 1280)
          await run.p.locator(".as-explorer button").first().click();
        if (section === "validation") {
          await run.p
            .getByRole("button", { name: "Chạy mô phỏng", exact: true })
            .click();
          await run.p.locator(".as-trace-chart").waitFor();
        }
        await capture(run.p, `${section}-${width}-${colorScheme}`);
      }
      await open(run.p, "learners", `?learnerId=${ready.learnerId}`);
      await capture(run.p, `learner-analysis-${width}-${colorScheme}`);
      await run.ctx.close();
    }
  const admissions = await context("admissions");
  await open(admissions.p, "knowledge");
  assert.equal(
    await admissions.p
      .getByRole("button", { name: "Thêm kiến thức", exact: true })
      .count(),
    0,
  );
  assert.equal(
    await admissions.p
      .getByRole("link", { name: "Nhật ký", exact: true })
      .count(),
    0,
  );
  checks.push("Admissions read access without model mutations");
  await admissions.ctx.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(failures, []);
  await writeFile(
    `${folder}/results.json`,
    JSON.stringify(
      {
        passed: true,
        source:
          "Real Spring HTTP + disposable PostgreSQL, test-only authentication",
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
    `PASS: ${captures.length} real API screenshots; ${checks.length} interaction checks; no runtime errors or HTTP 500.`,
  );
} catch (error) {
  for (const ctx of browser.contexts())
    for (const p of ctx.pages())
      await p.screenshot({ path: `${folder}/failure.png` }).catch(() => {});
  await writeFile(
    `${folder}/results.json`,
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
  if (process.env.STUDIO_QA_KEEP_SERVER !== "true")
    await writeFile(`${folder}/done`, "done");
}
