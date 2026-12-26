"use server";

import { revalidatePath } from "next/cache";
import { and } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { can, requireViewer } from "@/lib/auth";
import { grantProblem } from "@/lib/grant";
import { emailProblem, fetIdProblem, normaliseFetId, normaliseRegNo, regNoProblem } from "@/lib/identity";
import { sendMail } from "@/lib/mail";
import { newToken, sha256 } from "@/lib/password";
import type { FormState } from "@/components/app/form";

const str = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
const INVITE_DAYS = 7;

export async function inviteAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const email = str(data, "email").toLowerCase();
  const name = str(data, "name");
  const fetId = str(data, "fetId") ? normaliseFetId(str(data, "fetId")) : null;
  const orgUnitId = str(data, "orgUnitId") || null;
  const roleId = str(data, "roleId") || null;
  const scopeUnitId = str(data, "scopeUnitId") || orgUnitId;
  if (!name) return { error: "Enter their name." };
  const problem = emailProblem(email) ?? (fetId ? fetIdProblem(fetId) : null);
  if (problem) return { error: problem };
  const token = newToken();
  const link = `${process.env.APP_URL ?? "http://localhost:3000"}/invite/${token}`;
  const result = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const home = orgUnitId ? await orm.OrgUnit.where({ id: orgUnitId }).first() : null;
    if (!can(viewer, "core.people.invite", home?.path ?? null)) return { error: "You can't invite people into that unit." };
    if (await orm.User.where({ email }).first()) return { error: "Someone already has an account with that email." };
    if (fetId && (await orm.User.where({ fetId }).first())) return { error: `${fetId} already belongs to someone.` };
    if (roleId) {
      const role = await orm.Role.where({ id: roleId }).include("permissions").first();
      const scope = scopeUnitId ? await orm.OrgUnit.where({ id: scopeUnitId }).first() : null;
      if (!role || !scope) return { error: "Choose the role and the unit it covers." };
      if (!can(viewer, "core.roles.assign", scope.path)) return { error: "You can't give roles in that unit." };
      const p = grantProblem(viewer, role.permissions.map((x) => x.permission), scope.path);
      if (p) return { error: p };
    }
    await orm.Invite.where((i) => and(i.email.eq(email), i.acceptedAt.isNull(), i.revokedAt.isNull())).updateAll({ revokedAt: new Date() });
    const invite = await orm.Invite.create({
      tokenHash: sha256(token), email, name, fetId, designation: str(data, "designation") || null, orgUnitId, roleId, scopeUnitId: roleId ? scopeUnitId : null,
      invitedById: viewer.user.id, expiresAt: new Date(Date.now() + INVITE_DAYS * 864e5),
    });
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "invite.created", entityType: "invite", entityId: invite.id, detail: { email, fetId, orgUnitId, roleId, scopeUnitId } });
    // queued in the same transaction: the mail goes out only if the invite exists
    await sendMail(email, "You're invited to BaseCamp", `${viewer.user.name} has invited you to BaseCamp, SRM IST Tiruchirappalli.\n\nChoose your password here (the link works for ${INVITE_DAYS} days):\n${link}\n`, orm);
    await orm.Invite.where({ id: invite.id }).updateFirst({ emailedAt: new Date() });
    return { id: invite.id };
  });
  if ("error" in result) return { error: result.error };
  revalidatePath("/framework/users/invite");
  return { ok: `Invite emailed to ${email}. If it doesn't arrive, they can use this link: ${link}` };
}

export async function revokeInviteAction(id: string, _state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  if (!can(viewer, "core.people.invite")) return { error: "You can't manage invites." };
  await db.transaction(async (tx) => {
    await tx.orm.public.Invite.where((i) => and(i.id.eq(id), i.acceptedAt.isNull())).updateAll({ revokedAt: new Date() });
    await audit(tx.orm.public, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "invite.revoked", entityType: "invite", entityId: id });
  });
  revalidatePath("/framework/users/invite");
  return { ok: "Withdrawn." };
}

export async function updatePersonAction(userId: string, _: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const user = await orm.User.where({ id: userId }).include("orgUnit").first();
    if (!user) return { error: "Not found." };
    if (!can(viewer, "core.people.manage", user.orgUnit?.path ?? null)) return { error: "You can't edit this person." };
    if (user.isSuperAdmin && user.id !== viewer.user.id) return { error: "Only the administrator edits the administrator." };
    const name = str(data, "name");
    if (!name) return { error: "Enter a name." };
    const regNo = str(data, "regNo") ? normaliseRegNo(str(data, "regNo")) : null;
    const fetId = str(data, "fetId") ? normaliseFetId(str(data, "fetId")) : null;
    const orgUnitId = str(data, "orgUnitId") || null;
    const unit = orgUnitId ? await orm.OrgUnit.where({ id: orgUnitId }).first() : null;
    if (orgUnitId && (!unit || !can(viewer, "core.people.manage", unit.path))) return { error: "You can't move people into that unit." };
    if (regNo) {
      const p = regNoProblem(regNo, null);
      if (p) return { error: p };
      const other = await orm.User.where({ regNo }).first();
      if (other && other.id !== userId) return { error: `${regNo} belongs to ${other.name}.` };
    }
    if (fetId) {
      const p = fetIdProblem(fetId);
      if (p) return { error: p };
      const other = await orm.User.where({ fetId }).first();
      if (other && other.id !== userId) return { error: `${fetId} belongs to ${other.name}.` };
    }
    const after = { name, regNo, fetId, orgUnitId, designation: str(data, "designation") || null };
    await orm.User.where({ id: userId }).updateFirst(after);
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "person.updated", entityType: "user", entityId: userId, detail: { before: { name: user.name, regNo: user.regNo, fetId: user.fetId, orgUnitId: user.orgUnitId, designation: user.designation }, after } });
    revalidatePath(`/framework/users/${userId}`);
    return { ok: "Saved." };
  });
}

export async function setStatusAction(userId: string, status: "ACTIVE" | "DISABLED", _state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const user = await orm.User.where({ id: userId }).include("orgUnit").first();
    if (!user) return { error: "Not found." };
    if (user.isSuperAdmin) return { error: "The administrator can't be disabled." };
    if (!can(viewer, "core.people.manage", user.orgUnit?.path ?? null)) return { error: "You can't change this account." };
    await orm.User.where({ id: userId }).updateFirst({ status });
    if (status === "DISABLED") await orm.Session.where({ userId }).deleteAll();
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: status === "DISABLED" ? "person.disabled" : "person.enabled", entityType: "user", entityId: userId });
    revalidatePath(`/framework/users/${userId}`);
    return { ok: status === "DISABLED" ? "Account disabled and signed out." : "Account enabled." };
  });
}

/** For someone who lost their phone: turns two-factor off so they can sign in with their password and set it up again. */
export async function resetTwoFactorAction(userId: string, _state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  return db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const user = await orm.User.where({ id: userId }).include("orgUnit").first();
    if (!user) return { error: "Not found." };
    if (user.isSuperAdmin && !viewer.isSuperAdmin) return { error: "Only the administrator can do this for the administrator." };
    if (!can(viewer, "core.people.manage", user.orgUnit?.path ?? null)) return { error: "You can't change this account." };
    await orm.User.where({ id: userId }).updateFirst({ totpSecret: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: null });
    await orm.Session.where({ userId }).deleteAll();
    await audit(orm, { actorId: viewer.user.id, actedAsId: viewer.acting?.id, action: "person.two_factor_reset", entityType: "user", entityId: userId });
    await sendMail(user.email, "Two-factor sign-in was turned off", `${viewer.user.name} turned off two-factor sign-in on your BaseCamp account. Sign in with your password and set it up again from Account.\n\nIf you didn't ask for this, tell your HOD.`, orm);
    revalidatePath(`/framework/users/${userId}`);
    return { ok: "Two-factor turned off. They've been signed out and emailed." };
  });
}
