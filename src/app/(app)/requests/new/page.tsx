import Link from "next/link";
import { Lost } from "@/components/app/lost";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import { categoryOptions } from "@/lib/categories";
import type { FieldDef } from "@/lib/fields";
import { Badge, Card, Empty, PageHeader } from "@/components/app/bits";
import { ActionForm } from "@/components/app/form";
import { RequestFields } from "../request-fields";
import { fileRequestAction } from "../actions";

export const metadata = { title: "New request" };

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const viewer = await requireViewer();
  if (!can(viewer, "requests.request.create") || viewer.isSuperAdmin) return <Lost kind="denied" what="filing requests" />;
  const orm = db.orm.public;
  const cats = (await orm.RequestCategory.all()).filter((c) => c.isActive);
  const parents = new Set(cats.map((c) => c.parentId).filter(Boolean));
  const options = categoryOptions(cats);
  const type = (await searchParams).type;
  const chosen = cats.find((c) => c.id === type && !parents.has(c.id));
  if (!chosen)
    return (
      <>
        <PageHeader title="New request" lead="What is it for?" />
        {options.length ? (
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {options.filter((o) => !parents.has(o.id)).map((o) => {
              const c = cats.find((x) => x.id === o.id)!;
              return (
                <li key={o.id}>
                  <Link href={`/requests/new?type=${o.id}`} className="block h-full rounded-lg border bg-card p-4 hover:border-primary hover:bg-accent">
                    <span className="text-sm text-muted-foreground">{o.path.split(" › ").slice(0, -1).join(" › ")}</span>
                    <span className="block font-heading font-bold">{c.name}</span>
                    {c.description && <span className="mt-1 block text-muted-foreground">{c.description}</span>}
                    <span className="mt-2 flex gap-1.5">{c.kind === "LOG" && <Badge tone="info">Record only</Badge>}{c.needsDates && <Badge tone="gold">OD days</Badge>}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <Empty>No request types are open yet.</Empty>}
      </>
    );
  return (
    <>
      <PageHeader title={chosen.name} lead={chosen.description || undefined} actions={<Link className="text-link" href="/requests/new">Choose another type</Link>} />
      <Card className="max-w-2xl">
        <ActionForm action={fileRequestAction.bind(null, chosen.id)} submit={chosen.kind === "LOG" ? "Record it" : "Submit request"}>
          <RequestFields defs={(chosen.fields ?? []) as FieldDef[]} needsDates={chosen.needsDates} />
        </ActionForm>
      </Card>
    </>
  );
}
