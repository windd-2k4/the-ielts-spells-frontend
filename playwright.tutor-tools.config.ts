import { readFileSync } from "node:fs";
import { defineConfig } from "@playwright/test";
const ready = process.env.TUTOR_READY_FILE ? JSON.parse(readFileSync(process.env.TUTOR_READY_FILE, "utf8")) as { port: number } : { port: 0 };
const production = process.env.TOOLS_BROWSER_PRODUCTION === "1";
const env = { ...process.env, NEXT_PUBLIC_API_URL: `http://127.0.0.1:${ready.port}/api/v1`, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329", NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-only-not-a-real-key", NEXT_TELEMETRY_DISABLED: "1", NEXT_DEV_DIST_DIR: ".next-tutor-tools-qa", NEXT_BUILD_DIST_DIR: ".next-tutor-tools-qa-production" };
export default defineConfig({
  testDir: "./e2e", testMatch: "tutor-tools.spec.ts", timeout: 100_000, expect: { timeout: 15000 }, workers: 1, retries: 0,
  outputDir: "test-results/tutor-tools/artifacts", reporter: [["list"], ["json", { outputFile: "test-results/tutor-tools/results.json" }]],
  use: { baseURL: "http://127.0.0.1:3347", browserName: "chromium", channel: "chrome", headless: true, viewport: { width: 1366, height: 768 }, serviceWorkers: "block", screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: { command: production ? "pnpm --filter @ielts/main-web exec next start --hostname 127.0.0.1 --port 3347" : "pnpm --filter @ielts/main-web dev --hostname 127.0.0.1 --port 3347", url: "http://127.0.0.1:3347/student/login", env, timeout: 180_000, reuseExistingServer: false },
});
