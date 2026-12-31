import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { closingExtraEntryPermissions } from "@/db/closing-schema";
import { branchMappings } from "@/db/schema";
import { requireUser } from "@/lib/dal";

const decideSchema = z.object({
  permissionId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  remarks: z.string().trim().max(500).optional(),
});

// Shared Web + Mobile App endpoint for Area Managers to list/approve same-day extra entry requests.
export async function GET(req: NextRequest) {
  const user = await requireUser();
  const statusParam = req.nextUrl.searchParams.get("status");

  let scopedBranchIds: string[] | null = null;
  if (user.role === "area_manager") {
    const rows = await db
      .select({ branchId: branchMappings.branchId })
      .from(branchMappings)
      .where(eq(branchMappings.areaManagerId, user.id));
    scopedBranchIds = rows.map((r) => r.branchId);
  } else if (user.role !== "admin") {
    const rows = await db
      .select({ branchId: branchMappings.branchId })
      .from(branchMappings)
      .where(eq(branchMappings.branchUserId, user.id));
    scopedBranchIds = rows.map((r) => r.branchId);
  }

  const conditions = [];
  if (scopedBranchIds !== null) {
    if (scopedBranchIds.length === 0) return NextResponse.json({ permissions: [] });
    conditions.push(inArray(closingExtraEntryPermissions.branchId, scopedBranchIds));
  }
  if (statusParam === "pending" || statusParam === "approved" || statusParam === "rejected") {
    conditions.push(eq(closingExtraEntryPermissions.status, statusParam));
  }

  const rows =
    conditions.length > 0
      ? await db
          .select()
          .from(closingExtraEntryPermissions)
          .where(and(...conditions))
      : await db.select().from(closingExtraEntryPermissions);

  return NextResponse.json({ permissions: rows });
}

export async function POST(req: NextRequest) {
  const user = await requireUser();
  if (user.role !== "area_manager" && user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = decideSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const [perm] = await db
    .select()
    .from(closingExtraEntryPermissions)
    .where(eq(closingExtraEntryPermissions.id, parsed.data.permissionId))
    .limit(1);

  if (!perm) {
    return NextResponse.json({ error: "Permission request not found" }, { status: 404 });
  }

  if (user.role === "area_manager") {
    const mapped = await db
      .select({ branchId: branchMappings.branchId })
      .from(branchMappings)
      .where(
        and(
          eq(branchMappings.areaManagerId, user.id),
          eq(branchMappings.branchId, perm.branchId),
        ),
      )
      .limit(1);
    if (mapped.length === 0) {
      return NextResponse.json({ error: "Branch not mapped to Area Manager" }, { status: 403 });
    }
  }

  await db
    .update(closingExtraEntryPermissions)
    .set({
      status: parsed.data.decision,
      decidedBy: user.id,
      decidedAt: new Date(),
      decisionRemarks: parsed.data.remarks ?? null,
      updatedAt: new Date(),
    })
    .where(eq(closingExtraEntryPermissions.id, parsed.data.permissionId));

  return NextResponse.json({ ok: true });
}
