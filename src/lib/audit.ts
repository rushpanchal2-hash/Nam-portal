import "server-only";
import { db, type Tx } from "@/db";
import { auditLog } from "@/db/schema";
import { clientIp } from "./request";

type AuditInput = {
  actor?: { id: string; username: string } | null;
  action: string;
  entity?: string;
  entityId?: string;
  details?: Record<string, unknown>;
};

/** Append-only audit trail. Never put passwords, tokens or full account numbers in details. */
export async function audit(input: AuditInput, tx?: Tx) {
  const ip = await clientIp().catch(() => null);
  await (tx ?? db).insert(auditLog).values({
    actorId: input.actor?.id ?? null,
    actorName: input.actor?.username ?? null,
    action: input.action,
    entity: input.entity ?? null,
    entityId: input.entityId ?? null,
    details: input.details ?? null,
    ip,
  });
}
