import { headers } from "next/headers";
import type { Orm } from "./db";

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

export type AuditEntry = {
  actorId: string | null;
  actedAsId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  detail?: Record<string, unknown>;
};

/** Record a change. Call it inside the same transaction as the change. */
export async function audit(orm: Orm, e: AuditEntry) {
  await orm.AuditLog.create({
    actorId: e.actorId,
    actedAsId: e.actedAsId ?? null,
    action: e.action,
    entityType: e.entityType,
    entityId: e.entityId ?? null,
    detail: (e.detail ?? null) as never,
    ip: await clientIp().catch(() => null),
  });
}
