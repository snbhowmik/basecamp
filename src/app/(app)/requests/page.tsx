import Link from "next/link";
import { and } from "@prisma/orm-postgres/orm-client";
import { cn } from "cn";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import { inboxSteps, PAGE, unroutedSteps } from "@/lib/requests";
import { requestCode } from "@/lib/workflow";
import { Empty, fmtDate, PageHeader, StatusBadge, Table, Td } from "@/components/app/bits";

export const metadata = { title: "Requests" };

const TABS = { waiting: "Waiting on me", mine: "Filed by me", area: "In my area", stuck: "Needs routing" } as const;
type Tab = keyof typeof TABS;

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string; page?: string }> }) {
  const viewer = await requireViewer();
  const sp = await searchParams;
  const orm = db.orm.public;
  const canArea = can(viewer, "requests.request.view") || can(viewer, "requests.request.manage");
  const canStuck = can(viewer, "requests.request.manage");
  const tabs = (Object.keys(TABS) as Tab[]).filter((t) => (t === "area" ? canArea : t === "stuck" ? canStuck : t === "waiting" ? !viewer.isSuperAdmin : true));
  const waiting = viewer.isSuperAdmin ? [] : await inboxSteps(orm, viewer);
  const tab: Tab = tabs.includes(sp.tab as Tab) ? (sp.tab as Tab) : waiting.length ? "waiting" : viewer.isSuperAdmin ? "area" : "mine";
  const page = Math.max(1, Number(sp.page) || 1);
  const status = ["PENDING", "CHANGES_REQUESTED", "APPROVED", "REJECTED", "WITHDRAWN", "LOGGED"].includes(sp.status ?? "") ? sp.status! : null;

  type Row = { number: number; title: string; status: string; createdAt: Date; applicant: string; regNo: string | null; category: string; stop?: number };
  let rows: Row[] = [];
  if (tab === "waiting" || tab === "stuck") {
    const steps = tab === "waiting" ? waiting : await unroutedSteps(orm, viewer);
    rows = steps.map((s) => ({ number: s.request!.number, title: s.request!.title, status: s.request!.status, createdAt: s.request!.createdAt, applicant: s.request!.applicant?.name ?? "", regNo: s.request!.applicant?.regNo ?? null, category: s.request!.category?.name ?? "", stop: s.position }));
  } else {
    const scopePath = viewer.isSuperAdmin ? null : viewer.acting?.unitPath ?? null;
    const q = orm.Request.where((r) => {
      const conds = [tab === "mine" ? r.applicantId.eq(viewer.user.id) : scopePath ? r.unitPath.like(`${scopePath}%`) : r.unitPath.isNotNull()];
      if (status) conds.push(r.status.eq(status as never));
      return and(...conds);
    });
    const found = await q.include("applicant").include("category").orderBy([(r) => r.createdAt.desc(), (r) => r.id.desc()]).limit(PAGE + 1).offset((page - 1) * PAGE).all();
    rows = found.map((r) => ({ number: r.number, title: r.title, status: r.status, createdAt: r.createdAt, applicant: r.applicant?.name ?? "", regNo: r.applicant?.regNo ?? null, category: r.category?.name ?? "" }));
  }
  const more = rows.length > PAGE;
  rows = rows.slice(0, PAGE);
  const href = (p: Record<string, string | number | null>) => "/requests?" + new URLSearchParams(Object.entries({ tab, status, page: null, ...p }).filter(([, v]) => v !== null && v !== "") as [string, string][]).toString();

  return (
    <>
      <PageHeader title="Requests" actions={can(viewer, "requests.request.create") && !viewer.isSuperAdmin ? <Link href="/requests/new" className="inline-flex h-10 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/80">New request</Link> : null} />
      <nav aria-label="Request lists" className="mb-4 flex flex-wrap gap-1 border-b">
        {tabs.map((t) => (
          <Link key={t} href={href({ tab: t, status: null })} aria-current={t === tab ? "page" : undefined}
            className={cn("-mb-px border-b-2 px-3 py-2", t === tab ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {TABS[t]}{t === "waiting" && waiting.length ? ` (${waiting.length})` : ""}
          </Link>
        ))}
      </nav>
      {(tab === "mine" || tab === "area") && (
        <form className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <input type="hidden" name="tab" value={tab} />
          <label htmlFor="status" className="text-muted-foreground">Status</label>
          <select id="status" name="status" defaultValue={status ?? ""} className="h-9 rounded-lg border border-input bg-card px-2">
            <option value="">Any</option><option value="PENDING">Pending</option><option value="CHANGES_REQUESTED">Changes asked</option>
            <option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="WITHDRAWN">Withdrawn</option><option value="LOGGED">Logged</option>
          </select>
          <button className="h-9 rounded-lg border px-3 font-semibold hover:bg-muted">Filter</button>
        </form>
      )}
      {tab === "stuck" && <p className="mb-4 text-muted-foreground">Nobody holds the role these requests are waiting for, anywhere above the person who filed them. Forward each to someone, or give that role to the right person.</p>}
      {rows.length ? (
        <Table head={["Request", "Filed by", "Type", "Filed", "Status"]}>
          {rows.map((r) => (
            <tr key={r.number}>
              <Td><Link className="text-link" href={`/requests/${r.number}`}>{requestCode(r.number)}</Link><span className="block">{r.title}</span></Td>
              <Td>{r.applicant}{r.regNo && <span className="block font-mono text-sm text-muted-foreground">{r.regNo}</span>}</Td>
              <Td>{r.category}</Td>
              <Td className="whitespace-nowrap">{fmtDate(r.createdAt)}</Td>
              <Td><StatusBadge status={r.status} /></Td>
            </tr>
          ))}
        </Table>
      ) : <Empty>{tab === "waiting" ? "Nothing is waiting on you." : tab === "stuck" ? "Every pending request has someone to act on it." : "No requests here yet."}</Empty>}
      {(page > 1 || more) && (
        <div className="mt-4 flex gap-3">
          {page > 1 && <Link className="text-link" href={href({ page: page - 1 })}>Newer</Link>}
          {more && <Link className="text-link" href={href({ page: page + 1 })}>Older</Link>}
        </div>
      )}
    </>
  );
}
