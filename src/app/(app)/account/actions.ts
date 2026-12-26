"use server";

import { and } from "@prisma/orm-postgres/orm-client";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireViewer } from "@/lib/auth";
import { hashPassword, passwordProblem, sha256, verifyPassword } from "@/lib/password";
import { seal, unseal } from "@/lib/secret";
import { newRecoveryCodes, newTotpSecret, verifyTotp } from "@/lib/totp";
import type { FormState } from "@/components/app/form";

export async function changePasswordAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const current = String(data.get("current") ?? "");
  const next = String(data.get("next") ?? "");
  const problem = passwordProblem(next);
  if (problem) return { error: problem };
  const orm = db.orm.public;
  const user = await orm.User.where({ id: viewer.user.id }).first();
  if (!user || !(await verifyPassword(current, user.passwordHash))) return { error: "Your current password isn't right." };
  const passwordHash = await hashPassword(next);
  await db.transaction(async (tx) => {
    const o = tx.orm.public;
    await o.User.where({ id: user.id }).updateFirst({ passwordHash });
    await o.Session.where((s) => and(s.userId.eq(user.id), s.id.neq(viewer.sessionId))).deleteAll();
    await audit(o, { actorId: user.id, action: "auth.password_changed", entityType: "user", entityId: user.id });
  });
  return { ok: "Password changed. Your other sessions were signed out." };
}

export async function endOtherSessionsAction(_state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  await db.transaction(async (tx) => {
    await tx.orm.public.Session.where((s) => and(s.userId.eq(viewer.user.id), s.id.neq(viewer.sessionId))).deleteAll();
    await audit(tx.orm.public, { actorId: viewer.user.id, action: "auth.sessions_ended", entityType: "user", entityId: viewer.user.id });
  });
  revalidatePath("/account");
  return { ok: "Signed out everywhere else." };
}

// ---------- two-factor ----------

/** Step 1: a fresh secret, saved but not switched on until a code from it is confirmed. */
export async function startTwoFactorAction(_state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  const orm = db.orm.public;
  const user = await orm.User.where({ id: viewer.user.id }).first();
  if (user?.totpEnabledAt) return { error: "Two-factor is already on." };
  await orm.User.where({ id: viewer.user.id }).updateFirst({ totpSecret: seal(newTotpSecret()), totpLastStep: null });
  revalidatePath("/account");
  return { ok: "Scan the code below." };
}

export async function confirmTwoFactorAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const orm = db.orm.public;
  const user = await orm.User.where({ id: viewer.user.id }).first();
  if (!user?.totpSecret || user.totpEnabledAt) return { error: "Start again." };
  const step = verifyTotp(unseal(user.totpSecret), String(data.get("code") ?? ""));
  if (step === null) return { error: "That code isn't right. Check the phone's clock is set automatically." };
  const codes = newRecoveryCodes();
  await db.transaction(async (tx) => {
    const o = tx.orm.public;
    await o.User.where({ id: user.id }).updateFirst({ totpEnabledAt: new Date(), totpLastStep: step, recoveryCodes: codes.map(sha256) as never });
    await o.Session.where((s) => and(s.userId.eq(user.id), s.id.neq(viewer.sessionId))).deleteAll();
    await audit(o, { actorId: user.id, action: "auth.two_factor_on", entityType: "user", entityId: user.id });
  });
  // no revalidate: the page would re-render without this form and the codes would vanish before they're saved
  return { ok: `Two-factor is on. Keep these recovery codes somewhere safe. Each works once if you lose your phone: ${codes.join("  ")}` };
}

async function passwordCheck(userId: string, data: FormData) {
  const user = await db.orm.public.User.where({ id: userId }).first();
  return user && (await verifyPassword(String(data.get("password") ?? ""), user.passwordHash)) ? user : null;
}

export async function disableTwoFactorAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const user = await passwordCheck(viewer.user.id, data);
  if (!user) return { error: "Your password isn't right." };
  await db.transaction(async (tx) => {
    await tx.orm.public.User.where({ id: user.id }).updateFirst({ totpSecret: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: null });
    await audit(tx.orm.public, { actorId: user.id, action: "auth.two_factor_off", entityType: "user", entityId: user.id });
  });
  revalidatePath("/account");
  return { ok: "Two-factor is off." };
}

export async function newRecoveryCodesAction(_: FormState, data: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const user = await passwordCheck(viewer.user.id, data);
  if (!user) return { error: "Your password isn't right." };
  if (!user.totpEnabledAt) return { error: "Turn on two-factor first." };
  const codes = newRecoveryCodes();
  await db.transaction(async (tx) => {
    await tx.orm.public.User.where({ id: user.id }).updateFirst({ recoveryCodes: codes.map(sha256) as never });
    await audit(tx.orm.public, { actorId: user.id, action: "auth.recovery_codes_renewed", entityType: "user", entityId: user.id });
  });
  return { ok: `New recovery codes (the old ones no longer work): ${codes.join("  ")}` };
}
