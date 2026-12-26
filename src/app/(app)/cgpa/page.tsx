import Link from "next/link";
import { Lost } from "@/components/app/lost";
import { and } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import { allUnits, unitLabel, unitMap, unitOptions } from "@/lib/org";
import { cgpaText } from "@/lib/profile";
import { Badge, Card, Empty, fmtDateTime, PageHeader, Table, Td } from "@/components/app/bits";
import { ActionForm, Field } from "@/components/app/form";
import { UnitSelect } from "@/components/app/unit-select";
import { Input } from "@/components/ui/input";
import { closeWindowAction, openWindowAction } from "./actions";

export const metadata = { title: "CGPA" };

export default async function CgpaPage() {
  const viewer = await requireViewer();
  if (!can(viewer, "core.people.cgpa")) return <Lost kind="denied" what="CGPA records" />;
  const orm = db.orm.public;
  const scope = viewer.isSuperAdmin ? null : viewer.acting?.unitPath ?? null;
  const units = await allUnits(orm);
  const byId = unitMap(units);
  const now = new Date();
  const windows = (await orm.CgpaWindow.where((w) => w.closesAt.gt(new Date(now.getTime() - 30 * 864e5))).orderBy((w) => w.opensAt.desc()).all())
    .filter((w) => scope === null || (w.orgUnitId && byId.get(w.orgUnitId)?.path.startsWith(scope)));
  // students in scope with a figure that nobody has checked yet
  const unchecked = (await orm.User.where((u) => and(u.kind.eq("STUDENT"), u.cgpaX100.isNotNull(), u.cgpaVerifiedAt.isNull())).include("orgUnit").orderBy((u) => u.cgpaUpdatedAt.asc()).limit(500).all())
    .filter((u) => scope === null || u.orgUnit?.path.startsWith(scope));
  return (
    <>
      <PageHeader title="CGPA" lead="Open entry after results, then check each figure against its proof. A verified CGPA is locked for the student." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Waiting to be verified" className="lg:col-span-2">
          {unchecked.length ? (
            <Table head={["Student", "Unit", "CGPA", "Entered"]}>
              {unchecked.map((u) => (
                <tr key={u.id}>
                  <Td><Link className="text-link" href={`/people/${u.id}`}>{u.name}</Link><span className="block font-mono text-sm text-muted-foreground">{u.regNo}</span></Td>
                  <Td>{unitLabel(byId, u.orgUnitId, 3)}</Td>
                  <Td className="font-semibold">{cgpaText(u.cgpaX100)}</Td>
                  <Td className="whitespace-nowrap">{fmtDateTime(u.cgpaUpdatedAt)}</Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>Nothing to check.</Empty>}
        </Card>
        <Card title="Entry windows">
          {windows.length ? (
            <ul className="divide-y">
              {windows.map((w) => {
                const open = w.opensAt <= now && w.closesAt > now;
                return (
                  <li key={w.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                    <div>
                      <p className="font-semibold">{w.label} {open ? <Badge tone="ok">Open</Badge> : w.opensAt > now ? <Badge tone="info">Upcoming</Badge> : <Badge>Closed</Badge>}</p>
                      <p className="text-sm text-muted-foreground">{unitLabel(byId, w.orgUnitId, 3)} · {fmtDateTime(w.opensAt)} to {fmtDateTime(w.closesAt)}</p>
                    </div>
                    {w.closesAt > now && <ActionForm action={closeWindowAction.bind(null, w.id)} submit="Close now" variant="outline" confirm={`Close ${w.label} now?`} />}
                  </li>
                );
              })}
            </ul>
          ) : <Empty>No windows in the last 30 days.</Empty>}
        </Card>
        <Card title="Open a window">
          <ActionForm action={openWindowAction} submit="Save window" resetOnOk>
            <Field label="Name" htmlFor="label"><Input id="label" name="label" required placeholder="Semester 4 results" className="h-11" /></Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Opens" htmlFor="opensAt"><Input id="opensAt" name="opensAt" type="datetime-local" required className="h-11" /></Field>
              <Field label="Closes" htmlFor="closesAt"><Input id="closesAt" name="closesAt" type="datetime-local" required className="h-11" /></Field>
            </div>
            <Field label="For" htmlFor="orgUnitId" hint={scope === null ? "Leave empty for every student." : undefined}>
              <UnitSelect id="orgUnitId" name="orgUnitId" options={unitOptions(units, scope)} placeholder={scope === null ? "Every student" : "Choose…"} required={scope !== null} />
            </Field>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
