import Link from "next/link";
import { Lost } from "@/components/app/lost";
import { notFound } from "next/navigation";
import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import { allUnits, unitDisplayById, unitMap, unitOptions } from "@/lib/org";
import { MODULES } from "@/lib/permissions";
import { Card, Empty, fmtDate, PageHeader, Table, Td } from "@/components/app/bits";
import { ActionForm, Field } from "@/components/app/form";
import { UnitSelect } from "@/components/app/unit-select";
import { Input } from "@/components/ui/input";
import { PermissionGrid } from "./permission-grid";
import { assignRoleAction, deleteRoleAction, endAssignmentAction, saveRoleAction } from "../actions";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const role = /^[0-9a-f-]{36}$/.test(id) ? await db.orm.public.Role.where({ id }).select("name").first() : null;
  return { title: role ? `${role.name} role` : "Role" };
}

export default async function RolePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  if (!can(viewer, "core.roles.view")) return <Lost kind="denied" what="roles and permissions" />;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const orm = db.orm.public;
  const role = await orm.Role.where({ id }).include("permissions").first();
  if (!role) notFound();
  const now = new Date();
  const holders = await orm.RoleAssignment.where((a) => and(a.roleId.eq(id), or(a.validUntil.isNull(), a.validUntil.gt(now))))
    .include("user").include("orgUnit").orderBy((a) => a.createdAt.desc()).all();
  const units = await allUnits(orm);
  const byUnit = unitMap(units);
  const manage = can(viewer, "core.roles.manage");
  const assign = can(viewer, "core.roles.assign");
  const grid = Object.entries(MODULES).map(([m, mod]) => ({
    key: m, label: mod.label,
    rows: Object.entries(mod.resources).map(([r, res]) => ({
      key: `${m}.${r}`, label: res.label,
      actions: Object.entries(res.actions).map(([a, help]) => ({ key: `${m}.${r}.${a}`, action: a, help: help as string })),
    })),
  }));
  return (
    <>
      <PageHeader title={role.name} lead={role.description || undefined} actions={<Link className="text-link" href="/framework/roles">All roles</Link>} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Card title="Permissions">
          <ActionForm action={saveRoleAction.bind(null, id)} submit="Save role">
            {manage ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Name" htmlFor="name"><Input id="name" name="name" defaultValue={role.name} required className="h-11" /></Field>
                <Field label="Description" htmlFor="description"><Input id="description" name="description" defaultValue={role.description} className="h-11" /></Field>
              </div>
            ) : <input type="hidden" name="name" value={role.name} />}
            <PermissionGrid modules={grid} granted={role.permissions.map((p) => p.permission)} readOnly={!manage} />
          </ActionForm>
          {manage && (
            <ActionForm action={deleteRoleAction.bind(null, id)} submit="Delete role" variant="destructive" confirm={`Delete ${role.name}?`} className="mt-6 border-t pt-4" />
          )}
        </Card>
        <div className="space-y-6">
          <Card title={`Held by ${holders.length}`}>
            {holders.length ? (
              <Table head={["Person", "Over", "Until", ""]}>
                {holders.map((h) => (
                  <tr key={h.id}>
                    <Td><Link className="text-link" href={`/framework/users/${h.userId}`}>{h.user?.name}</Link><span className="block text-sm text-muted-foreground">{h.user?.regNo ?? h.user?.fetId ?? h.user?.email}</span></Td>
                    <Td>{unitDisplayById(byUnit, h.orgUnitId)}</Td>
                    <Td className="text-sm">{h.validUntil ? fmtDate(h.validUntil) : "No end"}{h.validFrom > now ? <span className="block text-muted-foreground">from {fmtDate(h.validFrom)}</span> : null}</Td>
                    <Td>{assign && <ActionForm action={endAssignmentAction.bind(null, h.id)} submit="End" variant="outline" confirm={`End ${role.name} for ${h.user?.name}?`} />}</Td>
                  </tr>
                ))}
              </Table>
            ) : <Empty>Nobody holds this role.</Empty>}
          </Card>
          {assign && (
            <Card title="Give this role">
              <ActionForm action={assignRoleAction} submit="Give role">
                <input type="hidden" name="roleId" value={id} />
                <Field label="Person" htmlFor="person" hint="Username, email, register number or FET ID."><Input id="person" name="person" required className="h-11" /></Field>
                <Field label="Over" htmlFor="unitId" hint="They act for this unit and everything under it.">
                  <UnitSelect id="unitId" name="unitId" required options={unitOptions(units, viewer.isSuperAdmin ? null : viewer.acting?.unitPath ?? null)} />
                </Field>
                <Field label="Until" htmlFor="validUntil" hint="Leave empty for no end. Event roles should end with the event."><Input id="validUntil" name="validUntil" type="date" className="h-11" /></Field>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
