# Writing moderation screenshot fixture

Explicit local demo using the real `WritingWordReviewModal` component. The student, essay, chart, annotations, and scores are illustrative fixtures, not research observations or real learner records. The chart is original SVG artwork generated from the values shown in the essay.

From `apps/management-web`, run:

```sh
pnpm exec vite --configLoader runner --host 127.0.0.1 --port 5176 --strictPort
```

Open `http://127.0.0.1:5176/dev-fixtures/paper-review/index.html`.

Use the **Nhận xét (2)** and **Chấm điểm** tabs for the two preview states. Save/publish callbacks update only a demo message in browser memory. This entry does not mount the application router or alter authentication, database records, or production API responses. It is not included in the production build entry.

The screenshots are pending author approval and have not been added to the manuscript.

Type-check the fixture with `pnpm exec tsc -b dev-fixtures/paper-review/tsconfig.json --pretty false`.
