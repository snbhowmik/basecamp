import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// RFC 6238 codes, as Google Authenticator, Microsoft Authenticator and the rest produce them: SHA-1, 6 digits, 30 seconds.
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(buf: Uint8Array) {
  let bits = 0, value = 0, out = "";
  for (const b of buf) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function unbase32(s: string) {
  const clean = s.replace(/[\s=]/g, "").toUpperCase();
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("Not base32");
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const newTotpSecret = () => base32(randomBytes(20));

export function totpAt(secret: string, counter: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", unbase32(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

/**
 * Accepts the code for now, or one step either side for clock drift.
 * Returns the matched time step, or null. Callers store it and refuse steps at or before it, so a code works once.
 */
export function verifyTotp(secret: string, code: string, now = Date.now()): number | null {
  const c = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const t = Math.floor(now / 30_000);
  for (const d of [-1, 0, 1]) if (timingSafeEqual(Buffer.from(totpAt(secret, t + d)), Buffer.from(c))) return t + d;
  return null;
}

export const otpauthUrl = (secret: string, account: string) =>
  `otpauth://totp/${encodeURIComponent(`BaseCamp:${account}`)}?secret=${secret}&issuer=BaseCamp&algorithm=SHA1&digits=6&period=30`;

/** Eight one-time recovery codes like 4f9a-c21e, for a lost phone. */
export const newRecoveryCodes = () => Array.from({ length: 8 }, () => randomBytes(4).toString("hex").replace(/^(.{4})/, "$1-"));
