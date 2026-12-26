import assert from "node:assert/strict";
import { test } from "node:test";
import { base32, totpAt, unbase32, verifyTotp } from "../src/lib/totp";
import { seal, unseal } from "../src/lib/secret";

// RFC 6238 appendix B, SHA-1 key "12345678901234567890"
const SECRET = base32(Buffer.from("12345678901234567890"));

test("matches the RFC 6238 test vectors", () => {
  assert.equal(totpAt(SECRET, Math.floor(59 / 30)), "287082");
  assert.equal(totpAt(SECRET, Math.floor(1111111109 / 30)), "081804");
  assert.equal(totpAt(SECRET, Math.floor(1234567890 / 30)), "005924");
  assert.equal(unbase32(SECRET).toString(), "12345678901234567890");
});

test("accepts one step of drift, nothing more", () => {
  const now = 1234567890_000;
  assert.equal(verifyTotp(SECRET, "005924", now), Math.floor(now / 30_000));
  assert.equal(verifyTotp(SECRET, totpAt(SECRET, Math.floor(now / 30_000) - 1), now), Math.floor(now / 30_000) - 1);
  assert.equal(verifyTotp(SECRET, totpAt(SECRET, Math.floor(now / 30_000) - 3), now), null);
  assert.equal(verifyTotp(SECRET, "12345", now), null);
});

test("sealed secrets round-trip and can't be altered", () => {
  process.env.AUTH_SECRET ??= "x".repeat(40);
  const s = seal("JBSWY3DPEHPK3PXP");
  assert.equal(unseal(s), "JBSWY3DPEHPK3PXP");
  const parts = s.split(".");
  parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("AA") ? "BB" : "AA");
  assert.throws(() => unseal(parts.join(".")));
});
