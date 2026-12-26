"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireViewer } from "@/lib/auth";

export async function actAsAction(assignmentId: string) {
  const viewer = await requireViewer();
  const a = viewer.assignments.find((x) => x.id === assignmentId);
  if (!a) throw new Error("That role isn't yours.");
  await db.transaction(async (tx) => {
    await tx.orm.public.Session.where({ id: viewer.sessionId }).updateFirst({ actingAssignmentId: a.id });
    await audit(tx.orm.public, { actorId: viewer.user.id, actedAsId: a.id, action: "session.acting_changed", entityType: "session", entityId: viewer.sessionId });
  });
  // the shell shows the acting role, so the layout must render again too
  revalidatePath("/", "layout");
  redirect("/home");
}
