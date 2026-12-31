import "server-only";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { areaManagerMappings, auditLog, pettyCashLimits, users } from "@/db/schema";
import { DEFAULT_LIMIT_KEY, itemKey } from "@/lib/review";

/** Every limit Head Office has set, by item key. */
export async function getLimits(q: Tx | typeof db = db) {
  const rows = await q.select({ key: pettyCashLimits.itemKey, amount: pettyCashLimits.amount }).from(pettyCashLimits);
  return new Map(rows.map((r) => [r.key, Number(r.amount)]));
}

/** An item's own limit, else the one for all other items, else null (no limit). */
export async function limitLookup(q: Tx | typeof db = db) {
  const limits = await getLimits(q);
  return (head: string, subHead: string) => limits.get(itemKey(head, subHead)) ?? limits.get(DEFAULT_LIMIT_KEY) ?? null;
}

export type LimitChange = { key: string; from: number | null; to: number | null };

/** The latest saves with each item's old and new limit, read from the append-only audit log. */
export async function getLimitHistory(saves = 50) {
  const rows = await db
    .select({ id: auditLog.id, at: auditLog.createdAt, by: auditLog.actorName, details: auditLog.details })
    .from(auditLog)
    .where(eq(auditLog.action, "limit.changed"))
    .orderBy(desc(auditLog.id))
    .limit(saves);
  return rows.map((r) => ({ id: r.id, at: r.at, by: r.by, role: typeof r.details?.role === "string" ? r.details.role : null, changes: (r.details?.changes ?? []) as LimitChange[] }));
}

/** Area Managers without a Regional Manager: claims over a limit from their branches have nobody to decide them yet. */
export async function areaManagersWithoutRm() {
  const [row] = await db
    .select({ n: count() })
    .from(users)
    .leftJoin(areaManagerMappings, eq(areaManagerMappings.areaManagerId, users.id))
    .where(and(eq(users.role, "area_manager"), eq(users.status, "approved"), isNull(areaManagerMappings.areaManagerId)));
  return row?.n ?? 0;
}
