import { defineConfig } from "@playwright/test";

const env = { ...process.env, NEXT_PUBLIC_API_URL: "http://127.0.0.1:54329/api/v1", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329", NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-only-not-a-real-key", VITE_API_URL: "http://127.0.0.1:54329/api/v1", VITE_SUPABASE_URL: "http://127.0.0.1:54329", VITE_SUPABASE_ANON_KEY: "test-only-not-a-real-key", NEXT_TELEMETRY_DISABLED: "1", NEXT_DEV_DIST_DIR: ".next-hybrid-ai-qa" };
export default defineConfig({
  testDir: "./e2e", testMatch: "hybrid-ai-access.spec.ts", timeout: 90_000, expect: { timeout: 20_000 }, workers: 1, retries: 0,
  outputDir: "test-results/hybrid-ai/artifacts", reporter: [["list"], ["json", { outputFile: "test-results/hybrid-ai/results.json" }]],
  use: { browserName: "chromium", channel: "chrome", headless: true, viewport: { width: 1366, height: 768 }, serviceWorkers: "block", screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: [
    { command: "pnpm --filter @ielts/main-web dev --hostname 127.0.0.1 --port 3338", url: "http://127.0.0.1:3338/student/login", env, timeout: 180_000, reuseExistingServer: false },
    { command: "pnpm --filter @ielts/management-web dev --host 127.0.0.1 --port 5382 --strictPort", url: "http://127.0.0.1:5382/login", env, timeout: 90_000, reuseExistingServer: false },
  ],
});
