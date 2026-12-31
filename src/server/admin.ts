import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, lt, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { areaManagerMappings, auditLog, branchMappings, submissions, users } from "@/db/schema";
import { istDayEnd, istDayStart } from "@/lib/filters";

export async function listUsers() {
  return db
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      role: users.role,
      status: users.status,
      modules: users.modules,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
      lockedUntil: users.lockedUntil,
      // Claims filed by this person: people with claims can be disabled but never removed.
      claims: sql<number>`(select count(*)::int from ${submissions} as c where c.branch_user_id = ${users}.id)`,
    })
    .from(users)
    .orderBy(
      // Pending requests first, then alphabetical.
      desc(eq(users.status, "pending")),
      asc(users.usernameLower),
    );
}

export async function getMappingData() {
  const am = alias(users, "am");
  const by = alias(users, "by");
  const rm = alias(users, "rm");
  const people = await db
    .select({ id: users.id, username: users.username, role: users.role })
    .from(users)
    .where(eq(users.status, "approved"))
    .orderBy(asc(users.usernameLower));
  const mappings = await db
    .select({
      branchUserId: branchMappings.branchUserId,
      branchName: users.username,
      areaManagerId: branchMappings.areaManagerId,
      areaManagerName: am.username,
      updatedBy: by.username,
      updatedAt: branchMappings.updatedAt,
    })
    .from(branchMappings)
    .innerJoin(users, eq(users.id, branchMappings.branchUserId))
    .innerJoin(am, eq(am.id, branchMappings.areaManagerId))
    .leftJoin(by, eq(by.id, branchMappings.updatedById))
    .orderBy(asc(users.usernameLower));
  const rmMappings = await db
    .select({
      areaManagerId: areaManagerMappings.areaManagerId,
      areaManagerName: am.username,
      regionalManagerId: areaManagerMappings.regionalManagerId,
      regionalManagerName: rm.username,
      updatedBy: by.username,
      updatedAt: areaManagerMappings.updatedAt,
    })
    .from(areaManagerMappings)
    .innerJoin(am, eq(am.id, areaManagerMappings.areaManagerId))
    .innerJoin(rm, eq(rm.id, areaManagerMappings.regionalManagerId))
    .leftJoin(by, eq(by.id, areaManagerMappings.updatedById))
    .orderBy(asc(rm.usernameLower), asc(am.usernameLower));
  return {
    branches: people.filter((p) => p.role === "branch"),
    areaManagers: people.filter((p) => p.role === "area_manager"),
    regionalManagers: people.filter((p) => p.role === "regional_manager"),
    mappings,
    rmMappings,
  };
}

export const AUDIT_CATEGORIES = ["auth", "submission", "resubmit", "user", "mapping", "limit", "agreement", "report"] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];
export type AuditFilters = { q?: string; category?: AuditCategory; actorId?: string; from?: string; to?: string };

function auditConds(f: AuditFilters): SQL[] {
  const conds: SQL[] = [];
  if (f.category) conds.push(ilike(auditLog.action, `${f.category}.%`));
  if (f.actorId) conds.push(eq(auditLog.actorId, f.actorId));
  if (f.from) conds.push(gte(auditLog.createdAt, istDayStart(f.from)));
  if (f.to) conds.push(lt(auditLog.createdAt, istDayEnd(f.to)));
  if (f.q) {
    const like = `%${f.q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    conds.push(
      or(
        ilike(auditLog.actorName, like),
        ilike(auditLog.action, like),
        sql`${auditLog.details}::text ilike ${like}`,
        sql`host(${auditLog.ip}) ilike ${like}`,
      )!,
    );
  }
  return conds;
}

/** One page of the audit log, newest first. `limit` grows as the reader loads more. */
export async function getAuditLog(f: AuditFilters = {}, limit = 50) {
  const conds = auditConds(f);
  return db
    .select()
    .from(auditLog)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(auditLog.id))
    .limit(limit);
}

/** How many events match the filters, for the header and the "Load more" button. */
export async function countAuditLog(f: AuditFilters = {}) {
  const conds = auditConds(f);
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(auditLog)
    .where(conds.length ? and(...conds) : undefined);
  return row?.n ?? 0;
}

/** Headline counts for the last 24 hours. */
export async function auditStats() {
  const since = sql`now() - interval '24 hours'`;
  const [row] = await db
    .select({
      events: sql<number>`count(*)::int`,
      signIns: sql<number>`count(*) filter (where ${auditLog.action} = 'auth.login')::int`,
      approvals: sql<number>`count(*) filter (where ${auditLog.action} in ('submission.approve', 'resubmit.approve'))::int`,
      rejections: sql<number>`count(*) filter (where ${auditLog.action} in ('submission.reject', 'resubmit.reject'))::int`,
      admin: sql<number>`count(*) filter (where ${auditLog.action} like 'user.%' or ${auditLog.action} like 'mapping.%' or ${auditLog.action} like 'limit.%')::int`,
      lockouts: sql<number>`count(*) filter (where ${auditLog.action} = 'auth.account_locked')::int`,
    })
    .from(auditLog)
    .where(gte(auditLog.createdAt, since));
  return row ?? { events: 0, signIns: 0, approvals: 0, rejections: 0, admin: 0, lockouts: 0 };
}

/** Everyone who appears in the log, for the "who" filter. */
export async function auditActors() {
  return db
    .selectDistinct({ id: auditLog.actorId, name: auditLog.actorName })
    .from(auditLog)
    .where(isNotNull(auditLog.actorId))
    .orderBy(asc(auditLog.actorName));
}

export async function usernamesByIds(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await db.select({ id: users.id, username: users.username }).from(users).where(inArray(users.id, ids));
  return new Map(rows.map((r) => [r.id, r.username]));
}
