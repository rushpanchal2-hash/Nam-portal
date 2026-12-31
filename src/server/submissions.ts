import { canUseModule, userModules } from "@/lib/access";
import "server-only";
import { cache } from "react";
import { and, asc, desc, eq, ilike, inArray, isNull, notInArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, type Tx } from "@/db";
import {
  areaManagerMappings,
  attachments,
  auditLog,
  branchMappings,
  pettyCashItems,
  reminders,
  rentAgreements,
  resubmitRequests,
  submissions,
  users,
  type Module,
  type SubmissionStatus,
} from "@/db/schema";
import { decryptField } from "@/lib/crypto";
import { AMOUNT_BANDS, type ClaimFilters } from "@/lib/filters";
import { periodWhere } from "@/lib/period-sql";
import { addMonths, type Period } from "@/lib/period";
import { monthKeyOf, recentMonthKeys } from "@/lib/format";
import { firstReview, isFieldRole, itemKey, overLimitItems, PENDING_STATUSES, REJECTED_STATUSES, stagesFor } from "@/lib/review";
import type { SessionUser } from "@/lib/session";

export const currentMonthKey = () => monthKeyOf(new Date());

/* ------------------------------------------------------------------ */
/* Monthly limit                                                      */
/* ------------------------------------------------------------------ */

export type SubmissionLock =
  | { canSubmit: true; usesPermission: boolean; monthKey: string }
  | { canSubmit: false; monthKey: string; permission: "none" | "pending" | "rejected"; remarks?: string | null };

/**
 * One submission per branch, per module, per month, unless Head Office approved a resubmit.
 * A rejected claim does not count: the branch can enter a corrected one straight away.
 */
export async function getSubmissionLock(branchUserId: string, module: Module, q: Tx | typeof db = db): Promise<SubmissionLock> {
  const monthKey = currentMonthKey();
  const [existing] = await q
    .select({ n: sql<number>`count(*)::int` })
    .from(submissions)
    .where(
      and(
        eq(submissions.branchUserId, branchUserId),
        eq(submissions.module, module),
        eq(submissions.monthKey, monthKey),
        notInArray(submissions.status, REJECTED_STATUSES),
      ),
    );
  if (!existing?.n) return { canSubmit: true, usesPermission: false, monthKey };

  const requests = await q
    .select()
    .from(resubmitRequests)
    .where(and(eq(resubmitRequests.branchUserId, branchUserId), eq(resubmitRequests.module, module), eq(resubmitRequests.forAgreement, false), eq(resubmitRequests.monthKey, monthKey)))
    .orderBy(desc(resubmitRequests.createdAt));
  if (requests.some((r) => r.status === "approved" && !r.usedAt)) return { canSubmit: true, usesPermission: true, monthKey };
  const latest = requests[0];
  if (latest?.status === "pending") return { canSubmit: false, monthKey, permission: "pending" };
  if (latest?.status === "rejected") return { canSubmit: false, monthKey, permission: "rejected", remarks: latest.remarks };
  return { canSubmit: false, monthKey, permission: "none" };
}

/** Serialises submissions per branch/module/month and consumes a resubmit permission if needed. */
export async function claimSubmissionSlot(tx: Tx, branchUserId: string, module: Module) {
  const monthKey = currentMonthKey();
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${branchUserId}:${module}:${monthKey}`}, 0))`);
  const lock = await getSubmissionLock(branchUserId, module, tx);
  if (!lock.canSubmit) return { ok: false as const, lock };
  let resubmitRequestId: string | null = null;
  if (lock.usesPermission) {
    const [perm] = await tx
      .select({ id: resubmitRequests.id })
      .from(resubmitRequests)
      .where(
        and(
          eq(resubmitRequests.branchUserId, branchUserId),
          eq(resubmitRequests.module, module),
          eq(resubmitRequests.forAgreement, false),
          eq(resubmitRequests.monthKey, monthKey),
          eq(resubmitRequests.status, "approved"),
          isNull(resubmitRequests.usedAt),
        ),
      )
      .orderBy(asc(resubmitRequests.createdAt))
      .limit(1);
    if (!perm) return { ok: false as const, lock };
    await tx.update(resubmitRequests).set({ usedAt: new Date() }).where(eq(resubmitRequests.id, perm.id));
    resubmitRequestId = perm.id;
  }
  return { ok: true as const, monthKey, resubmitRequestId };
}

/* ------------------------------------------------------------------ */
/* Access control                                                     */
/* ------------------------------------------------------------------ */

type Reviewer = Pick<SessionUser, "id" | "role">;

/**
 * Branches under this person right now: an Area Manager's own, or for a Regional Manager every
 * branch of the Area Managers who report to them.
 */
export async function mappedBranchIds(user: Reviewer) {
  if (!isFieldRole(user.role)) return [];
  const rows =
    user.role === "regional_manager"
      ? await db
          .select({ id: branchMappings.branchUserId })
          .from(branchMappings)
          .innerJoin(areaManagerMappings, eq(areaManagerMappings.areaManagerId, branchMappings.areaManagerId))
          .where(eq(areaManagerMappings.regionalManagerId, user.id))
      : await db.select({ id: branchMappings.branchUserId }).from(branchMappings).where(eq(branchMappings.areaManagerId, user.id));
  return rows.map((r) => r.id);
}

async function isMappedTo(user: Reviewer, branchUserId: string) {
  return (await mappedBranchIds(user)).includes(branchUserId);
}

/** Who may open a submission (and its attachments). Enforced server-side on every read. */
export async function canViewSubmission(user: SessionUser, s: { module: Module; branchUserId: string; amReviewerId: string | null; rmReviewerId: string | null; hoReviewerId: string | null }) {
  switch (user.role) {
    case "admin":
      return true;
    case "head_office":
      return canUseModule(user, s.module);
    case "branch":
      return s.branchUserId === user.id;
    case "area_manager":
      return s.amReviewerId === user.id || (await isMappedTo(user, s.branchUserId));
    case "regional_manager":
      return s.rmReviewerId === user.id || (await isMappedTo(user, s.branchUserId));
    default:
      return false;
  }
}

/* ------------------------------------------------------------------ */
/* Reads                                                              */
/* ------------------------------------------------------------------ */

const branch = alias(users, "branch");
const amUser = alias(users, "am_user");
const rmUser = alias(users, "rm_user");
const hoUser = alias(users, "ho_user");

const listColumns = {
  id: submissions.id,
  code: submissions.code,
  module: submissions.module,
  status: submissions.status,
  monthKey: submissions.monthKey,
  beneficiaryName: submissions.beneficiaryName,
  ownerName: submissions.ownerName,
  amount: submissions.amount,
  createdAt: submissions.createdAt,
  branchName: branch.username,
  branchId: submissions.branchUserId,
  employeeCode: submissions.employeeCode,
  amRemarks: submissions.amRemarks,
  rmRemarks: submissions.rmRemarks,
  hoRemarks: submissions.hoRemarks,
  amReviewer: amUser.username,
  rmReviewer: rmUser.username,
  hoReviewer: hoUser.username,
  amModified: submissions.amModified,
  rmModified: submissions.rmModified,
  hoModified: submissions.hoModified,
  rmReviewedAt: submissions.rmReviewedAt,
};

function listQuery() {
  return db
    .select(listColumns)
    .from(submissions)
    .innerJoin(branch, eq(branch.id, submissions.branchUserId))
    .leftJoin(amUser, eq(amUser.id, submissions.amReviewerId))
    .leftJoin(rmUser, eq(rmUser.id, submissions.rmReviewerId))
    .leftJoin(hoUser, eq(hoUser.id, submissions.hoReviewerId));
}

export type RowFile = { id: string; name: string; mimeType: string };
export type SubmissionRow = Awaited<ReturnType<typeof listQuery>>[number] & { files?: RowFile[] };

/** Attach each row's uploaded bills (one query for the whole list). */
async function withFiles<T extends { id: string }>(rows: T[]): Promise<(T & { files: RowFile[] })[]> {
  if (!rows.length) return [];
  const list = await db
    .select({ submissionId: attachments.submissionId, id: attachments.id, name: attachments.originalName, mimeType: attachments.mimeType })
    .from(attachments)
    .where(inArray(attachments.submissionId, rows.map((r) => r.id)))
    .orderBy(asc(attachments.createdAt));
  const by = new Map<string, RowFile[]>();
  for (const { submissionId, ...f } of list) by.set(submissionId, [...(by.get(submissionId) ?? []), f]);
  return rows.map((r) => ({ ...r, files: by.get(r.id) ?? [] }));
}

/** SQL conditions for the shared claim filters (search, module, status, branch, month, date range). */
function filterConds(f: ClaimFilters) {
  const conds: SQL[] = [];
  if (f.module) conds.push(eq(submissions.module, f.module));
  if (f.status) conds.push(eq(submissions.status, f.status));
  if (f.paid) conds.push(eq(submissions.paymentMode, f.paid));
  if (f.amt) {
    const b = AMOUNT_BANDS[f.amt];
    conds.push(sql`${submissions.amount} >= ${b.min}`);
    if (b.max !== null) conds.push(sql`${submissions.amount} < ${b.max}`);
  }
  if (f.mod === "yes") conds.push(or(eq(submissions.amModified, true), eq(submissions.rmModified, true), eq(submissions.hoModified, true))!);
  if (f.mod === "no") conds.push(and(eq(submissions.amModified, false), eq(submissions.rmModified, false), eq(submissions.hoModified, false))!);
  if (f.approved) {
    // Windows in India time, on the Head Office approval timestamp.
    const ist = sql`(now() at time zone 'Asia/Kolkata')`;
    const at = sql`(${submissions.hoReviewedAt} at time zone 'Asia/Kolkata')`;
    const win = {
      today: sql`${at} >= date_trunc('day', ${ist})`,
      "7d": sql`${submissions.hoReviewedAt} >= now() - interval '7 days'`,
      "30d": sql`${submissions.hoReviewedAt} >= now() - interval '30 days'`,
      month: sql`${at} >= date_trunc('month', ${ist})`,
      lastmonth: sql`${at} >= date_trunc('month', ${ist}) - interval '1 month' and ${at} < date_trunc('month', ${ist})`,
    }[f.approved];
    conds.push(eq(submissions.status, "approved"), win);
  }
  if (f.age) {
    // Time at the current desk: since submission for the Area or Regional Manager, since their decision for Head Office.
    conds.push(
      inArray(submissions.status, PENDING_STATUSES),
      sql`(case when ${submissions.status} = 'pending_head_office' then coalesce(${submissions.rmReviewedAt}, ${submissions.amReviewedAt}, ${submissions.createdAt}) else ${submissions.createdAt} end) <= now() - make_interval(days => ${f.age})`,
    );
  }
  if (f.branchId) conds.push(eq(submissions.branchUserId, f.branchId));
  if (f.clusterId) conds.push(inArray(submissions.branchUserId, clusterBranches(f.clusterId)));
  const period = periodWhere(submissions.monthKey, f);
  if (period) conds.push(period);
  if (f.q) {
    // Escape LIKE wildcards so user input is matched literally.
    const like = `%${f.q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    const amount = Number(f.q.replace(/[₹,\s]/g, ""));
    conds.push(
      or(
        ilike(submissions.code, like),
        ilike(submissions.beneficiaryName, like),
        ilike(submissions.accountName, like),
        ilike(submissions.ownerName, like),
        ilike(submissions.employeeCode, like),
        ilike(submissions.designation, like),
        ilike(submissions.bankName, like),
        ilike(submissions.ifscCode, like),
        ilike(branch.username, like),
        // Last 4 digits of the bank account, and Petty Cash expense heads ("Printing & Stationery").
        ...(/^\d{4}$/.test(f.q.trim()) ? [eq(submissions.accountLast4, f.q.trim())] : []),
        sql`exists (select 1 from ${pettyCashItems} pi where pi.submission_id = ${submissions.id} and pi.head_of_account ilike ${like})`,
        ...(Number.isFinite(amount) && amount > 0 ? [eq(submissions.amount, amount.toFixed(2))] : []),
      )!,
    );
  }
  return conds;
}

/**
 * Which claims a user may see.
 * - "history": their own work, like the original portal. Branch: its entries. Area Manager,
 *   Regional Manager and Head Office: only entries they approved or rejected themselves. Super Admin: everything.
 * - "visible": everything they are allowed to open (used by search), so reviewers can find
 *   claims still waiting for them.
 */
async function scopeConds(user: SessionUser, mode: "history" | "visible"): Promise<SQL[] | null> {
  if (user.role === "branch") return [eq(submissions.branchUserId, user.id)];
  if (user.role === "admin") return [];
  const hoModules = inArray(submissions.module, userModules(user));
  if (mode === "history") {
    if (user.role === "area_manager") return [eq(submissions.amReviewerId, user.id)];
    if (user.role === "regional_manager") return [eq(submissions.rmReviewerId, user.id)];
    if (user.role === "head_office") return [eq(submissions.hoReviewerId, user.id), hoModules];
    return null;
  }
  if (isFieldRole(user.role)) {
    const ids = await mappedBranchIds(user);
    const mine = eq(user.role === "regional_manager" ? submissions.rmReviewerId : submissions.amReviewerId, user.id);
    return [ids.length ? or(mine, inArray(submissions.branchUserId, ids))! : mine];
  }
  if (user.role === "head_office") return [hoModules];
  return null;
}

/**
 * Pending items for the reviewer, scoped by role. Field roles can ask for one stage: a Regional
 * Manager's own queue or the claims still with their Area Managers, or (to follow, not decide) an
 * Area Manager's claims that went to the Regional Manager.
 */
export async function getQueue(user: SessionUser, module: Module, f: ClaimFilters = {}, stage?: "pending_area_manager" | "pending_regional_manager"): Promise<SubmissionRow[]> {
  const extra = filterConds({ ...f, module: undefined, status: undefined, approved: undefined, paid: undefined });
  if (isFieldRole(user.role)) {
    const ids = await mappedBranchIds(user);
    if (!ids.length) return [];
    return withFiles(
      await listQuery()
        .where(and(eq(submissions.module, module), inArray(submissions.status, stage ? [stage] : stagesFor(user.role)), inArray(submissions.branchUserId, ids), ...extra))
        .orderBy(asc(submissions.createdAt)),
    );
  }
  if (user.role === "head_office" || user.role === "admin") {
    if (!canUseModule(user, module)) return [];
    return withFiles(
      await listQuery()
        .where(and(eq(submissions.module, module), eq(submissions.status, "pending_head_office"), ...extra))
        .orderBy(asc(submissions.createdAt)),
    );
  }
  return [];
}

export const HISTORY_SORTS = { new: "Newest first", old: "Oldest first", high: "Amount: high to low", low: "Amount: low to high" } as const;
export type HistorySort = keyof typeof HISTORY_SORTS;
export const HISTORY_PAGE_SIZE = 50;

/**
 * One page of History plus the true count and total for the whole filter, so nothing is cut off
 * as the data grows. Pages past the end fall back to the last page.
 */
export async function getHistoryPage(user: SessionUser, f: ClaimFilters, opts: { page: number; sort: HistorySort }) {
  const scope = await scopeConds(user, "history");
  if (!scope) return { rows: [], count: 0, total: 0, page: 1, pages: 1 };
  const conds = [...scope, ...filterConds(f)];
  const where = conds.length ? and(...conds) : undefined;
  const [agg] = await db
    .select({ n: sql<number>`count(*)::int`, total: sql<string>`coalesce(sum(${submissions.amount}), 0)` })
    .from(submissions)
    .innerJoin(branch, eq(branch.id, submissions.branchUserId))
    .where(where);
  const count = agg?.n ?? 0;
  const pages = Math.max(1, Math.ceil(count / HISTORY_PAGE_SIZE));
  const page = Math.min(Math.max(1, opts.page), pages);
  const order = {
    new: [desc(submissions.createdAt)],
    old: [asc(submissions.createdAt)],
    high: [desc(submissions.amount), desc(submissions.createdAt)],
    low: [asc(submissions.amount), desc(submissions.createdAt)],
  }[opts.sort];
  const rows = count
    ? await listQuery()
        .where(where)
        .orderBy(...order, asc(submissions.id))
        .limit(HISTORY_PAGE_SIZE)
        .offset((page - 1) * HISTORY_PAGE_SIZE)
    : [];
  return { rows: await withFiles(rows), count, total: Number(agg?.total ?? 0), page, pages };
}

/** History (own work, like the original portal) or, with mode "visible", everything the user may open. */
export async function getHistory(user: SessionUser, f: ClaimFilters = {}, limit = 500, mode: "history" | "visible" = "history") {
  const scope = await scopeConds(user, mode);
  if (!scope) return [];
  const conds = [...scope, ...filterConds(f)];
  return listQuery()
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(submissions.createdAt))
    .limit(limit);
}

/** Subquery: the branches mapped to one Area Manager (their cluster). */
export function clusterBranches(areaManagerId: string) {
  return db.select({ id: branchMappings.branchUserId }).from(branchMappings).where(eq(branchMappings.areaManagerId, areaManagerId));
}

/** Branches the user may filter by (role-scoped), with the cluster each belongs to. */
export async function filterableBranches(user: SessionUser) {
  if (user.role === "branch") return [];
  const where =
    isFieldRole(user.role)
      ? inArray(users.id, (await mappedBranchIds(user)).concat("00000000-0000-0000-0000-000000000000"))
      : eq(users.role, "branch");
  return db
    .select({ id: users.id, username: users.username, clusterId: branchMappings.areaManagerId })
    .from(users)
    .leftJoin(branchMappings, eq(branchMappings.branchUserId, users.id))
    .where(where)
    .orderBy(asc(users.usernameLower));
}

/** Clusters (Area Managers) to filter by: all for Head Office and Super Admin, their own for a Regional Manager. */
export async function filterableClusters(user: SessionUser) {
  if (user.role === "regional_manager")
    return db
      .select({ id: users.id, username: users.username })
      .from(users)
      .innerJoin(areaManagerMappings, eq(areaManagerMappings.areaManagerId, users.id))
      .where(eq(areaManagerMappings.regionalManagerId, user.id))
      .orderBy(asc(users.usernameLower));
  if (user.role !== "head_office" && user.role !== "admin") return [];
  return db.select({ id: users.id, username: users.username }).from(users).where(eq(users.role, "area_manager")).orderBy(asc(users.usernameLower));
}

export type PlaceSelect = { param: string; label: string; all: string; parent?: string; options: { value: string; label: string; group?: string | null }[] };

/** Cluster and Branch dropdowns for a filter bar; Branch narrows to the chosen cluster. */
export async function branchFilterSelects(user: SessionUser): Promise<PlaceSelect[]> {
  const [branches, clusters] = await Promise.all([filterableBranches(user), filterableClusters(user)]);
  const selects: PlaceSelect[] = [];
  if (clusters.length) selects.push({ param: "cluster", label: "Cluster", all: "All clusters", options: clusters.map((c) => ({ value: c.id, label: c.username })) });
  if (branches.length)
    selects.push({
      param: "branch",
      label: "Branch",
      all: "All branches",
      parent: clusters.length ? "cluster" : undefined,
      options: branches.map((b) => ({ value: b.id, label: b.username, group: b.clusterId })),
    });
  return selects;
}

export async function getSubmissionDetail(user: SessionUser, id: string) {
  const [row] = await db
    .select({
      s: submissions,
      branchName: branch.username,
      amReviewer: amUser.username,
      rmReviewer: rmUser.username,
      hoReviewer: hoUser.username,
    })
    .from(submissions)
    .innerJoin(branch, eq(branch.id, submissions.branchUserId))
    .leftJoin(amUser, eq(amUser.id, submissions.amReviewerId))
    .leftJoin(rmUser, eq(rmUser.id, submissions.rmReviewerId))
    .leftJoin(hoUser, eq(hoUser.id, submissions.hoReviewerId))
    .where(eq(submissions.id, id))
    .limit(1);
  if (!row || !(await canViewSubmission(user, row.s))) return null;

  // Reviewers see what the same branch claimed the month before, to spot repeats.
  const reviewer = user.role !== "branch";
  const prevMonth = addMonths(row.s.monthKey, -1);
  const [items, files, mapping, history, prevClaims] = await Promise.all([
    db.select().from(pettyCashItems).where(eq(pettyCashItems.submissionId, id)).orderBy(asc(pettyCashItems.position)),
    db
      .select({ id: attachments.id, name: attachments.originalName, mimeType: attachments.mimeType, size: attachments.sizeBytes })
      .from(attachments)
      .where(eq(attachments.submissionId, id))
      .orderBy(asc(attachments.createdAt)),
    db
      .select({ name: users.username, regional: rmUser.username })
      .from(branchMappings)
      .innerJoin(users, eq(users.id, branchMappings.areaManagerId))
      .leftJoin(areaManagerMappings, eq(areaManagerMappings.areaManagerId, branchMappings.areaManagerId))
      .leftJoin(rmUser, eq(rmUser.id, areaManagerMappings.regionalManagerId))
      .where(eq(branchMappings.branchUserId, row.s.branchUserId)),
    // Decisions the Super Admin undid, shown on the timeline so the history stays honest.
    db
      .select({ at: auditLog.createdAt, by: auditLog.actorName, action: auditLog.action, details: auditLog.details })
      .from(auditLog)
      .where(and(eq(auditLog.entity, "submission"), eq(auditLog.entityId, id), inArray(auditLog.action, ["submission.reopened", "submission.adjusted"])))
      .orderBy(asc(auditLog.createdAt)),
    reviewer
      ? db
          .select({ id: submissions.id, code: submissions.code, amount: submissions.amount, status: submissions.status })
          .from(submissions)
          .where(
            and(
              eq(submissions.branchUserId, row.s.branchUserId),
              eq(submissions.module, row.s.module),
              eq(submissions.monthKey, prevMonth),
              notInArray(submissions.status, REJECTED_STATUSES),
            ),
          )
      : Promise.resolve([]),
  ]);
  const prevItems =
    prevClaims.length && row.s.module === "petty_cash"
      ? await db
          .select({ head: pettyCashItems.headOfAccount, subHead: pettyCashItems.subHead, quantity: pettyCashItems.quantity, total: pettyCashItems.total })
          .from(pettyCashItems)
          .where(inArray(pettyCashItems.submissionId, prevClaims.map((c) => c.id)))
      : [];
  const lastMonthItems: Record<string, { quantity: number; total: number }> = {};
  for (const i of prevItems) {
    const k = `${i.head}|${i.subHead}`;
    const cur = lastMonthItems[k] ?? { quantity: 0, total: 0 };
    lastMonthItems[k] = { quantity: cur.quantity + Number(i.quantity), total: cur.total + Number(i.total) };
  }

  const { accountNumberEnc, ...rest } = row.s;
  let accountNumber: string;
  try {
    accountNumber = decryptField(accountNumberEnc);
  } catch {
    accountNumber = `•••• ${row.s.accountLast4}`;
  }

  const canReview = stagesFor(user.role).includes(row.s.status) && (!isFieldRole(user.role) || (await isMappedTo(user, row.s.branchUserId)));

  // Reviewers see which items went over their limit, never the limit itself: only Head Office sets and sees those.
  const over = reviewer
    ? overLimitItems(items.map((i) => ({ key: itemKey(i.headOfAccount, i.subHead), total: Number(i.originalTotal ?? i.total), limit: i.approvalLimit === null ? null : Number(i.approvalLimit) })))
    : new Set<string>();
  const people = { amReviewer: row.amReviewer, rmReviewer: row.rmReviewer, areaManagerName: mapping[0]?.name ?? null, regionalManagerName: mapping[0]?.regional ?? null };

  return {
    ...rest,
    accountNumber,
    branchName: row.branchName,
    ...people,
    hoReviewer: row.hoReviewer,
    /** The Area Manager or Regional Manager step, whichever this claim went through. */
    first: firstReview({ ...row.s, ...people }),
    items: items.map((i) => ({ ...i, approvalLimit: undefined, overLimit: over.has(itemKey(i.headOfAccount, i.subHead)) })),
    files,
    canReview,
    canCorrect: user.role === "admin",
    lastMonth: reviewer
      ? {
          monthKey: prevMonth,
          claims: prevClaims.map((c) => ({ id: c.id, code: c.code, amount: c.amount, status: c.status })),
          amount: prevClaims.reduce((a, c) => a + Number(c.amount), 0),
          items: lastMonthItems,
        }
      : null,
    adjusted: history
      .filter((r) => r.action === "submission.adjusted")
      .map((r) => ({
        at: r.at,
        by: r.by,
        from: Number(r.details?.from ?? 0),
        to: Number(r.details?.to ?? 0),
        reason: typeof r.details?.reason === "string" ? r.details.reason : null,
      })),
    reopened: history.filter((r) => r.action === "submission.reopened").map((r) => ({
      at: r.at,
      by: r.by,
      from: (r.details?.from as SubmissionStatus | undefined) ?? null,
      reason: typeof r.details?.reason === "string" ? r.details.reason : null,
    })),
    reviewStage: !canReview ? null : isFieldRole(user.role) ? ("field" as const) : ("head_office" as const),
  };
}

export type SubmissionDetail = NonNullable<Awaited<ReturnType<typeof getSubmissionDetail>>>;

export async function getDashboardCounts(user: SessionUser, period: Period) {
  const inPeriod = periodWhere(submissions.monthKey, period);
  const byStatus = async (where: ReturnType<typeof and>) =>
    db
      .select({ status: submissions.status, n: sql<number>`count(*)::int`, total: sql<string>`coalesce(sum(${submissions.amount}),0)` })
      .from(submissions)
      .where(where)
      .groupBy(submissions.status);

  if (user.role === "branch") return { scope: "mine" as const, rows: await byStatus(and(eq(submissions.branchUserId, user.id), inPeriod)) };
  if (isFieldRole(user.role)) {
    const ids = await mappedBranchIds(user);
    return { scope: "mapped" as const, branches: ids.length, rows: ids.length ? await byStatus(and(inArray(submissions.branchUserId, ids), inPeriod)) : [] };
  }
  return {
    scope: "all" as const,
    rows: await byStatus(and(inPeriod, inArray(submissions.module, userModules(user)))),
  };
}

/** Counts shown as badges in the sidebar for reviewers. */
async function countPendingAgreements() {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(rentAgreements).where(eq(rentAgreements.status, "pending"));
  return r?.n ?? 0;
}

/** Head Office rejected the branch's latest rent agreement, so it still has to send a corrected one. */
async function lastAgreementRejected(branchUserId: string) {
  const [last] = await db
    .select({ status: rentAgreements.status })
    .from(rentAgreements)
    .where(eq(rentAgreements.branchUserId, branchUserId))
    .orderBy(desc(rentAgreements.createdAt))
    .limit(1);
  return last?.status === "rejected";
}

export const getPendingBadges = cache(async (user: SessionUser): Promise<Record<string, number>> => {
  const count = async (module: Module, status: SubmissionStatus, branchIds?: string[]) => {
    const conds = [eq(submissions.module, module), eq(submissions.status, status)];
    if (branchIds) conds.push(inArray(submissions.branchUserId, branchIds));
    const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(submissions).where(and(...conds));
    return r?.n ?? 0;
  };
  if (isFieldRole(user.role)) {
    // A Regional Manager's badge counts only what waits for them, not what their Area Managers still hold.
    const stage = user.role === "regional_manager" ? "pending_regional_manager" : "pending_area_manager";
    const ids = await mappedBranchIds(user);
    if (!ids.length) return {};
    const [pc, rent] = await Promise.all([count("petty_cash", stage, ids), count("rent", stage, ids)]);
    return { "/petty-cash": pc, "/rent": rent };
  }
  if (user.role === "head_office" || user.role === "admin") {
    const mods = userModules(user);
    const [pc, rent, agreements, [rs], [pu]] = await Promise.all([
      mods.includes("petty_cash") ? count("petty_cash", "pending_head_office") : 0,
      mods.includes("rent") ? count("rent", "pending_head_office") : 0,
      mods.includes("rent") ? countPendingAgreements() : 0,
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(resubmitRequests)
        .where(and(eq(resubmitRequests.status, "pending"), inArray(resubmitRequests.module, mods))),
      db.select({ n: sql<number>`count(*)::int` }).from(users).where(eq(users.status, "pending")),
    ]);
    return { "/petty-cash": pc, "/rent": rent, "/rent-agreements": agreements, "/resubmit": rs?.n ?? 0, "/admin/users": pu?.n ?? 0 };
  }
  if (user.role === "branch") return { "/rent-agreements": (await lastAgreementRejected(user.id)) ? 1 : 0 };
  return {};
});

/* ------------------------------------------------------------------ */
/* Notifications                                                      */
/* ------------------------------------------------------------------ */

export async function getNotifications(user: SessionUser) {
  if (user.role === "branch") {
    return listQuery()
      .where(and(eq(submissions.branchUserId, user.id), eq(submissions.branchNotified, false)))
      .orderBy(desc(submissions.updatedAt))
      .limit(50);
  }
  if (user.role === "area_manager") {
    const ids = await mappedBranchIds(user);
    if (!ids.length) return [];
    return listQuery()
      .where(and(inArray(submissions.branchUserId, ids), eq(submissions.amNotified, false), inArray(submissions.status, ["rejected_regional_manager", "rejected_head_office"])))
      .orderBy(desc(submissions.updatedAt))
      .limit(50);
  }
  if (user.role === "regional_manager") {
    // Only claims they approved themselves.
    return listQuery()
      .where(and(eq(submissions.rmReviewerId, user.id), eq(submissions.rmNotified, false), eq(submissions.status, "rejected_head_office")))
      .orderBy(desc(submissions.updatedAt))
      .limit(50);
  }
  return [];
}

export type Overview = {
  modules: Module[];
  months: { key: string; byModule: Record<Module, { amount: number; count: number }> }[];
  topBranches: { name: string; amount: number; count: number }[];
  approvedAmount: number;
  approvedCount: number;
  decidedCount: number;
  avgTurnaroundDays: number | null;
};

/**
 * Dashboard overview for the last six months, limited to what the user may see: claimed amount per
 * month and module (rejected claims left out), top branches, approval rate and average turnaround.
 */
export async function getOverview(user: SessionUser): Promise<Overview> {
  const modules = userModules(user);
  const keys = recentMonthKeys(6);
  const empty = (): Overview["months"] => keys.map((key) => ({ key, byModule: { petty_cash: { amount: 0, count: 0 }, rent: { amount: 0, count: 0 } } }));
  const scope = await scopeConds(user, "visible");
  if (!scope) return { modules, months: empty(), topBranches: [], approvedAmount: 0, approvedCount: 0, decidedCount: 0, avgTurnaroundDays: null };

  const inWindow = and(...scope, inArray(submissions.monthKey, keys), inArray(submissions.module, modules));
  const notRejected = sql`${submissions.status} not in ('rejected_area_manager', 'rejected_regional_manager', 'rejected_head_office')`;

  const [perMonth, branches, [kpi]] = await Promise.all([
    db
      .select({ key: submissions.monthKey, module: submissions.module, amount: sql<string>`coalesce(sum(${submissions.amount}),0)`, count: sql<number>`count(*)::int` })
      .from(submissions)
      .where(and(inWindow, notRejected))
      .groupBy(submissions.monthKey, submissions.module),
    user.role === "branch"
      ? Promise.resolve([])
      : db
          .select({ name: branch.username, amount: sql<string>`coalesce(sum(${submissions.amount}),0)`, count: sql<number>`count(*)::int` })
          .from(submissions)
          .innerJoin(branch, eq(branch.id, submissions.branchUserId))
          .where(and(inWindow, notRejected))
          .groupBy(branch.username)
          .orderBy(desc(sql`sum(${submissions.amount})`))
          .limit(6),
    db
      .select({
        approvedAmount: sql<string>`coalesce(sum(${submissions.amount}) filter (where ${submissions.status} = 'approved'),0)`,
        approvedCount: sql<number>`count(*) filter (where ${submissions.status} = 'approved')::int`,
        decidedCount: sql<number>`count(*) filter (where ${submissions.status} in ('approved','rejected_area_manager','rejected_regional_manager','rejected_head_office'))::int`,
        avgDays: sql<string | null>`avg(extract(epoch from (${submissions.hoReviewedAt} - ${submissions.createdAt})) / 86400) filter (where ${submissions.status} = 'approved')`,
      })
      .from(submissions)
      .where(inWindow),
  ]);

  const months = empty();
  for (const r of perMonth) {
    const m = months.find((x) => x.key === r.key);
    if (m) m.byModule[r.module] = { amount: Number(r.amount), count: r.count };
  }
  return {
    modules,
    months,
    topBranches: branches.map((b) => ({ name: b.name, amount: Number(b.amount), count: b.count })),
    approvedAmount: Number(kpi?.approvedAmount ?? 0),
    approvedCount: kpi?.approvedCount ?? 0,
    decidedCount: kpi?.decidedCount ?? 0,
    avgTurnaroundDays: kpi?.avgDays == null ? null : Number(kpi.avgDays),
  };
}

/** Branch: reminders not yet dismissed, for months it still has not submitted. Newest sender per module and month. */
export async function getPendingReminders(user: SessionUser) {
  if (user.role !== "branch") return [];
  const rows = await db
    .select({ module: reminders.module, monthKey: reminders.monthKey, by: reminders.sentByName, at: reminders.createdAt })
    .from(reminders)
    .where(and(eq(reminders.branchUserId, user.id), isNull(reminders.seenAt)))
    .orderBy(desc(reminders.createdAt));
  if (!rows.length) return [];
  const filed = await db
    .select({ module: submissions.module, monthKey: submissions.monthKey })
    .from(submissions)
    .where(and(eq(submissions.branchUserId, user.id), inArray(submissions.monthKey, [...new Set(rows.map((r) => r.monthKey))])));
  const done = new Set(filed.map((f) => `${f.module}|${f.monthKey}`));
  const seen = new Set<string>();
  return rows.filter((r) => {
    const k = `${r.module}|${r.monthKey}`;
    if (done.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
