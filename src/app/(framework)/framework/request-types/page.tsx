import Link from "next/link";
import { Lost } from "@/components/app/lost";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import { Badge, Card, Empty, PageHeader } from "@/components/app/bits";
import { CategoryForm } from "./category-form";
import { createCategoryAction } from "./actions";
import { categoryOptions } from "@/lib/categories";

export const metadata = { title: "Request types" };

export default async function RequestTypesPage() {
  const viewer = await requireViewer();
  if (!can(viewer, "requests.category.manage")) return <Lost kind="denied" what="request types" />;
  const orm = db.orm.public;
  const cats = await orm.RequestCategory.include("steps", (s) => s.count()).all();
  const options = categoryOptions(cats);
  const byId = new Map(cats.map((c) => [c.id, c]));
  return (
    <>
      <PageHeader title="Request types" lead="What people can file, the form they fill in, and the route it takes." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_34rem]">
        <section>
          {options.length ? (
            <ul className="rounded-lg border bg-card px-4">
              {options.map((o) => {
                const c = byId.get(o.id)!;
                return (
                  <li key={o.id} className="flex flex-wrap items-center gap-2 border-b py-2.5 last:border-b-0" style={{ paddingLeft: `${o.depth * 1.5}rem` }}>
                    <Link className="text-link" href={`/framework/request-types/${o.id}`}>{c.name}</Link>
                    <Badge tone={c.kind === "LOG" ? "info" : "neutral"}>{c.kind === "LOG" ? "Record only" : `${c.steps} stop${c.steps === 1 ? "" : "s"}`}</Badge>
                    {c.classification !== "OTHER" && <Badge tone="gold">{c.classification === "TECH" ? "Technical" : "Non-technical"}</Badge>}
                    {!c.isActive && <Badge tone="bad">Closed</Badge>}
                  </li>
                );
              })}
            </ul>
          ) : <Empty>No request types yet. Start with On Duty.</Empty>}
        </section>
        <Card title="New request type">
          <CategoryForm action={createCategoryAction} parents={options.map((o) => ({ id: o.id, label: "\u2003".repeat(o.depth) + o.label }))} submit="Create" />
        </Card>
      </div>
    </>
  );
}
