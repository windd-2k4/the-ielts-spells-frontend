import { expect, test } from "./fixtures";

// Exercise the document and App Router requests independently of the student API.
for (const skill of ["reading", "listening", "speaking", "writing"]) {
  test(`${skill} resolves distinct attempt IDs on direct loads and client transitions`, async ({ request }) => {
    const views = ["result"];
    if (skill === "reading" || skill === "listening") views.push("explanations");
    for (const view of views) {
      for (const id of ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"]) {
        const url = `/student/${skill}/attempts/${id}/${view}`;
        const document = await request.get(url, { maxRedirects: 0 });
        expect(document.status(), url).toBe(200);
        const html = await document.text();
        expect(html).toContain(id);
        expect(html).not.toContain("NEXT_HTTP_ERROR_FALLBACK;404");
        const flight = await request.get(url, { headers: { RSC: "1" }, maxRedirects: 0 });
        expect(flight.status(), url).toBe(200);
        expect(flight.headers()["content-type"]).toContain("text/x-component");
        expect(await flight.text()).toContain(id);
      }
    }
  });
}
