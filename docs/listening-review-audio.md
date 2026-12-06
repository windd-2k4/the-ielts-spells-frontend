# Listening: full exam audio and section review audio

The exam keeps its existing `audioMode`, `fullAudioUrl`, and part `audioUrl` behavior. Each builder part can optionally add:

```json
{
  "reviewAudio": {
    "url": "/admin/library/resources/RESOURCE_ID/files/FILE_ID/content",
    "filename": "P2-8.mp3",
    "durationSeconds": 377
  }
}
```

Each question can store `reviewAudioTimestamp: "01:13"`. The builder writes these into its group's `questionReviewTimestamps`, indexed by both question ID and question number. These times start at zero in that section's review file. Existing `linkedAudioTimestamp` and `questionTimestamps` continue to refer to the existing delivery recording.

The backend materializes the local timestamp map into the published version. It exposes `ReadingSection.reviewAudio` and `answerConfig.reviewAudioSeparate: true` only after submission when the attempt permits viewing results. In-progress attempts keep their original delivery media. Published versions and existing attempts are not rewritten when a draft changes.

Review uses a section's optional review source, otherwise its original delivery source. A section with separate review audio only uses `questionReviewTimestamps`; a missing local timestamp never falls back to a time from the full recording. Selecting another section pauses the previous recording and clears pending seeks. Audio loading failures appear explicitly.

## Authoring and checking

1. Select **Audio làm bài**, choose **1 Audio Full (Thi thật)**, and attach the full recording.
2. Select **Audio sửa bài theo section**. In each Part, upload/select that section's recording and enter **Mốc sửa bài câu N**.
3. Save the draft and use **Xem trước → Xem lại** to check the section recording. The draft remains unpublished.
4. To inspect student review, publish a separate QA test in an isolated environment, submit an attempt, then open its detailed explanation page. Earlier published attempts intentionally retain their original snapshot.

No database migration is needed. Draft saves use optimistic revisions: conflicts no longer resend stale content over a newer draft. On a save error, preserve local edits and reopen the latest draft in a separate tab before reconciling changes.

## Verification

- `pnpm test`, `pnpm typecheck`, `pnpm build`.
- `pnpm exec playwright test --project=main-web --grep PW-LISTENING-REVIEW`: full recording, per-part legacy recording, and hybrid sources; seek times, section switching, desktop 1366×768 and mobile 390×844.
- Backend `ListeningReviewMetadataTests` and `ReadingPublishGateIntegrationTest` cover legacy behavior, hidden review metadata, and full-audio delivery followed by separate section review.

## Local audio files

On 2026-12-06 the four review recordings (`P1-9.mp3`, `P2-8.mp3`, `P3-11.mp3`, `P4-9.mp3`) in draft `9e255954-0dd3-40fa-89f4-2fb1780b4e42` were migrated to Supabase. All four cloud downloads matched the originals by SHA-256 before their storage metadata was switched atomically. Their IDs, application URLs, and the draft content stayed unchanged. This draft no longer depends on local audio storage; the retained local copies are backups only.

The existing storage implementation records a provider per file. Files uploaded using `LOCAL` remain readable after new uploads switch back to `SUPABASE`; old Supabase files retain their provider. Local media lives under the backend's configured `app.storage.local-directory` (default `data/uploads`). Back up this directory together with the database. Moving the application to another machine requires copying these files or explicitly migrating their storage records and bytes; changing only the global provider does not move existing files.
