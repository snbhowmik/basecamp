import "dotenv/config";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { db, type Tx } from "../src/lib/db";
import { advance, actionableStep, resolveUnit } from "../src/lib/workflow";
import type { Viewer } from "../src/lib/auth";
import { activeAssignments } from "../src/lib/assignments";

// Every test runs in a transaction that is rolled back.
const undo = new Error("undo");
async function rolledBack(run: (orm: Tx["orm"]["public"]) => Promise<void>) {
  await db.transaction(async (tx) => { await run(tx.orm.public); throw undo; }).catch((e) => { if (e !== undo) throw e; });
}
after(() => db.close());

async function world(orm: Tx["orm"]["public"]) {
  const unit = async (parent: { path: string; id: string } | null, kind: string, code: string) => {
    const id = randomUUID();
    return orm.OrgUnit.create({ id, parentId: parent?.id ?? null, kind: kind as never, name: code, code, path: `${parent?.path ?? "/"}${id}/` });
  };
  const inst = await unit(null, "INSTITUTION", "T" + Date.now());
  const dept = await unit(inst, "DEPARTMENT", "CSE");
  const prog = await unit(dept, "PROGRAMME", "BTCSE");
  const batch = await unit(prog, "BATCH", "2024");
  const sec = await unit(batch, "SECTION", "A");
  const role = (name: string) => orm.Role.create({ name: name + randomUUID().slice(0, 6) });
  const [mentor, hod, dean, nobody] = [await role("Mentor"), await role("HOD"), await role("Dean"), await role("Nobody")];
  const user = (name: string) => orm.User.create({ name, email: `${randomUUID()}@t.test`, kind: "STAFF" });
  const student = await orm.User.create({ name: "S", email: `${randomUUID()}@t.test`, kind: "STUDENT", orgUnitId: sec.id });
  const m = await user("M"), h = await user("H"), d = await user("D");
  const am = await orm.RoleAssignment.create({ userId: m.id, roleId: mentor.id, orgUnitId: sec.id });
  const ah = await orm.RoleAssignment.create({ userId: h.id, roleId: hod.id, orgUnitId: dept.id });
  await orm.RoleAssignment.create({ userId: d.id, roleId: dean.id, orgUnitId: inst.id });
  // an expired HOD assignment closer to the student must be ignored
  await orm.RoleAssignment.create({ userId: d.id, roleId: hod.id, orgUnitId: prog.id, validUntil: new Date(Date.now() - 1000) });
  return { inst, dept, prog, batch, sec, mentor, hod, dean, nobody, student, m, h, am, ah };
}

const viewerFor = (userId: string, a: { id: string; roleId: string; orgUnitId: string | null }): Viewer => ({
  sessionId: "s", isSuperAdmin: false, assignments: [],
  user: { id: userId, name: "", email: "", username: null, kind: "STAFF", regNo: null, fetId: null, orgUnitId: null },
  acting: { id: a.id, roleId: a.roleId, roleName: "", unitId: a.orgUnitId, unitName: "", unitPath: null, validUntil: null, permissions: new Set() },
});

test("a role is found at the nearest unit above the applicant, ignoring expired holders", () =>
  rolledBack(async (orm) => {
    const w = await world(orm);
    assert.equal(await resolveUnit(orm, w.mentor.id, w.sec.path), w.sec.id);
    assert.equal(await resolveUnit(orm, w.hod.id, w.sec.path), w.dept.id);
    assert.equal(await resolveUnit(orm, w.dean.id, w.sec.path), w.inst.id);
    assert.equal(await resolveUnit(orm, w.nobody.id, w.sec.path), null);
  }));

test("a switched-off role grants nothing and routes nothing, and comes back when switched on", () =>
  rolledBack(async (orm) => {
    const w = await world(orm);
    await orm.Role.where({ id: w.hod.id }).updateFirst({ isActive: false });
    assert.equal(await resolveUnit(orm, w.hod.id, w.sec.path), null);
    assert.deepEqual((await activeAssignments(orm, w.h.id)).map((a) => a.roleId), []);
    await orm.Role.where({ id: w.hod.id }).updateFirst({ isActive: true });
    assert.equal(await resolveUnit(orm, w.hod.id, w.sec.path), w.dept.id);
    assert.deepEqual((await activeAssignments(orm, w.h.id)).map((a) => a.roleId), [w.hod.id]);
  }));

test("notify stops are passed, the first approval stop waits, approval walks to the end", () =>
  rolledBack(async (orm) => {
    const w = await world(orm);
    const cat = await orm.RequestCategory.create({ name: "OD" });
    const req = await orm.Request.create({ categoryId: cat.id, applicantId: w.student.id, unitPath: w.sec.path, title: "Hackathon" });
    await orm.RequestStep.createAll([
      { requestId: req.id, position: 1, roleId: w.mentor.id, participation: "NOTIFY" },
      { requestId: req.id, position: 2, roleId: w.hod.id, participation: "APPROVE" },
    ]);
    const actor = { id: w.student.id, actedAsId: null };
    await advance(orm, req.id, 0, actor);
    let steps = await orm.RequestStep.where({ requestId: req.id }).orderBy((s) => s.position.asc()).all();
    assert.deepEqual(steps.map((s) => [s.status, s.unitId]), [["NOTIFIED", w.sec.id], ["PENDING", w.dept.id]]);

    // the mentor was only informed and can't act; the HOD can; the student never can
    assert.equal(actionableStep(viewerFor(w.m.id, { ...w.am }), req, steps), null);
    assert.equal(actionableStep(viewerFor(w.h.id, { ...w.ah }), req, steps)?.position, 2);
    assert.equal(actionableStep(viewerFor(w.student.id, { ...w.ah }), req, steps), null);

    await orm.RequestStep.where({ requestId: req.id, position: 2 }).updateFirst({ status: "APPROVED" });
    await advance(orm, req.id, 3, actor);
    assert.equal((await orm.Request.where({ id: req.id }).first())?.status, "APPROVED");
    steps = await orm.RequestStep.where({ requestId: req.id }).all();
    assert.equal(steps.filter((s) => s.status === "PENDING").length, 0);
  }));

test("a stop nobody holds waits unrouted instead of being skipped", () =>
  rolledBack(async (orm) => {
    const w = await world(orm);
    const cat = await orm.RequestCategory.create({ name: "NOC" });
    const req = await orm.Request.create({ categoryId: cat.id, applicantId: w.student.id, unitPath: w.sec.path, title: "NOC" });
    await orm.RequestStep.create({ requestId: req.id, position: 1, roleId: w.nobody.id, participation: "APPROVE" });
    await advance(orm, req.id, 0, { id: null, actedAsId: null });
    const [step] = await orm.RequestStep.where({ requestId: req.id }).all();
    assert.equal(step.status, "PENDING");
    assert.equal(step.unitId, null);
    assert.equal((await orm.Request.where({ id: req.id }).first())?.status, "PENDING");
  }));

test("audit log is append-only", () =>
  rolledBack(async (orm) => {
    const row = await orm.AuditLog.create({ action: "test", entityType: "test" });
    await assert.rejects(() => orm.AuditLog.where({ id: row.id }).updateFirst({ action: "changed" }), /append-only/);
  }));
