import assert from "node:assert/strict";
import { test } from "node:test";
import { anyCodeApplies, codeAccepted } from "../src/lib/otp";
import { sha256 } from "../src/lib/password";

test("any six digits work only for students, and only while the setting is on", () => {
  assert.equal(anyCodeApplies(true, "RESET", "STUDENT"), true);
  assert.equal(anyCodeApplies(true, "REGISTER", "STUDENT"), true);
  assert.equal(anyCodeApplies(true, "RESET", "STAFF"), false); // staff and the administrator: never
  assert.equal(anyCodeApplies(false, "RESET", "STUDENT"), false);
  assert.equal(anyCodeApplies(false, "REGISTER", "STUDENT"), false);
});

test("a code is checked against its hash unless any code is allowed, and must still be six digits", () => {
  const h = sha256("482913");
  assert.ok(codeAccepted(h, "482913", false));
  assert.ok(!codeAccepted(h, "000000", false));
  assert.ok(codeAccepted(h, "000000", true));
  assert.ok(!codeAccepted(h, "12345", true));
  assert.ok(!codeAccepted(h, "abcdef", true));
  assert.ok(!codeAccepted(h, "", true));
});
