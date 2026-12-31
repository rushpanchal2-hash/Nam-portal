"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { Route } from "next";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attachments, PAYMENT_MODES, pettyCashItems, resubmitRequests, submissions, type Module } from "@/db/schema";
import { fromZod, type ActionState } from "@/lib/action-result";
import { userModules } from "@/lib/access";
import { audit } from "@/lib/audit";
import { usernamesByIds } from "@/server/admin";
import { ATTACHMENT_LIMITS, MODULE_LABEL, PETTY_CASH_GROUPS, SUBMISSION_STATUS_LABEL } from "@/lib/constants";
import { encryptField } from "@/lib/crypto";
import { AuthError, requireActionUser, ROLES } from "@/lib/dal";
import { flash } from "@/lib/flash";
import { isFieldRole, isRejected, itemKey, overLimitItems, reopenTarget, stagesFor } from "@/lib/review";
import { formatMonthKey } from "@/lib/format";
import { adoptUpload, deleteStored, storeUpload, UploadError, type StoredFile } from "@/lib/storage";
import { pettyCashSchema, reasonSchema, remarksSchema, rentSchema } from "@/lib/validation";
import { nextClaimCode } from "./claim-code";
import { limitLookup } from "./limits";
import { claimSubmissionSlot, getSubmissionLock, mappedBranchIds } from "./submissions";

function fail(e: unknown, values?: Record<string, string>): ActionState {
  if (e instanceof AuthError || e instanceof UploadError) return { ok: false, message: e.message, values };
  console.error(e);
  return { ok: false, message: "Something went wrong. Please try again.", values };
}

function limitMessage(module: Module, monthKey: string) {
  return `Only one ${MODULE_LABEL[module]} entry is allowed per month (${formatMonthKey(monthKey)}). Request permission from Head Office to submit another.`;
}

function filesFrom(formData: FormData) {
  return formData.getAll("attachments").filter((f): f is File => f instanceof File && f.size > 0);
}

/**
 * Attachments arrive two ways: as keys of files the browser already uploaded straight to storage
 * ("upload" fields, "key|name"), or as files inside the form (local development without storage).
 */
/** Rows for stored files, timestamped a millisecond apart so they keep the order they were attached in. */
function attachmentRows(stored: StoredFile[], submissionId: string, userId: string) {
  const base = Date.now();
  return stored.map((s, i) => ({ ...s, submissionId, uploadedById: userId, createdAt: new Date(base + i) }));
}

async function storeAll(formData: FormData, folder: string, module: Module) {
  const limit = ATTACHMENT_LIMITS[module];
  const direct = formData
    .getAll("upload")
    .map(String)
    .filter(Boolean)
    .map((v) => {
      const i = v.indexOf("|");
      return i > 0 ? { key: v.slice(0, i), name: v.slice(i + 1) } : { key: v, name: "attachment" };
    });
  const files = filesFrom(formData);
  if (direct.length + files.length > limit.count) throw new UploadError(`Attach at most ${limit.count} files.`);
  const stored: StoredFile[] = [];
  try {
    for (const d of direct) stored.push(await adoptUpload(d.key, folder, d.name, limit.bytes));
    for (const f of files) {
      if (f.size > limit.bytes) throw new UploadError(`"${f.name}" is larger than ${Math.round(limit.bytes / 1024)} KB.`);
      stored.push(await storeUpload(f, folder));
    }
  } catch (e) {
    await deleteStored(stored.filter((s) => !direct.some((d) => d.key === s.storageKey)).map((s) => s.storageKey)).catch(() => {});
    throw e;
  }
  return stored;
}

function textValues(formData: FormData) {
  const out: Record<string, string> = {};
  for (const [k, v] of formData) if (typeof v === "string" && k !== "items" && !k.startsWith("$")) out[k] = v;
  return out;
}

/* ------------------------------------------------------------------ */

async function createPettyCash(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = textValues(formData);
  try {
    const user = await requireActionUser(ROLES.branch);
    let items: unknown;
    try {
      items = JSON.parse(String(formData.get("items") ?? "[]"));
    } catch {
      items = [];
    }
    const parsed = pettyCashSchema.safeParse({ ...values, items });
    if (!parsed.success) return fromZod(parsed.error, values);
    const d = parsed.data;

    // Rebuild line items from the server-side catalogue; never trust client-sent labels or totals.
    const lines = d.items
      .map((it, position) => {
        const group = PETTY_CASH_GROUPS[it.group];
        const subHead = group?.subHeads[it.sub];
        if (!group || !subHead) return null;
        const total = Math.round(it.quantity * it.rate * 100) / 100;
        return { position, slNo: group.slNo, headOfAccount: group.head, subHead, remarks: it.remarks || null, quantity: it.quantity, rate: it.rate, total };
      })
      .filter((l): l is NonNullable<typeof l> => l !== null && (l.total > 0 || Boolean(l.remarks)));
    if (!lines.length) return { ok: false, message: "Enter quantity and amount for at least one expense line.", values };
    const grandTotal = Math.round(lines.reduce((a, l) => a + l.total, 0) * 100) / 100;
    if (grandTotal <= 0) return { ok: false, message: "The grand total must be more than zero.", values };

    // Fast pre-check so we don't upload files for a submission that will be refused.
    const lock = await getSubmissionLock(user.id, "petty_cash");
    if (!lock.canSubmit) return { ok: false, message: limitMessage("petty_cash", lock.monthKey), values };

    const stored = await storeAll(formData, user.id, "petty_cash");
    try {
      const result = await db.transaction(async (tx) => {
        const slot = await claimSubmissionSlot(tx, user.id, "petty_cash");
        if (!slot.ok) return { ok: false as const };
        const code = await nextClaimCode(tx, user.username, "petty_cash");
        // One item over its limit sends the whole claim to the Regional Manager. The limits in force
        // now are kept on the lines, so later changes by Head Office never touch this claim.
        const limitOf = await limitLookup(tx);
        const limited = lines.map((l) => ({ ...l, key: itemKey(l.headOfAccount, l.subHead), limit: limitOf(l.headOfAccount, l.subHead) }));
        const over = overLimitItems(limited);
        const needsRm = over.size > 0;
        const status = needsRm ? ("pending_regional_manager" as const) : ("pending_area_manager" as const);
        const [row] = await tx
          .insert(submissions)
          .values({
            code,
            module: "petty_cash",
            branchUserId: user.id,
            monthKey: slot.monthKey,
            status,
            needsRm,
            beneficiaryName: d.beneficiaryName,
            employeeCode: d.employeeCode,
            accountName: d.accountName,
            accountNumberEnc: encryptField(d.accountNumber),
            accountLast4: d.accountNumber.slice(-4),
            ifscCode: d.ifscCode,
            bankName: d.bankName,
            notes: d.notes || null,
            amount: grandTotal.toFixed(2),
            resubmitRequestId: slot.resubmitRequestId,
          })
          .returning({ id: submissions.id });
        await tx.insert(pettyCashItems).values(
          limited.map((l) => ({
            submissionId: row!.id,
            position: l.position,
            slNo: l.slNo,
            headOfAccount: l.headOfAccount,
            subHead: l.subHead,
            remarks: l.remarks,
            quantity: l.quantity.toFixed(2),
            rate: l.rate.toFixed(2),
            total: l.total.toFixed(2),
            approvalLimit: l.limit === null ? null : l.limit.toFixed(2),
          })),
        );
        if (stored.length) {
          await tx.insert(attachments).values(attachmentRows(stored, row!.id, user.id));
        }
        await audit({ actor: user, action: "submission.created", entity: "submission", entityId: row!.id, details: { module: "petty_cash", code, amount: grandTotal, lines: lines.length, status, ...(needsRm ? { overLimit: limited.filter((l) => over.has(l.key)).map((l) => l.subHead) } : {}) } }, tx);
        return { ok: true as const, id: row!.id, code, needsRm };
      });
      if (!result.ok) {
        await deleteStored(stored.map((s) => s.storageKey)).catch(() => {});
        return { ok: false, message: limitMessage("petty_cash", lock.monthKey), values };
      }
      return { ok: true, data: { redirect: `/submissions/${result.id}?new=1`, needsRm: result.needsRm } };
    } catch (e) {
      await deleteStored(stored.map((s) => s.storageKey)).catch(() => {});
      throw e;
    }
  } catch (e) {
    return fail(e, values);
  }
}

async function createRent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = textValues(formData);
  try {
    const user = await requireActionUser(ROLES.branch);
    const sameAsOwner = formData.get("sameAsOwner") === "on";
    const input = { ...values, beneficiaryName: sameAsOwner ? values.ownerName : values.beneficiaryName };
    const parsed = rentSchema.safeParse(input);
    if (!parsed.success) return fromZod(parsed.error, values);
    const d = parsed.data;

    const lock = await getSubmissionLock(user.id, "rent");
    if (!lock.canSubmit) return { ok: false, message: limitMessage("rent", lock.monthKey), values };

    const stored = await storeAll(formData, user.id, "rent");
    try {
      const result = await db.transaction(async (tx) => {
        const slot = await claimSubmissionSlot(tx, user.id, "rent");
        if (!slot.ok) return { ok: false as const };
        const code = await nextClaimCode(tx, user.username, "rent");
        const [row] = await tx
          .insert(submissions)
          .values({
            code,
            module: "rent",
            branchUserId: user.id,
            monthKey: slot.monthKey,
            beneficiaryName: d.beneficiaryName,
            ownerName: d.ownerName,
            accountName: d.accountName,
            accountNumberEnc: encryptField(d.accountNumber),
            accountLast4: d.accountNumber.slice(-4),
            ifscCode: d.ifscCode,
            bankName: d.bankName,
            notes: d.notes || null,
            amount: d.amount.toFixed(2),
            resubmitRequestId: slot.resubmitRequestId,
          })
          .returning({ id: submissions.id });
        if (stored.length) {
          await tx.insert(attachments).values(attachmentRows(stored, row!.id, user.id));
        }
        await audit({ actor: user, action: "submission.created", entity: "submission", entityId: row!.id, details: { module: "rent", code, amount: d.amount } }, tx);
        return { ok: true as const, id: row!.id, code };
      });
      if (!result.ok) {
        await deleteStored(stored.map((s) => s.storageKey)).catch(() => {});
        return { ok: false, message: limitMessage("rent", lock.monthKey), values };
      }
      return { ok: true, data: { redirect: `/submissions/${result.id}?new=1` } };
    } catch (e) {
      await deleteStored(stored.map((s) => s.storageKey)).catch(() => {});
      throw e;
    }
  } catch (e) {
    return fail(e, values);
  }
}

/** redirect() throws, so it must run outside the try/catch that maps errors to messages. */
async function followRedirect(r: ActionState, module: Module): Promise<ActionState> {
  const target = r.ok ? r.data?.redirect : undefined;
  if (typeof target === "string") {
    await flash("success", `${MODULE_LABEL[module]} submitted`, r.ok && r.data?.needsRm ? "Sent to the Regional Manager for review." : "Sent to your Area Manager for review.");
    redirect(target as Route);
  }
  return r;
}

export async function createPettyCashAction(prev: ActionState, formData: FormData) {
  return followRedirect(await createPettyCash(prev, formData), "petty_cash");
}

export async function createRentAction(prev: ActionState, formData: FormData) {
  return followRedirect(await createRent(prev, formData), "rent");
}

/* ------------------------------------------------------------------ */
/* Reviews                                                            */
/* ------------------------------------------------------------------ */

const reviewSchema = z
  .object({
    submissionId: z.uuid(),
    decision: z.enum(["approve", "reject"]),
    remarks: remarksSchema.optional(),
    paymentMode: z.enum(PAYMENT_MODES).optional(),
  })
  .refine((v) => v.decision === "approve" || (v.remarks && v.remarks.length >= 3), {
    message: "Please enter remarks explaining the rejection.",
    path: ["remarks"],
  });

export async function reviewSubmissionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireActionUser(ROLES.reviewers);
    const parsed = reviewSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return fromZod(parsed.error);
    const { submissionId, decision, remarks, paymentMode } = parsed.data;
    const approve = decision === "approve";
    const field = isFieldRole(user.role);
    const [cur] = await db.select({ module: submissions.module, status: submissions.status }).from(submissions).where(eq(submissions.id, submissionId));
    if (cur?.status === "pending_regional_manager" && user.role === "area_manager") return { ok: false, message: "An item on this claim is over its limit, so the Regional Manager decides it." };
    const stale = { ok: false, message: "This request was already reviewed or is not assigned to you. Refresh to see the latest." };
    if (!cur || !stagesFor(user.role).includes(cur.status)) return stale;
    // Head Office records how an approved Rent claim is paid.
    let rentPayment: (typeof PAYMENT_MODES)[number] | null = null;
    if (approve && !field && cur.module === "rent") {
      if (!paymentMode) return { ok: false, message: "Choose how the rent is paid: Regular or Voucher.", fieldErrors: { paymentMode: "Choose Regular or Voucher." } };
      rentPayment = paymentMode;
    }

    const ret = { code: submissions.code, status: submissions.status, module: submissions.module, amount: submissions.amount, branchUserId: submissions.branchUserId };
    let updated: { code: string; status: string; module: string; amount: string; branchUserId: string }[] = [];
    if (field) {
      const ids = await mappedBranchIds(user);
      if (!ids.length) return { ok: false, message: "No branches are mapped to you." };
      const decision =
        user.role === "regional_manager"
          ? // The Area Manager hears about a rejection from above, as with Head Office.
            { status: approve ? ("pending_head_office" as const) : ("rejected_regional_manager" as const), rmReviewerId: user.id, rmRemarks: remarks || null, rmReviewedAt: new Date(), amNotified: approve }
          : { status: approve ? ("pending_head_office" as const) : ("rejected_area_manager" as const), amReviewerId: user.id, amRemarks: remarks || null, amReviewedAt: new Date() };
      updated = await db
        .update(submissions)
        .set({
          ...decision,
          branchNotified: false,
          updatedAt: sql`now()`,
        })
        // Conditional update = optimistic lock: only acts if still pending and still mapped.
        .where(and(eq(submissions.id, submissionId), eq(submissions.status, cur.status), inArray(submissions.branchUserId, ids)))
        .returning(ret);
    } else {
      updated = await db
        .update(submissions)
        .set({
          status: approve ? "approved" : "rejected_head_office",
          hoReviewerId: user.id,
          hoRemarks: remarks || null,
          hoReviewedAt: new Date(),
          branchNotified: false,
          amNotified: approve,
          rmNotified: approve ? true : sql`${submissions.rmReviewerId} is null`,
          ...(rentPayment ? { paymentMode: rentPayment } : {}),
          updatedAt: sql`now()`,
        })
        .where(
          and(
            eq(submissions.id, submissionId),
            eq(submissions.status, "pending_head_office"),
            inArray(submissions.module, userModules(user)),
          ),
        )
        .returning(ret);
    }

    const row = updated[0];
    if (!row) return stale;
    const branchName = (await usernamesByIds([row.branchUserId])).get(row.branchUserId);
    await audit({
      actor: user,
      action: `submission.${decision}`,
      entity: "submission",
      entityId: submissionId,
      details: {
        code: row.code,
        module: row.module,
        branch: branchName,
        amount: row.amount,
        stage: field ? user.role : "head_office",
        role: user.role,
        from: cur.status,
        status: row.status,
        remarks,
        ...(rentPayment ? { paymentMode: rentPayment } : {}),
      },
    });
    refresh();
    return { ok: true, message: `${row.code}: ${SUBMISSION_STATUS_LABEL[row.status as keyof typeof SUBMISSION_STATUS_LABEL]}.` };
  } catch (e) {
    return fail(e);
  }
}

/* ------------------------------------------------------------------ */
/* Amount corrections                                                 */
/* ------------------------------------------------------------------ */

const adjustSchema = z.object({
  submissionId: z.uuid(),
  reason: reasonSchema,
  amount: z.coerce.number().positive().max(100_000_000).optional(),
  lines: z
    .array(z.object({ id: z.uuid(), quantity: z.number().min(0).max(1_000_000), rate: z.number().min(0).max(100_000_000) }))
    .max(200)
    .optional(),
});

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Petty Cash lines for the Change amount popup opened from a list; only for a claim waiting for this reviewer. */
export async function getAdjustLinesAction(submissionId: string): Promise<{ ok: true; lines: { id: string; head: string; subHead: string; quantity: number; rate: number }[] } | { ok: false; message: string }> {
  try {
    const user = await requireActionUser(ROLES.reviewers);
    if (!z.uuid().safeParse(submissionId).success) return { ok: false, message: "Claim not found." };
    const [s] = await db
      .select({ module: submissions.module, status: submissions.status, branchUserId: submissions.branchUserId })
      .from(submissions)
      .where(eq(submissions.id, submissionId));
    if (!s) return { ok: false, message: "Claim not found." };
    if (!stagesFor(user.role).includes(s.status)) return { ok: false, message: "This claim is no longer waiting for you. Refresh to see the latest." };
    if (isFieldRole(user.role) && !(await mappedBranchIds(user)).includes(s.branchUserId)) return { ok: false, message: "This branch is not mapped to you." };
    if (!isFieldRole(user.role) && !userModules(user).includes(s.module)) return { ok: false, message: "You do not handle this module." };
    const items = await db
      .select({ id: pettyCashItems.id, head: pettyCashItems.headOfAccount, subHead: pettyCashItems.subHead, quantity: pettyCashItems.quantity, rate: pettyCashItems.rate })
      .from(pettyCashItems)
      .where(eq(pettyCashItems.submissionId, submissionId))
      .orderBy(pettyCashItems.position);
    return { ok: true, lines: items.map((i) => ({ ...i, quantity: Number(i.quantity), rate: Number(i.rate) })) };
  } catch (e) {
    const r = fail(e);
    return { ok: false, message: r.message ?? "Something went wrong." };
  }
}

/**
 * Area Manager or Regional Manager (while the claim is with them) or Head Office and Super Admin (while it waits for final
 * approval) correct the amount, so a small cut does not send the claim back to the branch. Rent: the
 * amount. Petty Cash: quantity and rate per line. The branch's own figures are kept the first time.
 * Raising an item above its limit while the Area Manager has the claim passes it to the Regional Manager.
 */
export async function adjustAmountAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireActionUser(ROLES.reviewers);
    let lines: unknown;
    try {
      lines = formData.get("lines") ? JSON.parse(String(formData.get("lines"))) : undefined;
    } catch {
      lines = undefined;
    }
    const parsed = adjustSchema.safeParse({
      submissionId: formData.get("submissionId"),
      reason: formData.get("reason"),
      amount: formData.get("amount") || undefined,
      lines,
    });
    if (!parsed.success) return fromZod(parsed.error);
    const { submissionId, reason } = parsed.data;

    const result = await db.transaction(async (tx) => {
      const [s] = await tx
        .select({ id: submissions.id, code: submissions.code, module: submissions.module, status: submissions.status, amount: submissions.amount, originalAmount: submissions.originalAmount, branchUserId: submissions.branchUserId })
        .from(submissions)
        .where(eq(submissions.id, submissionId))
        .for("update");
      if (!s) return { ok: false as const, message: "Claim not found." };
      if (!stagesFor(user.role).includes(s.status)) return { ok: false as const, message: "Only a claim waiting for your decision can be corrected. Refresh to see the latest." };
      if (isFieldRole(user.role) && !(await mappedBranchIds(user)).includes(s.branchUserId)) return { ok: false as const, message: "This branch is not mapped to you." };
      if (!isFieldRole(user.role) && !userModules(user).includes(s.module)) return { ok: false as const, message: "You do not handle this module." };

      const before = Number(s.amount);
      let after: number;
      let toRm = false;
      const changed: { item: string; from: string; to: string }[] = [];
      if (s.module === "rent") {
        if (parsed.data.amount === undefined) return { ok: false as const, message: "Enter the corrected amount.", fieldErrors: { amount: "Enter the corrected amount." } };
        after = round2(parsed.data.amount);
      } else {
        const edits = new Map((parsed.data.lines ?? []).map((l) => [l.id, l]));
        const items = await tx.select().from(pettyCashItems).where(eq(pettyCashItems.submissionId, s.id));
        after = 0;
        const now: Parameters<typeof overLimitItems>[0] = [];
        for (const it of items) {
          const e = edits.get(it.id);
          const q = e ? round2(e.quantity) : Number(it.quantity);
          const r = e ? round2(e.rate) : Number(it.rate);
          const total = round2(q * r);
          after += total;
          now.push({ key: itemKey(it.headOfAccount, it.subHead), total, limit: it.approvalLimit === null ? null : Number(it.approvalLimit) });
          if (e && (q !== Number(it.quantity) || r !== Number(it.rate))) {
            changed.push({ item: it.subHead, from: `${Number(it.quantity)} x ${Number(it.rate)}`, to: `${q} x ${r}` });
            await tx
              .update(pettyCashItems)
              .set({
                quantity: q.toFixed(2),
                rate: r.toFixed(2),
                total: total.toFixed(2),
                originalQuantity: it.originalQuantity ?? it.quantity,
                originalRate: it.originalRate ?? it.rate,
                originalTotal: it.originalTotal ?? it.total,
              })
              .where(eq(pettyCashItems.id, it.id));
          }
        }
        after = round2(after);
        if (!changed.length) return { ok: false as const, message: "Nothing was changed." };
        toRm = s.status === "pending_area_manager" && overLimitItems(now).size > 0;
      }
      if (after <= 0) return { ok: false as const, message: "The corrected total must be more than zero. To refuse the whole claim, reject it." };
      if (s.module === "rent" && after === before) return { ok: false as const, message: "The amount is the same as before." };

      await tx
        .update(submissions)
        .set({
          amount: after.toFixed(2),
          originalAmount: s.originalAmount ?? s.amount,
          ...(user.role === "area_manager" ? { amModified: true } : user.role === "regional_manager" ? { rmModified: true } : { hoModified: true }),
          ...(toRm ? { status: "pending_regional_manager" as const, needsRm: true } : {}),
          updatedAt: sql`now()`,
        })
        .where(eq(submissions.id, s.id));
      const branch = (await usernamesByIds([s.branchUserId])).get(s.branchUserId);
      await audit(
        {
          actor: user,
          action: "submission.adjusted",
          entity: "submission",
          entityId: s.id,
          details: { code: s.code, module: s.module, branch, from: before, to: after, reason, role: user.role, ...(toRm ? { movedTo: "pending_regional_manager" } : {}), ...(changed.length ? { lines: changed } : {}) },
        },
        tx,
      );
      return { ok: true as const, code: s.code, before, after, toRm };
    });
    if (!result.ok) return result;
    refresh();
    const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    return { ok: true, message: `${result.code}: amount changed from ${inr(result.before)} to ${inr(result.after)}.${result.toRm ? " An item is now over its limit, so the Regional Manager decides this claim." : ""}` };
  } catch (e) {
    return fail(e);
  }
}

/* ------------------------------------------------------------------ */
/* Resubmit permissions                                               */
/* ------------------------------------------------------------------ */

export async function requestResubmitAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireActionUser(ROLES.branch);
    const parsed = z
      .object({ module: z.enum(["petty_cash", "rent"]), reason: reasonSchema })
      .safeParse(Object.fromEntries(formData));
    if (!parsed.success) return fromZod(parsed.error, { reason: String(formData.get("reason") ?? "") });
    const { module, reason } = parsed.data;

    const lock = await getSubmissionLock(user.id, module);
    if (lock.canSubmit) return { ok: false, message: "You can already submit this month. No permission needed." };
    if (lock.permission === "pending") return { ok: false, message: "A request is already pending Head Office approval." };

    const [row] = await db
      .insert(resubmitRequests)
      .values({ branchUserId: user.id, module, monthKey: lock.monthKey, reason })
      .returning({ id: resubmitRequests.id });
    await audit({ actor: user, action: "resubmit.requested", entity: "resubmit_request", entityId: row!.id, details: { module, monthKey: lock.monthKey, reason } });
    refresh();
    return { ok: true, message: `Request sent to Head Office for ${MODULE_LABEL[module]} (${formatMonthKey(lock.monthKey)}).` };
  } catch (e) {
    return fail(e);
  }
}

export async function reviewResubmitAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireActionUser(ROLES.reviewersHo);
    const parsed = z
      .object({ requestId: z.uuid(), decision: z.enum(["approve", "reject"]), remarks: remarksSchema.optional() })
      .refine((v) => v.decision === "approve" || (v.remarks && v.remarks.length >= 3), { message: "Please enter remarks explaining the rejection.", path: ["remarks"] })
      .safeParse(Object.fromEntries(formData));
    if (!parsed.success) return fromZod(parsed.error);
    const { requestId, decision, remarks } = parsed.data;
    const [row] = await db
      .update(resubmitRequests)
      .set({ status: decision === "approve" ? "approved" : "rejected", reviewedById: user.id, reviewedAt: new Date(), remarks: remarks || null })
      .where(and(eq(resubmitRequests.id, requestId), eq(resubmitRequests.status, "pending"), inArray(resubmitRequests.module, userModules(user))))
      .returning({ id: resubmitRequests.id, module: resubmitRequests.module, monthKey: resubmitRequests.monthKey, branchUserId: resubmitRequests.branchUserId, reason: resubmitRequests.reason, forAgreement: resubmitRequests.forAgreement });
    if (!row) return { ok: false, message: "This request was already reviewed." };
    const branchName = (await usernamesByIds([row.branchUserId])).get(row.branchUserId);
    await audit({
      actor: user,
      action: `resubmit.${decision}`,
      entity: "resubmit_request",
      entityId: requestId,
      details: { branch: branchName, module: row.module, agreement: row.forAgreement || undefined, monthKey: row.monthKey, reason: row.reason, remarks },
    });
    refresh();
    return { ok: true, message: `Resubmit permission ${decision === "approve" ? "approved" : "rejected"}.` };
  } catch (e) {
    return fail(e);
  }
}

/* ------------------------------------------------------------------ */
/* Notifications                                                      */
/* ------------------------------------------------------------------ */

export async function acknowledgeNotificationsAction(): Promise<ActionState> {
  try {
    const user = await requireActionUser(["branch", "area_manager", "regional_manager"]);
    if (user.role === "branch") {
      await db.update(submissions).set({ branchNotified: true }).where(and(eq(submissions.branchUserId, user.id), eq(submissions.branchNotified, false)));
    } else if (user.role === "regional_manager") {
      await db.update(submissions).set({ rmNotified: true }).where(and(eq(submissions.rmReviewerId, user.id), eq(submissions.rmNotified, false)));
    } else {
      const ids = await mappedBranchIds(user);
      if (ids.length) {
        await db.update(submissions).set({ amNotified: true }).where(and(inArray(submissions.branchUserId, ids), eq(submissions.amNotified, false)));
      }
    }
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/* ------------------------------------------------------------------ */
/* Super Admin corrections                                            */
/* ------------------------------------------------------------------ */

/**
 * Super Admin: undo a decision made by mistake. The claim goes back one stage and the right
 * person decides again. The reason is kept in the audit log and shown on the claim's timeline.
 */
export async function reopenSubmissionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireActionUser(["admin"]);
    const parsed = z.object({ submissionId: z.uuid(), reason: reasonSchema }).safeParse(Object.fromEntries(formData));
    if (!parsed.success) return fromZod(parsed.error, { reason: String(formData.get("reason") ?? "") });
    const { submissionId, reason } = parsed.data;

    const [s] = await db.select().from(submissions).where(eq(submissions.id, submissionId));
    if (!s) return { ok: false, message: "This claim no longer exists." };
    const from = s.status;
    const to = reopenTarget(from, s.needsRm);
    if (!to) return { ok: false, message: "This claim is already waiting for its first review. There is no decision to undo." };

    // A rejected claim may already have been replaced by a resubmission for the same month.
    if (isRejected(from)) {
      const [newer] = await db
        .select({ code: submissions.code })
        .from(submissions)
        .where(
          and(
            eq(submissions.branchUserId, s.branchUserId),
            eq(submissions.module, s.module),
            eq(submissions.monthKey, s.monthKey),
            // Postgres keeps microseconds and JavaScript does not, so a claim can look newer than itself.
            ne(submissions.id, s.id),
            sql`${submissions.createdAt} > ${s.createdAt}`,
          ),
        )
        .limit(1);
      if (newer) return { ok: false, message: `The branch already resubmitted this month as ${newer.code}. Delete that claim first if this one should stand instead.` };
    }

    const clear =
      to === "pending_head_office"
        ? { hoReviewerId: null, hoRemarks: null, hoReviewedAt: null, amNotified: true, rmNotified: true }
        : {
            amReviewerId: null,
            amRemarks: null,
            amReviewedAt: null,
            rmReviewerId: null,
            rmRemarks: null,
            rmReviewedAt: null,
            hoReviewerId: null,
            hoRemarks: null,
            hoReviewedAt: null,
            amNotified: true,
            rmNotified: true,
          };
    const [row] = await db
      .update(submissions)
      .set({ status: to, ...clear, branchNotified: true, updatedAt: sql`now()` })
      // Only if nobody acted on it in the meantime.
      .where(and(eq(submissions.id, submissionId), eq(submissions.status, from)))
      .returning({ code: submissions.code });
    if (!row) return { ok: false, message: "This claim changed while you were looking at it. Refresh to see the latest." };

    const branchName = (await usernamesByIds([s.branchUserId])).get(s.branchUserId);
    await audit({
      actor: user,
      action: "submission.reopened",
      entity: "submission",
      entityId: submissionId,
      details: { code: s.code, module: s.module, branch: branchName, amount: s.amount, from, status: to, reason },
    });
    refresh();
    return { ok: true, message: `${s.code} is back to ${SUBMISSION_STATUS_LABEL[to]}.` };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Super Admin: delete a claim for good, with its lines and bills. The audit log keeps what it was
 * and why it was deleted. The branch can then submit that month again.
 */
export async function deleteSubmissionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireActionUser(["admin"]);
    const parsed = z
      .object({ submissionId: z.uuid(), reason: reasonSchema, confirm: z.string().trim() })
      .safeParse(Object.fromEntries(formData));
    const values = { reason: String(formData.get("reason") ?? ""), confirm: String(formData.get("confirm") ?? "") };
    if (!parsed.success) return fromZod(parsed.error, values);
    const { submissionId, reason, confirm } = parsed.data;

    const [s] = await db.select().from(submissions).where(eq(submissions.id, submissionId));
    if (!s) return { ok: false, message: "This claim was already deleted." };
    if (confirm.toUpperCase() !== s.code.toUpperCase()) return { ok: false, message: `Type ${s.code} to confirm.`, fieldErrors: { confirm: `Type ${s.code} to confirm.` }, values };

    const files = await db.select({ key: attachments.storageKey }).from(attachments).where(eq(attachments.submissionId, submissionId));
    // Lines and attachment rows go with it (on delete cascade).
    const gone = await db.delete(submissions).where(eq(submissions.id, submissionId)).returning({ id: submissions.id });
    if (!gone.length) return { ok: false, message: "This claim was already deleted." };
    await deleteStored(files.map((f) => f.key)).catch((e) => console.error("Could not delete stored bills", e));

    const branchName = (await usernamesByIds([s.branchUserId])).get(s.branchUserId);
    await audit({
      actor: user,
      action: "submission.deleted",
      entity: "submission",
      entityId: submissionId,
      details: { code: s.code, module: s.module, branch: branchName, monthKey: s.monthKey, amount: s.amount, status: s.status, files: files.length, reason },
    });
    refresh();
    return { ok: true, message: `${s.code} deleted.` };
  } catch (e) {
    return fail(e);
  }
}
