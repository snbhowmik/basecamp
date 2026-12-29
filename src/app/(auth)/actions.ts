"use server";

import { redirect } from "next/navigation";
import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { sectionFor } from "@/lib/sections";
import { audit } from "@/lib/audit";
import { completeTwoFactor, endSession, pendingTwoFactorSession, startSession } from "@/lib/auth";
import { unseal } from "@/lib/secret";
import { verifyTotp } from "@/lib/totp";
import type { FormState } from "@/components/app/form";
import { emailProblem, fetIdProblem, normaliseFetId, normaliseRegNo, regNoProblem, srmEmail, srmUsernameOf, usernameProblem } from "@/lib/identity";
import { sendMail } from "@/lib/mail";
import { hashPassword, newOtp, passwordProblem, sha256, verifyPassword } from "@/lib/password";
import { getSettings } from "@/lib/settings";
import { anyCodeApplies, codeAccepted } from "@/lib/otp";

const str = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
const OTP_MINUTES = 10;

// ---------- first run ----------

export async function setupAction(_: FormState, data: FormData): Promise<FormState> {
  const name = str(data, "name");
  const email = str(data, "email").toLowerCase();
  const password = String(data.get("password") ?? "");
  if (!name) return { error: "Enter your name." };
  const problem = emailProblem(email) ?? passwordProblem(password);
  if (problem) return { error: problem };
  const passwordHash = await hashPassword(password);
  const created = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    if (await orm.User.where({ isSuperAdmin: true }).first()) return false;
    const user = await orm.User.create({ name, email, username: srmUsernameOf(email), kind: "STAFF", passwordHash, isSuperAdmin: true });
    await audit(orm, { actorId: user.id, action: "setup.administrator_created", entityType: "user", entityId: user.id, detail: { email } });
    await startSession(orm, user.id);
    return true;
  });
  if (!created) return { error: "BaseCamp is already set up. Sign in instead." };
  redirect("/framework/org");
}

// ---------- sign in ----------

export async function loginAction(_: FormState, data: FormData): Promise<FormState> {
  const mode = str(data, "mode");
  const id = str(data, "identifier").toLowerCase();
  const password = String(data.get("password") ?? "");
  if (!id || !password) return { error: "Enter your username and password." };
  const orm = db.orm.public;
  const since = new Date(Date.now() - 15 * 60_000);
  const failures = await orm.AuditLog.where((a) => and(a.action.eq("auth.login_failed"), a.entityId.eq(id), a.at.gt(since))).select("id").limit(11).all();
  if (failures.length > 10) return { error: "Too many failed attempts. Wait 15 minutes, or reset your password." };

  // an email typed into the username box still finds its account
  const byEmail = mode === "email" || id.includes("@");
  const user = byEmail ? await orm.User.where({ email: id }).first() : await orm.User.where({ username: id }).first();
  const ok = user && user.status === "ACTIVE" && (await verifyPassword(password, user.passwordHash));
  if (!ok) {
    await audit(orm, { actorId: user?.id ?? null, action: "auth.login_failed", entityType: "auth", entityId: id });
    return { error: byEmail ? "That email and password don't match." : "That username and password don't match." };
  }
  const twoFactor = !!user.totpEnabledAt && !!user.totpSecret;
  await db.transaction(async (tx) => {
    await startSession(tx.orm.public, user.id, { pendingTwoFactor: twoFactor });
    await audit(tx.orm.public, { actorId: user.id, action: twoFactor ? "auth.password_accepted" : "auth.login", entityType: "user", entityId: user.id });
  });
  redirect(twoFactor ? "/login/two-factor" : "/home");
}

/** Second step: a code from the authenticator app, or one recovery code (used up). */
export async function twoFactorAction(_: FormState, data: FormData): Promise<FormState> {
  const session = await pendingTwoFactorSession();
  if (!session) redirect("/login");
  const user = session.user;
  const orm = db.orm.public;
  const since = new Date(Date.now() - 15 * 60_000);
  const failures = await orm.AuditLog.where((a) => and(a.action.eq("auth.two_factor_failed"), a.entityId.eq(user.id), a.at.gt(since))).select("id").limit(6).all();
  if (failures.length >= 5) {
    await endSession();
    return { error: "Too many wrong codes. Wait 15 minutes and sign in again." };
  }
  const code = str(data, "code").toLowerCase();
  let usedRecovery = false;
  let ok = false;
  let step: number | null = null;
  // a changed AUTH_SECRET can't open the old secret; recovery codes (hashed, not sealed) still work
  try { step = user.totpSecret ? verifyTotp(unseal(user.totpSecret), code) : null; } catch { step = null; }
  if (step !== null) {
    // claim the step: a code already used (or an older one) matches no row, even if two requests race
    ok = !!(await orm.User.where((u) => and(u.id.eq(user.id), or(u.totpLastStep.isNull(), u.totpLastStep.lt(step)))).updateFirst({ totpLastStep: step }));
    if (!ok) {
      await audit(orm, { actorId: user.id, action: "auth.two_factor_failed", entityType: "user", entityId: user.id, detail: { reason: "code_reused" } });
      return { error: "That code has already been used. Wait for the next one in the app." };
    }
  }
  const recovery = (user.recoveryCodes ?? []) as string[];
  if (!ok && /^[0-9a-f]{4}-?[0-9a-f]{4}$/.test(code)) {
    const h = sha256(code.replace(/^(.{4})-?/, "$1-"));
    if (recovery.includes(h)) { ok = true; usedRecovery = true; await orm.User.where({ id: user.id }).updateFirst({ recoveryCodes: recovery.filter((x) => x !== h) as never }); }
  }
  if (!ok) {
    await audit(orm, { actorId: user.id, action: "auth.two_factor_failed", entityType: "user", entityId: user.id });
    return { error: "That code isn't right. Codes change every 30 seconds." };
  }
  await db.transaction(async (tx) => {
    await completeTwoFactor(tx.orm.public, session.id, user.id);
    await audit(tx.orm.public, { actorId: user.id, action: "auth.login", entityType: "user", entityId: user.id, detail: { twoFactor: usedRecovery ? "recovery_code" : "app" } });
    if (usedRecovery) await sendMail(user.email, "A BaseCamp recovery code was used", `Someone signed in to your account with a recovery code. ${recovery.length - 1} codes are left.\n\nIf it wasn't you, change your password and tell your HOD.`, tx.orm.public);
  });
  redirect("/home");
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}

// ---------- email codes ----------

async function issueCode(email: string, purpose: "REGISTER" | "RESET", payload: Record<string, unknown> | null) {
  const orm = db.orm.public;
  const since = new Date(Date.now() - 60 * 60_000);
  const recent = await orm.OtpCode.where((o) => and(o.email.eq(email), o.purpose.eq(purpose), o.createdAt.gt(since))).select("id").limit(6).all();
  if (recent.length >= 5) return "Too many codes asked for. Try again in an hour.";
  const code = newOtp();
  await orm.OtpCode.create({ email, purpose, codeHash: sha256(code), payload: payload as never, expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000) });
  const what = purpose === "REGISTER" ? "confirm your BaseCamp registration" : "reset your BaseCamp password";
  await sendMail(email, `${code} is your BaseCamp code`, `Your code to ${what} is ${code}.\n\nIt works for ${OTP_MINUTES} minutes. If you didn't ask for it, ignore this email.`);
  return null;
}

/** The newest live code for this email, if the given code matches it. Counts wrong tries. */
async function takeCode(email: string, purpose: "REGISTER" | "RESET", code: string, kind: "STUDENT" | "STAFF") {
  const orm = db.orm.public;
  const anyCode = anyCodeApplies((await getSettings(orm)).anyStudentCode, purpose, kind);
  const otp = await orm.OtpCode.where((o) => and(o.email.eq(email), o.purpose.eq(purpose), o.consumedAt.isNull(), o.expiresAt.gt(new Date())))
    .orderBy((o) => o.createdAt.desc()).first();
  if (!otp) return { error: "That code has expired. Ask for a new one." };
  if (otp.attempts >= 5) return { error: "Too many wrong codes. Ask for a new one." };
  if (!codeAccepted(otp.codeHash, code, anyCode)) {
    await orm.OtpCode.where({ id: otp.id }).updateFirst({ attempts: otp.attempts + 1 });
    return { error: "That code isn't right." };
  }
  return { otp, anyCode };
}

// ---------- student registration ----------

export async function registerAction(_: FormState, data: FormData): Promise<FormState> {
  const orm = db.orm.public;
  const settings = await getSettings(orm);
  if (!settings.registrationOpen || !settings.studentRoleId) return { error: "Registration is closed right now." };
  const name = str(data, "name");
  const username = str(data, "username").toLowerCase();
  const regNo = normaliseRegNo(str(data, "regNo"));
  const unitId = str(data, "unitId");
  const password = String(data.get("password") ?? "");
  if (!name) return { error: "Enter your full name." };
  const unit = unitId ? await orm.OrgUnit.where({ id: unitId }).first() : null;
  if (!unit || !unit.isActive || (unit.kind !== "BATCH" && unit.kind !== "SECTION")) return { error: "Choose your batch or section." };
  const batch = unit.kind === "SECTION" && unit.parentId ? await orm.OrgUnit.where({ id: unit.parentId }).first() : unit;
  const problem = usernameProblem(username) ?? regNoProblem(regNo, batch?.regNoPrefix ?? null) ?? passwordProblem(password);
  if (problem) return { error: problem };
  const email = srmEmail(username);
  if (await orm.User.where({ email }).first()) return { error: "An account already uses that username. Sign in, or reset your password." };
  if (await orm.User.where({ regNo }).first()) return { error: "That register number already has an account. Ask your mentor if that's wrong." };
  const error = await issueCode(email, "REGISTER", { name, username, regNo, unitId, passwordHash: await hashPassword(password) });
  if (error) return { error };
  redirect(`/register/verify?email=${encodeURIComponent(email)}`);
}

export async function verifyRegistrationAction(_: FormState, data: FormData): Promise<FormState> {
  const email = str(data, "email").toLowerCase();
  const taken = await takeCode(email, "REGISTER", str(data, "code"), "STUDENT");
  if ("error" in taken) return { error: taken.error };
  const p = taken.otp.payload as { name: string; username: string; regNo: string; unitId: string; passwordHash: string };
  const result = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const settings = await getSettings(orm);
    if (!settings.studentRoleId) return "Registration is closed right now.";
    if (await orm.User.where({ email }).first()) return "This account already exists. Sign in.";
    if (await orm.User.where({ regNo: p.regNo }).first()) return "That register number already has an account.";
    await orm.OtpCode.where({ id: taken.otp.id }).updateFirst({ consumedAt: new Date() });
    // the section whose register-number ranges hold this student wins over what they picked
    const picked = await orm.OrgUnit.where({ id: p.unitId }).select("id", "kind", "parentId").first();
    const batchId = picked?.kind === "SECTION" ? picked.parentId : picked?.id;
    const unitId = (batchId && (await sectionFor(orm, batchId, p.regNo))) || p.unitId;
    const user = await orm.User.create({ name: p.name, email, username: p.username, kind: "STUDENT", regNo: p.regNo, orgUnitId: unitId, passwordHash: p.passwordHash });
    const assignment = await orm.RoleAssignment.create({ userId: user.id, roleId: settings.studentRoleId, orgUnitId: unitId });
    await audit(orm, { actorId: user.id, action: "auth.registered", entityType: "user", entityId: user.id, detail: { regNo: p.regNo, unitId, picked: p.unitId, assignmentId: assignment.id, anyCode: taken.anyCode } });
    await startSession(orm, user.id);
    return null;
  });
  if (result) return { error: result };
  redirect("/home");
}

export async function resendRegistrationAction(_: FormState, data: FormData): Promise<FormState> {
  const email = str(data, "email").toLowerCase();
  const orm = db.orm.public;
  const last = await orm.OtpCode.where({ email, purpose: "REGISTER" }).orderBy((o) => o.createdAt.desc()).first();
  if (!last?.payload) return { error: "Start the registration again." };
  const error = await issueCode(email, "REGISTER", last.payload as Record<string, unknown>);
  return error ? { error } : { ok: "A new code is on its way." };
}

// ---------- forgotten password ----------

export async function forgotAction(_: FormState, data: FormData): Promise<FormState> {
  const raw = str(data, "identifier").toLowerCase();
  const orm = db.orm.public;
  const user = raw.includes("@") ? await orm.User.where({ email: raw }).first() : await orm.User.where({ username: raw }).first();
  // Same answer whether or not the account exists, so this can't be used to find accounts.
  if (user && user.status === "ACTIVE") {
    const error = await issueCode(user.email, "RESET", null);
    if (error) return { error };
  }
  return { ok: "If that account exists, a code is on its way to its email.", fields: { email: user?.email ?? "" } };
}

export async function resetAction(_: FormState, data: FormData): Promise<FormState> {
  const identifier = str(data, "identifier").toLowerCase();
  const password = String(data.get("password") ?? "");
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  const orm = db.orm.public;
  const user = identifier.includes("@") ? await orm.User.where({ email: identifier }).first() : await orm.User.where({ username: identifier }).first();
  if (!user) return { error: "That code isn't right." };
  const taken = await takeCode(user.email, "RESET", str(data, "code"), user.kind);
  if ("error" in taken) return { error: taken.error };
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    const o = tx.orm.public;
    await o.OtpCode.where({ id: taken.otp.id }).updateFirst({ consumedAt: new Date() });
    await o.User.where({ id: user.id }).updateFirst({ passwordHash });
    await o.Session.where({ userId: user.id }).deleteAll();
    await audit(o, { actorId: user.id, action: "auth.password_reset", entityType: "user", entityId: user.id, detail: { anyCode: taken.anyCode } });
    // email access alone mustn't get past two-factor
    await startSession(o, user.id, { pendingTwoFactor: !!user.totpEnabledAt });
    await sendMail(user.email, "Your BaseCamp password was changed", "Your password was just reset with a code sent to this address, and every other session was signed out.\n\nIf it wasn't you, reset it again now and tell your HOD.", o);
  });
  redirect(user.totpEnabledAt ? "/login/two-factor" : "/home");
}

// ---------- staff invites ----------

export async function acceptInviteAction(token: string, _: FormState, data: FormData): Promise<FormState> {
  const password = String(data.get("password") ?? "");
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  const passwordHash = await hashPassword(password);
  const error = await db.transaction(async (tx) => {
    const orm = tx.orm.public;
    const invite = await orm.Invite.where({ tokenHash: sha256(token) }).first();
    if (!invite || invite.acceptedAt || invite.revokedAt || invite.expiresAt < new Date()) return "This invite link has expired or was already used. Ask for a new one.";
    if (await orm.User.where({ email: invite.email }).first()) return "An account already uses this email. Sign in instead.";
    const fetId = invite.fetId ? normaliseFetId(invite.fetId) : null;
    if (fetId && (fetIdProblem(fetId) || (await orm.User.where({ fetId }).first()))) return "This FET ID is already in use. Ask whoever invited you to fix it.";
    const user = await orm.User.create({
      name: invite.name, email: invite.email, username: srmUsernameOf(invite.email), kind: "STAFF",
      fetId, designation: invite.designation, orgUnitId: invite.orgUnitId, passwordHash,
    });
    if (invite.roleId) await orm.RoleAssignment.create({ userId: user.id, roleId: invite.roleId, orgUnitId: invite.scopeUnitId, createdById: invite.invitedById });
    await orm.Invite.where({ id: invite.id }).updateFirst({ acceptedAt: new Date() });
    await audit(orm, { actorId: user.id, action: "invite.accepted", entityType: "invite", entityId: invite.id });
    await startSession(orm, user.id);
    return null;
  });
  if (error) return { error };
  redirect("/home");
}
