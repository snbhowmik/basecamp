import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/app/form";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { assignRoleAction, endAssignmentAction } from "../roles/actions";
import { Lost } from "@/components/app/lost";
import { can, requireViewer } from "@/lib/auth";
import { allUnits, ancestorIds, batchYears, buildTree, KIND_LABEL, type TreeNode } from "@/lib/org";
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
  // shortcut: the mentor role is found by its name; renaming it hides the picker
  const mentorRole = await db.orm.public.Role.where({ name: "Mentor" }).select("id").first();
  const now = new Date();
  const mentors = mentorRole
    ? await db.orm.public.RoleAssignment.where((a) => and(a.roleId.eq(mentorRole.id), a.validFrom.lte(now), or(a.validUntil.isNull(), a.validUntil.gt(now)))).include("user").all()
    : [];
  const staff = mentorRole ? await db.orm.public.User.where({ kind: "STAFF", status: "ACTIVE", isSuperAdmin: false }).select("id", "name", "orgUnitId").orderBy((u) => u.name.asc()).all() : [];

  const Row = ({ node }: { node: TreeNode }) => {
    const manage = can(viewer, "core.org.manage", node.path);
    return (
      <li>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2.5" style={{ paddingLeft: `${node.depth * 1.5}rem` }}>
          <span className={node.isActive ? "font-semibold" : "font-semibold text-muted-foreground line-through"}>{node.name}</span>
          <Badge tone={node.kind === "BATCH" || node.kind === "SECTION" ? "gold" : "info"}>{KIND_LABEL[node.kind]}</Badge>
          {/* a batch's code is its name, so show its years instead */}
          <span className="text-sm text-muted-foreground">{node.kind === "BATCH" ? batchYears(node) ?? node.code : node.code}</span>
          {node.kind === "BATCH" && node.regNoPrefix && <span className="text-sm text-muted-foreground">reg no {node.regNoPrefix}…</span>}
          {node.kind === "SECTION" && <span className="text-sm text-muted-foreground">{node.regNoRanges ?? "no register numbers yet"}</span>}
          {count.get(node.id) ? <span className="text-sm text-muted-foreground">{count.get(node.id)} people</span> : null}
          {manage && (
            <span className="ml-auto flex gap-2">
              <UnitForm label="Add under" title={`Add under ${node.name}`} action={createUnitAction.bind(null, node.id)} defaultKind={childKind(node.kind)} />
              <UnitForm label="Edit" title={`Edit ${node.name}`} action={updateUnitAction.bind(null, node.id)} unit={node} />
            </span>
          )}
        </div>
        {node.kind === "SECTION" && mentorRole && <Mentors node={node} />}
        {node.children.length > 0 && <ul>{node.children.map((c) => <Row key={c.id} node={c} />)}</ul>}
      </li>
    );
  };

  const Mentors = ({ node }: { node: TreeNode }) => {
    const assign = can(viewer, "core.roles.assign", node.path);
    const held = mentors.filter((m) => m.orgUnitId === node.id);
    // the department's staff: anyone placed in a unit above this section
    const above = new Set(ancestorIds(node.path));
    const pool = staff.filter((u) => u.orgUnitId && above.has(u.orgUnitId) && !held.some((m) => m.userId === u.id));
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b py-2 text-sm" style={{ paddingLeft: `${node.depth * 1.5 + 1}rem` }}>
        <span className="text-muted-foreground">Mentor:</span>
        {held.length ? held.map((m) => (
          <span key={m.id} className="flex items-center gap-2">
            <span className="font-medium">{m.user?.name}</span>
            {assign && <ActionForm action={endAssignmentAction.bind(null, m.id)} submit="Remove" variant="outline" confirm={`Remove ${m.user?.name} as mentor of Section ${node.name}?`} />}
          </span>
        )) : <span className="text-muted-foreground">none yet</span>}
        {assign && pool.length > 0 && (
          <ActionForm action={assignRoleAction} submit="Assign mentor" variant="outline" className="ml-auto flex flex-wrap items-center gap-2 space-y-0">
            <input type="hidden" name="roleId" value={mentorRole!.id} />
            <input type="hidden" name="unitId" value={node.id} />
            <NativeSelect name="userId" required aria-label={`Mentor for Section ${node.name}`} defaultValue="">
              <NativeSelectOption value="" disabled>Choose a faculty member</NativeSelectOption>
              {pool.map((u) => <NativeSelectOption key={u.id} value={u.id}>{u.name}</NativeSelectOption>)}
            </NativeSelect>
          </ActionForm>
        )}
      </div>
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
