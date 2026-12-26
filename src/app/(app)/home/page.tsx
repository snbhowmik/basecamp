import Link from "next/link";
import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import { inboxSteps, unroutedSteps } from "@/lib/requests";
import { requestCode } from "@/lib/workflow";
import { Card, Empty, fmtDate, fmtDateTime, PageHeader, StatusBadge } from "@/components/app/bits";

export const metadata = { title: "Home" };

function Stat({ label, value, href }: { label: string; value: number; href?: string }) {
  const body = <><span className="figures block text-[2rem] leading-none">{value}</span><span className="mt-1 block text-muted-foreground">{label}</span></>;
  return href ? <Link href={href} className="block rounded-lg border bg-card p-4 hover:border-primary">{body}</Link> : <div className="rounded-lg border bg-card p-4">{body}</div>;
}

export default async function HomePage() {
  const viewer = await requireViewer();
  const orm = db.orm.public;
  const first = viewer.user.name.split(" ")[0];

  if (viewer.isSuperAdmin) return <Overview first={first} />;

  const waiting = await inboxSteps(orm, viewer, 6);
  const mine = await orm.Request.where({ applicantId: viewer.user.id }).include("category").orderBy((r) => r.createdAt.desc()).limit(6).all();
  const openMine = await orm.Request.where((r) => and(r.applicantId.eq(viewer.user.id), r.status.in(["PENDING", "CHANGES_REQUESTED"]))).aggregate((a) => ({ n: a.count() }));
  const odDays = await orm.Request.where((r) => and(r.applicantId.eq(viewer.user.id), r.status.eq("APPROVED"), r.fromDate.isNotNull())).select("fromDate", "toDate").all();
  const days = odDays.reduce((n, r) => n + (r.fromDate && r.toDate ? (Date.parse(r.toDate) - Date.parse(r.fromDate)) / 864e5 + 1 : 0), 0);
  return (
    <>
      <PageHeader title={`Hello, ${first}`} lead={viewer.acting ? <>Acting as <b className="text-foreground">{viewer.acting.roleName}, {viewer.acting.unitName}</b>.</> : "You have no role yet. Ask your HOD or the office."} actions={can(viewer, "requests.request.create") ? <Link href="/requests/new" className="inline-flex h-10 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/80">New request</Link> : null} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Waiting on you" value={waiting.length} href="/requests?tab=waiting" />
        <Stat label="Your open requests" value={openMine.n} href="/requests?tab=mine" />
        <Stat label="Approved OD days" value={days} />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title="Waiting on you">
          {waiting.length ? (
            <ul className="divide-y">{waiting.map((s) => (
              <li key={s.id} className="py-2"><Link className="text-link" href={`/requests/${s.request!.number}`}>{s.request!.title}</Link><span className="block text-sm text-muted-foreground">{s.request!.applicant?.name} · {s.request!.category?.name} · {fmtDate(s.request!.createdAt)}</span></li>
            ))}</ul>
          ) : <Empty>Nothing is waiting on you.</Empty>}
        </Card>
        <Card title="Your requests">
          {mine.length ? (
            <ul className="divide-y">{mine.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-2 py-2"><span><Link className="text-link" href={`/requests/${r.number}`}>{r.title}</Link><span className="block text-sm text-muted-foreground">{requestCode(r.number)} · {r.category?.name}</span></span><StatusBadge status={r.status} /></li>
            ))}</ul>
          ) : <Empty>You haven&apos;t filed anything yet.</Empty>}
        </Card>
      </div>
    </>
  );
}


const daysAgo = (n: number) => new Date(Date.now() - n * 864e5);
const STATUS_ORDER = ["PENDING", "CHANGES_REQUESTED", "APPROVED", "REJECTED", "WITHDRAWN", "LOGGED"];

/** The administrator's home: the state of the whole campus at a glance. */
async function Overview({ first }: { first: string }) {
  const viewer = await requireViewer();
  const orm = db.orm.public;
  const month = daysAgo(30), week = daysAgo(7), now = daysAgo(0);
  const [staff, students, units, types, pending, stuck, recent, roles, holders, twoFactor, mailFailed, mailWaiting, denied, activity] = await Promise.all([
    orm.User.where({ kind: "STAFF" }).aggregate((a) => ({ n: a.count() })).then((r) => Number(r.n)),
    orm.User.where({ kind: "STUDENT" }).aggregate((a) => ({ n: a.count() })).then((r) => Number(r.n)),
    orm.OrgUnit.where({ isActive: true }).aggregate((a) => ({ n: a.count() })).then((r) => Number(r.n)),
    orm.RequestCategory.aggregate((a) => ({ n: a.count() })).then((r) => Number(r.n)),
    orm.Request.where({ status: "PENDING" }).aggregate((a) => ({ n: a.count() })).then((r) => Number(r.n)),
    unroutedSteps(orm, viewer),
    orm.Request.where((r) => r.createdAt.gte(month)).include("category").select("status", "categoryId").all(),
    orm.Role.orderBy((r) => r.name.asc()).all(),
    orm.RoleAssignment.where((a) => or(a.validUntil.isNull(), a.validUntil.gt(now))).select("roleId").all(),
    orm.User.where((u) => u.totpEnabledAt.isNotNull()).aggregate((a) => ({ n: a.count() })).then((r) => Number(r.n)),
    orm.MailJob.where({ status: "FAILED" }).aggregate((a) => ({ n: a.count() })).then((r) => Number(r.n)),
    orm.MailJob.where((m) => m.status.in(["PENDING", "SENDING"])).aggregate((a) => ({ n: a.count() })).then((r) => Number(r.n)),
    orm.AuditLog.where((l) => and(l.action.eq("access.denied"), l.at.gte(week))).aggregate((a) => ({ n: a.count() })).then((r) => Number(r.n)),
    orm.AuditLog.orderBy((l) => l.at.desc()).limit(8).all(),
  ]);
  const byStatus = new Map<string, number>();
  const byType = new Map<string, { name: string; n: number }>();
  for (const r of recent) {
    byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1);
    const t = byType.get(r.categoryId) ?? { name: r.category?.name ?? "Removed type", n: 0 };
    t.n++; byType.set(r.categoryId, t);
  }
  const held = new Map<string, number>();
  for (const h of holders) held.set(h.roleId, (held.get(h.roleId) ?? 0) + 1);
  const actorIds = [...new Set(activity.map((a) => a.actorId).filter((x): x is string => !!x))];
  const names = new Map((actorIds.length ? await orm.User.where((u) => u.id.in(actorIds)).select("id", "name").all() : []).map((u) => [u.id, u.name]));
  const people = staff + students;
  const max = Math.max(1, ...byStatus.values());
  const setup = [
    { done: units > 0, text: "Build the org tree: SRMTRICHY, its schools, departments, programmes and batches", href: "/framework/org" },
    { done: roles.length > 0, text: "Create roles from the templates", href: "/framework/roles" },
    { done: types > 0, text: "Create request types and their routes", href: "/framework/request-types" },
    { done: people > 1, text: "Invite staff and give them roles", href: "/framework/users/invite" },
  ];
  return (
    <>
      <PageHeader title={`Hello, ${first}`} lead="The whole campus at a glance. You hold every permission and approve nothing; everything you change is in the audit log." />
      {setup.some((s) => !s.done) && (
        <Card title="Setting up" className="mb-6">
          <ol className="space-y-2">
            {setup.map((s, i) => (
              <li key={i} className="flex gap-2"><span aria-hidden>{s.done ? "✓" : `${i + 1}.`}</span>{s.done ? <s className="text-muted-foreground">{s.text}</s> : <Link className="text-link" href={s.href}>{s.text}</Link>}</li>
            ))}
          </ol>
        </Card>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Staff" value={staff} href="/framework/users" />
        <Stat label="Students" value={students} href="/people" />
        <Stat label="Pending requests" value={pending} href="/requests?tab=area&status=PENDING" />
        <Stat label="Need routing" value={stuck.length} href="/requests?tab=stuck" />
        <Stat label="Active org units" value={units} href="/framework/org" />
        <Stat label="Request types" value={types} href="/framework/request-types" />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title="Requests, last 30 days" actions={<Link className="text-link text-sm" href="/requests?tab=area">All requests</Link>}>
          {recent.length ? (
            <>
              <ul className="space-y-2">
                {STATUS_ORDER.filter((st) => byStatus.has(st)).map((st) => (
                  <li key={st} className="grid grid-cols-[9rem_minmax(0,1fr)_3rem] items-center gap-3">
                    <StatusBadge status={st} />
                    <span className="h-2.5 rounded-full bg-primary/80" style={{ width: `${(byStatus.get(st)! / max) * 100}%` }} aria-hidden />
                    <span className="figures text-right">{byStatus.get(st)}</span>
                  </li>
                ))}
              </ul>
              <h3 className="mt-5 mb-2 text-sm font-semibold">Busiest types</h3>
              <ul className="divide-y text-[0.9375rem]">
                {[...byType.values()].sort((a, b) => b.n - a.n).slice(0, 5).map((t) => <li key={t.name} className="flex justify-between py-1.5"><span>{t.name}</span><span className="figures">{t.n}</span></li>)}
              </ul>
            </>
          ) : <Empty>No requests in the last 30 days.</Empty>}
        </Card>
        <Card title="Roles" actions={<Link className="text-link text-sm" href="/framework/security">Turn roles on or off</Link>}>
          {roles.length ? (
            <ul className="divide-y text-[0.9375rem]">
              {roles.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-1.5">
                  <Link className={r.isActive ? "text-link" : "text-muted-foreground line-through"} href={`/framework/roles/${r.id}`}>{r.name}</Link>
                  <span className="text-sm text-muted-foreground">{r.isActive ? "" : "off · "}{held.get(r.id) ?? 0} {held.get(r.id) === 1 ? "holder" : "holders"}</span>
                </li>
              ))}
            </ul>
          ) : <Empty>No roles yet.</Empty>}
        </Card>
        <Card title="Security and mail">
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Fact label="Use two-factor" value={`${twoFactor} of ${people}`} note="Optional for now" href="/framework/security" />
            <Fact label="Pages refused, last 7 days" value={String(denied)} href="/framework/audit?action=access.denied" />
            <Fact label="Mail waiting to send" value={String(mailWaiting)} href="/framework/email?status=PENDING" />
            <Fact label="Mail that failed" value={String(mailFailed)} href="/framework/email?status=FAILED" tone={mailFailed ? "bad" : undefined} />
          </dl>
        </Card>
        <Card title="Latest activity" actions={<Link className="text-link text-sm" href="/framework/audit">Audit log</Link>}>
          {activity.length ? (
            <ul className="divide-y text-[0.9375rem]">
              {activity.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
                  <span><span className="font-mono text-sm">{a.action}</span> <span className="text-muted-foreground">by {a.actorId ? names.get(a.actorId) ?? "someone" : "the system"}</span></span>
                  <span className="text-sm text-muted-foreground">{fmtDateTime(a.at)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty>Nothing recorded yet.</Empty>}
        </Card>
      </div>
    </>
  );
}

function Fact({ label, value, note, href, tone }: { label: string; value: string; note?: string; href: string; tone?: "bad" }) {
  return (
    <Link href={href} className="block rounded-lg border p-3 hover:border-primary">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={`figures text-2xl ${tone === "bad" ? "text-destructive" : ""}`}>{value}</dd>
      {note && <dd className="text-sm text-muted-foreground">{note}</dd>}
    </Link>
  );
}
