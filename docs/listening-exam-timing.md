# Listening exam: audio plus review time

The exam intro offers the original test duration, audio plus one minute, or audio plus two minutes (the default for attempts without an existing timing configuration). This applies to published Listening tests regardless of their audio mode; no test snapshots or historic results are rewritten.

Exam playback prefers the published full recording (`examAudioUrl`) when available. Otherwise it builds an ordered playlist from the sections' unique audio URLs. Question/Part navigation does not change the playing recording. Tracks advance automatically, with the final track starting the configured review window. Duration is read from the active audio, published metadata for other tracks, or a browser metadata probe if missing. Unavailable metadata prevents starting audio-based timing and offers retry.

The existing POST `/student/listening/attempts/{id}/listening-timing` endpoint configures timing once. Reloads retain that choice. POST `/listening-audio-finished` starts review once and cannot extend it on repeated requests. `StudentReadingAttempt.listeningAudioFinished` lets a refreshed page restore the review countdown without replaying audio or pausing the review. Existing browser session storage retains the current track and audio position during playback. Assigned attempts remain capped by their existing remaining time.

The visible countdown uses a wall-clock deadline synchronised from server remaining seconds. On expiry, the player flushes unsaved answers before submitting. Audio-based exam timing keeps the exam mode active throughout the attempt. Practice playback and previously configured original-duration attempts retain their existing behavior.

No new database migration, permission or environment variable is required. Deploy the frontend and backend together because the restored-review UI depends on the new response flag.

Verification covers full audio, multiple Parts, a single Part, hybrid full-exam/part-practice audio, duplicate ended events, reload during review, answer flush before automatic submission, persisted timing and invalid/unauthorised requests against isolated PostgreSQL.
