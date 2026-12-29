import "dotenv/config";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { db } from "../src/lib/db";
import { readFileSync } from "node:fs";
import { checkStudents, COLUMNS, MAX_BYTES, parseCsv, readCsvFile, writeStudents } from "../src/lib/student-import";

after(() => db.close());
const undo = new Error("undo");

test("CSV: quotes, doubled quotes, CRLF, BOM and blank lines", () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n\r\n1,2'), [["a", "b"], ["x, y", 'say "hi"'], ["1", "2"]]);
});

test("the upload must really be UTF-8 CSV text, whatever its name", () => {
  const enc = (t: string) => new TextEncoder().encode(t);
  assert.deepEqual(readCsvFile("a.csv", enc("reg_no,name\n")), { text: "reg_no,name\n" });
  assert.deepEqual(readCsvFile("A.CSV", enc("x")), { text: "x" });
  assert.ok("error" in readCsvFile("a.xlsx", enc("reg_no")));
  assert.ok("error" in readCsvFile("a.csv", new Uint8Array()));
  assert.ok("error" in readCsvFile("a.csv", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14]))); // xlsx renamed
  assert.ok("error" in readCsvFile("a.csv", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))); // old .xls
  assert.ok("error" in readCsvFile("a.csv", new Uint8Array([0x61, 0x00, 0x62]))); // binary
  assert.ok("error" in readCsvFile("a.csv", new Uint8Array([0x61, 0xff, 0xfe, 0x62]))); // not UTF-8
  assert.ok("error" in readCsvFile("a.csv", new Uint8Array(MAX_BYTES + 1).fill(0x61)));
});

test("the downloadable template is a .csv with exactly the import columns", () => {
  const rows = parseCsv(readFileSync(new URL("../public/templates/students-template.csv", import.meta.url), "utf8"));
  assert.deepEqual(rows, [[...COLUMNS]]);
});

test("every row is checked before anything is written, then students land in their section", () =>
  db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const unit = async (parent: { id: string; path: string } | null, kind: string, code: string, extra = {}) => {
      const id = randomUUID();
      return orm.OrgUnit.create({ id, parentId: parent?.id ?? null, kind: kind as never, name: code, code, path: `${parent?.path ?? "/"}${id}/`, ...extra });
    };
    const batch = await unit(await unit(null, "INSTITUTION", "T" + Date.now()), "BATCH", "2028", { regNoPrefix: "RA24" });
    const a = await unit(batch, "SECTION", "A", { regNoRanges: "RA2400000000001-RA2400000000050" });
    const b = await unit(batch, "SECTION", "B");
    const role = await orm.Role.create({ name: "Student" + randomUUID().slice(0, 6) });
    const t = Date.now().toString(36);
    await orm.User.create({ name: "Taken", email: `zz${t}@srmist.edu.in`, kind: "STUDENT", regNo: "RA2400000000099" });
    const all = () => true;

    const csv = [
      "Register number,Name,Username,Section",
      `RA2400000000001,Asha  K,a1${t},`,         // placed in A by its range
      `RA2400000000060,Bala,b1${t},b`,           // section named
      `RA2400000000061,Chitra,c1${t}@srmist.edu.in,`, // SRM email as username, no range: stays in the batch
    ].join("\n");
    const ok = await checkStudents(orm, csv, batch.id, "create", all);
    assert.ok(typeof ok !== "string");
    assert.deepEqual(ok.problems, []);
    assert.deepEqual(ok.rows.map((r) => r.unitId), [a.id, b.id, batch.id]);
    assert.equal(ok.rows[0].name, "Asha K");
    assert.equal(ok.rows[2].username, `c1${t}`);

    const bad = await checkStudents(orm, [
      "reg_no,name,username,section",
      `RA2400000000001,X,x1${t},`,
      `RA2400000000001,Y,y1${t},`,      // duplicate in file
      `RA2500000000002,Z,z1${t},`,      // wrong batch prefix
      `RA2400000000003,,w1${t},`,       // no name
      `RA2400000000004,V,v1${t},Q`,     // no such section
      `RA2400000000099,U,u1${t},`,      // already has an account
      `RA2400000000005,T,zz${t},`,      // username taken
    ].join("\n"), batch.id, "create", all);
    assert.ok(typeof bad !== "string");
    assert.deepEqual(bad.problems.map((p) => p.line), [3, 4, 5, 6, 7, 8]);
    assert.equal(typeof (await checkStudents(orm, "reg_no,name,phone\n", batch.id, "create", all)), "string");

    await writeStudents(orm, ok.rows, "create", role.id);
    const asha = await orm.User.where({ regNo: "RA2400000000001" }).first();
    assert.equal(asha?.orgUnitId, a.id);
    assert.equal(asha?.email, `a1${t}@srmist.edu.in`);
    assert.equal(asha?.passwordHash, null);
    assert.equal((await orm.RoleAssignment.where({ userId: asha!.id }).first())?.orgUnitId, a.id);

    // update: rename and move Bala to A; Chitra, in no section, is not touched by a blank section
    const up = await checkStudents(orm, `reg_no,name,username,section\nRA2400000000060,Bala R,,A\n`, batch.id, "update", all);
    assert.ok(typeof up !== "string" && !up.problems.length);
    await writeStudents(orm, up.rows, "update", role.id);
    const bala = await orm.User.where({ regNo: "RA2400000000060" }).first();
    assert.equal(bala?.name, "Bala R");
    assert.equal(bala?.orgUnitId, a.id);
    assert.equal((await orm.RoleAssignment.where({ userId: bala!.id }).first())?.orgUnitId, a.id);
    const denied = await checkStudents(orm, `reg_no,name,username\nRA2400000000060,B,\n`, batch.id, "update", () => false);
    assert.ok(typeof denied !== "string" && denied.problems.length === 1);
    throw undo;
  }).catch((e) => { if (e !== undo) throw e; }));
