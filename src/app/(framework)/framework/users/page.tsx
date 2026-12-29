import Link from "next/link";
import { Lost } from "@/components/app/lost";
import { can, requireViewer } from "@/lib/auth";
import { Badge, Empty, PageHeader, Table, Td } from "@/components/app/bits";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { searchPeople } from "@/lib/people";
import { db } from "@/lib/db";
import { allUnits, unitDisplayById, unitMap } from "@/lib/org";
import { PeopleTree } from "@/components/app/people-tree";

export const metadata = { title: "Users" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; unit?: string }> }) {
  const viewer = await requireViewer();
  if (!can(viewer, "core.people.manage") && !can(viewer, "core.people.invite")) return <Lost kind="denied" what="user accounts" />;
  const { q = "", unit } = await searchParams;
  const people = q ? await searchPeople(q) : [];
  const units = q ? unitMap(await allUnits(db.orm.public)) : new Map();
  return (
    <>
      <PageHeader title="Users" lead="Every account, by school, department, programme and batch. Search by register number, FET ID, username or name." actions={<span className="flex gap-2">
        {can(viewer, "core.people.import") && <Link href="/people/import" className="inline-flex h-10 items-center rounded-lg border px-4 font-semibold hover:bg-muted">Import students</Link>}
        {can(viewer, "core.people.invite") && <Link href="/framework/users/invite" className="inline-flex h-10 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/80">Invite staff</Link>}
      </span>} />
      <form className="mb-4 flex max-w-xl gap-2" role="search">
        <Input name="q" defaultValue={q} placeholder="RA2411030050042, FET123, ab1234 or a name" aria-label="Search people" className="h-11" />
        <Button type="submit">Search</Button>
      </form>
      {!q ? <PeopleTree base="/framework/users" profileBase="/framework/users" unitId={unit} /> : people.length ? (
        <Table head={["Name", "ID", "Unit", "Account"]}>
          {people.map((p) => (
            <tr key={p.id}>
              <Td><Link className="text-link" href={`/framework/users/${p.id}`}>{p.name}</Link><span className="block text-sm text-muted-foreground">{p.email}</span></Td>
              <Td className="font-mono text-sm">{p.regNo ?? p.fetId ?? "—"}</Td>
              <Td>{p.orgUnitId ? unitDisplayById(units, p.orgUnitId) : "—"}</Td>
              <Td className="space-x-1">
                <Badge tone={p.kind === "STUDENT" ? "info" : "gold"}>{p.kind === "STUDENT" ? "Student" : "Staff"}</Badge>
                {p.isSuperAdmin && <Badge tone="ok">Administrator</Badge>}
                {p.status === "DISABLED" && <Badge tone="bad">Disabled</Badge>}
              </Td>
            </tr>
          ))}
        </Table>
      ) : <Empty>No one matches “{q}”.</Empty>}
    </>
  );
}
