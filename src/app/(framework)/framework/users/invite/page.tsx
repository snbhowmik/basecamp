import { and } from "@prisma/orm-postgres/orm-client";
import { Lost } from "@/components/app/lost";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import { allUnits, unitOptions } from "@/lib/org";
import { Badge, Card, Empty, fmtDate, PageHeader, Table, Td } from "@/components/app/bits";
import { ActionForm, Field } from "@/components/app/form";
import { UnitSelect } from "@/components/app/unit-select";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { inviteAction, revokeInviteAction } from "../actions";

export const metadata = { title: "Invite staff" };

export default async function InvitePage() {
  const viewer = await requireViewer();
  if (!can(viewer, "core.people.invite")) return <Lost kind="denied" what="inviting staff" />;
  const orm = db.orm.public;
  const units = await allUnits(orm);
  const scope = viewer.isSuperAdmin ? null : viewer.acting?.unitPath ?? null;
  const roles = await orm.Role.orderBy((r) => r.name.asc()).all();
  const invites = await orm.Invite.where((i) => and(i.acceptedAt.isNull(), i.revokedAt.isNull())).orderBy((i) => i.createdAt.desc()).limit(100).all();
  return (
    <>
      <PageHeader title="Invite staff" lead="They get an email link to choose a password. SRM addresses sign in with their username; others sign in with their email." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[30rem_minmax(0,1fr)]">
        <Card title="New invite">
          <ActionForm action={inviteAction} submit="Send invite" resetOnOk>
            <Field label="Name" htmlFor="name"><Input id="name" name="name" required className="h-11" /></Field>
            <Field label="Email" htmlFor="email" hint="Their SRM address if they have one."><Input id="email" name="email" type="email" required className="h-11" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="FET ID" htmlFor="fetId"><Input id="fetId" name="fetId" placeholder="FET123" className="h-11 uppercase" /></Field>
              <Field label="Designation" htmlFor="designation"><Input id="designation" name="designation" placeholder="Assistant Professor" className="h-11" /></Field>
            </div>
            <Field label="Department or office" htmlFor="orgUnitId"><UnitSelect id="orgUnitId" name="orgUnitId" required options={unitOptions(units, scope)} /></Field>
            <Field label="Role to give" htmlFor="roleId" hint="Optional. You can only give roles whose permissions you hold.">
              <NativeSelect id="roleId" name="roleId" defaultValue="" className="w-full">
                <NativeSelectOption value="">None for now</NativeSelectOption>
                {roles.map((r) => <NativeSelectOption key={r.id} value={r.id}>{r.name}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
            <Field label="Role covers" htmlFor="scopeUnitId" hint="Leave empty to use their department."><UnitSelect id="scopeUnitId" name="scopeUnitId" options={unitOptions(units, scope)} placeholder="Their department" /></Field>
          </ActionForm>
        </Card>
        <Card title={`Waiting to be accepted (${invites.length})`}>
          {invites.length ? (
            <Table head={["Person", "Sent", "Expires", ""]}>
              {invites.map((i) => (
                <tr key={i.id}>
                  <Td>{i.name}<span className="block text-sm text-muted-foreground">{i.email}</span></Td>
                  <Td>{i.emailedAt ? fmtDate(i.emailedAt) : <Badge tone="bad">Not emailed</Badge>}</Td>
                  <Td>{i.expiresAt < new Date() ? <Badge>Expired</Badge> : fmtDate(i.expiresAt)}</Td>
                  <Td><ActionForm action={revokeInviteAction.bind(null, i.id)} submit="Withdraw" variant="outline" /></Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>No open invites.</Empty>}
        </Card>
      </div>
    </>
  );
}
