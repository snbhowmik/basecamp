import Link from "next/link";
import { or } from "@prisma/orm-postgres/orm-client";
import { Lost } from "@/components/app/lost";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import { ActionForm } from "@/components/app/form";
import { Badge, Card, Empty, PageHeader } from "@/components/app/bits";
import { switchRoleAction } from "../roles/actions";

export const metadata = { title: "Security" };

export default async function SecurityPage() {
  const viewer = await requireViewer();
  if (!can(viewer, "core.roles.manage")) return <Lost kind="denied" what="security settings" />;
  const orm = db.orm.public;
  const now = new Date();
  const [roles, holders, people, twoFactor] = await Promise.all([
    orm.Role.orderBy((r) => r.name.asc()).all(),
    orm.RoleAssignment.where((a) => or(a.validUntil.isNull(), a.validUntil.gt(now))).select("roleId").all(),
    orm.User.aggregate((a) => ({ n: a.count() })),
    orm.User.where((u) => u.totpEnabledAt.isNotNull()).aggregate((a) => ({ n: a.count() })),
  ]);
  const held = new Map<string, number>();
  for (const h of holders) held.set(h.roleId, (held.get(h.roleId) ?? 0) + 1);
  return (
    <>
      <PageHeader title="Security" lead="Switch whole roles on or off, and see who protects their account with two-factor." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Card title="Roles">
          <p className="mb-3 text-muted-foreground">A role that is off stays with the people who hold it but gives them nothing: no pages, no approvals. Steps waiting on it go to &ldquo;Needs routing&rdquo;. Turn it back on and everything returns.</p>
          {roles.length ? (
            <ul className="divide-y">
              {roles.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span>
                    <Link className="text-link font-semibold" href={`/framework/roles/${r.id}`}>{r.name}</Link>{" "}
                    <Badge tone={r.isActive ? "ok" : "neutral"}>{r.isActive ? "On" : "Off"}</Badge>
                    <span className="block text-sm text-muted-foreground">{held.get(r.id) ?? 0} {held.get(r.id) === 1 ? "person holds" : "people hold"} it{r.description ? ` · ${r.description}` : ""}</span>
                  </span>
                  <ActionForm
                    action={switchRoleAction.bind(null, r.id, !r.isActive)}
                    submit={r.isActive ? "Turn off" : "Turn on"}
                    variant={r.isActive ? "outline" : "default"}
                    confirm={r.isActive ? `Turn off ${r.name}? ${held.get(r.id) ?? 0} people lose what it gives them until it's back on.` : undefined}
                  />
                </li>
              ))}
            </ul>
          ) : <Empty>No roles yet.</Empty>}
        </Card>
        <Card title="Two-factor sign-in">
          <p className="figures text-3xl">{Number(twoFactor.n)} <span className="text-base text-muted-foreground">of {Number(people.n)} people</span></p>
          <p className="mt-2 text-muted-foreground">Optional for everyone for now. Anyone can turn it on under Account and security. Requiring it stays off until sign-in emails go out from the campus mail server, so nobody gets locked out without a way back.</p>
        </Card>
      </div>
    </>
  );
}
