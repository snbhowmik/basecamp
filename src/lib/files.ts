import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { db, type Orm } from "./db";

const DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads");
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_FILES = 5;
export const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp";
const PROOF_KEEP_DAYS = 7;
const DAY = 864e5;

/** The real type, from the first bytes. The browser's claim and the file name are not trusted. */
export function sniff(b: Uint8Array): string | null {
  const at = (i: number, ...xs: number[]) => xs.every((x, k) => b[i + k] === x);
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

export type Upload = { name: string; mime: string; bytes: Uint8Array };

/** Files from a form field: PDF or images, each under 5 MB, at most `max`. */
export async function readUploads(data: FormData, key = "files", max = MAX_FILES): Promise<{ files: Upload[] } | { error: string }> {
  const given = data.getAll(key).filter((f): f is File => f instanceof File && f.size > 0);
  if (given.length > max) return { error: `Attach at most ${max} files.` };
  const files: Upload[] = [];
  for (const f of given) {
    if (f.size > MAX_FILE_BYTES) return { error: `${f.name} is over 5 MB.` };
    const bytes = new Uint8Array(await f.arrayBuffer());
    const mime = sniff(bytes);
    if (!mime) return { error: `${f.name} isn't a PDF, PNG, JPEG or WebP file.` };
    const name = f.name.replace(/[^\w.\- ()]/g, "_").slice(-120) || "file";
    files.push({ name, mime, bytes });
  }
  return { files };
}

/** Record and write files. Call inside the transaction that owns them. */
export async function storeFiles(orm: Orm, files: Upload[], meta: { requestId: string | null; ownerId: string; uploadedById: string }) {
  if (!files.length) return [];
  await mkdir(DIR, { recursive: true });
  const rows = [];
  for (const f of files) {
    const row = await orm.Attachment.create({ ...meta, name: f.name, mime: f.mime, size: f.bytes.length, sha256: createHash("sha256").update(f.bytes).digest("hex") });
    // if the transaction then rolls back, this file has no row; sweepOrphanFiles removes it an hour later
    await writeFile(path.join(DIR, row.id), f.bytes, { flag: "wx" });
    rows.push(row);
  }
  return rows;
}

export const fileBytes = (id: string) => readFile(path.join(DIR, id));

async function removeBytes(orm: Orm, id: string) {
  await unlink(path.join(DIR, id)).catch((e) => { if (e.code !== "ENOENT") throw e; });
  await orm.Attachment.where({ id }).updateFirst({ deletedAt: new Date() });
}

type Retention = {
  status: string; closedAt: Date | null; /** YYYY-MM-DD */ toDate: string | null;
  category: { needsDates: boolean; filesDaysDeclined: number; filesDaysApproved: number | null } | null;
};

/**
 * When a request's files are deleted, set per request type: some days after it is rejected or withdrawn,
 * or some days after approval (after the last OD day for dated types). Null means they are kept.
 */
export function filesExpireAt(r: Retention): Date | null {
  if (!r.closedAt || !r.category) return null;
  const c = r.category;
  if (r.status === "REJECTED" || r.status === "WITHDRAWN") return new Date(r.closedAt.getTime() + c.filesDaysDeclined * DAY);
  if ((r.status === "APPROVED" || r.status === "LOGGED") && c.filesDaysApproved !== null) {
    const from = c.needsDates && r.toDate ? Math.max(r.closedAt.getTime(), Date.parse(`${r.toDate}T00:00:00+05:30`) + DAY) : r.closedAt.getTime();
    return new Date(from + c.filesDaysApproved * DAY);
  }
  return null;
}

/** Request files past their type's retention; a CGPA proof once replaced, or 7 days after the CGPA is verified. */
export async function purgeExpiredFiles(orm: Orm = db.orm.public, now = new Date()) {
  const proofCutoff = new Date(now.getTime() - PROOF_KEEP_DAYS * DAY);
  // shortcut: loads every live attachment each hour; index by expiry date if that ever gets slow
  const live = await orm.Attachment.where((a) => a.deletedAt.isNull())
    .include("request", (r) => r.include("category"))
    .all();
  const owners = [...new Set(live.filter((a) => !a.requestId && a.createdAt < proofCutoff).map((a) => a.ownerId))];
  const proofs = new Map((owners.length ? await orm.User.where((u) => u.id.in(owners)).select("id", "cgpaProofId", "cgpaVerifiedAt").all() : []).map((u) => [u.id, u]));
  let removed = 0;
  for (const a of live) {
    let expired: boolean;
    if (a.request) { const at = filesExpireAt(a.request); expired = !!at && at <= now; }
    else if (a.createdAt >= proofCutoff) expired = false;
    else { const u = proofs.get(a.ownerId); expired = !u || u.cgpaProofId !== a.id || (!!u.cgpaVerifiedAt && u.cgpaVerifiedAt < proofCutoff); }
    if (expired) { await removeBytes(orm, a.id); removed++; }
  }
  return removed;
}

/** Files on disk with no row: left by a save that failed after writing. Only touches files over an hour old, so saves in flight are safe. */
export async function sweepOrphanFiles(orm: Orm = db.orm.public, now = Date.now()) {
  const names = await readdir(DIR).catch((e) => { if (e.code === "ENOENT") return [] as string[]; throw e; });
  const old: string[] = [];
  for (const n of names) {
    if (!/^[0-9a-f-]{36}$/.test(n)) continue;
    if ((await stat(path.join(DIR, n))).mtimeMs < now - 3600_000) old.push(n);
  }
  let removed = 0;
  for (let i = 0; i < old.length; i += 500) {
    const batch = old.slice(i, i + 500);
    const known = new Set((await orm.Attachment.where((a) => a.id.in(batch)).select("id").all()).map((a) => a.id));
    for (const n of batch) if (!known.has(n)) { await unlink(path.join(DIR, n)).catch(() => {}); removed++; }
  }
  return removed;
}
