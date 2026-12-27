// DEVELOPMENT ONLY. Builds a small SRM Trichy structure, roles, request types and two staff
// accounts so the request flow can be tried end to end. Never run against a real deployment:
// there every unit, role and account is made by a person, through the app.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";
import { ROLE_TEMPLATES } from "../src/lib/permissions";

if (process.env.NODE_ENV === "production" || !process.argv.includes("--i-know-this-is-dev")) {
  console.error("Refusing: development only. Pass --i-know-this-is-dev.");
  process.exit(1);
}
const orm = db.orm.public;
const root = await orm.OrgUnit.where({ parentId: null, code: "SRMTRICHY" }).first();
if (!root) throw new Error("Create the SRMTRICHY institution in the app first.");
if (await orm.Role.first()) { console.log("Already seeded."); process.exit(0); }

async function unit(parent: { id: string; path: string }, kind: string, name: string, code: string, extra: Record<string, unknown> = {}) {
  const id = randomUUID();
  return orm.OrgUnit.create({ id, parentId: parent.id, path: `${parent.path}${id}/`, kind: kind as never, name, code, ...extra });
}
const fet = await unit(root, "FACULTY", "Engineering and Technology", "FET");
const schools = {
  "School of Computing": { SOC: { AI: ["Artificial Intelligence", null], AIML: ["Artificial Intelligence and Machine Learning", "1102605"], CSE: ["Computer Science and Engineering", "1100305"], CYS: ["Cyber Security", "1103005"], IT: ["Information Technology", null] } },
  "School of Biosciences and Technology": { SOBT: { FT: ["Food Technology", null], BT: ["Biotechnology", null] } },
} as const;
const depts: Record<string, { id: string; path: string }> = {};
const batches: Record<string, { id: string; path: string }> = {};
for (const [schoolName, byCode] of Object.entries(schools)) {
  const [[schoolCode, list]] = Object.entries(byCode);
  const school = await unit(fet, "SCHOOL", schoolName, schoolCode);
  for (const [code, [name, regCode]] of Object.entries(list as Record<string, readonly [string, string | null]>)) {
    const dept = await unit(school, "DEPARTMENT", `Department of ${name}`, code);
    depts[code] = dept;
    const prog = await unit(dept, "PROGRAMME", `B.Tech ${name}`, `BTECH-${code}`);
    for (const start of [2023, 2024, 2025, 2026]) {
      const b = await unit(prog, "BATCH", String(start + 4), String(start + 4), { startYear: start, endYear: start + 4, regNoPrefix: regCode ? `RA${String(start).slice(2)}${regCode}0` : null });
      batches[`${code}-${start}`] = b;
    }
  }
}
const secA = await unit(batches["CYS-2024"], "SECTION", "A", "A");

const roles: Record<string, string> = {};
for (const t of ROLE_TEMPLATES) {
  const r = await orm.Role.create({ name: t.name, description: t.description });
  roles[t.name] = r.id;
  await orm.RolePermission.createAll(t.permissions.map((permission) => ({ roleId: r.id, permission })));
}
await orm.Setting.upsert({ create: { key: "registrationOpen", value: true as never }, update: { value: true as never }, conflictOn: ["key"] });
await orm.Setting.upsert({ create: { key: "studentRoleId", value: roles.Student as never }, update: { value: roles.Student as never }, conflictOn: ["key"] });

const od = await orm.RequestCategory.create({ name: "On Duty", description: "Leave from class for an event." });
const tech = await orm.RequestCategory.create({ name: "Technical", parentId: od.id, classification: "TECH" });
const hack = await orm.RequestCategory.create({
  name: "Hackathon", parentId: tech.id, classification: "TECH", needsDates: true, description: "A hackathon at SRM or elsewhere.",
  fields: [
    { key: "event_name", label: "Event name", type: "text", required: true },
    { key: "organiser", label: "Organised by", type: "text", required: true },
    { key: "event_link", label: "Event page", type: "url", required: false },
  ] as never,
});
await orm.WorkflowStep.createAll([
  { categoryId: hack.id, position: 1, roleId: roles.Mentor, participation: "APPROVE" },
  { categoryId: hack.id, position: 2, roleId: roles.HOD, participation: "APPROVE" },
]);
const nonTech = await orm.RequestCategory.create({ name: "Non-technical", parentId: od.id, classification: "NON_TECH" });
const club = await orm.RequestCategory.create({ name: "Club event", parentId: nonTech.id, classification: "NON_TECH", needsDates: true });
await orm.WorkflowStep.createAll([
  { categoryId: club.id, position: 1, roleId: roles.Mentor, participation: "NOTIFY" },
  { categoryId: club.id, position: 2, roleId: roles.HOD, participation: "APPROVE" },
]);
const ach = await orm.RequestCategory.create({ name: "Achievement", kind: "LOG", description: "Record a certificate or prize." });
await orm.WorkflowStep.create({ categoryId: ach.id, position: 1, roleId: roles.Mentor, participation: "NOTIFY" });

const pw = await hashPassword("dev-staff-pass-1");
const staff = [
  { name: "Mentor Demo", username: "mentor.demo", fetId: "FET101", unit: depts.CYS, role: "Mentor", over: secA },
  { name: "HOD Demo", username: "hod.demo", fetId: "FET102", unit: depts.CYS, role: "HOD", over: depts.CYS },
];
for (const s of staff) {
  const u = await orm.User.create({ name: s.name, username: s.username, email: `${s.username}@srmist.edu.in`, kind: "STAFF", fetId: s.fetId, orgUnitId: s.unit.id, passwordHash: pw });
  await orm.RoleAssignment.create({ userId: u.id, roleId: roles[s.role], orgUnitId: s.over.id });
  await orm.RoleAssignment.create({ userId: u.id, roleId: roles.Faculty, orgUnitId: s.unit.id });
}
console.log("Seeded. Staff sign in as mentor.demo / hod.demo with dev-staff-pass-1.");
await db.close();
