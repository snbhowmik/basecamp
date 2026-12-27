import "dotenv/config";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { db } from "../src/lib/db";
import { inRanges, overlaps, parseRanges, placeStudents, sectionFor } from "../src/lib/sections";

after(() => db.close());
const undo = new Error("undo");

test("register-number ranges read like printer pages", () => {
  const r = parseRanges(" ra2411030050001 - RA2411030050060 , RA2411030050075 ");
  assert.ok(Array.isArray(r));
  assert.ok(inRanges("RA2411030050001", r) && inRanges("RA2411030050060", r) && inRanges("RA2411030050075", r));
  assert.ok(!inRanges("RA2411030050061", r) && !inRanges("RA24110300500601", r) && !inRanges("RB2411030050030", r));
  assert.equal(typeof parseRanges("RA2411030050060-RA2411030050001"), "string");
  assert.equal(typeof parseRanges("RA24-RA2411030050001"), "string");
  assert.equal(typeof parseRanges("hello"), "string");
  assert.deepEqual(parseRanges(""), []);
  assert.ok(overlaps(parseRanges("RA001-RA060") as never, parseRanges("RA060-RA090") as never));
  assert.ok(!overlaps(parseRanges("RA001-RA060") as never, parseRanges("RA061-RA090") as never));
});

test("students move into the section their number falls in, with their student role, and back out", () =>
  db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const unit = async (parent: { id: string; path: string } | null, kind: string, code: string, regNoRanges: string | null = null) => {
      const id = randomUUID();
      return orm.OrgUnit.create({ id, parentId: parent?.id ?? null, kind: kind as never, name: code, code, path: `${parent?.path ?? "/"}${id}/`, regNoRanges });
    };
    const batch = await unit(await unit(null, "INSTITUTION", "T" + Date.now()), "BATCH", "2028");
    const a = await unit(batch, "SECTION", "A", "RA001-RA060");
    const b = await unit(batch, "SECTION", "B", "RA061-RA120, RA200");
    const role = await orm.Role.create({ name: "Student" + randomUUID().slice(0, 6) });
    const kid = async (regNo: string, at: string) => {
      const u = await orm.User.create({ name: regNo, email: `${randomUUID()}@t.test`, kind: "STUDENT", regNo, orgUnitId: at });
      await orm.RoleAssignment.create({ userId: u.id, roleId: role.id, orgUnitId: at });
      return u.id;
    };
    const s1 = await kid("RA005", batch.id), s2 = await kid("RA200", batch.id), s3 = await kid("RA500", batch.id);
    assert.equal(await placeStudents(orm, batch.id, role.id), 2);
    const at = async (id: string) => (await orm.User.where({ id }).first())!.orgUnitId;
    const roleAt = async (id: string) => (await orm.RoleAssignment.where({ userId: id }).first())!.orgUnitId;
    assert.equal(await at(s1), a.id); assert.equal(await roleAt(s1), a.id);
    assert.equal(await at(s2), b.id);
    assert.equal(await at(s3), batch.id);
    assert.equal(await sectionFor(orm, batch.id, "RA100"), b.id);
    // narrow A: s1 no longer fits and goes back to the batch
    await orm.OrgUnit.where({ id: a.id }).updateFirst({ regNoRanges: "RA010-RA060" });
    assert.equal(await placeStudents(orm, batch.id, role.id), 1);
    assert.equal(await at(s1), batch.id); assert.equal(await roleAt(s1), batch.id);
    throw undo;
  }).catch((e) => { if (e !== undo) throw e; }));
