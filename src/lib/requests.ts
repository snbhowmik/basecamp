import "server-only";
import { and, or } from "@prisma/orm-postgres/orm-client";
import type { Orm } from "./db";
import { can, type Viewer } from "./auth";

type StepLike = { status: string; userId: string | null; roleId: string | null; unitId: string | null };

/** Applicant, anyone a step has reached, anyone with request view over the applicant's unit, and the administrator. */
export function canSeeRequest(viewer: Viewer, request: { applicantId: string; unitPath: string }, steps: StepLike[]) {
  if (viewer.isSuperAdmin || request.applicantId === viewer.user.id) return true;
  if (can(viewer, "requests.request.view", request.unitPath) || can(viewer, "requests.request.manage", request.unitPath)) return true;
  return steps.some((s) => s.status !== "WAITING" && (s.userId === viewer.user.id || viewer.assignments.some((a) => a.roleId === s.roleId && a.unitId === s.unitId)));
}

/** Pending steps waiting on the viewer's acting role, or on them by name. */
export async function inboxSteps(orm: Orm, viewer: Viewer, limit = 100) {
  const a = viewer.acting;
  return orm.RequestStep.where((s) =>
    and(
      s.status.eq("PENDING"),
      a && a.unitId ? or(s.userId.eq(viewer.user.id), and(s.userId.isNull(), s.roleId.eq(a.roleId), s.unitId.eq(a.unitId))) : s.userId.eq(viewer.user.id),
    ),
  )
    .include("request", (r) => r.include("applicant").include("category"))
    .orderBy((s) => s.id.asc())
    .limit(limit)
    .all()
    .then((rows) => rows.filter((s) => s.request && s.request.applicantId !== viewer.user.id));
}

/** Pending steps nobody holds: their role has no holder above the applicant. */
export async function unroutedSteps(orm: Orm, viewer: Viewer, limit = 100) {
  const rows = await orm.RequestStep.where((s) => and(s.status.eq("PENDING"), s.unitId.isNull(), s.userId.isNull()))
    .include("request", (r) => r.include("applicant").include("category"))
    .limit(limit).all();
  return rows.filter((s) => s.request && can(viewer, "requests.request.manage", s.request.unitPath));
}

export const PAGE = 50;
