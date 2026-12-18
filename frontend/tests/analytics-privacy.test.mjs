import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeProperties, shouldCapture } from "../features/analytics/sanitize.ts";

test("analytics drops blocked and unlisted properties", () => {
  assert.deepEqual(sanitizeProperties({ listing_id: "abc", email: "student@example.com", phone: "+96112345678", message: "hello", q: "private", title: "private" }, ["listing_id", "email", "phone", "message", "q"]), { listing_id: "abc" });
  assert.deepEqual(sanitizeProperties({ campus_id: "student@example.com" }, ["campus_id"]), {});
  assert.deepEqual(sanitizeProperties({ reason_code: "validation", code: "123456" }, ["reason_code", "code"]), { reason_code: "validation" });
});

test("opt-out and admin routes short-circuit capture", () => {
  assert.equal(shouldCapture(true, "/search"), false);
  assert.equal(shouldCapture(false, "/admin/analytics"), false);
  assert.equal(shouldCapture(false, null), false);
  assert.equal(shouldCapture(false, "/search"), true);
});
