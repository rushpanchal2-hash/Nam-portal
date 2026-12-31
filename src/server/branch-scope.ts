import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { branchMappings } from "@/db/schema";

export async function mappedBranchIds(userId: string, role: string): Promise<string[] | null> {
  if (role === "admin") return null;
  if (role === "area_manager") {
    const rows = await db
      .select({ branchId: branchMappings.branchId })
      .from(branchMappings)
      .where(eq(branchMappings.areaManagerId, userId));
    return rows.map((r) => r.branchId);
  }
  const rows = await db
    .select({ branchId: branchMappings.branchId })
    .from(branchMappings)
    .where(eq(branchMappings.branchUserId, userId));
  return rows.map((r) => r.branchId);
}

export async function getHistory(..._args: unknown[]) {
  return [];
}
