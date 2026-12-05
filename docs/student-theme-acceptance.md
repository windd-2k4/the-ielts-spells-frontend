# Student learning theme verification

Date: 2026-12-04

## Scope

- Preserve the existing attempt history, test layout, routes, scores and answer lifecycle.
- Reading/Listening: passage, questions, options, navigation, submission dialog, result breakdown, mistake review and explanations.
- Writing: prompt, editor, word-count warnings, submission dialog and result panels.
- Speaking: preparation, equipment instructions, attempt/examiner surfaces and result feedback colors.
- Use the existing `--student-*` palette, with semantic success/danger/warning/info colors for both themes. Reading/Listening appearance controls persist the selected light/dark mode through the existing ThemeContext.
- Finance, payments, invoices, database and API contracts are unchanged. The contracts package only gains an explicit Adaptive Learning export path so native Node tests can resolve the existing runtime export.

## Automated checks

- `pnpm test`: Main 16 and Management 18 tests pass.
- `pnpm typecheck`: workspace passes.
- `pnpm build`: Main and Management production builds pass. Main dev server is restarted after the build.
- `mvn verify -q`: backend verification passes; 468 tests, 0 failures, 0 errors, 16 skipped.
- `node scripts/qa-student-theme.mjs`: browser presentation fixtures for all four skills, history and Reading/Listening explanations at 1366×768 and 390×844, light/dark. Checks theme application, viewport overflow, unexpected result-loading failures and light panels in dark mode.
- Additional interactions exercise answer selection, writing input, submission confirmation, expanded result details and persistent light/dark switching. Empty history, API error and hidden-result states are checked separately. Main screenshots total 68; the targeted interaction rerun passes in all four viewport/theme combinations.
- `node scripts/qa-adaptive-studio-colors.mjs`: Management retains its own selected palette under either OS preference; 8 screenshots, no runtime errors or horizontal overflow.

## Evidence

Screenshots and machine-readable checks: `D:/KLTN/artifacts/student-theme/`.

Logs: `D:/KLTN/artifacts/student-theme-qa.log`, `student-theme-interactions.log`, `student-theme-states.log`, `theme-workspace-tests.log`, `theme-workspace-typecheck.log`, `theme-backend-verify.log`, `theme-management-colors.log`.

Browser fixtures are test-only. They do not prove live microphone/audio-provider behavior or every production business workflow. Backend integration tests use isolated test databases; no live financial transaction is performed.
