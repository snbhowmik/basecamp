import Link from "next/link";
import { Lost } from "@/components/app/lost";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireViewer } from "@/lib/auth";
import { categoryOptions } from "@/lib/categories";
import type { FieldDef } from "@/lib/fields";
import { Card, PageHeader } from "@/components/app/bits";
import { CategoryForm } from "../category-form";
import { RouteEditor } from "../route-editor";
import { saveRouteAction, updateCategoryAction } from "../actions";

export default async function RequestTypePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  if (!can(viewer, "requests.category.manage")) return <Lost kind="denied" what="request types" />;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const orm = db.orm.public;
  const cat = await orm.RequestCategory.where({ id }).include("steps", (s) => s.orderBy((x) => x.position.asc())).first();
  if (!cat) notFound();
  const all = await orm.RequestCategory.all();
  const roles = await orm.Role.select("id", "name").orderBy((r) => r.name.asc()).all();
  const parents = categoryOptions(all).filter((o) => o.id !== id && !o.path.split(" › ").includes(cat.name));
  return (
    <>
      <PageHeader title={cat.name} actions={<Link className="text-link" href="/framework/request-types">All request types</Link>} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title="Form">
          <CategoryForm
            action={updateCategoryAction.bind(null, id)}
            category={{ ...cat, fields: (cat.fields ?? []) as FieldDef[] }}
            parents={parents.map((o) => ({ id: o.id, label: "\u2003".repeat(o.depth) + o.label }))}
            submit="Save"
          />
        </Card>
        <Card title="Route">
          <RouteEditor action={saveRouteAction.bind(null, id)} steps={cat.steps.map((s) => ({ roleId: s.roleId, participation: s.participation }))} roles={roles} />
        </Card>
      </div>
    </>
  );
}
