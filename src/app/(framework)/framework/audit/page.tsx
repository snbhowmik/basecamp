import Link from "next/link";
import { Lost } from "@/components/app/lost";
import { requestCode } from "@/lib/workflow";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import { searchPeople } from "@/lib/people";
import { Empty, fmtDateTime, PageHeader, Table, Td } from "@/components/app/bits";

export const metadata = { title: "Audit log" };
const PAGE = 100;
const FILTERS = ["from", "to", "who", "actor", "action", "type", "doc"] as const;
type Search = Partial<Record<(typeof FILTERS)[number] | "before", string>>;

// datetime-local values are campus time
const ist = (v?: string) => {
  if (!v || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v)) return null;
  const d = new Date(`${v.length === 10 ? `${v}T00:00` : v}:00+05:30`);
  return isNaN(+d) ? null : d;
};
const esc = (x: string) => x.replace(/[\\%_]/g, (c) => "\\" + c);

export default async function AuditPage({ searchParams }: { searchParams: Promise<Search> }) {
  const viewer = await requireViewer();
  if (!can(viewer, "core.audit.view")) return <Lost kind="denied" what="the audit log" />;
  const sp = await searchParams;
  const orm = db.orm.public;

  // "who": an exact person from a link, or anyone matching a name, username, email or ID
  let actorIds: string[] | null = null;
  if (sp.actor && /^[0-9a-f-]{36}$/.test(sp.actor)) actorIds = [sp.actor];
  else if (sp.who?.trim()) actorIds = (await searchPeople(sp.who, 50)).map((u) => u.id);

  // "doc": a request code like BC-000002, a plain number, or any id
  let docId: string | null = null;
  const doc = sp.doc?.trim();
  if (doc) {
    const n = /^(?:BC-)?0*(\d{1,9})$/i.exec(doc);
    docId = n ? ((await orm.Request.where({ number: Number(n[1]) }).select("id").first())?.id ?? "none") : doc;
  }

  const from = ist(sp.from), to = ist(sp.to), before = sp.before ? new Date(sp.before) : null;
  let q = orm.AuditLog.orderBy([(l) => l.at.desc(), (l) => l.id.desc()]);
  if (sp.action) q = q.where((l) => l.action.like(`${esc(sp.action!)}%`));
  if (sp.type) q = q.where({ entityType: sp.type });
  if (docId) q = q.where({ entityId: docId });
  if (actorIds) { const ids = actorIds.length ? actorIds : ["00000000-0000-0000-0000-000000000000"]; q = q.where((l) => l.actorId.in(ids)); }
  if (from) q = q.where((l) => l.at.gte(from));
  // a bare date in "to" means through the end of that day
  if (to) { const end = sp.to!.length === 10 ? new Date(to.getTime() + 864e5) : to; q = q.where((l) => l.at.lt(end)); }
  if (before && !isNaN(+before)) q = q.where((l) => l.at.lt(before));
  const rows = await q.limit(PAGE).all();

  // suggestions for the event and type boxes, from recent entries
  const recent = await orm.AuditLog.orderBy((l) => l.at.desc()).select("action", "entityType").limit(1000).all();
  const actions = [...new Set(recent.map((r) => r.action))].sort();
  const types = [...new Set([...recent.map((r) => r.entityType), ...(sp.type ? [sp.type] : [])])].sort();

  const of = (type: string) => [...new Set(rows.filter((r) => r.entityType === type && r.entityId).map((r) => r.entityId!))];
  const ids = [...new Set([...rows.map((r) => r.actorId).filter((x): x is string => !!x), ...of("user"), ...(sp.actor && /^[0-9a-f-]{36}$/.test(sp.actor) ? [sp.actor] : [])])];
  const people = new Map((ids.length ? await orm.User.where((u) => u.id.in(ids)).select("id", "name").all() : []).map((p) => [p.id, p.name]));
  const reqIds = of("request");
  const numbers = new Map((reqIds.length ? await orm.Request.where((r) => r.id.in(reqIds)).select("id", "number").all() : []).map((r) => [r.id, r.number]));
  const what = (type: string, id: string | null) => {
    if (!id) return null;
    if (type === "request" && numbers.has(id)) return <Link className="text-link" href={`/requests/${numbers.get(id)}`}>{requestCode(numbers.get(id)!)}</Link>;
    if (type === "user" && people.has(id)) return <Link className="text-link" href={`/framework/users/${id}`}>{people.get(id)}</Link>;
    return <Link className="font-mono text-muted-foreground hover:underline" title="Everything about this" href={`/framework/audit?doc=${id}`}>{id.slice(0, 8)}</Link>;
  };

  const kept = Object.fromEntries(FILTERS.flatMap((k) => (sp[k] ? [[k, sp[k]!]] : [])));
  const filtered = Object.keys(kept).length > 0;
  const last = rows.at(-1);
  const box = "h-10 w-full rounded-lg border border-input bg-card px-2";
  return (
    <>
      <PageHeader title="Audit log" lead="Every sign-in, setting and change, newest first. Entries can't be edited or deleted, even by the administrator." />
      <form className="mb-4 grid grid-cols-1 gap-3 rounded-lg border bg-card p-4 text-sm sm:grid-cols-2 xl:grid-cols-3">
        <label className="grid gap-1"><span className="font-semibold">From</span><input type="datetime-local" name="from" defaultValue={sp.from} className={box} /></label>
        <label className="grid gap-1"><span className="font-semibold">To</span><input type="datetime-local" name="to" defaultValue={sp.to} className={box} /></label>
        <label className="grid gap-1"><span className="font-semibold">Who</span><input name="who" defaultValue={sp.who} placeholder="Name, username, email or ID" className={box} /></label>
        <label className="grid gap-1"><span className="font-semibold">Event</span>
          <input name="action" list="audit-actions" defaultValue={sp.action} placeholder="e.g. request. or auth.login" className={box} />
          <datalist id="audit-actions">{actions.map((a) => <option key={a} value={a} />)}</datalist>
        </label>
        <label className="grid gap-1"><span className="font-semibold">Document type</span>
          <select name="type" defaultValue={sp.type ?? ""} className={box}>
            <option value="">Any</option>
            {types.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
          </select>
        </label>
        <label className="grid gap-1"><span className="font-semibold">Document</span><input name="doc" defaultValue={sp.doc} placeholder="BC-000002 or an id" className={box} /></label>
        {sp.actor && <input type="hidden" name="actor" value={sp.actor} />}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 xl:col-span-3">
          <button className="h-10 rounded-lg bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/80">Filter</button>
          {filtered && <Link href="/framework/audit" className="text-link">Clear filters</Link>}
          {sp.actor && <span className="text-muted-foreground">Only {people.get(sp.actor) ?? "one person"}</span>}
        </div>
      </form>
      {rows.length ? (
        <Table head={["When", "Who", "Event", "Document", "Detail"]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td className="text-sm whitespace-nowrap">{fmtDateTime(r.at)}</Td>
              <Td>{r.actorId ? <Link className="text-link" href={`/framework/audit?actor=${r.actorId}`}>{people.get(r.actorId) ?? "Unknown"}</Link> : "—"}<span className="block text-sm text-muted-foreground">{r.ip}</span></Td>
              <Td className="font-mono text-sm"><Link className="hover:underline" href={`/framework/audit?action=${encodeURIComponent(r.action)}`}>{r.action}</Link></Td>
              <Td className="text-sm">{r.entityType.replace(/_/g, " ")}<span className="block">{what(r.entityType, r.entityId)}</span></Td>
              <Td className="max-w-md">{r.detail ? <details><summary className="cursor-pointer text-sm text-primary">Show</summary><pre className="mt-1 overflow-x-auto text-xs whitespace-pre-wrap">{JSON.stringify(r.detail, null, 2)}</pre></details> : null}</Td>
            </tr>
          ))}
        </Table>
      ) : <Empty>{filtered ? "Nothing matches these filters." : "Nothing recorded yet."}</Empty>}
      {rows.length === PAGE && last && <p className="mt-4"><Link className="text-link" href={`/framework/audit?${new URLSearchParams({ ...kept, before: last.at.toISOString() })}`}>Older</Link></p>}
    </>
  );
}
