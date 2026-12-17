# Floating Spellie chat

Main Web now has a persistent Spellie launcher in the lower-right corner. It opens the existing Tutor conversation engine in a compact panel. The full workspace remains at `/student/ai-tutor`; the expand action carries the current conversation ID.

The chat code and its API requests load when a signed-in student first opens the panel. Visitors can open the launcher and follow the sign-in link. Minimizing preserves the current draft and conversation while browsing ordinary routes. Changing accounts resets the widget's state.

## Assessment visibility

The widget unmounts on the Reading, Listening, Writing and Speaking attempt players, the Speaking examiner, and `/student/placement-test/mocktest`. It returns minimized outside those routes. Practice catalogues, results and explanation pages retain the launcher. The compact chat starts as a general conversation; browsing a page does not silently attach its assessment data.

## Scope and verification

The root layout mounts the launcher inside the existing student session provider. `TutorWorkspace` has an opt-in compact presentation and unique composer IDs so the full workspace and floating panel can coexist. Default workspace and contextual explanation behavior are preserved.

No backend API, authentication rule, credential policy, consent, quota, financial workflow, dependency or production environment variable changes are included. Existing transport restrictions, including HTTPS requirements, still apply.

Run Main unit tests and type checking with the existing workspace scripts. `floatingTutorVisibility.test.mjs` covers active players, examiner/mock test, review routes and ordinary browsing. `e2e/floating-spellie.spec.ts` covers lazy initialization, guest access, drafts, existing message payloads, route visibility, simultaneous composers, quota errors, keyboard focus and responsive light/dark presentation.

Browser checks use a separately built local Main Web instance, synthetic authentication and explicit API fixtures. They validate UI behavior and request contracts; they do not establish new backend persistence, assessment-flow or commercial-provider results. They never create a real assessment, call a paid model or send financial traffic.

Task-local build logs, selected browser reports, screenshots and the preserved initial fixture failure are under `D:/KLTN/.qa/floating-spellie-20261217/`. The earlier Phase 7 rc6 evidence remains unchanged and refers to its own frozen snapshot.

The floating panel is capped at 360 × 520 CSS pixels, with two short learning prompts and a single message composer. Signed-in students retain a header shortcut to the separate AI settings page. The conversation itself does not render connection settings, source/model selectors, tool configuration, character counts, or usage totals. Availability and failure messages use simple learner-facing wording. Source selection, authorization and quotas are still enforced by the existing engine and backend; the full workspace retains its existing controls.
