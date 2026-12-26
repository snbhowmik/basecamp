"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { can, requireViewer } from "@/lib/auth";
import { fieldDefs } from "@/lib/fields";
import type { FormState } from "@/components/app/form";

const str = (d: FormData, k: string) => String(d.get(k) ?? "").trim();

function readCategory(data: FormData) {
  const name = str(data, "name");
  if (!name) return { error: "Give it a name." } as const;
  const kind = str(data, "kind") === "LOG" ? "LOG" : "DECISION";
  const classification = (["TECH", "NON_TECH", "OTHER"].includes(str(data, "classification")) ? str(data, "classification") : "OTHER") as "TECH" | "NON_TECH" | "OTHER";
  let fields: unknown = [];
  try { fields = JSON.parse(str(data, "fields") || "[]"); } catch { return { error: "The form fields couldn't be read." } as const; }
  const parsed = fieldDefs.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form fields." } as const;
  const keys = parsed.data.map((f) => f.key);
  if (new Set(keys).size !== keys.length) return { error: "Two fields share a key." } as const;
  if (parsed.data.some((f) => f.type === "select" && !f.options?.length)) return { error: "A choice field needs options." } as const;
  const days = (v: string) => (/^\d{1,4}$/.test(v) && Number(v) <= 3650 ? Number(v) : NaN);
  const filesDaysDeclined = days(str(data, "filesDaysDeclined"));
  const filesDaysApproved = str(data, "filesDaysApproved") === "" ? null : days(str(data, "filesDaysApproved"));
  if (Number.isNaN(filesDaysDeclined) || Number.isNaN(filesDaysApproved)) return { error: "Days to keep files must be whole numbers from 0 to 3650." } as const;
  return {
    category: {
      name, description: str(data, "description"), kind, classification,
      needsDates: data.get("needsDates") === "on", filesDaysDeclined, filesDaysApproved, isActive: data.get("isActive") === "on",
      sortOrder: Number(str(data, "sortOrder")) || 0, fields: parsed.data as never,
      parentId: str(data, "parentId") || null,
    },
  } as const;
}

export async function createCategoryAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  if (!can(viewer, "requests.category.manage")) return { error: "You can't manage request types." };
  const read = readCategory(data);
  if ("error" in read) return { error: read.error };
  const id = await db.transaction(async (tx) => {
    const c = await tx.orm.public.RequestCategory.create(read.category);
    await audit(tx.orm.public, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "category.created", entityType: "request_category", entityId: c.id, detail: { name: c.name } });
    return c.id;
  });
  redirect(`/framework/request-types/${id}`);
}

export async function updateCategoryAction(id: string, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  if (!can(viewer, "requests.category.manage")) return { error: "You can't manage request types." };
  const read = readCategory(data);
  if ("error" in read) return { error: read.error };
  if (read.category.parentId === id) return { error: "A type can't sit under itself." };
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    // walk up from the new parent: it mustn't pass through this type
    for (let p = read.category.parentId; p; ) {
      if (p === id) return { error: "That would put the type under one of its own children." };
      p = (await orm.RequestCategory.where({ id: p }).first())?.parentId ?? null;
    }
    const before = await orm.RequestCategory.where({ id }).first();
    if (!before) return { error: "Not found." };
    await orm.RequestCategory.where({ id }).updateFirst(read.category);
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "category.updated", entityType: "request_category", entityId: id, detail: { before: { ...before, fields: undefined }, after: { ...read.category, fields: undefined } } });
    revalidatePath(`/framework/request-types/${id}`);
    return { ok: "Saved." };
  });
}

/** Replace the route in one go: positions are rewritten 1..n. */
export async function saveRouteAction(categoryId: string, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  if (!can(viewer, "requests.category.manage")) return { error: "You can't manage request types." };
  const roleIds = data.getAll("roleId").map(String);
  const parts = data.getAll("participation").map(String);
  if (roleIds.length !== parts.length || roleIds.some((r) => !r)) return { error: "Every stop needs a role." };
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const roles = new Set((await orm.Role.select("id").all()).map((r) => r.id));
    if (roleIds.some((r) => !roles.has(r))) return { error: "A role on the route no longer exists." };
    await orm.WorkflowStep.where({ categoryId }).deleteAll();
    if (roleIds.length)
      await orm.WorkflowStep.createAll(roleIds.map((roleId, i) => ({ categoryId, position: i + 1, roleId, participation: (parts[i] === "NOTIFY" ? "NOTIFY" : "APPROVE") as "NOTIFY" | "APPROVE" })));
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "category.route_saved", entityType: "request_category", entityId: categoryId, detail: { steps: roleIds.map((r, i) => ({ roleId: r, participation: parts[i] })) } });
    revalidatePath(`/framework/request-types/${categoryId}`);
    return { ok: "Route saved. Requests already filed keep the route they started with." };
  });
}
