"use server";

import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { branchClosings, closingExtraEntryPermissions } from "@/db/closing-schema";
import { branchMappings } from "@/db/schema";
import { requireUser } from "@/lib/dal";

export interface ClosingSummaryCounts {
  totalEntries: number;
  pendingApproval: number;
  approvedLocked: number;
  rejectedEntries: number;
  totalCollectionInr: number;
  pendingExtraPermissions: number;
}

export async function getBranchClosingSummary(opts?: {
  fromDate?: string;
  toDate?: string;
}): Promise<ClosingSummaryCounts> {
  const user = await requireUser();

  let scopedBranchIds: string[] | null = null;
  if (user.role === "area_manager") {
    const rows = await db
      .select({ branchId: branchMappings.branchId })
      .from(branchMappings)
      .where(eq(branchMappings.areaManagerId, user.id));
    scopedBranchIds = rows.map((r) => r.branchId);
  } else if (user.role === "branch") {
    const rows = await db
      .select({ branchId: branchMappings.branchId })
      .from(branchMappings)
      .where(eq(branchMappings.branchUserId, user.id));
    scopedBranchIds = rows.map((r) => r.branchId);
  }

  if (scopedBranchIds !== null && scopedBranchIds.length === 0) {
    return {
      totalEntries: 0,
      pendingApproval: 0,
      approvedLocked: 0,
      rejectedEntries: 0,
      totalCollectionInr: 0,
      pendingExtraPermissions: 0,
    };
  }

  const conditions = [];
  if (scopedBranchIds !== null) {
    conditions.push(inArray(branchClosings.branchId, scopedBranchIds));
  }
  if (opts?.fromDate) {
    conditions.push(gte(branchClosings.closingDate, opts.fromDate));
  }
  if (opts?.toDate) {
    conditions.push(lte(branchClosings.closingDate, opts.toDate));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [agg] = await db
    .select({
      totalEntries: sql<number>`count(*)::int`,
      pendingApproval: sql<number>`count(*) filter (where ${branchClosings.status} = 'pending_area_manager')::int`,
      approvedLocked: sql<number>`count(*) filter (where ${branchClosings.status} = 'approved')::int`,
      rejectedEntries: sql<number>`count(*) filter (where ${branchClosings.status} = 'rejected')::int`,
      totalCollectionInr: sql<string>`coalesce(sum(${branchClosings.collectionAmount}), 0)::text`,
    })
    .from(branchClosings)
    .where(whereClause);

  const permConditions = [eq(closingExtraEntryPermissions.status, "pending")];
  if (scopedBranchIds !== null) {
    permConditions.push(inArray(closingExtraEntryPermissions.branchId, scopedBranchIds));
  }

  const [permAgg] = await db
    .select({
      pendingExtraPermissions: sql<number>`count(*)::int`,
    })
    .from(closingExtraEntryPermissions)
    .where(and(...permConditions));

  return {
    totalEntries: agg?.totalEntries ?? 0,
    pendingApproval: agg?.pendingApproval ?? 0,
    approvedLocked: agg?.approvedLocked ?? 0,
    rejectedEntries: agg?.rejectedEntries ?? 0,
    totalCollectionInr: Number(agg?.totalCollectionInr ?? 0),
    pendingExtraPermissions: permAgg?.pendingExtraPermissions ?? 0,
  };
}
