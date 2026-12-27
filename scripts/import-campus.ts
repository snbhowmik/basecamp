// Builds the real SRM Trichy structure and staff accounts from a copy of the campus website's data
// (institution.json, schools.json, school-division.json and fac/*.json in one folder).
// The data folder holds real names and emails: keep it out of git and pass its path.
//
//   CAMPUS_PASSWORD=... ADMIN_EMAIL=... npx tsx scripts/import-campus.ts /path/to/site
//
// Safe to run again: units, people and roles that already exist are left as they are.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";
import { ROLE_TEMPLATES } from "../src/lib/permissions";
import { usernameProblem } from "../src/lib/identity";

const dir = process.argv[2];
const password = process.env.CAMPUS_PASSWORD ?? "";
if (!dir) { console.error("Usage: CAMPUS_PASSWORD=... npx tsx scripts/import-campus.ts <data folder>"); process.exit(1); }
if (password.length < 10) { console.error("Set CAMPUS_PASSWORD (at least 10 characters). Every imported account starts with it."); process.exit(1); }
const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@srmist.edu.in").toLowerCase();

type Site = { _id: string; name: string; slug: string; institutionId?: string; schoolId?: string };
type Person = { _id: string; facultyName: string; facultyEmail: string; designation?: string; school?: string; schoolDivision?: string; hidden?: boolean };
const read = async <T,>(f: string): Promise<T> => {
  const j = JSON.parse(await readFile(path.join(dir, f), "utf8"));
  return (j && typeof j === "object" && "data" in j ? j.data : j) as T;
};
const clean = (s: string) => s.replace(/\uFEFF/g, "").replace(/\s+/g, " ").trim();

// short codes; the website's slugs are long or clash (two MBA entries)
const FACULTY_CODES: Record<string, string> = {
  "engineering-and-technology": "FET", "faculty-of-liberal-arts-and-business-studies": "FLABS", "faculty-of-management": "FOM",
  "college-of-physiotherapy": "CPT", "college-of-occupational-therapy": "COT", "allied-health-sciences": "AHS", "institute-of-hotel-management": "IHM",
};
const SCHOOL_CODES: Record<string, string> = {
  cs: "CS", commerce: "COMMERCE", bba: "BBA", cse: "SOC", "school-eee": "SEEE", mechanical: "SME", "bio-tech": "SOBT", science: "SOS", language: "SOL",
};
const DIVISION_CODES: Record<string, string> = {
  maths: "MATHS", physics: "PHYSICS", chemistry: "CHEMISTRY", "bio-tech": "BT", "food-tech": "FT", EEE: "EEE", ECE: "ECE", "ECE-DS": "ECE-DS", BME: "BME",
  "department-of-artificial-intelligence": "AI", "department-of-artificial-intelligence-and-machine-learning": "AIML",
  "department-of-big-data-analytics-and-data-science": "BDA", "department-of-computer-application": "CA",
  "department-of-computer-science-and-business-systems": "CSBS", "department-of-computer-science-and-engineering": "CSE",
  "department-of-cyber-security": "CYS", "department-of-information-technology": "IT",
};
const schoolCode = (s: Site) => (s.slug === "mba" ? (/health/i.test(s.name) ? "MBA-HHM" : "MBA") : SCHOOL_CODES[s.slug] ?? s.slug.toUpperCase().slice(0, 32));
// B.Tech programmes students register into, with four batches each (named by graduating year)
const BTECH = ["AI", "AIML", "CSE", "CYS", "IT", "FT", "BT"];
const GRADUATING = [2027, 2028, 2029, 2030];

const orm = db.orm.public;
let created = 0;
async function unit(parent: { id: string; path: string } | null, kind: string, name: string, code: string, extra: Record<string, unknown> = {}) {
  const found = await orm.OrgUnit.where(parent ? { parentId: parent.id, code } : { parentId: null, code }).first();
  if (found) return found;
  const id = randomUUID();
  created++;
  return orm.OrgUnit.create({ id, parentId: parent?.id ?? null, path: `${parent?.path ?? "/"}${id}/`, kind: kind as never, name, code, ...extra });
}

const [faculties, schools, divisions] = await Promise.all([read<Site[]>("institution.json"), read<Site[]>("schools.json"), read<Site[]>("school-division.json")]);
const staffFiles = (await readdir(path.join(dir, "fac"))).filter((f) => f.endsWith(".json"));
const people = (await Promise.all(staffFiles.map((f) => read<Person[]>(path.join("fac", f))))).flat().filter((p) => !p.hidden);

// structure: SRMTRICHY > FET > schools (or departments) > divisions
const root = await unit(null, "INSTITUTION", "SRM Institute of Science and Technology, Tiruchirappalli", "SRMTRICHY");
const byWebsiteId = new Map<string, { id: string; path: string }>();
// only Engineering and Technology for now; the other faculties come later
for (const f of faculties.filter((f) => FACULTY_CODES[f.slug] === "FET")) byWebsiteId.set(f._id, await unit(root, "FACULTY", clean(f.name), FACULTY_CODES[f.slug] ?? f.slug.toUpperCase().slice(0, 32)));
for (const s of schools) {
  const parent = byWebsiteId.get(s.institutionId ?? "");
  if (!parent) { console.warn(`skipped ${s.name}: its faculty isn't listed`); continue; }
  const name = clean(s.name);
  byWebsiteId.set(s._id, await unit(parent, /^school/i.test(name) ? "SCHOOL" : "DEPARTMENT", name, schoolCode(s)));
}
const deptByCode = new Map<string, { id: string; path: string }>();
for (const d of divisions) {
  const parent = byWebsiteId.get(d.schoolId ?? "");
  if (!parent) { console.warn(`skipped ${d.name}: its school isn't listed`); continue; }
  const code = DIVISION_CODES[d.slug] ?? d.slug.toUpperCase().slice(0, 32);
  const u = await unit(parent, "DEPARTMENT", clean(d.name).replace(/Cyber security/, "Cyber Security"), code);
  byWebsiteId.set(d._id, u);
  deptByCode.set(code, u);
}
for (const code of BTECH) {
  const dept = deptByCode.get(code);
  if (!dept) continue;
  const name = (await orm.OrgUnit.where({ id: dept.id }).first())!.name.replace(/^Department of /, "");
  const prog = await unit(dept, "PROGRAMME", `B.Tech ${name}`, `BTECH-${code}`);
  for (const grad of GRADUATING) await unit(prog, "BATCH", String(grad), String(grad), { startYear: grad - 4, endYear: grad });
}

// roles from the templates, then the settings that point at them
const roles = new Map((await orm.Role.all()).map((r) => [r.name, r.id]));
for (const t of ROLE_TEMPLATES) {
  if (roles.has(t.name)) continue;
  const r = await orm.Role.create({ name: t.name, description: t.description });
  await orm.RolePermission.createAll(t.permissions.map((permission) => ({ roleId: r.id, permission })));
  roles.set(t.name, r.id);
}
await orm.Setting.upsert({ create: { key: "studentRoleId", value: roles.get("Student") as never }, update: {}, conflictOn: ["key"] });

const hash = await hashPassword(password);
if (!(await orm.User.where({ isSuperAdmin: true }).first())) {
  await orm.User.create({ name: "Campus Administrator", email: adminEmail, kind: "STAFF", isSuperAdmin: true, passwordHash: hash });
  console.log(`Administrator: ${adminEmail}`);
}

// staff: Faculty over their department; HOD too when the website says so
async function assign(userId: string, roleName: string, unitId: string) {
  const roleId = roles.get(roleName)!;
  if (await orm.RoleAssignment.where({ userId, roleId, orgUnitId: unitId }).first()) return;
  await orm.RoleAssignment.create({ userId, roleId, orgUnitId: unitId });
}
let added = 0, heads = 0;
for (const p of people) {
  const email = p.facultyEmail.trim().toLowerCase();
  const home = byWebsiteId.get(p.schoolDivision ?? "") ?? byWebsiteId.get(p.school ?? "");
  if (!email || !home) { console.warn(`skipped ${p.facultyName}: no email or department`); continue; }
  let user = await orm.User.where({ email }).first();
  if (!user) {
    const local = email.split("@")[0];
    const username = !usernameProblem(local) && !(await orm.User.where({ username: local }).first()) ? local : null;
    user = await orm.User.create({ name: clean(p.facultyName), email, username, kind: "STAFF", orgUnitId: home.id, designation: clean(p.designation ?? "") || null, passwordHash: hash });
    added++;
  }
  await assign(user.id, "Faculty", home.id);
  if (/\bho?d\b/i.test(p.designation ?? "")) { await assign(user.id, "HOD", home.id); heads++; }
}
console.log(`Units created: ${created}. Staff added: ${added} of ${people.length}. HODs: ${heads}.`);

// starter request types, only on an empty campus; the office edits them in Framework
if (!(await orm.RequestCategory.first())) {
  const r = (n: string) => roles.get(n)!;
  const steps = (categoryId: string, list: [string, "APPROVE" | "NOTIFY"][]) =>
    orm.WorkflowStep.createAll(list.map(([role, participation], i) => ({ categoryId, position: i + 1, roleId: r(role), participation })));
  const event = [
    { key: "event_name", label: "Event name", type: "text", required: true },
    { key: "organiser", label: "Organised by", type: "text", required: true },
    { key: "event_link", label: "Event page", type: "url", required: false },
  ];
  const od = await orm.RequestCategory.create({ name: "On Duty", description: "Leave from class for an event." });
  const tech = await orm.RequestCategory.create({ name: "Technical", parentId: od.id, classification: "TECH" });
  for (const name of ["Hackathon", "Conference or paper presentation", "Workshop or internship"]) {
    const c = await orm.RequestCategory.create({ name, parentId: tech.id, classification: "TECH", needsDates: true, fields: event as never });
    await steps(c.id, [["Mentor", "APPROVE"], ["HOD", "APPROVE"]]);
  }
  const non = await orm.RequestCategory.create({ name: "Non-technical", parentId: od.id, classification: "NON_TECH" });
  const cult = await orm.RequestCategory.create({ name: "Cultural or sports event", parentId: non.id, classification: "NON_TECH", needsDates: true, fields: event as never });
  await steps(cult.id, [["Mentor", "NOTIFY"], ["HOD", "APPROVE"], ["Campus life coordinator", "APPROVE"]]);
  const club = await orm.RequestCategory.create({
    name: "Club or student body event", parentId: non.id, classification: "NON_TECH", needsDates: true, fields: event as never,
    description: "File this while acting for your club or student body, so it goes to its coordinator.",
  });
  await steps(club.id, [["Club coordinator", "APPROVE"], ["Campus life coordinator", "APPROVE"]]);
  const ach = await orm.RequestCategory.create({ name: "Achievement", kind: "LOG", description: "Record a certificate or prize." });
  await steps(ach.id, [["Mentor", "NOTIFY"]]);
  console.log("Starter request types created.");
}
await db.close();
