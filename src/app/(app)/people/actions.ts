"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { can, requireViewer } from "@/lib/auth";
import { readUploads, storeFiles } from "@/lib/files";
import { sendMail } from "@/lib/mail";
import { cgpaEditor, cgpaText, parseCgpa } from "@/lib/profile";
import type { FormState } from "@/components/app/form";

/** The student inside an open window, or CGPA staff any time. A new value from the student clears nothing; from staff it stays unverified until they verify. */
export async function saveCgpaAction(userId: string, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const value = parseCgpa(String(data.get("cgpa") ?? ""));
  if (value === null) return { error: "Enter a CGPA from 0 to 10, like 8.56." };
  const upload = await readUploads(data, "proof", 1);
  if ("error" in upload) return { error: upload.error };
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const person = await orm.User.where({ id: userId }).include("orgUnit").first();
    if (!person) return { error: "Not found." };
    const may = await cgpaEditor(orm, viewer, { ...person, unitPath: person.orgUnit?.path ?? null });
    if (!may.self && !may.staff) return { error: person.cgpaVerifiedAt ? "Your CGPA is verified. Ask your mentor to change it." : "CGPA entry isn't open for you right now." };
    if (may.self && !upload.files.length && !person.cgpaProofId) return { error: "Attach a screenshot of your results as proof." };
    const [proof] = await storeFiles(orm, upload.files, { requestId: null, ownerId: userId, uploadedById: viewer.user.id });
    await orm.User.where({ id: userId }).updateFirst({
      cgpaX100: value, cgpaUpdatedAt: new Date(), ...(proof ? { cgpaProofId: proof.id } : {}),
      // a changed figure needs checking again
      ...(value !== person.cgpaX100 ? { cgpaVerifiedById: null, cgpaVerifiedAt: null } : {}),
    });
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "cgpa.recorded", entityType: "user", entityId: userId, detail: { before: cgpaText(person.cgpaX100), after: cgpaText(value), proof: proof?.id ?? null } });
    revalidatePath(`/people/${userId}`);
    return { ok: "Saved." };
  });
}

export async function verifyCgpaAction(userId: string, _state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const person = await orm.User.where({ id: userId }).include("orgUnit").first();
    if (!person || person.cgpaX100 === null) return { error: "There's no CGPA to verify." };
    if (person.id === viewer.user.id || !can(viewer, "core.people.cgpa", person.orgUnit?.path ?? null)) return { error: "You can't verify this CGPA. Check which role you're acting as." };
    await orm.User.where({ id: userId }).updateFirst({ cgpaVerifiedById: viewer.user.id, cgpaVerifiedAt: new Date() });
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "cgpa.verified", entityType: "user", entityId: userId, detail: { cgpa: cgpaText(person.cgpaX100) } });
    await sendMail(person.email, "Your CGPA is verified", `${viewer.user.name} verified your CGPA of ${cgpaText(person.cgpaX100)} on BaseCamp. It's locked now; ask your mentor if it needs changing.`, orm);
    revalidatePath(`/people/${userId}`);
    revalidatePath("/cgpa");
    return { ok: "Verified and locked." };
  });
}
