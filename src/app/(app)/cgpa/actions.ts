"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { can, requireViewer } from "@/lib/auth";
import type { FormState } from "@/components/app/form";

const str = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
// datetime-local has no zone; the campus is in India
const ist = (s: string) => (s ? new Date(`${s}:00+05:30`) : null);

export async function openWindowAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const label = str(data, "label");
  const opensAt = ist(str(data, "opensAt"));
  const closesAt = ist(str(data, "closesAt"));
  const orgUnitId = str(data, "orgUnitId") || null;
  if (!label) return { error: "Name the window, e.g. Semester 4 results." };
  if (!opensAt || !closesAt || isNaN(+opensAt) || isNaN(+closesAt)) return { error: "Enter when it opens and closes." };
  if (closesAt <= opensAt) return { error: "It has to close after it opens." };
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const unit = orgUnitId ? await orm.OrgUnit.where({ id: orgUnitId }).first() : null;
    if (orgUnitId && !unit) return { error: "That unit doesn't exist." };
    if (!can(viewer, "core.people.cgpa", unit?.path ?? null)) return { error: "You can't open CGPA entry for that part of the campus." };
    const w = await orm.CgpaWindow.create({ label, opensAt, closesAt, orgUnitId, createdById: viewer.user.id });
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "cgpa.window_opened", entityType: "cgpa_window", entityId: w.id, detail: { label, opensAt, closesAt, orgUnitId } });
    revalidatePath("/cgpa");
    return { ok: "Window saved." };
  });
}

export async function closeWindowAction(id: string, _state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const w = await orm.CgpaWindow.where({ id }).first();
    if (!w) return { error: "Not found." };
    const unit = w.orgUnitId ? await orm.OrgUnit.where({ id: w.orgUnitId }).first() : null;
    if (!can(viewer, "core.people.cgpa", unit?.path ?? null)) return { error: "You can't close this window." };
    const now = new Date();
    await orm.CgpaWindow.where({ id }).updateFirst({ closesAt: now, ...(w.opensAt > now ? { opensAt: now } : {}) });
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "cgpa.window_closed", entityType: "cgpa_window", entityId: id });
    revalidatePath("/cgpa");
    return { ok: "Closed." };
  });
}
