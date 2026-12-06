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

Review uses a section's optional review source, otherwise its original delivery source. A section with separate review audio only uses `questionReviewTimestamps`; a missing local timestamp never falls back to a time from the full recording. Selecting another section pauses the previous recording and clears pending seeks intended for other recordings. Audio loading failures appear explicitly.

In Listening review, every magnifier/evidence action opens the explanation, locates the quoted evidence, and seeks/plays the recording at that question's configured timestamp. Repeated magnifier clicks keep the explanation open and replay that point. Reading retains its previous toggle behavior. Pending seeks carry the intended media source so changing sections or waiting for metadata cannot apply a time to the previous recording. A missing timestamp leaves the current playback position unchanged. Tests cover the magnifier itself on legacy full/per-part and hybrid sources, including a delayed section audio load.

The four transcripts in `[VOL 10] IELTS Listening Test 1` contain the supplied evidence excerpts, not a complete transcript. Imported `Câu N · MM:SS (mốc theo Section N)` source labels have been removed from the current published transcript; timing remains in the structured question metadata. Older attempt snapshots omit those labels visually while retaining their text offsets for evidence anchors. Existing attempt content and scores are not rewritten.

## Authoring and checking

1. Select **Audio làm bài**, choose **1 Audio Full (Thi thật)**, and attach the full recording.
2. Select **Audio sửa bài theo section**. In each Part, upload/select that section's recording and enter **Mốc sửa bài câu N**.
3. Save the draft and use **Xem trước → Xem lại** to check the section recording. The draft remains unpublished.
4. To inspect student review, publish a separate QA test in an isolated environment, submit an attempt, then open its detailed explanation page. Earlier published attempts intentionally retain their original snapshot.

No database migration is needed. Draft saves use optimistic revisions: conflicts no longer resend stale content over a newer draft. On a save error, preserve local edits and reopen the latest draft in a separate tab before reconciling changes.

Flow-chart questions use content steps separated by arrows. An authored arrow-only line is a connector, never another step. A flow chart can store a shared letter bank without changing its text-answer grading. The bank appears beside the chart on desktop and above it on mobile. Older snapshots with an inline A–G list in their instructions are displayed through the same layout; their stored content and answers remain unchanged. `PW-FLOW-16-20` checks six steps, five letter inputs, seven choices, review rendering, and responsive layout.

Flow-chart choice banks reuse `GapOptionBank` and `GapInlineSlot` from Summary Completion. They support drag/drop, click or keyboard selection, replacement, clearing, and disabling already-used choices unless reuse is allowed. Flow-chart text answers save the letter; explicit `OPTION_BANK` answers keep option IDs. Recognized old values such as `B a picture` are normalized to the corresponding letter when an editable attempt loads. Charts without choices retain ordinary text inputs. Browser tests exercise both legacy and structured flow banks and the existing Summary Completion interaction, including persistence after reload and keyboard use on mobile.

## Verification

- `pnpm test`, `pnpm typecheck`, `pnpm build`.
- `pnpm exec playwright test --project=main-web --grep PW-LISTENING-REVIEW`: full recording, per-part legacy recording, and hybrid sources; seek times, section switching, desktop 1366×768 and mobile 390×844.
- Backend `ListeningReviewMetadataTests` and `ReadingPublishGateIntegrationTest` cover legacy behavior, hidden review metadata, and full-audio delivery followed by separate section review.

## Local audio files

On 2026-12-06 the four review recordings (`P1-9.mp3`, `P2-8.mp3`, `P3-11.mp3`, `P4-9.mp3`) in draft `9e255954-0dd3-40fa-89f4-2fb1780b4e42` were migrated to Supabase. All four cloud downloads matched the originals by SHA-256 before their storage metadata was switched atomically. Their IDs, application URLs, and the draft content stayed unchanged. This draft no longer depends on local audio storage; the retained local copies are backups only.

The existing storage implementation records a provider per file. Files uploaded using `LOCAL` remain readable after new uploads switch back to `SUPABASE`; old Supabase files retain their provider. Local media lives under the backend's configured `app.storage.local-directory` (default `data/uploads`). Back up this directory together with the database. Moving the application to another machine requires copying these files or explicitly migrating their storage records and bytes; changing only the global provider does not move existing files.
