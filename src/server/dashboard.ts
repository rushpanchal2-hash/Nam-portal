import "server-only";
import { cache } from "react";
import { and, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { branchMappings, submissions, users, type Module, type SubmissionStatus } from "@/db/schema";
import { userModules } from "@/lib/access";
import { isFieldRole, isRejected } from "@/lib/review";
import type { SessionUser } from "@/lib/session";
import { mappedBranchIds } from "./branch-scope";
import type { Period } from "@/lib/period";
import { periodWhere } from "@/lib/period-sql";
import { monthKeyOf } from "@/lib/format";

/** Where one module stands for one branch in the period (its latest claim). */
export type ModuleState = "none" | "with_am" | "with_rm" | "with_ho" | "approved" | "rejected";
/** One bucket per branch, so every branch is counted exactly once. */
export type BranchBucket = "pending" | "rejected" | "approved" | "not_submitted";

export type BranchStatusRow = {
  id: string;
  name: string;
  email: string;
  clusterId: string | null;
  cluster: string | null;
  modules: Partial<Record<Module, ModuleState>>;
  amount: number;
  bucket: BranchBucket;
};

export type ClusterRow = { id: string | null; name: string; total: number } & Record<BranchBucket, number>;

export type BranchBoard = {
  period: Period;
  modules: Module[];
  rows: BranchStatusRow[];
  counts: Record<BranchBucket, number> & { total: number };
  clusters: ClusterRow[];
};

const STATE: Record<SubmissionStatus, ModuleState> = {
  pending_area_manager: "with_am",
  pending_regional_manager: "with_rm",
  pending_head_office: "with_ho",
  approved: "approved",
  rejected_area_manager: "rejected",
  rejected_regional_manager: "rejected",
  rejected_head_office: "rejected",
};

function bucketOf(states: ModuleState[]): BranchBucket {
  if (states.some((s) => s === "with_am" || s === "with_rm" || s === "with_ho")) return "pending";
  if (states.some((s) => s === "rejected")) return "rejected";
  if (states.some((s) => s === "approved")) return "approved";
  return "not_submitted";
}

/**
 * Branch-by-branch status for a period: each branch's latest claim per module decides its state,
 * and the amount adds up every claim in the period that was not rejected. Area and Regional Managers get only the branches under them;
 * Head Office and Super Admin get every active branch, limited to the modules they handle.
 */
export async function getBranchBoard(user: SessionUser, period: Period): Promise<BranchBoard> {
  const modules = userModules(user);
  const am = alias(users, "am");

  let branchIds: string[] | null = null;
  if (isFieldRole(user.role)) branchIds = await mappedBranchIds(user);
  else if (user.role !== "head_office" && user.role !== "admin") branchIds = [];

  const empty = { pending: 0, rejected: 0, approved: 0, not_submitted: 0 };
  if (branchIds && branchIds.length === 0) return { period, modules, rows: [], counts: { ...empty, total: 0 }, clusters: [] };

  const branches = await db
    .select({ id: users.id, name: users.username, email: users.email, clusterId: am.id, cluster: am.username })
    .from(users)
    .leftJoin(branchMappings, eq(branchMappings.branchUserId, users.id))
    .leftJoin(am, eq(am.id, branchMappings.areaManagerId))
    .where(and(eq(users.role, "branch"), eq(users.status, "approved"), branchIds ? inArray(users.id, branchIds) : undefined));

  const ids = branches.map((b) => b.id);
  const claims = ids.length
    ? await db
        .select({ branchUserId: submissions.branchUserId, module: submissions.module, monthKey: submissions.monthKey, status: submissions.status, amount: submissions.amount, createdAt: submissions.createdAt })
        .from(submissions)
        .where(and(periodWhere(submissions.monthKey, period), inArray(submissions.branchUserId, ids), inArray(submissions.module, modules)))
    : [];

  // The latest claim per branch and module decides its state (a resubmission replaces a rejection).
  const latest = new Map<string, (typeof claims)[number]>();
  const perMonth = new Map<string, (typeof claims)[number]>();
  for (const c of claims) {
    for (const [map, k] of [
      [latest, `${c.branchUserId}:${c.module}`],
      [perMonth, `${c.branchUserId}:${c.module}:${c.monthKey}`],
    ] as const) {
      const prev = map.get(k);
      if (!prev || prev.createdAt < c.createdAt) map.set(k, c);
    }
  }
  // Amount: the claim that stands for each month (a resubmission replaces a rejection), unless rejected.
  const amountOf = new Map<string, number>();
  for (const c of perMonth.values()) {
    if (isRejected(c.status)) continue;
    amountOf.set(c.branchUserId, (amountOf.get(c.branchUserId) ?? 0) + Number(c.amount));
  }

  const rows: BranchStatusRow[] = branches.map((b) => {
    const mods: Partial<Record<Module, ModuleState>> = {};
    const amount = amountOf.get(b.id) ?? 0;
    for (const m of modules) {
      const c = latest.get(`${b.id}:${m}`);
      mods[m] = c ? STATE[c.status] : "none";
    }
    return { id: b.id, name: b.name, email: b.email, clusterId: b.clusterId, cluster: b.cluster, modules: mods, amount, bucket: bucketOf(Object.values(mods)) };
  });
  rows.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

  const counts = { ...empty, total: rows.length };
  const byCluster = new Map<string, ClusterRow>();
  for (const r of rows) {
    counts[r.bucket]++;
    const key = r.clusterId ?? "none";
    const c = byCluster.get(key) ?? { id: r.clusterId, name: r.cluster ?? "Not mapped", total: 0, ...empty };
    c.total++;
    c[r.bucket]++;
    byCluster.set(key, c);
  }
  const clusters = [...byCluster.values()].sort((a, b) => (a.id ? 0 : 1) - (b.id ? 0 : 1) || a.name.localeCompare(b.name));

  return { period, modules, rows, counts, clusters };
}

/** Branches can only submit for the running month, so "still to submit" always means this month. */
export type MissingBranch = { id: string; name: string; cluster: string | null; email: string | null; modules: Module[] };
export type MissingThisMonth = { monthKey: string; daysLeft: number; total: number; modules: Module[]; byModule: Partial<Record<Module, number>>; rows: MissingBranch[] };

/** Placeholder addresses from the user import are not worth showing as a contact. */
const realEmail = (e: string) => (/@example\.(com|org|net)$/i.test(e) ? null : e);

/**
 * Area and Regional Manager (own branches), Head Office and Super Admin (modules they handle): which branches have not
 * submitted this month yet, so they can follow up by phone. Null for everyone else.
 */
export const getMissingThisMonth = cache(async (user: SessionUser): Promise<MissingThisMonth | null> => {
  if (!isFieldRole(user.role) && user.role !== "head_office" && user.role !== "admin") return null;
  const monthKey = monthKeyOf(new Date());
  const board = await getBranchBoard(user, { from: monthKey, to: monthKey });
  const rows: MissingBranch[] = board.rows.flatMap((r) => {
    const modules = board.modules.filter((m) => (r.modules[m] ?? "none") === "none");
    return modules.length ? [{ id: r.id, name: r.name, cluster: r.cluster, email: realEmail(r.email), modules }] : [];
  });
  const byModule = Object.fromEntries(board.modules.map((m) => [m, rows.filter((r) => r.modules.includes(m)).length]));
  const [y, m] = monthKey.split("-").map(Number);
  const today = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric" }).format(new Date()));
  const daysLeft = new Date(Date.UTC(y!, m!, 0)).getUTCDate() - today + 1;
  return { monthKey, daysLeft, total: board.rows.length, modules: board.modules, byModule, rows };
});

