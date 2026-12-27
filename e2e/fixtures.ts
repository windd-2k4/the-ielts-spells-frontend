import { test as base, expect, type Page } from "@playwright/test";

// Browser UI/contract tests only. Every service request stays inside the test.
// These fixtures do not prove backend authorization, persistence or delivery.
export const qaOrigin = "http://127.0.0.1:54329";
export function silentWav(seconds = 90) {
  const data = Buffer.alloc(44 + seconds * 8000);
  data.write("RIFF", 0); data.writeUInt32LE(data.length - 8, 4); data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(8000, 24); data.writeUInt32LE(8000, 28); data.writeUInt16LE(1, 32);
  data.writeUInt16LE(8, 34); data.write("data", 36); data.writeUInt32LE(data.length - 44, 40);
  data.fill(128, 44); return data;
}
export const test = base.extend<{ isolatedRequests: string[] }>({
  isolatedRequests: [async ({ context }, use) => {
    const unexpected: string[] = [];
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (["http://127.0.0.1:3300", "http://127.0.0.1:5374"].includes(url.origin)) {
        await route.continue();
      } else if (url.origin === qaOrigin) {
        unexpected.push(`${route.request().method()} ${url.pathname}`);
        await route.fulfill({ status: 501, json: { message: "Unconfigured test fixture" } });
      } else {
        await route.abort("blockedbyclient");
      }
    });
    await context.route(`${qaOrigin}/api/v1/student/portal/visit`, route =>
      route.request().method() === "POST" ? route.fulfill({ status: 204 }) : route.fallback());
    await use(unexpected);
    expect(unexpected, "Every service call must have an explicit test fixture").toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function staffSession(page: Page, role: "admin" | "teacher" | "student" = "admin") {
  const now = Math.floor(Date.now() / 1000);
  const user = { id: "11111111-1111-4111-8111-111111111111", email: "qa@example.test", aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: { full_name: "QA User" } };
  const token = `${Buffer.from('{"alg":"test-only"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: user.id, exp: now + 3600, user_roles: [role] })).toString("base64url")}.test-only`;
  await page.addInitScript(({ user, token, now }) => {
    localStorage.setItem("sb-127-auth-token", JSON.stringify({ access_token: token, refresh_token: "test-only", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user }));
  }, { user, token, now });
  await page.route(`${qaOrigin}/auth/v1/user**`, route => route.fulfill({ json: user }));
}

export const pageOf = (content: unknown[]) => ({ content, totalElements: content.length, totalPages: 1, page: 0, size: 100, first: true, last: true });
