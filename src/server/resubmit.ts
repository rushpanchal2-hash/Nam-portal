import "server-only";
import { and, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { branchMappings, resubmitRequests, users, type Module } from "@/db/schema";
import { periodWhere } from "@/lib/period-sql";

const branch = alias(users, "branch");
const am = alias(users, "am");
const reviewer = alias(users, "reviewer");

export type ResubmitFilters = {
  /** Modules the viewer handles; requests for other modules are left out. */
  modules?: readonly Module[];
  status?: "pending" | "approved" | "rejected";
  q?: string;
  module?: Module;
  branchId?: string;
  clusterId?: string;
  from?: string;
  to?: string;
};

export async function listResubmitRequests(f: ResubmitFilters = { status: "pending" }) {
  const conds: SQL[] = [];
  if (f.status) conds.push(eq(resubmitRequests.status, f.status));
  if (f.module) conds.push(eq(resubmitRequests.module, f.module));
  if (f.modules) conds.push(inArray(resubmitRequests.module, [...f.modules]));
  if (f.branchId) conds.push(eq(resubmitRequests.branchUserId, f.branchId));
  if (f.clusterId)
    conds.push(inArray(resubmitRequests.branchUserId, db.select({ id: branchMappings.branchUserId }).from(branchMappings).where(eq(branchMappings.areaManagerId, f.clusterId))));
  const period = periodWhere(resubmitRequests.monthKey, f);
  if (period) conds.push(period);
  if (f.q) {
    const like = `%${f.q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    conds.push(or(ilike(branch.username, like), ilike(resubmitRequests.reason, like), ilike(resubmitRequests.remarks, like), ilike(am.username, like))!);
  }
  const q = db
    .select({
      id: resubmitRequests.id,
      module: resubmitRequests.module,
      forAgreement: resubmitRequests.forAgreement,
      monthKey: resubmitRequests.monthKey,
      reason: resubmitRequests.reason,
      status: resubmitRequests.status,
      remarks: resubmitRequests.remarks,
      usedAt: resubmitRequests.usedAt,
      createdAt: resubmitRequests.createdAt,
      reviewedAt: resubmitRequests.reviewedAt,
      branchName: branch.username,
      areaManagerName: am.username,
      reviewerName: reviewer.username,
    })
    .from(resubmitRequests)
    .innerJoin(branch, eq(branch.id, resubmitRequests.branchUserId))
    .leftJoin(branchMappings, eq(branchMappings.branchUserId, resubmitRequests.branchUserId))
    .leftJoin(am, eq(am.id, branchMappings.areaManagerId))
    .leftJoin(reviewer, eq(reviewer.id, resubmitRequests.reviewedById));
  return q
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(resubmitRequests.createdAt))
    .limit(200);
}
