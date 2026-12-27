import Link from "next/link";
import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { allUnits, batchYears, buildTree, KIND_LABEL, unitDisplay, type TreeNode } from "@/lib/org";
import { Badge } from "@/components/app/bits";

type Person = { id: string; name: string; designation: string | null; regNo: string | null; fetId: string | null; username: string | null; status: string; isSuperAdmin: boolean };

/**
 * Everyone, laid out by the org tree: each unit lists the staff placed in it, then its child units.
 * Students load only for the unit picked with ?unit=, so 15k of them never render at once.
 */
export async function PeopleTree({ base, profileBase, unitId: raw }: { base: string; profileBase: string; unitId?: string }) {
  const orm = db.orm.public;
  const unitId = raw && /^[0-9a-f-]{36}$/i.test(raw) ? raw : undefined; // from the URL: anything else would make Postgres throw
  const cols = ["id", "name", "designation", "regNo", "fetId", "username", "status", "isSuperAdmin", "orgUnitId"] as const;
  const now = new Date();
  // shortcut: the mentor role is found by its name, as on the Org structure page
  const mentorRole = await orm.Role.where({ name: "Mentor" }).select("id").first();
  const [units, staff, studentUnits, students, mentorRows] = await Promise.all([
    allUnits(orm),
    orm.User.where({ kind: "STAFF" }).select(...cols).orderBy((u) => u.name.asc()).all(),
    // shortcut: one column per student to count them; move to a per-unit count query past ~100k students
    orm.User.where({ kind: "STUDENT" }).select("orgUnitId").all(),
    unitId ? orm.User.where({ kind: "STUDENT", orgUnitId: unitId }).select(...cols).orderBy((u) => u.name.asc()).all() : Promise.resolve([]),
    mentorRole
      ? orm.RoleAssignment.where((a) => and(a.roleId.eq(mentorRole.id), a.validFrom.lte(now), or(a.validUntil.isNull(), a.validUntil.gt(now)))).include("user").all()
      : Promise.resolve([]),
  ]);
  const mentorsOf = new Map<string, { id: string; name: string }[]>();
  for (const m of mentorRows) if (m.orgUnitId && m.user) mentorsOf.set(m.orgUnitId, [...(mentorsOf.get(m.orgUnitId) ?? []), { id: m.user.id, name: m.user.name }]);

  const staffIn = new Map<string, Person[]>();
  for (const p of staff) if (p.orgUnitId) staffIn.set(p.orgUnitId, [...(staffIn.get(p.orgUnitId) ?? []), p]);
  const studentsIn = new Map<string, number>();
  for (const s of studentUnits) if (s.orgUnitId) studentsIn.set(s.orgUnitId, (studentsIn.get(s.orgUnitId) ?? 0) + 1);

  const roots = buildTree(units.filter((u) => u.isActive));
  const total = (n: TreeNode): number => (staffIn.get(n.id)?.length ?? 0) + (studentsIn.get(n.id) ?? 0) + n.children.reduce((a, c) => a + total(c), 0);
  const picked = unitId ? units.find((u) => u.id === unitId) : null;
  const onPath = (n: TreeNode) => !!picked && picked.path.startsWith(n.path);
  const unplaced = staff.filter((p) => !p.orgUnitId);

  const person = (p: Person) => (
    <li key={p.id} className="flex flex-wrap items-baseline gap-x-2 py-1">
      <Link className="text-link" href={`${profileBase}/${p.id}`}>{p.name}</Link>
      <span className="text-sm text-muted-foreground">{[p.designation, p.regNo ?? p.fetId ?? p.username].filter(Boolean).join(" · ")}</span>
      {p.isSuperAdmin && <Badge tone="ok">Administrator</Badge>}
      {p.status === "DISABLED" && <Badge tone="bad">Disabled</Badge>}
    </li>
  );

  const node = (n: TreeNode) => {
    const count = total(n);
    const here = staffIn.get(n.id) ?? [];
    const studentCount = studentsIn.get(n.id) ?? 0;
    const mentors = mentorsOf.get(n.id) ?? [];
    return (
      <li key={n.id}>
        <details open={n.depth < 2 || onPath(n)}>
          <summary className="flex cursor-pointer list-none items-baseline gap-2 rounded-md px-2 py-1.5 hover:bg-muted">
            {/* only this unit's own open state turns its arrow, not an open ancestor's */}
            <span aria-hidden className="inline-block w-3 shrink-0 text-muted-foreground transition-transform [details[open]>summary>&]:rotate-90">›</span>
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold">{unitDisplay(n)}</span>
              <span className="text-xs text-muted-foreground uppercase">{KIND_LABEL[n.kind]}</span>
              {n.kind === "BATCH" && batchYears(n) && <span className="text-sm text-muted-foreground">{batchYears(n)}</span>}
              <span className="text-sm text-muted-foreground">{count === 1 ? "1 person" : `${count} people`}</span>
            </span>
          </summary>
          <div className="ml-3 border-l pl-4">
            {n.kind === "SECTION" && (
              <p className="py-1 text-sm">
                <span className="text-muted-foreground">Mentor: </span>
                {mentors.length ? mentors.map((m, i) => <span key={m.id}>{i > 0 && ", "}<Link className="text-link" href={`${profileBase}/${m.id}`}>{m.name}</Link></span>) : <span className="text-muted-foreground">none yet</span>}
              </p>
            )}
            {here.length > 0 && <ul aria-label={`Staff in ${n.name}`}>{here.map(person)}</ul>}
            {studentCount > 0 && (picked?.id === n.id
              ? <ul aria-label={`Students in ${unitDisplay(n)}`}>{students.map(person)}</ul>
              : <Link className="my-1 inline-block text-sm text-link" href={`${base}?unit=${n.id}`}>Show {studentCount === 1 ? "1 student" : `${studentCount} students`}</Link>)}
            {n.children.length > 0 && <ul>{n.children.map(node)}</ul>}
          </div>
        </details>
      </li>
    );
  };

  return (
    <>
      <ul className="rounded-xl border bg-card p-3">{roots.map(node)}</ul>
      {unplaced.length > 0 && (
        <section className="mt-4 rounded-xl border bg-card p-4">
          <h2 className="mb-1 font-semibold">Not placed in a unit</h2>
          <ul>{unplaced.map(person)}</ul>
        </section>
      )}
    </>
  );
}
