import Link from "next/link";
import { Lost } from "@/components/app/lost";
import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import { ALL_PERMISSIONS, ROLE_TEMPLATES } from "@/lib/permissions";
import { Badge, Empty, PageHeader, Table, Td } from "@/components/app/bits";
import { NewRole } from "./new-role";

export const metadata = { title: "Roles" };

export default async function RolesPage() {
  const viewer = await requireViewer();
  if (!can(viewer, "core.roles.view")) return <Lost kind="denied" what="roles and permissions" />;
  const orm = db.orm.public;
  const now = new Date();
  const roles = await orm.Role.include("permissions", (p) => p.count())
    .include("assignments", (a) => a.where((x) => and(x.validFrom.lte(now), or(x.validUntil.isNull(), x.validUntil.gt(now)))).count())
    .orderBy((r) => r.name.asc()).all();
  return (
    <>
      <PageHeader
        title="Roles"
        lead="A role is a set of permissions. Giving it to someone means choosing a unit, so one HOD role serves every department."
        actions={can(viewer, "core.roles.manage") ? <NewRole templates={ROLE_TEMPLATES.map((t) => t.name)} /> : null}
      />
      {roles.length ? (
        <Table head={["Role", "Permissions", "Held by", "Description"]}>
          {roles.map((r) => (
            <tr key={r.id}>
              <Td><Link className="text-link" href={`/framework/roles/${r.id}`}>{r.name}</Link>{!r.isActive && <> <Badge tone="neutral">Off</Badge></>}</Td>
              <Td className="figures">{r.permissions} <span className="font-sans font-normal text-muted-foreground">of {ALL_PERMISSIONS.length}</span></Td>
              <Td className="figures">{r.assignments}</Td>
              <Td className="text-muted-foreground">{r.description}</Td>
            </tr>
          ))}
        </Table>
      ) : <Empty>No roles yet. Start from a template: Student, Faculty, Mentor, HOD, Dean.</Empty>}
    </>
  );
}
