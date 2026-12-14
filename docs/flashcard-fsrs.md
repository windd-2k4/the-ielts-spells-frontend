# Flashcard FSRS

Personal notebook study uses backend FSRS-6 through `io.github.open-spaced-repetition:fsrs:1.0.0`
([upstream](https://github.com/open-spaced-repetition/java-fsrs), MIT).
No scheduler dependency or memory calculation runs in the browser.

- Desired retention: 0.90, default model weights, no fuzzing.
- Learning steps: upstream defaults (1 minute, 10 minutes); relearning: 10 minutes.
  Long-term intervals are computed by FSRS, not a 1/3/7/14/30-day ladder.
- The four ratings are `AGAIN` (Quên), `HARD` (Khó, remembered with difficulty),
  `GOOD` (Nhớ), `EASY` (Dễ). Reveal the answer before rating.
- Due cards precede new cards. Up to 50 cards per batch, at most 20 new cards per student
  per Vietnamese calendar day, shared across topics. Due reviews have no daily cap.
- Cards without a nonblank meaning remain editable in the notebook and are excluded from study.
- A completed batch ends; refreshing fetches only cards currently due and eligible new cards.
  Short-term cards return when their actual due time arrives, not immediately on the next loop.

## API

Existing notebook CRUD and mastery APIs remain compatible.

`GET /api/v1/student/vocabulary/study?topicId=<uuid>` (topic optional):
returns `desiredRetention`, `dailyNewLimit`, `newRemainingToday`, `dueCount`, `newCount`,
`missingMeaningCount`, `nextDueAt`, `serverNow`, and `cards`.
Each study card contains the existing card, memory state (`NEW/LEARNING/REVIEW/RELEARNING`),
review count, stability, difficulty, computed retrievability, due time and four predicted next due times.
Preview intervals use the supplied server time, not the device clock.

`POST /api/v1/student/vocabulary/cards/{cardId}/reviews`:

```json
{"reviewId":"<uuid>","rating":"GOOD","expectedReviewCount":0}
```

Returns the updated study card. The server owns the review timestamp and schedule.
Retries reuse the same `reviewId`, rating and expected count; an already committed request
does not change memory or create a second log. A new stale request or early review returns 409.
Missing meanings/exhausted new allowance return 422; invalid data returns 400.
Foreign cards/topics return 404; authentication and existing self-profile read/update permissions apply.
Review commit, memory update and log insert are one transaction. Student-level row locking
serializes reviews and the shared daily quota; expected counts protect against stale tabs.

## Migration and existing data

Backend migration `V129__vocabulary_fsrs.sql` adds `student_vocabulary_memory` and
`student_vocabulary_reviews`, their constraints, indexes and RLS.
No existing vocabulary row, topic, meaning, legacy mastery or timestamp is rewritten.
Old cards are `NEW` to FSRS until their first real review. Legacy mastery is a separate tag;
it is never used to invent stability, difficulty or prior review events.
New words saved from Reading/Listening/Speaking/Writing and curated words saved to the notebook
enter the same pipeline once they have meanings. The curated multi-exercise lessons retain their existing flow.

Deploy backend with V129 before the frontend. No environment variables or new permissions.
Recovery: roll back the app if needed and retain the additive tables/history; do not delete or repair applied migrations.
Per-student model optimization is deferred until enough genuine review history exists.

## Verification

Backend: `mvn "-Dspring.config.import=" "-Dtest=VocabularyFsrsSchedulerTests,VocabularyStudyIntegrationTests" verify`
uses PostgreSQL 16 Testcontainers and the existing nonfinancial test application.
It includes signed-Bearer HTTP requests against a real random-port server and persistence checks.

Frontend: `pnpm typecheck`, `pnpm build`,
`pnpm exec playwright test --project=main-web e2e/fsrs-main-web.spec.ts`.
Browser tests isolate API fixtures and cover rating gates, all four ratings, retry IDs,
double-submit protection, finite batches, empty/error states, old card fields, mobile and dark mode.
