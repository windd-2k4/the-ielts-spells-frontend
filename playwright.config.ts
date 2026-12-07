import { defineConfig } from "@playwright/test";

const evidence = process.env.E2E_RESULTS_DIR || "test-results/e2e";
const qaEnv = {
  ...process.env,
  NEXT_PUBLIC_API_URL: "http://127.0.0.1:54329/api/v1",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-only-not-a-real-key",
  VITE_API_URL: "http://127.0.0.1:54329/api/v1",
  VITE_SUPABASE_URL: "http://127.0.0.1:54329",
  VITE_SUPABASE_ANON_KEY: "test-only-not-a-real-key",
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_DEV_DIST_DIR: ".next-qa",
};

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  expect: { timeout: 12_000 },
  workers: 1,
  retries: 0,
  forbidOnly: true,
  outputDir: `${evidence}/artifacts`,
  reporter: [
    ["list"],
    ["html", { outputFolder: `${evidence}/html`, open: "never" }],
    ["json", { outputFile: `${evidence}/results.json` }],
    ["junit", { outputFile: `${evidence}/junit.xml` }],
  ],
  use: {
    browserName: "chromium",
    channel: "chrome",
    viewport: { width: 1366, height: 768 },
    serviceWorkers: "block",
    trace: "on",
    screenshot: "on",
    video: "on",
  },
  projects: [
    { name: "main-web", testMatch: /(?:main-web|listening-exam|listening-review-audit)\.spec\.ts/, use: { baseURL: "http://127.0.0.1:3300" } },
    { name: "management-web", testMatch: "management-web.spec.ts", use: { baseURL: "http://127.0.0.1:5374" } },
  ],
  webServer: [
    { command: "pnpm --filter @ielts/main-web dev --hostname 127.0.0.1 --port 3300", url: "http://127.0.0.1:3300/student/login", env: qaEnv, timeout: 180_000, reuseExistingServer: false },
    { command: "pnpm --filter @ielts/management-web dev --host 127.0.0.1 --port 5374 --strictPort", url: "http://127.0.0.1:5374/login", env: qaEnv, timeout: 90_000, reuseExistingServer: false },
  ],
});
