"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { can, requireViewer } from "@/lib/auth";
import { getSettings, setSetting } from "@/lib/settings";
import type { FormState } from "@/components/app/form";

export async function saveSettingsAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  if (!can(viewer, "core.settings.manage")) return { error: "You can't change settings." };
  const registrationOpen = data.get("registrationOpen") === "on";
  const anyStudentCode = data.get("anyStudentCode") === "on";
  const studentRoleId = String(data.get("studentRoleId") ?? "") || null;
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    if (studentRoleId && !(await orm.Role.where({ id: studentRoleId }).first())) return { error: "That role no longer exists." };
    if (registrationOpen && !studentRoleId) return { error: "Choose the role new students get before opening registration." };
    const before = await getSettings(orm);
    await setSetting(orm, "registrationOpen", registrationOpen);
    await setSetting(orm, "studentRoleId", studentRoleId);
    await setSetting(orm, "anyStudentCode", anyStudentCode);
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "settings.updated", entityType: "settings", detail: { before, after: { registrationOpen, studentRoleId, anyStudentCode } } });
    revalidatePath("/framework/settings");
    return { ok: "Saved." };
  });
}
