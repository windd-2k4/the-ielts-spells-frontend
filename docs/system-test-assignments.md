# Global checks in the existing test catalog

In Management → Giao đề, choose published tests, then select **Đề kiểm tra** alongside Giao nhanh/Theo session. All three options share the existing configuration form, test summary and confirmation step. Selecting Đề kiểm tra replaces course/session fields with all-student scope and an optional opening time, and adds instructions; attempts, deadline and result visibility retain their values when switching scope. System checks show a fixed exam interface; the course assignment mode selection is preserved when switching back. There is no separate management entry button or creation form. Prior global checks, paginated student results and archive actions appear below the workflow when global scope is selected.

Main web keeps the existing test grid, card, cover image, title, question types, progress and start button. The server returns open checks first with nullable `systemTest` metadata; the existing PracticeCard adds a small label over the cover, a stronger pink aura and instructions. Deadline and attempt-limit text are omitted from the card body to keep it compact; the limits remain enforced by the server. There is no separate check panel or alternative card. Starting a check skips the self-practice mode picker and calls the existing assignment attempt endpoint, using the server-configured mode. Exhausted checks disable starting while active attempts can resume.

Source contracts: `packages/contracts/src/system-tests.ts` and optional `StudentPracticeCatalogItem.systemTest`. Existing assignment contracts are unchanged. Backend/API/migration details are in the sibling backend's `docs/system-test-assignments.md`.

Feature browser tests: `pnpm exec playwright test --config playwright.system-tests.config.ts --grep 'System checks|System test assignments'`. They start isolated local QA servers with explicit service fixtures and verify normal card ordering/artwork, desktop/mobile rendering, assignment navigation, exhausted attempts after reload, and management configuration/confirmation payloads. They do not replace the real PostgreSQL/security tests.

No deployment is performed by this task.

## Detailed report modal

Global-check history uses the pinned published cover image and icon buttons for report/archive. The native report dialog has a paginated table of submitted students only. Attempts and average describe all submissions; the tinted column group describes the highest-scoring attempt (fastest wins a tie), its duration/submission time, three Reading passages or four Listening parts, incorrect/unanswered question numbers (three initially, expandable), and an action to open that exact attempt in the existing management review screen. Escape closes the nested review before the report; native dialog focus handling returns to the report opener.

`GET /admin/system-test-assignments/{id}/results.xlsx` downloads a real backend-generated XLSX for all pages. The existing `GET /admin/students/{studentId}/learning-insights/attempts/{attemptId}` supplies best-attempt review. No new route or environment variable. Report errors, export errors, empty results, loading, retry, pagination and archive confirmation remain explicit. Tests named “System report” cover Reading/Listening columns, cover image, retry, expand, download, best-attempt review, Escape and mobile screenshots using isolated fixtures. Backend PostgreSQL tests separately validate ranking, average, sections, missing answers and real workbook content.

## Required exam interface

System checks always use EXAM: management shows a fixed exam-interface field, POST submits EXAM, and backend canonicalizes even legacy clients sending PRACTICE. Reading/Listening assignment delivery exposes examInterfaceRequired and reads legacy SYSTEM assignment mode as EXAM without rewriting submissions or grades. Catalog launch/resume skips the mode picker and always requests the exam interface; players also enforce it on direct access/reload and hide/guard switching to practice. Ordinary catalog tests retain their interface selection, including full-audio Listening (one continuous recording is retained across parts in either interface).
