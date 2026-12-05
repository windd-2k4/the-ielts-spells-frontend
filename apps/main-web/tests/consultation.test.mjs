import assert from "node:assert/strict";
import test from "node:test";
import { consultationPayload, submitConsultation } from "../src/lib/consultation.ts";

const form = { fullName: "  Nguyễn An  ", phone: "090 123 4567", email: "", currentBand: "3.0-5.0", targetBand: "7.5+", course: "foundation-lr", notes: "  Học buổi tối  " };

test("consultation preserves the self-reported range and normalizes contact details", () => {
  assert.deepEqual(consultationPayload(form), {
    fullName: "Nguyễn An", phone: "0901234567", email: null, currentLevel: "3.0-5.0",
    targetBand: 7.5, interestedProgram: "foundation-lr", notes: "Học buổi tối",
  });
  assert.throws(() => consultationPayload({ ...form, phone: "abc0901234567" }), /điện thoại/);
});

test("consultation uses the public API without authentication and propagates save failures", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      assert.ok(String(url).endsWith("/api/v1/public/leads"));
      assert.equal(init.method, "POST");
      assert.equal(new Headers(init.headers).has("Authorization"), false);
      assert.equal(JSON.parse(init.body).notes, "Học buổi tối");
      return Response.json({ id: "receipt-1" }, { status: 201 });
    };
    assert.deepEqual(await submitConsultation(form), { id: "receipt-1" });
    globalThis.fetch = async () => Response.json({ message: "Chưa lưu được" }, { status: 503 });
    await assert.rejects(submitConsultation(form), /Chưa lưu được/);
  } finally { globalThis.fetch = originalFetch; }
});
