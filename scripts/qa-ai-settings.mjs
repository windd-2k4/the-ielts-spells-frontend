// Browser UI checks use isolated fake sessions and intercepted HTTP. No live account or database writes.
import { readFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin = process.env.QA_ORIGIN || "http://localhost:5174";
const output = process.env.QA_OUTPUT || "D:/KLTN/artifacts/ai-custom";
await mkdir(output, { recursive: true });
let supabaseUrl;
for (const path of [".env.local", "apps/management-web/.env.local", "apps/management-web/.env"]) {
  try { const text = await readFile(path, "utf8"); supabaseUrl ||= text.match(/^VITE_SUPABASE_URL\s*=\s*["']?([^\s"']+)/m)?.[1]; } catch {}
}
assert(supabaseUrl);
const storageKey = `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
const tasks = ["IMPORT", "CHAT", "QUIZ", "WRITING", "SPEAKING", "DICTIONARY", "SPEAKING_FOLLOW_UP"];
const providers = ["GEMINI", "NVIDIA", "OPENAI", "ANTHROPIC", "OPENROUTER"];
const urls = { GEMINI: "https://generativelanguage.googleapis.com/v1beta", NVIDIA: "https://integrate.api.nvidia.com/v1", OPENAI: "https://api.openai.com/v1", ANTHROPIC: "https://api.anthropic.com/v1", OPENROUTER: "https://openrouter.ai/api/v1" };
const catalogs = { GEMINI: ["gemini-test-model", "gemini-second-model"], NVIDIA: ["nvidia/test-model"], OPENAI: [], ANTHROPIC: [], OPENROUTER: [] };
let data = { revision: 0, encryptionReady: true,
  providers: Object.fromEntries(providers.map(p => [p, { enabled: true, registered: ["GEMINI", "NVIDIA"].includes(p), keyConfigured: ["GEMINI", "NVIDIA"].includes(p), keySource: "ENVIRONMENT", baseUrl: urls[p], models: catalogs[p] }])),
  tasks: Object.fromEntries(tasks.map(t => [t, t === "SPEAKING" ? [{ provider: "GEMINI", model: "gemini-test-model" }] : [{ provider: "GEMINI", model: "gemini-test-model" }, { provider: "NVIDIA", model: "nvidia/test-model" }]])),
  taskEnabled: Object.fromEntries(tasks.map(t => [t, true])),
  policy: { requestTimeoutSeconds: null, totalBudgetSeconds: 3600, maxRetries: 1, initialBackoffMs: 250, maxBackoffMs: 2000, fallbackTransient: true, fallbackUnavailable: true, fallbackAuth: true, fallbackInvalidResponse: true },
  capabilities: Object.fromEntries(providers.map(p => [p, { text: true, image: p === "GEMINI", audio: p === "GEMINI", source: "ADAPTER" }])),
  requirements: Object.fromEntries(tasks.map(t => [t, { required: t === "SPEAKING" ? ["TEXT", "AUDIO"] : ["TEXT"], optional: t === "WRITING" ? ["IMAGE"] : [], structuredOutput: true, note: "Đầu ra JSON được chức năng kiểm tra." }])),
  providerDetails: Object.fromEntries(providers.map(p => [p, { updatedAt: null, updatedBy: null, updatedByName: null, authentication: null, inference: null }])) };
const actor = "00000000-0000-4000-8000-000000000001";
data.tasks.IMPORT = [{ provider: "GEMINI", model: "gemini-test-model" }, { provider: "GEMINI", model: "gemini-second-model" }, { provider: "NVIDIA", model: "nvidia/test-model" }, { provider: "GEMINI", model: "gemini-third-model" }];
const history = [], requests = [];
let customFailure = false;
let conflict = false, failedGet = false, inferenceFailure = false, limited = false;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const checkResult = (success, model = null) => ({ success, model, models: model ? [] : ["gemini-test-model", "gemini-second-model"], message: success ? "API đã phản hồi thành công." : "Model không khả dụng.", latencyMs: 18, checkedAt: new Date().toISOString() });
function audit(before, details, changes) {
  history.unshift({ id: data.revision, revision: data.revision, actorId: actor, actorName: "Admin kiểm thử", createdAt: new Date().toISOString(), details, changes });
}
async function context(role, viewport) {
  const ctx = await browser.newContext({ viewport });
  const now = Math.floor(Date.now() / 1000);
  const token = `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: actor, exp: now + 3600, iat: now, user_roles: [role] })).toString("base64url")}.qa-only`;
  await ctx.addInitScript(({ storageKey, token, now, role, actor }) => localStorage.setItem(storageKey, JSON.stringify({ access_token: token, refresh_token: "qa-only-refresh", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: actor, email: "admin@example.test", app_metadata: { provider: "email" }, user_metadata: {}, aud: "authenticated", role } })), { storageKey, token, now, role, actor });
  await ctx.route("**/*", async route => {
    const url = new URL(route.request().url()), method = route.request().method();
    if (url.pathname.includes("/api/v1/")) {
      requests.push({ path: url.pathname, search: url.search, method });
      const path = url.pathname;
      if (path.endsWith("/settings/ai/history/actors")) return route.fulfill({ json: [{ id: actor, name: "Admin kiểm thử" }] });
      if (path.endsWith("/settings/ai/history")) {
        const type = url.searchParams.get("type"), action = url.searchParams.get("action"), query = url.searchParams.get("query");
        const content = history.filter(h => (!type || h.details.some(d => d.objectType === type)) && (!action || h.details.some(d => d.action === action)) && (!query || h.changes.join(" ").includes(query)));
        return route.fulfill({ json: { content, page: 0, totalPages: content.length ? 1 : 0, totalElements: content.length, first: true, last: true } });
      }
      if (path.endsWith("/providers/custom") || /\/providers\/CUSTOM_[^/]+\/custom$/.test(path)) {
        const input = route.request().postDataJSON();
        if (customFailure) return route.fulfill({status: 409, json: { message: "Tên nhà cung cấp đã tồn tại." }});
        if (method === "PUT") assert(input.keyAction === "KEEP" && !input.apiKey, "Editing metadata keeps the saved secret");
        const id = path.endsWith("/providers/custom") ? "CUSTOM_00000000-0000-4000-8000-000000000099" : path.split("/").at(-2);
        data.revision++;
        data.providers[id] = {enabled: true, registered: true, keyConfigured: true, keySource: "DATABASE", name: input.name, custom: true, baseUrl: input.baseUrl, models: input.models};
        data.capabilities[id] = {text: true, image: false, audio: false, source: "ADAPTER"};
        data.providerDetails[id] = {updatedAt: new Date().toISOString(), updatedBy: actor, updatedByName: "Admin kiểm thử", authentication: null, inference: null};
        return route.fulfill({json: data});
      }
      if (path.endsWith("/authenticate")) {
        if (limited) return route.fulfill({ status: 429, json: { message: "Tối đa 5 lần kiểm tra mỗi phút." } });
        const p = path.split("/").at(-2), result = checkResult(true);
        result.scope = p === "NVIDIA" ? "PUBLIC_CATALOG" : "AUTHENTICATION";
        data.providerDetails[p].authentication = result; return route.fulfill({ json: result });
      }
      if (path.endsWith("/credential")) {
        const p = path.split("/").at(-2), input = route.request().postDataJSON();
        if (conflict) return route.fulfill({ status: 409, json: { message: "Cấu hình đã thay đổi. Tải lại trước khi cập nhật API key." } });
        const before = structuredClone(data);
        data.revision++; data.providers[p] = { ...data.providers[p], keyConfigured: input.keyAction !== "CLEAR", keySource: "DATABASE", registered: true };
        data.providerDetails[p] = { updatedAt: new Date().toISOString(), updatedBy: actor, updatedByName: "Admin kiểm thử", authentication: null, inference: null };
        audit(before, [{ objectType: "PROVIDER", objectId: p, action: "KEY_CHANGED", before: null, after: { credentialUpdated: true } }], [`${p}: thay API key`]);
        return route.fulfill({ json: data });
      }
      if (path.endsWith("/settings/ai/test")) {
        const input = route.request().postDataJSON(), result = checkResult(!inferenceFailure, input.model);
        data.providerDetails[input.provider].inference = result; return route.fulfill({ json: result });
      }
      if (path.endsWith("/settings/ai/trial")) return route.fulfill({ json: { success: true, message: "Chạy thử văn bản thành công.", provider: "GEMINI", model: "gemini-second-model", fallbackUsed: false, latencyMs: 22 } });
      if (path.endsWith("/settings/ai")) {
        if (method === "PUT") {
          if (conflict) return route.fulfill({ status: 409, json: { message: "Cấu hình đã được Admin khác thay đổi. Tải lại trước khi lưu." } });
          const before = structuredClone(data), input = route.request().postDataJSON();
          assert(Object.values(input.providers).every(p => p.keyAction === "KEEP" && !p.apiKey), "Normal drafts never transmit credentials");
          data = { ...data, revision: data.revision + 1, tasks: input.tasks, taskEnabled: input.taskEnabled, policy: input.policy,
            providers: Object.fromEntries(Object.keys(data.providers).map(p => [p, { ...data.providers[p], enabled: input.providers[p].enabled, registered: input.providers[p].registered, models: input.providers[p].models }])) };
          audit(before, [{ objectType: "TASK", objectId: "WRITING", action: "UPDATE", before: before.tasks.WRITING, after: data.tasks.WRITING }, { objectType: "POLICY", objectId: "GLOBAL", action: "UPDATE", before: before.policy, after: data.policy }], ["WRITING: cập nhật model", "POLICY: cập nhật chính sách"]);
          return route.fulfill({ json: data });
        }
        if (failedGet) return route.fulfill({ status: 503, json: { message: "Không thể tải cấu hình. Vui lòng thử lại." } });
        return route.fulfill({ json: data });
      }
      return route.fulfill({ json: [] });
    }
    if (url.origin === origin) return route.continue();
    return route.abort();
  });
  return ctx;
}
try {
  const ctx = await context("admin", { width: 1366, height: 768 });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  let confirm = true;
  page.on("dialog", d => confirm ? d.accept() : d.dismiss());
  await page.goto(`${origin}/settings`); await page.getByRole("link", { name: "Cấu hình AI", exact: false }).click();
  await page.getByRole("heading", { name: "Quản lý kết nối AI", exact: true }).waitFor();
  assert.equal(await page.getByRole("tab").count(), 3);
  assert.equal(await page.getByText("Chưa kiểm tra", { exact: true }).count(), 4);
  assert(await page.locator(".ai-center button:visible").evaluateAll(nodes => nodes.every(node => node.getBoundingClientRect().height >= 44)), "Settings actions have at least 44px touch height");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.screenshot({ path: `${output}/desktop-providers.png` });
  assert(await page.locator(".ai-provider-compact").evaluateAll(nodes => nodes.every(e => e.getBoundingClientRect().height <= 470 && e.getBoundingClientRect().width <= 390)), "Provider cards remain compact while showing metadata");
  const writesBeforeAdd = requests.filter(r => r.method === "PUT").length;
  for (const name of ["OpenAI", "Anthropic", "OpenRouter"]) {
    await page.getByRole("button", { name: "Thêm nhà cung cấp", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
    await page.getByRole("region", { name, exact: true }).waitFor();
  }
  assert.equal(requests.filter(r => r.method === "PUT").length, writesBeforeAdd, "Adding providers is a draft until Save");
  assert.equal(await page.getByRole("button", { name: "Thêm nhà cung cấp", exact: true }).isDisabled(), false);
  await page.screenshot({ path: `${output}/desktop-five-providers.png` });
  await page.getByRole("button", { name: "Thêm nhà cung cấp", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Nhà cung cấp tùy chỉnh", exact: false }).click();
  await page.getByLabel("Tên nhà cung cấp", { exact: true }).fill("Together AI");
  await page.getByLabel("Base URL", { exact: true }).fill("https://api.example.test/v1");
  await page.getByLabel("API key", { exact: true }).fill("qa-custom-private-key");
  await page.getByLabel("Danh sách model", { exact: true }).fill("custom-primary\ncustom-backup");
  await page.screenshot({path: `${output}/desktop-custom-form.png`});
  customFailure = true;
  await page.getByRole("button", {name: "Lưu nhà cung cấp", exact: true}).click();
  await page.getByRole("alert").getByText("Tên nhà cung cấp đã tồn tại.", {exact: true}).waitFor();
  assert.equal(await page.getByLabel("Tên nhà cung cấp", {exact: true}).inputValue(), "Together AI");
  customFailure = false;
  await page.screenshot({path: `${output}/desktop-custom-conflict.png`});
  await page.getByRole("button", {name: "Lưu nhà cung cấp", exact: true}).click();
  await page.getByRole("dialog").waitFor({state: "detached"});
  assert.equal((await page.content()).includes("qa-custom-private-key"), false);
  const custom = page.getByRole("region", {name: "Together AI", exact: true});
  await custom.getByText("https://api.example.test/v1", {exact: true}).waitFor();
  await custom.getByRole("button", {name: "Chỉnh sửa", exact: true}).click();
  assert.equal(await page.getByLabel("API key mới (để trống để giữ key)", {exact: true}).inputValue(), "");
  await page.getByLabel("Base URL", {exact: true}).fill("https://inference.example.test/v1");
  await page.getByRole("button", {name: "Lưu nhà cung cấp", exact: true}).click();
  await page.getByRole("dialog").waitFor({state: "detached"});
  await custom.getByText("https://inference.example.test/v1", {exact: true}).waitFor();
  await page.locator("#admin-content").evaluate(e => e.scrollTop = 0);
  await page.screenshot({path: `${output}/desktop-custom-providers.png`});
  const gemini = page.getByRole("region", { name: "Google Gemini", exact: true });
  await gemini.getByRole("button", { name: "Chi tiết", exact: true }).click(); await page.getByRole("dialog").getByRole("button", { name: "Kiểm tra xác thực", exact: true }).click();
  await page.getByRole("dialog").getByText("Thành công", { exact: true }).waitFor(); await page.keyboard.press("Escape");
  const nvidia = page.getByRole("region", { name: "NVIDIA", exact: true });
  await nvidia.getByRole("button", { name: "Chi tiết", exact: true }).click(); await page.getByRole("dialog").getByRole("button", { name: "Kiểm tra xác thực", exact: true }).click();
  await page.getByRole("dialog").getByText("Chưa xác minh key", { exact: true }).waitFor(); await page.keyboard.press("Escape");
  await nvidia.getByRole("button", { name: "Thay API key", exact: true }).click();
  await page.getByLabel("API key mới", { exact: true }).fill("qa-private-replacement-key");
  await page.getByRole("button", { name: "Lưu API key", exact: true }).click(); await page.getByRole("dialog").waitFor({ state: "detached" });
  assert.equal((await page.content()).includes("qa-private-replacement-key"), false);
  await page.getByRole("tab", { name: "Model theo chức năng", exact: true }).click();
  await page.getByLabel("Tìm kiếm chức năng AI").fill("Writing"); assert.equal(await page.locator("tbody tr").count(), 1); await page.getByLabel("Tìm kiếm chức năng AI").fill(""); await page.getByLabel("Tìm kiếm chức năng AI").blur();
  await page.screenshot({ path: `${output}/desktop-models.png` });
  assert(await page.locator(".ai-center-models tbody tr").evaluateAll(rows => rows.every(e => e.getBoundingClientRect().height <= 90)), "Fallbacks do not inflate table rows");
  await page.getByRole("button", { name: "Xem 2 model dự phòng khác của Nhập đề bằng AI", exact: true }).click();
  await page.getByLabel("Model 4", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Cấu hình AI Tutor", exact: true }).click();
  await page.getByLabel("Nhà cung cấp 1", {exact: true}).selectOption("CUSTOM_00000000-0000-4000-8000-000000000099");
  assert.equal(await page.getByLabel("Model 1", {exact: true}).inputValue(), "custom-primary");
  await page.getByRole("button", {name: "Áp dụng cấu hình", exact: true}).click();
  await page.getByRole("row").filter({hasText: "AI Tutor"}).getByText("Together AI", {exact: true}).waitFor();
  await page.getByRole("button", { name: "Cấu hình Chấm Writing", exact: true }).click();
  await page.getByLabel("Model 1", { exact: true }).fill("gemini-second-model");
  await page.getByRole("button", { name: "Chạy thử cấu hình", exact: true }).click(); await page.getByRole("dialog").getByText("Chạy thử văn bản thành công.", { exact: true }).waitFor();
  await page.getByRole("dialog").evaluate(e => e.querySelector(".ai-drawer-body").scrollTop = 0);
  await page.screenshot({ path: `${output}/desktop-drawer.png` });
  const writes = requests.filter(r => r.method === "PUT").length;
  await page.getByRole("button", { name: "Áp dụng cấu hình", exact: true }).click(); await page.getByRole("dialog").waitFor({ state: "detached" });
  assert.equal(requests.filter(r => r.method === "PUT").length, writes, "Applying drawer only updates the draft");
  await page.getByRole("tab", { name: "Vận hành & lịch sử", exact: true }).click();
  await page.getByLabel("Tổng ngân sách chuỗi (giây)", { exact: true }).fill("120");
  await page.getByLabel("Số lần thử lại mỗi model", { exact: true }).fill("2");
  await page.getByRole("tab", { name: "Model theo chức năng", exact: true }).click();
  await page.getByRole("row").filter({ hasText: "Chấm Writing" }).getByText("gemini-second-model", { exact: true }).waitFor();
  confirm = false;
  const navigationPrompt = page.waitForEvent("dialog");
  await page.getByRole("link", { name: "Cấu hình", exact: true }).last().click();
  await navigationPrompt; await page.waitForTimeout(150);
  assert.equal(new URL(page.url()).pathname, "/settings/ai"); confirm = true;
  conflict = true; await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click(); await page.getByRole("alert").getByText("Cấu hình đã được Admin khác", { exact: false }).waitFor();
  assert.equal(await page.getByRole("row").filter({ hasText: "Chấm Writing" }).getByText("gemini-second-model", { exact: true }).count(), 1);
  conflict = false; await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click(); await page.getByText("Đã lưu và kích hoạt cấu hình.", { exact: false }).waitFor();
  assert.equal(data.policy.maxRetries, 2); assert.equal(data.tasks.CHAT[0].model, "custom-primary", "Writing change leaves Tutor route unchanged");
  await page.getByRole("tab", { name: "Vận hành & lịch sử", exact: true }).click(); await page.getByRole("button", { name: "Xem chi tiết", exact: true }).first().waitFor();
  await page.getByLabel("Loại cấu hình", { exact: true }).selectOption("POLICY"); await page.getByRole("button", { name: "Lọc lịch sử", exact: true }).click();
  await page.getByRole("button", { name: "Xem chi tiết", exact: true }).first().waitFor();
  assert(requests.some(r => r.search.includes("type=POLICY")));
  await page.locator("#admin-content").evaluate(e => e.scrollTop = 0);
  await page.screenshot({ path: `${output}/desktop-operations.png` });
  await page.locator(".ai-history-section").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${output}/desktop-audit.png` });
  await page.getByRole("button", { name: "Xem chi tiết", exact: true }).first().click(); await page.getByRole("heading", { name: "Trước thay đổi", exact: true }).first().waitFor(); await page.screenshot({ path: `${output}/desktop-audit-diff.png` }); await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Nhà cung cấp", exact: true }).click();
  await gemini.getByLabel("Bật Google Gemini", { exact: true }).uncheck(); await page.getByText("Chưa thể kích hoạt bản nháp", { exact: true }).waitFor(); assert.equal(await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).isDisabled(), true);
  await page.getByRole("button", { name: "Tải lại", exact: true }).first().click(); await gemini.getByLabel("Bật Google Gemini", { exact: true }).waitFor();
  inferenceFailure = true; await gemini.getByRole("button", { name: "Chi tiết", exact: true }).click(); await page.getByRole("dialog").getByRole("button", { name: "Chạy thử model", exact: true }).click(); await page.getByRole("dialog").getByRole("button", { name: "Chạy thử model", exact: true }).click(); await page.getByRole("dialog").getByText("Model không khả dụng.", { exact: false }).waitFor(); await page.keyboard.press("Escape"); inferenceFailure = false;
  limited = true; await gemini.getByRole("button", { name: "Chi tiết", exact: true }).click(); await page.getByRole("dialog").getByRole("button", { name: "Kiểm tra xác thực", exact: true }).click(); await page.getByRole("alert").getByText("Tối đa 5 lần", { exact: false }).waitFor(); limited = false; await page.keyboard.press("Escape");
  for (const [name, viewport] of [["wide", { width: 1920, height: 1080 }], ["tablet", { width: 1024, height: 768 }], ["mobile", { width: 390, height: 844 }]]) {
    const c = await context("admin", viewport), p = await c.newPage(); p.on("dialog", d => d.accept()); await p.goto(`${origin}/settings/ai`); await p.getByRole("heading", { name: "Google Gemini", exact: true }).waitFor();
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); await p.screenshot({ path: `${output}/${name}-providers.png` });
    if (name === "wide") assert.equal(await p.locator(".ai-provider-grid").evaluate(e => getComputedStyle(e).gridTemplateColumns.split(" ").length), 4);
    await p.getByRole("region", { name: "Google Gemini", exact: true }).getByRole("button", { name: "Chi tiết", exact: true }).click();
    assert.equal(await p.getByRole("dialog").evaluate(e => e.scrollWidth > e.clientWidth), false);
    await p.screenshot({ path: `${output}/${name}-provider-details.png` }); await p.keyboard.press("Escape");
    await p.getByRole("region", {name: "Together AI", exact: true}).getByRole("button", {name: "Chỉnh sửa", exact: true}).click();
    assert.equal(await p.getByRole("dialog").evaluate(e => e.scrollWidth > e.clientWidth), false);
    await p.screenshot({path: `${output}/${name}-custom-edit.png`}); await p.keyboard.press("Escape");
    await p.locator("#admin-content").evaluate(e => e.scrollTop = 0);
    await p.getByRole("tab", { name: "Model theo chức năng", exact: true }).click(); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); await p.screenshot({ path: `${output}/${name}-models.png` });
    await p.getByRole("button", { name: "Cấu hình Chấm Writing", exact: true }).click(); await p.getByRole("dialog").waitFor(); assert.equal(await p.getByRole("dialog").evaluate(e => e.scrollWidth > e.clientWidth), false); await p.screenshot({ path: `${output}/${name}-drawer.png` }); await p.keyboard.press("Escape");
    await p.getByRole("tab", { name: "Vận hành & lịch sử", exact: true }).click(); await p.getByRole("button", { name: "Xem chi tiết", exact: true }).first().waitFor(); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); await p.screenshot({ path: `${output}/${name}-operations.png` }); await c.close();
  }
  const deniedContext = await context("teacher", { width: 1366, height: 768 }), denied = await deniedContext.newPage(); await denied.goto(`${origin}/settings/ai`); await denied.waitForTimeout(800); assert.equal(await denied.getByRole("heading", { name: "Quản lý kết nối AI", exact: true }).count(), 0);
  failedGet = true; const failed = await ctx.newPage(); await failed.goto(`${origin}/settings/ai`); await failed.getByRole("alert").waitFor(); assert.equal(await failed.getByRole("heading", { name: "Google Gemini", exact: true }).count(), 0); failedGet = false; await failed.getByRole("button", { name: "Tải lại", exact: true }).last().click(); await failed.getByRole("heading", { name: "Google Gemini", exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS: full-information compact cards/rows; custom provider create/edit/conflict/secret clearing/draft preservation/routing; five-provider draft picker; +N fallback drawer; 3 tabs; immediate credential flow; auth/inference distinction; draft preserved across tabs; drawer apply sends no PUT; preview; conflict preserves draft; atomic activation; isolated Writing/Tutor routes; disable-provider protection; policy/audit filters+diff; errors/rate limit; navigation guard; Admin access; wide/desktop/tablet/mobile and provider details. All HTTP fixtures are isolated.");
} finally { await browser.close(); }
