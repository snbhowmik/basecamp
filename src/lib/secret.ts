import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Small secrets kept in the database (two-factor keys, the SMTP password) are encrypted with AUTH_SECRET.
function key() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("Set AUTH_SECRET (32+ characters) in the environment.");
  return createHash("sha256").update(s).digest();
}

export function seal(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function unseal(sealed: string) {
  const [v, iv, tag, body] = sealed.split(".");
  if (v !== "v1") throw new Error("Unknown secret format");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
}
