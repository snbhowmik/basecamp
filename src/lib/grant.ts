import type { Viewer } from "./auth";
import { covers } from "./org";
import { permissionLabel, type Permission } from "./permissions";

/**
 * Nobody hands out more than they hold: a role's permissions must all be the granter's own,
 * and the unit must sit inside the granter's scope. The administrator is exempt.
 */
export function grantProblem(viewer: Viewer, permissions: Iterable<string>, unitPath?: string | null) {
  if (viewer.isSuperAdmin) return null;
  const a = viewer.acting;
  if (!a) return "You have no role to act under.";
  const missing = [...permissions].filter((p) => !a.permissions.has(p as Permission));
  if (missing.length) return `You can't give powers you don't have yourself: ${missing.map(permissionLabel).join("; ")}.`;
  if (unitPath !== undefined && !covers(a.unitPath, unitPath)) return "That unit is outside your part of the tree.";
  return null;
}
