import fs from "node:fs";
import path from "node:path";
import { test, expect, qaOrigin, staffSession } from "./fixtures";
import { normalizeEvidenceText } from "../apps/main-web/src/features/reading/readingEvidenceText";

// Optional editorial regression suite: readonly published snapshots and original local media.
// API calls are isolated fixtures; this does not replace the real student submissions.
const directory = process.env.LISTENING_AUDIT_DIR;
const mediaDirectory = process.env.LISTENING_AUDIT_MEDIA_DIR;
const files = directory ? fs.readdirSync(directory).filter(f => f.endsWith("-published.json")) : [];
test.skip(!directory || !mediaDirectory, "Set audit snapshot and original media directories to run the 400-question editorial suite.");

for (const file of files) {
  test(`published Listening review ${file.slice(0, 8)}: all 40 evidence and audio links`, async ({ page }) => {
    test.setTimeout(180_000);
    await staffSession(page, "student");
    const draft = JSON.parse(fs.readFileSync(path.join(directory!, file), "utf8"));
    const testId = file.replace("-published.json", "");
    const media = draft.parts.map((p: any) => ({
      url: p.reviewAudio?.url || p.audioUrl || draft.fullAudioUrl,
      filename: p.reviewAudio?.filename || p.audioFilename || draft.fullAudioFilename,
    }));
    const sections = draft.parts.map((p: any, index: number) => ({
      key: p.id, sectionNo: p.partNo, title: p.title,
      contentHtml: fs.readFileSync(path.join(directory!, `${testId}-section-${p.partNo}.html`), "utf8"),
      audioMode: "PER_PART", audioUrl: media[index].url,
      reviewAudio: { ...p.reviewAudio, url: media[index].url, filename: media[index].filename },
      questionGroups: p.questionGroups.map((g: any) => ({
        key: g.id, title: g.title, typeFormat: g.typeFormat, instructions: g.instructions,
        answerConfig: { ...g, reviewAudioSeparate: true, reviewAudioOffsetSeconds: p.reviewAudio?.offsetSeconds || 0,
          questionReviewTimestamps: Object.fromEntries(g.questions.flatMap((q: any) => {
            const value = q.reviewAudioTimestamp || g.questionReviewTimestamps?.[q.id] || g.questionReviewTimestamps?.[q.number]
              || g.questionTimestamps?.[q.id] || g.questionTimestamps?.[q.number] || q.linkedAudioTimestamp;
            return [[q.id, value], [String(q.number), value]];
          })) },
        sharedOptions: g.sharedOptions.map((o: any) => ({ ...o, key: o.id, code: o.code || o.label })),
        questions: g.questions.map((q: any) => ({ ...q, key: q.id, maxScore: 1, options: q.options.map((o: any) => ({ ...o, key: o.id, code: o.label || o.code })) })),
      })),
    }));
    const questions = draft.parts.flatMap((p: any) => p.questionGroups.flatMap((g: any) => g.questions.map((q: any) => ({
      questionKey: q.id, questionNo: q.number, answer: {}, answered: false, correct: false, score: 0, maxScore: 1,
      correctAnswers: q.correctAnswers, explanation: q.explanation, evidenceSpans: [],
    }))));
    await page.route(`${qaOrigin}/api/v1/**`, async route => {
      const url = new URL(route.request().url()), pathname = url.pathname;
      if (pathname.endsWith("/student/access-plan")) return route.fulfill({ json: { plan: "BASIC" } });
      if (pathname.includes("/notifications")) return route.fulfill({ json: [] });
      if (pathname.endsWith("/attempts/audit-review/result")) return route.fulfill({ json: { attemptId: "audit-review", status: "GRADED", resultVisible: true, questions, correctCount: 0, incorrectCount: 0, unansweredCount: 40 } });
      if (pathname.endsWith("/attempts/audit-review")) return route.fulfill({ json: { attemptId: "audit-review", title: "Published Listening review audit", status: "GRADED", sections, responses: [], annotations: [] } });
      const recording = media.find((m: any) => pathname.endsWith(m.url));
      if (recording) {
        const filename = recording.filename === "p2-8-1-.mp3" ? "p2-8 (1).mp3" : recording.filename;
        return route.fulfill({ contentType: filename.endsWith(".m4a") ? "audio/mp4" : "audio/mpeg", body: fs.readFileSync(path.join(mediaDirectory!, filename)) });
      }
      if (pathname.includes("/files/")) return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"/>' });
      return route.fulfill({ status: 404, json: { message: "Unconfigured editorial fixture" } });
    });
    await page.goto("/student/listening/attempts/audit-review/explanations");
    for (const section of sections) {
      await page.getByRole("navigation", { name: "Chọn phần bài thi" }).getByRole("button", { name: `Part ${section.sectionNo}`, exact: true }).click();
      for (const group of section.questionGroups) for (const question of group.questions) {
        const button = page.getByRole("button", { name: `Xem giải thích câu ${question.number}`, exact: true }).first();
        if (await button.count()) await button.click();
        else await page.getByRole("button", { name: `Phát audio câu ${question.number}`, exact: true }).first().click();
        const timestamp = group.answerConfig.questionReviewTimestamps[question.key];
        const expected = timestamp.split(":").reduce((a: number, b: string) => a * 60 + Number(b), 0) + group.answerConfig.reviewAudioOffsetSeconds;
        await expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThanOrEqual(expected);
        expect(await page.locator("audio").evaluate((a: HTMLAudioElement) => a.currentTime)).toBeLessThan(expected + 4);
        await expect(page.locator("mark[data-evidence-mark]").first()).toBeVisible();
        const marked = normalizeEvidenceText((await page.locator("mark[data-evidence-mark]").allTextContents()).join(" "));
        const quote = question.evidenceQuote || group.answerConfig.questionEvidenceQuotes?.[question.key] || group.answerConfig.questionEvidenceQuotes?.[question.number];
        expect(marked.replace(/\s/g, "")).toContain(normalizeEvidenceText(quote).replace(/\s/g, ""));
      }
    }
  });
}
