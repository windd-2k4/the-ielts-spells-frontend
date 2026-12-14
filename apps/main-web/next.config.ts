import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appDirectory = dirname(fileURLToPath(import.meta.url));

export default function nextConfig(phase: string): NextConfig {
  return {
    output: "standalone",
    // Keep development manifests isolated from production builds. Running
    // both processes against the same .next directory makes the dev router
    // temporarily resolve dynamic routes as 404.
    distDir: phase === PHASE_DEVELOPMENT_SERVER
      ? (process.env.NEXT_DEV_DIST_DIR || ".next-dev-webpack")
      : (process.env.NEXT_BUILD_DIST_DIR || ".next"),
    transpilePackages: ["@ielts/api-client", "@ielts/contracts", "@ielts/ui"],
    turbopack: { root: resolve(appDirectory, "../..") },
  };
}
