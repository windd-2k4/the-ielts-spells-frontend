# Browser UI tests

Run `pnpm test:e2e` from the workspace root. To select one app, use
`pnpm test:e2e:main` or `pnpm test:e2e:management`.

The runner starts separate local development servers at ports 3300 and 5374
with test-only API and Supabase URLs. Playwright blocks external requests and
fulfills each tested service call explicitly. No application database, live
authentication service or financial workflow is used.

These tests verify actual browser rendering, validation, navigation and handling
of controlled API responses. They do not certify backend authorization,
persistence, email delivery or a complete browser-to-database workflow.

The opt-in `goal-gap-main-web.spec.ts` is an exception for goal/gap
requests: it forwards them to the disposable backend started with
`GOAL_GAP_BROWSER_QA=true mvn -Dtest=GoalGapBrowserTests#serveGoalGap test` in the
backend repository. Wait for `target/goal-gap-browser/ready.json`, then set
`GOAL_GAP_READY_FILE` to that absolute path and run the spec with
`E2E_MAIN_ONLY=1` using `playwright.system-tests.config.ts`. Create
`target/goal-gap-browser/done` after the run to stop the server. The backend uses
PostgreSQL Testcontainers, test-only JWTs and a test-only tampering endpoint.
It seeds the verified snapshot; it does not perform all five placement exams.
Other portal and authentication requests remain fixtures. Production is not used.

HTML, JSON, JUnit, screenshots, videos and traces are written under
`test-results/e2e`, or `E2E_RESULTS_DIR` when supplied. Install a browser with
`pnpm exec playwright install chrome` if Chrome is unavailable.

Keep JUnit/Surefire, node:test and flutter_test for their existing suites.

For the Reading/Listening regression suite on memory-constrained local machines,
set `E2E_MAIN_ONLY=1`, `E2E_PRODUCTION=1`, and run
`pnpm exec playwright test --config playwright.system-tests.config.ts --project main-web`.
This builds once and tests a local production server instead of recompiling pages
while Chrome runs. The runner sets the server-only `NEXT_BUILD_DIST_DIR` to
`.next-qa-system-production`, isolating its test-only API URLs from normal builds
and the local development server. No deployment is performed.
Vitest/Jest are unnecessary for these browser tests; add one only if component
tests later need a DOM-aware runner. pytest remains optional for Python-specific
scripts and is not a replacement for the existing Java/Dart test runners.
