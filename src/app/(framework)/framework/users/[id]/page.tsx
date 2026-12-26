import Link from "next/link";
import { Lost } from "@/components/app/lost";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { activeAssignments, can, requireViewer } from "@/lib/auth";
import { allUnits, unitLabel, unitMap, unitOptions } from "@/lib/org";
import { MODULES } from "@/lib/permissions";
import { requestCode } from "@/lib/workflow";
import { Badge, Card, Empty, fmtDate, fmtDateTime, PageHeader, StatusBadge, Table, Td } from "@/components/app/bits";
import { ActionForm, Field } from "@/components/app/form";
import { UnitSelect } from "@/components/app/unit-select";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { resetTwoFactorAction, setStatusAction, updatePersonAction } from "../actions";
import { assignRoleAction, endAssignmentAction } from "@/app/(framework)/framework/roles/actions";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = /^[0-9a-f-]{36}$/.test(id) ? await db.orm.public.User.where({ id }).select("name").first() : null;
  return { title: u?.name ?? "User" };
}

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  const orm = db.orm.public;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const person = await orm.User.where({ id }).include("orgUnit").first();
  if (!person) notFound();
  if (!can(viewer, "core.people.manage") && !can(viewer, "core.people.invite") && !can(viewer, "core.roles.assign")) return <Lost kind="denied" what="user accounts" />;
  const units = await allUnits(orm);
  const byId = unitMap(units);
  const now = new Date();
  const history = await orm.RoleAssignment.where({ userId: id }).include("role").include("orgUnit").orderBy((a) => a.createdAt.desc()).all();
  const active = await activeAssignments(orm, id);
  const roles = await orm.Role.orderBy((r) => r.name.asc()).all();
  const requests = await orm.Request.where({ applicantId: id }).include("category").orderBy((r) => r.createdAt.desc()).limit(10).all();
  const manage = can(viewer, "core.people.manage", person.orgUnit?.path ?? null);
  const assign = can(viewer, "core.roles.assign");
  const labelOf = (perm: string) => {
    const [m, r, a] = perm.split(".");
    const res = (MODULES as Record<string, { resources: Record<string, { label: string }> }>)[m]?.resources[r];
    return `${res?.label ?? r}: ${a}`;
  };
  const scope = viewer.isSuperAdmin ? null : viewer.acting?.unitPath ?? null;
  return (
    <>
      <PageHeader
        title={person.name}
        lead={<>{[person.regNo, person.fetId, person.designation].filter(Boolean).join(" · ")}{person.regNo || person.fetId ? " · " : ""}{unitLabel(byId, person.orgUnitId, 4)}</>}
        actions={<span className="flex gap-1.5">{person.isSuperAdmin && <Badge tone="ok">Administrator</Badge>}{person.status === "DISABLED" && <Badge tone="bad">Disabled</Badge>}<Badge tone={person.kind === "STUDENT" ? "info" : "gold"}>{person.kind === "STUDENT" ? "Student" : "Staff"}</Badge></span>}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title="Details">
          <dl className="grid grid-cols-[9rem_minmax(0,1fr)] gap-y-2">
            <dt className="text-muted-foreground">Email</dt><dd className="break-words">{person.email}</dd>
            <dt className="text-muted-foreground">Username</dt><dd>{person.username ?? "Signs in with email"}</dd>
            <dt className="text-muted-foreground">Joined</dt><dd>{fmtDate(person.createdAt)}</dd>
            <dt className="text-muted-foreground">Last sign-in</dt><dd>{person.lastLoginAt ? fmtDateTime(person.lastLoginAt) : "Never"}</dd>
            <dt className="text-muted-foreground">Two-factor</dt><dd>{person.totpEnabledAt ? `On since ${fmtDate(person.totpEnabledAt)}` : "Off"}</dd>
          </dl>
          <p className="mt-3"><Link className="text-link" href={`/people/${id}`}>Open their profile in BaseCamp</Link></p>
          {manage && person.totpEnabledAt && (
            <ActionForm action={resetTwoFactorAction.bind(null, id)} submit="Turn off two-factor" variant="outline" confirm={`Turn off two-factor for ${person.name}? Only do this once you're sure it's them asking.`} className="mt-3" />
          )}
          {manage && !person.isSuperAdmin && (
            <details className="mt-4 border-t pt-4">
              <summary className="font-semibold text-primary">Edit details</summary>
              <ActionForm action={updatePersonAction.bind(null, id)} submit="Save" className="mt-3">
                <Field label="Name" htmlFor="name"><Input id="name" name="name" defaultValue={person.name} required className="h-11" /></Field>
                {person.kind === "STUDENT"
                  ? <Field label="Register number" htmlFor="regNo"><Input id="regNo" name="regNo" defaultValue={person.regNo ?? ""} className="h-11 uppercase" /></Field>
                  : <>
                      <Field label="FET ID" htmlFor="fetId"><Input id="fetId" name="fetId" defaultValue={person.fetId ?? ""} className="h-11 uppercase" /></Field>
                      <Field label="Designation" htmlFor="designation"><Input id="designation" name="designation" defaultValue={person.designation ?? ""} className="h-11" /></Field>
                    </>}
                <Field label="Unit" htmlFor="orgUnitId"><UnitSelect id="orgUnitId" name="orgUnitId" options={unitOptions(units, scope)} defaultValue={person.orgUnitId ?? ""} placeholder="None" /></Field>
              </ActionForm>
              <ActionForm
                action={setStatusAction.bind(null, id, person.status === "ACTIVE" ? "DISABLED" : "ACTIVE")}
                submit={person.status === "ACTIVE" ? "Disable account" : "Enable account"}
                variant={person.status === "ACTIVE" ? "destructive" : "outline"}
                confirm={person.status === "ACTIVE" ? `Disable ${person.name}? They are signed out everywhere.` : undefined}
                className="mt-4 border-t pt-4"
              />
            </details>
          )}
        </Card>

        <Card title="What they can do">
          {person.isSuperAdmin ? <p>Everything. The administrator holds every permission and is never part of an approval.</p> : active.length ? (
            <ul className="space-y-3">
              {active.map((a) => (
                <li key={a.id}>
                  <p><b>{a.roleName}</b> over {a.unitName}{a.validUntil ? `, until ${fmtDate(a.validUntil)}` : ""}</p>
                  <p className="text-sm text-muted-foreground">{a.permissions.size ? [...a.permissions].map(labelOf).join(" · ") : "No permissions. Only acts where a request route names this role."}</p>
                </li>
              ))}
              {active.length > 1 && <li className="text-sm text-muted-foreground">They act under one of these at a time and pick it from their menu.</li>}
            </ul>
          ) : <p className="text-muted-foreground">No roles, so they can only sign in and see their own requests.</p>}
        </Card>

        <Card title="Roles, past and present" className="xl:col-span-2">
          {history.length ? (
            <Table head={["Role", "Over", "From", "Until", ""]}>
              {history.map((h) => {
                const live = h.validFrom <= now && (!h.validUntil || h.validUntil > now);
                return (
                  <tr key={h.id} className={live ? "" : "text-muted-foreground"}>
                    <Td>{h.role?.name}</Td>
                    <Td>{h.orgUnit?.name ?? "Whole campus"}</Td>
                    <Td>{fmtDate(h.validFrom)}</Td>
                    <Td>{h.validUntil ? fmtDate(h.validUntil) : "No end"}</Td>
                    <Td>{live && assign ? <ActionForm action={endAssignmentAction.bind(null, h.id)} submit="End" variant="outline" confirm={`End ${h.role?.name} for ${person.name}?`} /> : !live ? "Ended" : null}</Td>
                  </tr>
                );
              })}
            </Table>
          ) : <Empty>No roles yet.</Empty>}
          {assign && !person.isSuperAdmin && (
            <details className="mt-4">
              <summary className="font-semibold text-primary">Give a role</summary>
              <ActionForm action={assignRoleAction} submit="Give role" className="mt-3 grid gap-3 md:grid-cols-3 md:items-end">
                <input type="hidden" name="userId" value={id} />
                <Field label="Role" htmlFor="roleId">
                  <NativeSelect id="roleId" name="roleId" required defaultValue="" className="w-full">
                    <NativeSelectOption value="" disabled>Choose…</NativeSelectOption>
                    {roles.map((r) => <NativeSelectOption key={r.id} value={r.id}>{r.name}</NativeSelectOption>)}
                  </NativeSelect>
                </Field>
                <Field label="Over" htmlFor="unitId"><UnitSelect id="unitId" name="unitId" required options={unitOptions(units, scope)} /></Field>
                <Field label="Until" htmlFor="validUntil"><Input id="validUntil" name="validUntil" type="date" className="h-11" /></Field>
              </ActionForm>
            </details>
          )}
        </Card>

        <Card title="Recent requests" className="xl:col-span-2">
          {requests.length ? (
            <Table head={["Request", "Type", "Filed", "Status"]}>
              {requests.map((r) => (
                <tr key={r.id}>
                  <Td><Link className="text-link" href={`/requests/${r.number}`}>{requestCode(r.number)}</Link> {r.title}</Td>
                  <Td>{r.category?.name}</Td>
                  <Td>{fmtDate(r.createdAt)}</Td>
                  <Td><StatusBadge status={r.status} /></Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>No requests.</Empty>}
        </Card>
      </div>
    </>
  );
}
