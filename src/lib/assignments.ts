// The roles someone holds right now. Kept apart from auth.ts (server-only) so tests can use it.
import { and, or } from "@prisma/orm-postgres/orm-client";
import type { Orm } from "./db";
import { isPermission, type Permission } from "./permissions";
import { unitDisplay } from "./org";

export type Assignment = {
  id: string;
  roleId: string;
  roleName: string;
  unitId: string | null;
  unitName: string;
  /** null: whole campus */
  unitPath: string | null;
  validUntil: Date | null;
  permissions: Set<Permission>;
};

export async function activeAssignments(orm: Orm, userId: string, now = new Date()): Promise<Assignment[]> {
  const rows = await orm.RoleAssignment.where((a) =>
    and(a.userId.eq(userId), a.validFrom.lte(now), or(a.validUntil.isNull(), a.validUntil.gt(now))),
  )
    .include("role", (r) => r.include("permissions"))
    .include("orgUnit", (u) => u.include("parent"))
    .orderBy((a) => a.createdAt.asc())
    .all();
  // a switched-off role, or one on a closed unit, grants nothing
  return rows.flatMap((a) => (a.role?.isActive && a.orgUnit?.isActive !== false ? [{ ...a, role: a.role }] : [])).map((a) => ({
    id: a.id,
    roleId: a.roleId,
    roleName: a.role.name,
    unitId: a.orgUnitId,
    unitName: unitDisplay(a.orgUnit, a.orgUnit?.parent),
    unitPath: a.orgUnit?.path ?? null,
    validUntil: a.validUntil,
    permissions: new Set(a.role.permissions.map((p) => p.permission).filter(isPermission)),
  }));
}

