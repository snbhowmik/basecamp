"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { can, requireViewer } from "@/lib/auth";
import type { FormState } from "@/components/app/form";
import { ORG_KINDS } from "@/lib/org";

const str = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
const intOrNull = (s: string) => (s && /^\d{4}$/.test(s) ? Number(s) : null);

function readUnit(data: FormData) {
  const kind = str(data, "kind");
  // a batch is named and coded by its graduating year: "2028"
  const grad = kind === "BATCH" ? str(data, "endYear") : "";
  const name = grad || str(data, "name");
  const code = (grad || str(data, "code")).toUpperCase();
  if (!(ORG_KINDS as string[]).includes(kind)) return { error: "Choose a kind." } as const;
  if (!name || !code) return { error: "Enter a name and a short code." } as const;
  if (!/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code)) return { error: "Codes use letters, digits, - and _, up to 32." } as const;
  const startYear = intOrNull(str(data, "startYear"));
  const endYear = intOrNull(str(data, "endYear"));
  const regNoPrefix = str(data, "regNoPrefix").toUpperCase() || null;
  if (regNoPrefix && !/^RA\d{2,12}$/.test(regNoPrefix)) return { error: "A register number prefix looks like RA2411030050." } as const;
  if (kind === "BATCH" && (!startYear || !endYear || endYear <= startYear)) return { error: "A batch needs a joining and a graduating year, like 2024 and 2028." } as const;
  return { unit: { kind: kind as never, name, code, startYear: kind === "BATCH" ? startYear : null, endYear: kind === "BATCH" ? endYear : null, regNoPrefix: kind === "BATCH" ? regNoPrefix : null } } as const;
}

export async function createUnitAction(parentId: string | null, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const read = readUnit(data);
  if ("error" in read) return { error: read.error };
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const parent = parentId ? await orm.OrgUnit.where({ id: parentId }).first() : null;
    if (parentId && !parent) return { error: "That unit no longer exists." };
    if (!can(viewer, "core.org.manage", parent?.path ?? null)) return { error: "You can't add units here." };
    if (await orm.OrgUnit.where({ parentId, code: read.unit.code }).first()) return { error: `Another unit here already uses the code ${read.unit.code}.` };
    const id = randomUUID();
    const unit = await orm.OrgUnit.create({ id, parentId, path: `${parent?.path ?? "/"}${id}/`, ...read.unit });
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "org.unit_created", entityType: "org_unit", entityId: unit.id, detail: { parentId, ...read.unit } });
    revalidatePath("/framework/org");
    return { ok: `Added ${unit.name}.` };
  });
}

export async function updateUnitAction(id: string, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const read = readUnit(data);
  if ("error" in read) return { error: read.error };
  const isActive = data.get("isActive") === "on";
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const before = await orm.OrgUnit.where({ id }).first();
    if (!before) return { error: "That unit no longer exists." };
    if (!can(viewer, "core.org.manage", before.path)) return { error: "You can't change this unit." };
    const clash = await orm.OrgUnit.where({ parentId: before.parentId, code: read.unit.code }).first();
    if (clash && clash.id !== id) return { error: `Another unit here already uses the code ${read.unit.code}.` };
    await orm.OrgUnit.where({ id }).updateFirst({ ...read.unit, isActive });
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "org.unit_updated", entityType: "org_unit", entityId: id, detail: { before: { name: before.name, code: before.code, kind: before.kind, isActive: before.isActive, regNoPrefix: before.regNoPrefix }, after: { ...read.unit, isActive } } });
    revalidatePath("/framework/org");
    return { ok: "Saved." };
  });
}
