import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, type Orm } from "./db";
import { newToken, sha256 } from "./password";
import type { Permission } from "./permissions";
import { covers } from "./org";
import { activeAssignments, type Assignment } from "./assignments";
export { covers, activeAssignments, type Assignment };

const COOKIE = "bc_session";
const SESSION_DAYS = 14;

export type Viewer = {
  sessionId: string;
  user: { id: string; name: string; email: string; username: string | null; kind: "STUDENT" | "STAFF"; regNo: string | null; fetId: string | null; orgUnitId: string | null };
  isSuperAdmin: boolean;
  assignments: Assignment[];
  /** the assignment this person is acting under right now */
  acting: Assignment | null;
};

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const orm = db.orm.public;
  const session = await orm.Session.where({ tokenHash: sha256(token) }).include("user").first();
  if (!session || session.pendingTwoFactor || session.expiresAt < new Date() || session.user.status !== "ACTIVE") return null;
  const assignments = await activeAssignments(orm, session.userId);
  const u = session.user;
  return {
    sessionId: session.id,
    user: { id: u.id, name: u.name, email: u.email, username: u.username, kind: u.kind, regNo: u.regNo, fetId: u.fetId, orgUnitId: u.orgUnitId },
    isSuperAdmin: u.isSuperAdmin,
    assignments,
    acting: assignments.find((a) => a.id === session.actingAssignmentId) ?? assignments[0] ?? null,
  };
});

export async function requireViewer() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return viewer;
}

/**
 * Can the viewer do this, to something at targetPath (an org unit path)?
 * Only the acting assignment counts, so every decision is made under one named role.
 */
export function can(viewer: Viewer | null, permission: Permission, targetPath?: string | null) {
  if (!viewer) return false;
  if (viewer.isSuperAdmin) return true;
  const a = viewer.acting;
  if (!a || !a.permissions.has(permission)) return false;
  return covers(a.unitPath, targetPath);
}


export async function requirePermission(permission: Permission, targetPath?: string | null) {
  const viewer = await requireViewer();
  if (!can(viewer, permission, targetPath)) throw new Error("You don't have permission to do that.");
  return viewer;
}

/** A session that passed the password and still owes a two-factor code. */
export async function pendingTwoFactorSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await db.orm.public.Session.where({ tokenHash: sha256(token) }).include("user").first();
  return s && s.pendingTwoFactor && s.expiresAt > new Date() && s.user.status === "ACTIVE" ? s : null;
}

/** The code was right: the session becomes a full one. */
export async function completeTwoFactor(orm: Orm, sessionId: string, userId: string) {
  await orm.Session.where({ id: sessionId, pendingTwoFactor: true }).updateFirst({ pendingTwoFactor: false, expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5) });
  await orm.User.where({ id: userId }).updateFirst({ lastLoginAt: new Date() });
}

export async function startSession(orm: Orm, userId: string, opts: { pendingTwoFactor?: boolean } = {}) {
  const token = newToken();
  const h = await headers();
  await orm.Session.create({
    tokenHash: sha256(token),
    userId,
    pendingTwoFactor: !!opts.pendingTwoFactor,
    // a half-signed-in session lasts only long enough to type the code
    expiresAt: new Date(Date.now() + (opts.pendingTwoFactor ? 10 * 60_000 : SESSION_DAYS * 864e5)),
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
  });
  if (!opts.pendingTwoFactor) await orm.User.where({ id: userId }).updateFirst({ lastLoginAt: new Date() });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await db.orm.public.Session.where({ tokenHash: sha256(token) }).deleteAll();
  store.delete(COOKIE);
}
