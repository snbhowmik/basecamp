import assert from "node:assert/strict";
import { test } from "node:test";
import { grantProblem } from "../src/lib/grant";
import { covers } from "../src/lib/org";
import type { Viewer } from "../src/lib/auth";
import type { Permission } from "../src/lib/permissions";

const as = (perms: Permission[], unitPath: string | null, isSuperAdmin = false): Viewer => ({
  sessionId: "s", isSuperAdmin, assignments: [],
  user: { id: "u", name: "", email: "", username: null, kind: "STAFF", regNo: null, fetId: null, orgUnitId: null },
  acting: { id: "a", roleId: "r", roleName: "", unitId: null, unitName: "", unitPath, validUntil: null, permissions: new Set(perms) },
});
const hod = as(["core.roles.assign", "requests.request.view"], "/inst/cse/");

test("scope covers its own subtree only", () => {
  assert.ok(covers("/inst/cse/", "/inst/cse/btech/"));
  assert.ok(!covers("/inst/cse/", "/inst/cys/"));
  assert.ok(!covers("/inst/cse/", null), "campus-wide targets need campus scope");
  assert.ok(covers(null, "/anything/"));
});

test("you can only hand out what you hold, inside your part of the tree", () => {
  assert.equal(grantProblem(hod, ["requests.request.view"], "/inst/cse/sec-a/"), null);
  assert.match(grantProblem(hod, ["core.settings.manage"], "/inst/cse/")!, /don't have yourself/);
  assert.match(grantProblem(hod, ["requests.request.view"], "/inst/cys/")!, /outside/);
  assert.match(grantProblem(hod, ["requests.request.view"], null)!, /outside/, "can't grant campus-wide");
  assert.match(grantProblem({ ...hod, acting: null }, [], "/inst/cse/")!, /no role/);
  assert.equal(grantProblem(as([], "/x/", true), ["core.settings.manage"], null), null, "administrator is exempt");
});
