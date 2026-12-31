"use server";

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  branchClosingReceipts,
  branchClosings,
  closingExtraEntryPermissions,
} from "@/db/closing-schema";
import { branchMappings } from "@/db/schema";
import { requireUser } from "@/lib/dal";
import {
  calculateDenominationTotal,
  canMutateClosing,
  closingEntrySchema,
  validateReceiptFiles,
} from "@/lib/closing-validation";

async function getScopedBranchIds(userId: string, role: string): Promise<string[] | null> {
  if (role === "admin") return null; // null = all mapped/active branches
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

export async function listClosingHistory() {
  const user = await requireUser();
  const scopedBranchIds = await getScopedBranchIds(user.id, user.role);

  if (scopedBranchIds !== null && scopedBranchIds.length === 0) {
    return [];
  }

  const query = db
    .select()
    .from(branchClosings)
    .orderBy(desc(branchClosings.closingDate), desc(branchClosings.entrySeq));

  if (scopedBranchIds === null) {
    return query;
  }

  return db
    .select()
    .from(branchClosings)
    .where(inArray(branchClosings.branchId, scopedBranchIds))
    .orderBy(desc(branchClosings.closingDate), desc(branchClosings.entrySeq));
}

export async function createClosingEntry(input: {
  branchId: string;
  closingDate: string;
  collectionAmount: number;
  denom500: number;
  denom200: number;
  denom100: number;
  denom50: number;
  denom20: number;
  denom10: number;
  denom5: number;
  denom2: number;
  denom1: number;
  remarks?: string;
  receipts: Array<{ fileName: string; mimeType: string; sizeBytes: number; storagePath: string }>;
}) {
  const user = await requireUser();
  const parsed = closingEntrySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid closing data." };
  }

  const receiptCheck = validateReceiptFiles(
    input.receipts.map((r) => ({ name: r.fileName, type: r.mimeType, size: r.sizeBytes })),
  );
  if (!receiptCheck.ok) {
    return { ok: false as const, error: receiptCheck.error };
  }

  const scopedBranchIds = await getScopedBranchIds(user.id, user.role);
  if (scopedBranchIds !== null && !scopedBranchIds.includes(parsed.data.branchId)) {
    return { ok: false as const, error: "You are not mapped to this branch." };
  }

  const denomTotal = calculateDenominationTotal(parsed.data);

  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: branchClosings.id })
      .from(branchClosings)
      .where(
        and(
          eq(branchClosings.branchId, parsed.data.branchId),
          eq(branchClosings.closingDate, parsed.data.closingDate),
        ),
      );

    let approvedPermissionId: string | null = null;
    if (existing.length >= 1) {
      const [perm] = await tx
        .select({ id: closingExtraEntryPermissions.id })
        .from(closingExtraEntryPermissions)
        .where(
          and(
            eq(closingExtraEntryPermissions.branchId, parsed.data.branchId),
            eq(closingExtraEntryPermissions.closingDate, parsed.data.closingDate),
            eq(closingExtraEntryPermissions.status, "approved"),
            sql`${closingExtraEntryPermissions.consumedClosingId} IS NULL`,
          ),
        )
        .limit(1);

      if (!perm) {
        return {
          ok: false as const,
          error: "Daily limit reached (1 entry/day). Request same-day extra entry approval from your Area Manager.",
        };
      }
      approvedPermissionId = perm.id;
    }

    const [created] = await tx
      .insert(branchClosings)
      .values({
        branchId: parsed.data.branchId,
        createdBy: user.id,
        closingDate: parsed.data.closingDate,
        entrySeq: existing.length + 1,
        collectionAmount: parsed.data.collectionAmount.toFixed(2),
        denom500: parsed.data.denom500,
        denom200: parsed.data.denom200,
        denom100: parsed.data.denom100,
        denom50: parsed.data.denom50,
        denom20: parsed.data.denom20,
        denom10: parsed.data.denom10,
        denom5: parsed.data.denom5,
        denom2: parsed.data.denom2,
        denom1: parsed.data.denom1,
        denomTotal: denomTotal.toFixed(2),
        remarks: parsed.data.remarks ?? null,
        status: "pending_area_manager",
      })
      .returning();

    await tx.insert(branchClosingReceipts).values(
      input.receipts.map((r) => ({
        closingId: created.id,
        fileName: r.fileName,
        mimeType: r.mimeType,
        sizeBytes: r.sizeBytes,
        storagePath: r.storagePath,
        uploadedBy: user.id,
      })),
    );

    if (approvedPermissionId) {
      await tx
        .update(closingExtraEntryPermissions)
        .set({ consumedClosingId: created.id, updatedAt: new Date() })
        .where(eq(closingExtraEntryPermissions.id, approvedPermissionId));
    }

    revalidatePath("/closing");
    revalidatePath("/closing/history");
    return { ok: true as const, id: created.id };
  });
}

export async function updateClosingEntry(
  closingId: string,
  input: {
    branchId: string;
    closingDate: string;
    collectionAmount: number;
    denom500: number;
    denom200: number;
    denom100: number;
    denom50: number;
    denom20: number;
    denom10: number;
    denom5: number;
    denom2: number;
    denom1: number;
    remarks?: string;
  },
) {
  const user = await requireUser();
  const parsed = closingEntrySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid closing data." };
  }

  const [existing] = await db
    .select()
    .from(branchClosings)
    .where(eq(branchClosings.id, closingId))
    .limit(1);

  if (!existing) return { ok: false as const, error: "Entry not found." };
  if (!canMutateClosing(existing.status)) {
    return { ok: false as const, error: "Approved entries are permanently locked." };
  }
  if (user.role === "branch" && existing.createdBy !== user.id) {
    return { ok: false as const, error: "You can only edit your own closing entry." };
  }

  const denomTotal = calculateDenominationTotal(parsed.data);

  await db
    .update(branchClosings)
    .set({
      collectionAmount: parsed.data.collectionAmount.toFixed(2),
      denom500: parsed.data.denom500,
      denom200: parsed.data.denom200,
      denom100: parsed.data.denom100,
      denom50: parsed.data.denom50,
      denom20: parsed.data.denom20,
      denom10: parsed.data.denom10,
      denom5: parsed.data.denom5,
      denom2: parsed.data.denom2,
      denom1: parsed.data.denom1,
      denomTotal: denomTotal.toFixed(2),
      remarks: parsed.data.remarks ?? null,
      updatedAt: new Date(),
    })
    .where(and(eq(branchClosings.id, closingId), sql`${branchClosings.status} <> 'approved'`));

  revalidatePath("/closing");
  revalidatePath("/closing/history");
  return { ok: true as const };
}

export async function deleteClosingEntry(closingId: string) {
  const user = await requireUser();
  const [existing] = await db
    .select()
    .from(branchClosings)
    .where(eq(branchClosings.id, closingId))
    .limit(1);

  if (!existing) return { ok: false as const, error: "Entry not found." };
  if (!canMutateClosing(existing.status)) {
    return { ok: false as const, error: "Approved entries are permanently locked and cannot be deleted." };
  }
  if (user.role === "branch" && existing.createdBy !== user.id) {
    return { ok: false as const, error: "You can only delete your own closing entry." };
  }

  await db
    .delete(branchClosings)
    .where(and(eq(branchClosings.id, closingId), sql`${branchClosings.status} <> 'approved'`));

  revalidatePath("/closing");
  revalidatePath("/closing/history");
  return { ok: true as const };
}

export async function decideClosingEntry(
  closingId: string,
  decision: "approved" | "rejected",
  remarks?: string,
) {
  const user = await requireUser();
  if (user.role !== "area_manager" && user.role !== "admin") {
    return { ok: false as const, error: "Only Area Managers or Admins can approve closing entries." };
  }

  const [existing] = await db
    .select()
    .from(branchClosings)
    .where(eq(branchClosings.id, closingId))
    .limit(1);

  if (!existing) return { ok: false as const, error: "Entry not found." };
  if (existing.status === "approved") {
    return { ok: false as const, error: "Entry is already approved and locked." };
  }

  const scopedBranchIds = await getScopedBranchIds(user.id, user.role);
  if (scopedBranchIds !== null && !scopedBranchIds.includes(existing.branchId)) {
    return { ok: false as const, error: "Branch is not mapped to you." };
  }

  await db
    .update(branchClosings)
    .set({
      status: decision,
      reviewedBy: user.id,
      reviewedAt: new Date(),
      reviewRemarks: remarks?.trim() || null,
      updatedAt: new Date(),
    })
    .where(eq(branchClosings.id, closingId));

  revalidatePath("/closing");
  revalidatePath("/closing/history");
  return { ok: true as const };
}

export async function requestSameDayExtraEntry(branchId: string, closingDate: string, reason: string) {
  const user = await requireUser();
  const trimmed = reason.trim();
  if (trimmed.length < 5) {
    return { ok: false as const, error: "Please provide a short reason (at least 5 characters)." };
  }

  const scopedBranchIds = await getScopedBranchIds(user.id, user.role);
  if (scopedBranchIds !== null && !scopedBranchIds.includes(branchId)) {
    return { ok: false as const, error: "You are not mapped to this branch." };
  }

  const [perm] = await db
    .insert(closingExtraEntryPermissions)
    .values({
      branchId,
      closingDate,
      requestedBy: user.id,
      reason: trimmed,
      status: "pending",
    })
    .returning();

  revalidatePath("/closing");
  return { ok: true as const, id: perm.id };
}

export async function decideExtraEntryPermission(
  permissionId: string,
  decision: "approved" | "rejected",
  remarks?: string,
) {
  const user = await requireUser();
  if (user.role !== "area_manager" && user.role !== "admin") {
    return { ok: false as const, error: "Only Area Managers or Admins can approve extra entry requests." };
  }

  const [perm] = await db
    .select()
    .from(closingExtraEntryPermissions)
    .where(eq(closingExtraEntryPermissions.id, permissionId))
    .limit(1);

  if (!perm) return { ok: false as const, error: "Permission request not found." };

  const scopedBranchIds = await getScopedBranchIds(user.id, user.role);
  if (scopedBranchIds !== null && !scopedBranchIds.includes(perm.branchId)) {
    return { ok: false as const, error: "Branch is not mapped to you." };
  }

  await db
    .update(closingExtraEntryPermissions)
    .set({
      status: decision,
      decidedBy: user.id,
      decidedAt: new Date(),
      decisionRemarks: remarks?.trim() || null,
      updatedAt: new Date(),
    })
    .where(eq(closingExtraEntryPermissions.id, permissionId));

  revalidatePath("/closing");
  return { ok: true as const };
}
