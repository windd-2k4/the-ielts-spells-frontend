import { defineConfig } from "@playwright/test";

const env = { ...process.env, NODE_OPTIONS: "--max-old-space-size=512", NEXT_TELEMETRY_DISABLED: "1", NEXT_BUILD_DIST_DIR: ".next-spellie-phase6-5-qa", NEXT_PUBLIC_API_URL: "http://127.0.0.1:54329/api/v1", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329", NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-only-not-a-real-key" };
export default defineConfig({
  testDir: "./e2e", testMatch: "ai-migration.spec.ts", workers: 1, retries: 0, timeout: 90000,
  expect: { timeout: 20000 }, outputDir: "test-results/ai-migration/artifacts",
  reporter: [["list"], ["json", { outputFile: "test-results/ai-migration/results.json" }]],
  use: { browserName: "chromium", channel: "chrome", headless: true, viewport: { width: 1366, height: 768 }, serviceWorkers: "block", screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: [
    { command: "pnpm --filter @ielts/main-web exec next start --hostname 127.0.0.1 --port 3357", url: "http://127.0.0.1:3357/student/login", env, reuseExistingServer: false, timeout: 120000 },
    { command: "pnpm --filter @ielts/management-web exec vite preview --host 127.0.0.1 --port 5392 --outDir .dist-spellie-phase6-5-qa", url: "http://127.0.0.1:5392", env, reuseExistingServer: false, timeout: 90000 },
    { command: "python -m http.server 3359 --bind 127.0.0.1 --directory ../.qa/spellie-phase6-5-build/mobile-qa-web", url: "http://127.0.0.1:3359", reuseExistingServer: false, timeout: 30000 },
  ],
});
