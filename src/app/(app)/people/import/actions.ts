"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { can, requireViewer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { checkStudents, MAX_ROWS, writeStudents, type Mode, type Problem } from "@/lib/student-import";

export type ImportState = { error?: string; ok?: string; checked?: { create: number; update: number; problems: Problem[]; mode: Mode } } | undefined;

const MAX_BYTES = 900_000; // under Next's 1 MB server-action body limit

/** Check the file and, when asked and nothing is wrong, import it. Both paths run every check again on the server. */
export async function studentImportAction(_: ImportState, data: FormData): Promise<ImportState> {
  const viewer = await requireViewer();
  const file = data.get("file");
  const batchId = String(data.get("batchId") ?? "");
  const mode: Mode = data.get("mode") === "update" ? "update" : "create";
  const run = data.get("intent") === "import";
  if (!(file instanceof File) || !file.size) return { error: "Choose a CSV file." };
  if (file.size > MAX_BYTES) return { error: `That file is too big; split it into files of up to ${MAX_ROWS} students.` };
  if (!/\.csv$/i.test(file.name)) return { error: "Save the sheet as CSV (comma separated) and choose that file." };
  const text = await file.text();

  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const batch = await orm.OrgUnit.where({ id: batchId }).first();
    if (!batch) return { error: "Choose a batch." };
    if (!can(viewer, "core.people.import", batch.path)) return { error: "You can't import students into that batch." };
    const { studentRoleId } = await getSettings(orm);
    if (!studentRoleId) return { error: "The administrator has to choose the student role in Settings first." };
    const checked = await checkStudents(orm, text, batch.id, mode, (path) => can(viewer, "core.people.import", path));
    if (typeof checked === "string") return { error: checked };
    const summary = { create: mode === "create" ? checked.rows.length : 0, update: mode === "update" ? checked.rows.length : 0, problems: checked.problems, mode };
    if (!run || checked.problems.length) return { checked: summary };
    if (!checked.rows.length) return { error: "There are no students in the file." };
    await writeStudents(orm, checked.rows, mode, studentRoleId);
    await audit(orm, {
      actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: mode === "create" ? "people.students_imported" : "people.students_updated",
      entityType: "org_unit", entityId: batch.id, detail: { file: file.name, count: checked.rows.length, regNos: checked.rows.map((r) => r.regNo) },
    });
    revalidatePath("/people");
    revalidatePath("/framework/users");
    const n = checked.rows.length;
    return { ok: mode === "create" ? `Added ${n} student${n === 1 ? "" : "s"}.` : `Updated ${n} student${n === 1 ? "" : "s"}.` };
  });
}
