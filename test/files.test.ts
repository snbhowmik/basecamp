import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

// files.ts reads UPLOAD_DIR when loaded, so point it at a scratch folder first
const dir = await mkdtemp(path.join(tmpdir(), "basecamp-files-"));
process.env.UPLOAD_DIR = dir;
const { filesExpireAt, sweepOrphanFiles } = await import("../src/lib/files");
const { db } = await import("../src/lib/db");
after(() => db.close());

const day = 864e5;
const closedAt = new Date("2027-01-10T10:00:00+05:30");
const type = { needsDates: false, filesDaysDeclined: 3, filesDaysApproved: 7 as number | null };

test("rejected or withdrawn: the type's declined days after closing", () => {
  for (const status of ["REJECTED", "WITHDRAWN"]) {
    assert.equal(filesExpireAt({ status, closedAt, toDate: null, category: type })?.getTime(), closedAt.getTime() + 3 * day);
  }
});

test("approved: days after approval, or after the last OD day for dated types", () => {
  assert.equal(filesExpireAt({ status: "APPROVED", closedAt, toDate: null, category: type })?.getTime(), closedAt.getTime() + 7 * day);
  // event ends 20 Jan, so the clock starts at midnight IST on the 21st
  const dated = filesExpireAt({ status: "APPROVED", closedAt, toDate: "2027-01-20", category: { ...type, needsDates: true } });
  assert.equal(dated?.toISOString(), new Date("2027-01-28T00:00:00+05:30").toISOString());
  // approved after the event already ended: count from approval
  const late = new Date("2027-01-25T09:00:00+05:30");
  assert.equal(filesExpireAt({ status: "APPROVED", closedAt: late, toDate: "2027-01-20", category: { ...type, needsDates: true } })?.getTime(), late.getTime() + 7 * day);
});

test("kept: open requests, and approved ones on types that keep files", () => {
  assert.equal(filesExpireAt({ status: "PENDING", closedAt: null, toDate: null, category: type }), null);
  assert.equal(filesExpireAt({ status: "APPROVED", closedAt, toDate: null, category: { ...type, filesDaysApproved: null } }), null);
  // keeping approved files doesn't keep rejected ones
  assert.ok(filesExpireAt({ status: "REJECTED", closedAt, toDate: null, category: { ...type, filesDaysApproved: null } }));
});

test("the sweep removes old files with no row and leaves recent ones", async () => {
  const stale = randomUUID(), fresh = randomUUID();
  await writeFile(path.join(dir, stale), "x");
  await writeFile(path.join(dir, fresh), "x");
  await writeFile(path.join(dir, "notes.txt"), "not ours");
  const twoHoursAgo = new Date(Date.now() - 2 * 3600_000);
  await utimes(path.join(dir, stale), twoHoursAgo, twoHoursAgo);
  await utimes(path.join(dir, "notes.txt"), twoHoursAgo, twoHoursAgo);
  assert.equal(await sweepOrphanFiles(), 1);
  assert.deepEqual((await readdir(dir)).sort(), [fresh, "notes.txt"].sort());
});
