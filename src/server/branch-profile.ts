import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { areaManagerMappings, branchMappings, pettyCashItems, submissions, users, type Module, type SubmissionStatus } from "@/db/schema";
import { userModules } from "@/lib/access";
import { monthKeyOf, recentMonthKeys } from "@/lib/format";
import { isFieldRole, PENDING_STATUSES, REJECTED_STATUSES as REJECTED } from "@/lib/review";
import type { SessionUser } from "@/lib/session";
import { branchPrefix } from "./claim-code";
import { mappedBranchIds } from "./branch-scope";

/** How many months the profile looks back. */
export const PROFILE_MONTHS = 12;

export type ProfileClaim = { id: string; code: string; module: Module; status: SubmissionStatus; amount: number; modified: boolean; createdAt: Date; remarks: string | null };

/**
 * Everything about one branch on one page: who it is, month by month status for the last 12 months,
 * totals, rejections and where the Petty Cash money goes. Area and Regional Managers see only their own branches,
 * Head Office the modules they handle, the branch itself its own profile.
 */
export async function getBranchProfile(user: SessionUser, branchId: string) {
  if (user.role === "branch" && user.id !== branchId) return null;
  if (isFieldRole(user.role) && !(await mappedBranchIds(user)).includes(branchId)) return null;
  if (user.role === "pending") return null;
  const modules: Module[] = user.role === "branch" ? ["petty_cash", "rent"] : userModules(user);

  const am = alias(users, "am");
  const rm = alias(users, "rm");
  const [b] = await db
    .select({ id: users.id, name: users.username, email: users.email, status: users.status, role: users.role, createdAt: users.createdAt, lastLoginAt: users.lastLoginAt, amId: am.id, amName: am.username, rmName: rm.username })
    .from(users)
    .leftJoin(branchMappings, eq(branchMappings.branchUserId, users.id))
    .leftJoin(am, eq(am.id, branchMappings.areaManagerId))
    .leftJoin(areaManagerMappings, eq(areaManagerMappings.areaManagerId, am.id))
    .leftJoin(rm, eq(rm.id, areaManagerMappings.regionalManagerId))
    .where(eq(users.id, branchId));
  if (!b || b.role !== "branch") return null;

  const months = recentMonthKeys(PROFILE_MONTHS);
  const rows = await db
    .select({
      id: submissions.id,
      code: submissions.code,
      module: submissions.module,
      status: submissions.status,
      monthKey: submissions.monthKey,
      amount: submissions.amount,
      amModified: submissions.amModified,
      rmModified: submissions.rmModified,
      hoModified: submissions.hoModified,
      createdAt: submissions.createdAt,
      hoReviewedAt: submissions.hoReviewedAt,
      amRemarks: submissions.amRemarks,
      rmRemarks: submissions.rmRemarks,
      hoRemarks: submissions.hoRemarks,
    })
    .from(submissions)
    .where(and(eq(submissions.branchUserId, branchId), inArray(submissions.module, modules), inArray(submissions.monthKey, months)))
    .orderBy(desc(submissions.createdAt));

  const claim = (r: (typeof rows)[number]): ProfileClaim => ({
    id: r.id,
    code: r.code,
    module: r.module,
    status: r.status,
    amount: Number(r.amount),
    modified: r.amModified || r.rmModified || r.hoModified,
    createdAt: r.createdAt,
    remarks: r.hoRemarks || r.rmRemarks || r.amRemarks,
  });

  // Month grid: every claim per month and module, newest first (a resubmission sits above the rejection).
  const grid = months.map((key) => ({
    key,
    byModule: Object.fromEntries(modules.map((m) => [m, rows.filter((r) => r.monthKey === key && r.module === m).map(claim)])) as Record<Module, ProfileClaim[]>,
  }));

  // Chart: amount per month and module, rejected claims left out (same rule as the dashboard).
  const chart = months.map((key) => ({
    key,
    byModule: Object.fromEntries(
      (["petty_cash", "rent"] as const).map((m) => {
        const list = rows.filter((r) => r.monthKey === key && r.module === m && !REJECTED.includes(r.status));
        return [m, { amount: list.reduce((a, r) => a + Number(r.amount), 0), count: list.length }];
      }),
    ) as Record<Module, { amount: number; count: number }>,
  }));

  const live = rows.filter((r) => !REJECTED.includes(r.status));
  const approved = rows.filter((r) => r.status === "approved");
  const rejected = rows.filter((r) => REJECTED.includes(r.status));
  const pending = rows.filter((r) => PENDING_STATUSES.includes(r.status));
  const turnaround = approved.filter((r) => r.hoReviewedAt).map((r) => (r.hoReviewedAt!.getTime() - r.createdAt.getTime()) / 86_400_000);
  const pcMonths = new Set(live.filter((r) => r.module === "petty_cash").map((r) => r.monthKey));
  const pcTotal = live.filter((r) => r.module === "petty_cash").reduce((a, r) => a + Number(r.amount), 0);
  // Months in the window where a module the reviewer handles was never filed: only since the branch
  // joined the portal, and the current month is not counted yet.
  const joinKey = monthKeyOf(b.createdAt);
  const missed = grid.slice(0, -1).filter((g) => g.key >= joinKey).reduce((a, g) => a + modules.filter((m) => !g.byModule[m].some((c) => !REJECTED.includes(c.status))).length, 0);

  // Where Petty Cash goes: heads over the window, from claims that were not rejected.
  const pcIds = live.filter((r) => r.module === "petty_cash").map((r) => r.id);
  const heads = pcIds.length
    ? await db
        .select({ head: pettyCashItems.headOfAccount, total: pettyCashItems.total })
        .from(pettyCashItems)
        .where(inArray(pettyCashItems.submissionId, pcIds))
        .orderBy(asc(pettyCashItems.position))
    : [];
  const byHead = new Map<string, number>();
  for (const h of heads) byHead.set(h.head, (byHead.get(h.head) ?? 0) + Number(h.total));
  const topHeads = [...byHead.entries()].map(([head, total]) => ({ head, total })).sort((a, b) => b.total - a.total).slice(0, 6);

  return {
    branch: { id: b.id, name: b.name, code: branchPrefix(b.name), email: /@example\.(com|org|net)$/i.test(b.email) ? null : b.email, status: b.status, createdAt: b.createdAt, lastLoginAt: b.lastLoginAt, am: b.amName, amId: b.amId, rm: b.rmName },
    modules,
    months,
    joinKey,
    grid,
    chart,
    stats: {
      claimed: live.reduce((a, r) => a + Number(r.amount), 0),
      approvedAmount: approved.reduce((a, r) => a + Number(r.amount), 0),
      approved: approved.length,
      pending: pending.length,
      rejected: rejected.length,
      decided: approved.length + rejected.length,
      modified: rows.filter((r) => r.amModified || r.rmModified || r.hoModified).length,
      avgPettyCash: pcMonths.size ? pcTotal / pcMonths.size : 0,
      avgTurnaroundDays: turnaround.length ? turnaround.reduce((a, d) => a + d, 0) / turnaround.length : null,
      missed,
    },
    rejections: rejected.slice(0, 8).map(claim),
    topHeads,
  };
}

export type BranchProfile = NonNullable<Awaited<ReturnType<typeof getBranchProfile>>>;

