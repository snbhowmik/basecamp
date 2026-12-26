import { db } from "@/lib/db";
import { Lost } from "@/components/app/lost";
import { can, requireViewer } from "@/lib/auth";
import { allUnits, buildTree, KIND_LABEL, type TreeNode } from "@/lib/org";
import { Badge, Empty, PageHeader } from "@/components/app/bits";
import { UnitForm } from "./unit-form";
import { createUnitAction, updateUnitAction } from "./actions";

export const metadata = { title: "Org structure" };

export default async function OrgPage() {
  const viewer = await requireViewer();
  if (!can(viewer, "core.org.view") && !can(viewer, "core.org.manage")) return <Lost kind="denied" what="the org structure" />;
  const units = await allUnits(db.orm.public);
  const tree = buildTree(units);
  const members = await db.orm.public.User.select("orgUnitId").all();
  const count = new Map<string, number>();
  for (const m of members) if (m.orgUnitId) count.set(m.orgUnitId, (count.get(m.orgUnitId) ?? 0) + 1);

  const Row = ({ node }: { node: TreeNode }) => {
    const manage = can(viewer, "core.org.manage", node.path);
    return (
      <li>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2.5" style={{ paddingLeft: `${node.depth * 1.5}rem` }}>
          <span className={node.isActive ? "font-semibold" : "font-semibold text-muted-foreground line-through"}>{node.name}</span>
          <Badge tone={node.kind === "BATCH" || node.kind === "SECTION" ? "gold" : "info"}>{KIND_LABEL[node.kind]}</Badge>
          <span className="text-sm text-muted-foreground">{node.code}</span>
          {node.kind === "BATCH" && <span className="text-sm text-muted-foreground">joined {node.startYear}{node.regNoPrefix ? ` · reg no ${node.regNoPrefix}…` : ""}</span>}
          {count.get(node.id) ? <span className="text-sm text-muted-foreground">{count.get(node.id)} people</span> : null}
          {manage && (
            <span className="ml-auto flex gap-2">
              <UnitForm label="Add under" title={`Add under ${node.name}`} action={createUnitAction.bind(null, node.id)} defaultKind={childKind(node.kind)} />
              <UnitForm label="Edit" title={`Edit ${node.name}`} action={updateUnitAction.bind(null, node.id)} unit={node} />
            </span>
          )}
        </div>
        {node.children.length > 0 && <ul>{node.children.map((c) => <Row key={c.id} node={c} />)}</ul>}
      </li>
    );
  };

  return (
    <>
      <PageHeader
        title="Org structure"
        lead="Institution, schools, departments, programmes, batches and sections. Roles are given over a unit and everything under it."
        actions={can(viewer, "core.org.manage", null) ? <UnitForm label="Add top-level unit" title="Add a top-level unit" action={createUnitAction.bind(null, null)} defaultKind="INSTITUTION" primary /> : null}
      />
      {tree.length ? <ul className="rounded-lg border bg-card px-4">{tree.map((n) => <Row key={n.id} node={n} />)}</ul> : <Empty>Nothing yet. Start with the institution, SRMTRICHY.</Empty>}
    </>
  );
}

function childKind(kind: string) {
  return ({ INSTITUTION: "FACULTY", FACULTY: "SCHOOL", SCHOOL: "DEPARTMENT", DEPARTMENT: "PROGRAMME", PROGRAMME: "BATCH", BATCH: "SECTION" } as Record<string, string>)[kind] ?? "OFFICE";
}
