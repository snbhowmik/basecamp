import { and, or } from "@prisma/orm-postgres/orm-client";
import type { Orm } from "./db";
import type { Viewer } from "./auth";
import { audit } from "./audit";
import { ancestorIds } from "./org";

export const requestCode = (n: number) => `BC-${String(n).padStart(6, "0")}`;

/** Holder unit for a role, nearest the applicant: the unit itself, then its parent, up to the root. Null if nobody holds it. */
export async function resolveUnit(orm: Orm, roleId: string, applicantPath: string, now = new Date()) {
  const ids = ancestorIds(applicantPath);
  if (!ids.length) return null;
  // a switched-off role has no holders, so its steps wait in "needs routing"
  if (!(await orm.Role.where({ id: roleId, isActive: true }).select("id").first())) return null;
  const holders = await orm.RoleAssignment.where((a) =>
    and(a.roleId.eq(roleId), a.orgUnitId.in(ids), a.validFrom.lte(now), or(a.validUntil.isNull(), a.validUntil.gt(now))),
  ).select("orgUnitId").all();
  const held = new Set(holders.map((h) => h.orgUnitId));
  return ids.find((id) => held.has(id)) ?? null;
}

type Actor = { id: string | null; actedAsId: string | null };

/**
 * Move a request forward from a position: notify-only steps are passed (and recorded),
 * the first approval step becomes pending. With no steps left the request is approved.
 */
export async function advance(orm: Orm, requestId: string, fromPosition: number, actor: Actor) {
  const request = await orm.Request.where({ id: requestId }).first();
  if (!request) throw new Error("Request not found");
  const steps = await orm.RequestStep.where((s) => and(s.requestId.eq(requestId), s.position.gte(fromPosition)))
    .orderBy((s) => s.position.asc())
    .all();
  for (const step of steps) {
    if (step.status !== "WAITING") continue;
    const unitId = step.userId ? null : step.roleId ? await resolveUnit(orm, step.roleId, request.unitPath) : null;
    if (step.participation === "NOTIFY") {
      await orm.RequestStep.where({ id: step.id }).updateFirst({ status: "NOTIFIED", unitId, actedAt: new Date() });
      continue;
    }
    // no holder: stays pending with no unit, shown to request managers as "needs routing"
    await orm.RequestStep.where({ id: step.id }).updateFirst({ status: "PENDING", unitId });
    await orm.Request.where({ id: requestId }).updateFirst({ status: "PENDING", updatedAt: new Date() });
    return;
  }
  const done = request.status === "LOGGED" ? "LOGGED" : "APPROVED";
  await orm.Request.where({ id: requestId }).updateFirst({ status: done, closedAt: new Date(), updatedAt: new Date() });
  if (done === "APPROVED") await orm.RequestEvent.create({ requestId, actorId: actor.id, actedAsId: actor.actedAsId, type: "completed", note: "" });
}

/** The pending step this viewer may act on, if any. Nobody acts on their own request. */
export function actionableStep<S extends { status: string; userId: string | null; roleId: string | null; unitId: string | null }>(
  viewer: Viewer, request: { applicantId: string }, steps: S[],
) {
  if (request.applicantId === viewer.user.id) return null;
  const step = steps.find((s) => s.status === "PENDING");
  if (!step) return null;
  if (step.userId) return step.userId === viewer.user.id ? step : null;
  const a = viewer.acting;
  return a && step.roleId === a.roleId && step.unitId !== null && step.unitId === a.unitId ? step : null;
}

export async function logEvent(orm: Orm, requestId: string, actor: Actor, type: string, note = "", visibility: "PUBLIC" | "INTERNAL" = "PUBLIC") {
  await orm.RequestEvent.create({ requestId, actorId: actor.id, actedAsId: actor.actedAsId, type, note, visibility });
  await audit(orm, { actorId: actor.id, actedAsId: actor.actedAsId, action: `request.${type}`, entityType: "request", entityId: requestId, detail: note ? { note: note.slice(0, 500) } : undefined });
}
