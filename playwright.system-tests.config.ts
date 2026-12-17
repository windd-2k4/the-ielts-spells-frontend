import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Isolate this feature's generated routes from other local QA sessions.
const servers = Array.isArray(base.webServer) ? base.webServer : [];
const production = process.env.E2E_PRODUCTION === "1";
const mainServer = { ...servers[0], command: production
  ? (process.env.E2E_REUSE_BUILD === "1" ? "pnpm --filter @ielts/main-web start --hostname 127.0.0.1 --port 3300" : "pnpm --filter @ielts/main-web build && pnpm --filter @ielts/main-web start --hostname 127.0.0.1 --port 3300")
  : "pnpm --filter @ielts/main-web dev --hostname 127.0.0.1 --port 3300",
  env: { ...servers[0]?.env, NEXT_DEV_DIST_DIR: ".next-qa-system-tests", NEXT_BUILD_DIST_DIR: ".next-qa-system-production" }, timeout: 300_000 };
export default defineConfig({
  ...base,
  webServer: process.env.E2E_MANAGEMENT_ONLY === "1" ? [servers[1]]
    : process.env.E2E_MAIN_ONLY === "1" ? [mainServer] : [mainServer, servers[1]],
});
