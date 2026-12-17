import { defineConfig } from "@playwright/test";
import base from "./playwright.system-tests.config";
export default defineConfig({
  ...base,
  use: { ...base.use, actionTimeout: 20_000, navigationTimeout: 60_000 },
  projects: [
    {
      name: "management-web",
      testMatch: "management-adaptive-4b.spec.ts",
      use: { baseURL: "http://127.0.0.1:5374" },
    },
  ],
});
