import Link from "next/link";
import { Lost } from "@/components/app/lost";
import { can, requireViewer } from "@/lib/auth";
import { Badge, Empty, PageHeader, Table, Td } from "@/components/app/bits";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { searchPeople } from "@/lib/people";
import { db } from "@/lib/db";
import { allUnits, unitDisplayById, unitMap } from "@/lib/org";

export const metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await requireViewer();
  if (!can(viewer, "core.people.view")) return <Lost kind="denied" what="the people directory" />;
  const q = (await searchParams).q ?? "";
  const people = await searchPeople(q);
  const units = unitMap(await allUnits(db.orm.public));
  return (
    <>
      <PageHeader title="People" lead="Search by register number, FET ID, username or name." />
      <form className="mb-4 flex max-w-xl gap-2" role="search">
        <Input name="q" defaultValue={q} placeholder="RA2411030050042, FET123, ab1234 or a name" aria-label="Search people" className="h-11" />
        <Button type="submit">Search</Button>
      </form>
      {people.length ? (
        <Table head={["Name", "ID", "Unit", "Account"]}>
          {people.map((p) => (
            <tr key={p.id}>
              <Td><Link className="text-link" href={`/people/${p.id}`}>{p.name}</Link>{p.designation && <span className="block text-sm text-muted-foreground">{p.designation}</span>}</Td>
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
