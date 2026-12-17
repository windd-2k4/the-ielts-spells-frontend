import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
const servers = Array.isArray(base.webServer) ? base.webServer : [];
export default defineConfig({ ...base, projects: [{ name: "zoom-management", testMatch: "zoom-workflow.spec.ts", use: { baseURL: "http://127.0.0.1:5396" } }], webServer: [{ ...servers[1], command: "pnpm --filter @ielts/management-web dev --host 127.0.0.1 --port 5396 --strictPort", url: "http://127.0.0.1:5396/login" }], outputDir: "test-results/zoom/artifacts", reporter: [["list"], ["json", { outputFile: "test-results/zoom/results.json" }]] });
