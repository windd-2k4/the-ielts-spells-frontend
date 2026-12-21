import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  projects: [{ name: "main-web", testMatch: "annotations-main-web.spec.ts", use: { baseURL: "http://127.0.0.1:3300" } }],
  webServer: Array.isArray(base.webServer) ? [base.webServer[0]] : base.webServer,
});
