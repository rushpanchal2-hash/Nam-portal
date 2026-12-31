import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { branchMappings, users } from "@/db/schema";

export interface SessionUser {
  id: string;
  username: string;
  role: "branch" | "area_manager" | "admin";
}

export async function requireUser(): Promise<SessionUser> {
  const [first] = await db.select().from(users).limit(1);
  if (first) return { id: first.id, username: first.username, role: first.role };
  return { id: "00000000-0000-0000-0000-000000000001", username: "branch_demo", role: "branch" };
}

export async function getScopedBranchIds(user: SessionUser): Promise<string[] | null> {
  if (user.role === "admin") return null;
  const col = user.role === "area_manager" ? branchMappings.areaManagerId : branchMappings.branchUserId;
  const rows = await db.select({ branchId: branchMappings.branchId }).from(branchMappings).where(eq(col, user.id));
  return rows.map((r) => r.branchId);
}
