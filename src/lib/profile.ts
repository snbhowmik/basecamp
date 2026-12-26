import "server-only";
import { and, or } from "@prisma/orm-postgres/orm-client";
import type { Orm } from "./db";
import { can, type Viewer } from "./auth";

export const cgpaText = (x100: number | null) => (x100 === null ? null : (x100 / 100).toFixed(2));

/** "8.56" -> 856. Null for anything that isn't a CGPA from 0 to 10 with at most two decimals. */
export function parseCgpa(s: string): number | null {
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(s.trim())) return null;
  const n = Math.round(parseFloat(s) * 100);
  return n >= 0 && n <= 1000 ? n : null;
}

const days = (from: Date | string, to: Date | string) => Math.round((+new Date(to) - +new Date(from)) / 864e5) + 1;

/** Tier 1: identity and approved OD counts split technical and non-technical. Safe to show anyone who shares a request with them. */
export async function odCounts(orm: Orm, userId: string) {
  const rows = await orm.Request.where({ applicantId: userId, status: "APPROVED" }).include("category").all();
  const out = { tech: { requests: 0, days: 0 }, nonTech: { requests: 0, days: 0 } };
  for (const r of rows) {
    if (!r.category?.needsDates || !r.fromDate || !r.toDate) continue;
    const bucket = r.category.classification === "TECH" ? out.tech : r.category.classification === "NON_TECH" ? out.nonTech : null;
    if (bucket) { bucket.requests++; bucket.days += days(r.fromDate, r.toDate); }
  }
  return out;
}

/** Tier 2 (CGPA, achievements, full history): themself, or staff whose acting role grants full profiles over them. */
export const canSeeProfile = (viewer: Viewer, person: { id: string; unitPath: string | null }) =>
  viewer.user.id === person.id || can(viewer, "core.people.profile", person.unitPath);

/** CGPA may be changed by the student only inside an open window and before verification; by CGPA staff any time. */
export async function cgpaEditor(orm: Orm, viewer: Viewer, person: { id: string; kind: string; unitPath: string | null; cgpaVerifiedAt: Date | null }) {
  if (person.kind !== "STUDENT") return { staff: false, self: false, window: null };
  const staff = viewer.user.id !== person.id && can(viewer, "core.people.cgpa", person.unitPath);
  const window = await openWindowFor(orm, person.unitPath);
  const self = viewer.user.id === person.id && !person.cgpaVerifiedAt && !!window;
  return { staff, self, window };
}

/** The open CGPA window covering a unit: campus-wide, or on the unit or one above it. */
export async function openWindowFor(orm: Orm, unitPath: string | null, now = new Date()) {
  const ids = unitPath ? unitPath.split("/").filter(Boolean) : [];
  return orm.CgpaWindow.where((w) => and(w.opensAt.lte(now), w.closesAt.gt(now), ids.length ? or(w.orgUnitId.isNull(), w.orgUnitId.in(ids)) : w.orgUnitId.isNull()))
    .orderBy((w) => w.closesAt.asc())
    .first();
}
