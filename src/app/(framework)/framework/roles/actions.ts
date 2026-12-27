"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { can, requireViewer } from "@/lib/auth";
import { grantProblem } from "@/lib/grant";
import { isPermission, ROLE_TEMPLATES } from "@/lib/permissions";
import type { FormState } from "@/components/app/form";

const str = (d: FormData, k: string) => String(d.get(k) ?? "").trim();

export async function createRoleAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  if (!can(viewer, "core.roles.manage")) return { error: "You can't create roles." };
  const name = str(data, "name");
  const template = ROLE_TEMPLATES.find((t) => t.name === str(data, "template"));
  if (!name) return { error: "Give the role a name." };
  const permissions = template?.permissions ?? [];
  const problem = grantProblem(viewer, permissions);
  if (problem) return { error: problem };
  const id = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    if (await orm.Role.where({ name }).first()) return null;
    const role = await orm.Role.create({ name, description: str(data, "description") || template?.description || "" });
    if (permissions.length) await orm.RolePermission.createAll(permissions.map((permission) => ({ roleId: role.id, permission })));
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "role.created", entityType: "role", entityId: role.id, detail: { name, template: template?.name, permissions } });
    return role.id;
  });
  if (!id) return { error: "A role with that name already exists." };
  redirect(`/framework/roles/${id}`);
}

export async function saveRoleAction(roleId: string, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  if (!can(viewer, "core.roles.manage")) return { error: "You can't change roles." };
  const name = str(data, "name");
  if (!name) return { error: "Give the role a name." };
  const wanted = new Set(data.getAll("perm").map(String).filter(isPermission));
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const role = await orm.Role.where({ id: roleId }).include("permissions").first();
    if (!role) return { error: "That role no longer exists." };
    const had = new Set(role.permissions.map((p) => p.permission));
    const added = [...wanted].filter((p) => !had.has(p));
    const removed = [...had].filter((p) => !wanted.has(p as never));
    // changing a permission either way needs holding it: you can't strip what you couldn't grant
    const problem = grantProblem(viewer, [...added, ...removed]);
    if (problem) return { error: problem };
    const clash = await orm.Role.where({ name }).first();
    if (clash && clash.id !== roleId) return { error: "Another role has that name." };
    await orm.Role.where({ id: roleId }).updateFirst({ name, description: str(data, "description") });
    if (removed.length) await orm.RolePermission.where((p) => and(p.roleId.eq(roleId), p.permission.in(removed))).deleteAll();
    if (added.length) await orm.RolePermission.createAll(added.map((permission) => ({ roleId, permission })));
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "role.updated", entityType: "role", entityId: roleId, detail: { name, added, removed } });
    revalidatePath(`/framework/roles/${roleId}`);
    return { ok: added.length || removed.length ? `Saved: ${added.length} added, ${removed.length} removed.` : "Saved." };
  });
}

export async function deleteRoleAction(roleId: string, _state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  if (!can(viewer, "core.roles.manage")) return { error: "You can't delete roles." };
  const result = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const role = await orm.Role.where({ id: roleId }).include("permissions").first();
    if (!role) return "That role no longer exists.";
    const problem = grantProblem(viewer, role.permissions.map((p) => p.permission));
    if (problem) return problem;
    if (await orm.RoleAssignment.where({ roleId }).first()) return "People have held this role, so it stays for the record. Remove its permissions instead.";
    if (await orm.WorkflowStep.where({ roleId }).first()) return "A request route uses this role. Change the route first.";
    await orm.Role.where({ id: roleId }).deleteAll();
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "role.deleted", entityType: "role", entityId: roleId, detail: { name: role.name } });
    return null;
  });
  if (result) return { error: result };
  redirect("/framework/roles");
}

export async function assignRoleAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const roleId = str(data, "roleId");
  const userId = str(data, "userId");
  const lookup = str(data, "person").toLowerCase();
  const unitId = str(data, "unitId");
  const until = str(data, "validUntil");
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const role = await orm.Role.where({ id: roleId }).include("permissions").first();
    if (!role) return { error: "Choose a role." };
    const user = userId
      ? await orm.User.where({ id: userId }).first()
      : await orm.User.where((u) => or(u.username.eq(lookup), u.email.eq(lookup), u.regNo.eq(lookup.toUpperCase()), u.fetId.eq(lookup.toUpperCase()))).first();
    if (!user) return { error: "No one found with that username, email, register number or FET ID." };
    if (user.isSuperAdmin) return { error: "The administrator already holds everything." };
    const unit = await orm.OrgUnit.where({ id: unitId }).first();
    if (!unit) return { error: "Choose the unit this role covers." };
    if (!can(viewer, "core.roles.assign", unit.path)) return { error: "You can't give roles in that unit." };
    const problem = grantProblem(viewer, role.permissions.map((p) => p.permission), unit.path);
    if (problem) return { error: problem };
    const validUntil = until ? new Date(`${until}T23:59:59+05:30`) : null;
    if (validUntil && validUntil < new Date()) return { error: "The end date has passed." };
    const now = new Date();
    const existing = await orm.RoleAssignment.where((a) => and(a.userId.eq(user.id), a.roleId.eq(roleId), a.orgUnitId.eq(unit.id), or(a.validUntil.isNull(), a.validUntil.gt(now)))).first();
    if (existing) return { error: `${user.name} already holds ${role.name} there.` };
    const a = await orm.RoleAssignment.create({ userId: user.id, roleId, orgUnitId: unit.id, validUntil, createdById: viewer.user.id });
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "role.assigned", entityType: "role_assignment", entityId: a.id, detail: { userId: user.id, role: role.name, unit: unit.name, validUntil } });
    revalidatePath("/framework/roles/" + roleId);
    revalidatePath("/framework/users/" + user.id);
    revalidatePath("/framework/org");
    return { ok: `${user.name} is now ${role.name}, ${unit.name}.` };
  });
}

export async function endAssignmentAction(assignmentId: string, _state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const a = await orm.RoleAssignment.where({ id: assignmentId }).include("orgUnit").include("role", (r) => r.include("permissions")).first();
    if (!a || !a.role) return { error: "That assignment no longer exists." };
    if (!can(viewer, "core.roles.assign", a.orgUnit?.path ?? null)) return { error: "You can't take away roles in that unit." };
    const problem = grantProblem(viewer, a.role.permissions.map((p) => p.permission), a.orgUnit?.path ?? null);
    if (problem) return { error: problem };
    await orm.RoleAssignment.where({ id: assignmentId }).updateFirst({ validUntil: new Date() });
    await orm.Session.where({ actingAssignmentId: assignmentId }).updateAll({ actingAssignmentId: null });
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "role.unassigned", entityType: "role_assignment", entityId: assignmentId, detail: { userId: a.userId, role: a.role.name } });
    revalidatePath("/framework/roles/" + a.roleId);
    revalidatePath("/framework/users/" + a.userId);
    revalidatePath("/framework/org");
    return { ok: "Ended." };
  });
}

/** Turn a role on or off. Off: holders keep it, but it grants nothing and its approval steps wait in "needs routing". */
export async function switchRoleAction(roleId: string, on: boolean, _state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  if (!can(viewer, "core.roles.manage")) return { error: "You can't turn roles on or off." };
  if (!on && viewer.acting?.roleId === roleId) return { error: "You're acting as this role. Switch to another role first." };
  const role = await db.orm.public.Role.where({ id: roleId }).include("permissions").first();
  if (!role) return { error: "That role is gone." };
  // switching a role on hands out its powers, so the same rule as granting applies
  if (on) { const problem = grantProblem(viewer, role.permissions.map((p) => p.permission)); if (problem) return { error: problem }; }
  await db.transaction(async (tx) => {
    await tx.orm.public.Role.where({ id: roleId }).updateFirst({ isActive: on });
    await audit(tx.orm.public, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: on ? "role.switched_on" : "role.switched_off", entityType: "role", entityId: roleId, detail: { name: role.name } });
  });
  revalidatePath("/", "layout");
  return { ok: `${role.name} is ${on ? "on" : "off"}.` };
}
