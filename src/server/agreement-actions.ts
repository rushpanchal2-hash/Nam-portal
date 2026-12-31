"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { rentAgreements, resubmitRequests, users } from "@/db/schema";
import { canUseModule } from "@/lib/access";
import { fromZod, type ActionState } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { MAX_AGREEMENT_BYTES } from "@/lib/constants";
import { AuthError, requireActionUser, ROLES } from "@/lib/dal";
import { flash } from "@/lib/flash";
import { formatMonthKey, monthKeyOf } from "@/lib/format";
import { adoptUpload, deleteStored, storeUpload, UploadError, type StoredFile } from "@/lib/storage";
import { agreementSchema, reasonSchema, remarksSchema } from "@/lib/validation";
import { getAgreementLock } from "./agreements";

function fail(e: unknown, values?: Record<string, string>): ActionState {
  if (e instanceof AuthError || e instanceof UploadError) return { ok: false, message: e.message, values };
  console.error(e);
  return { ok: false, message: "Something went wrong. Please try again.", values };
}

/** The one PDF on the form: already in storage ("upload", key|name), or inside the form in local development. */
async function storeAgreement(formData: FormData, folder: string): Promise<StoredFile | null> {
  const direct = formData.getAll("upload").map(String).filter(Boolean);
  const files = formData.getAll("attachments").filter((f): f is File => f instanceof File && f.size > 0);
  if (direct.length + files.length > 1) throw new UploadError("Attach one PDF.");
  let stored: StoredFile;
  if (direct[0]) {
    const i = direct[0].indexOf("|");
    stored = await adoptUpload(i > 0 ? direct[0].slice(0, i) : direct[0], folder, i > 0 ? direct[0].slice(i + 1) : "agreement.pdf", MAX_AGREEMENT_BYTES);
  } else if (files[0]) {
    if (files[0].size > MAX_AGREEMENT_BYTES) throw new UploadError("The agreement must be 1 MB or smaller.");
    stored = await storeUpload(files[0], folder);
  } else return null;
  if (stored.mimeType !== "application/pdf") {
    await deleteStored([stored.storageKey]).catch(() => {});
    throw new UploadError("The agreement must be a PDF file.");
  }
  return stored;
}

async function uploadAgreement(formData: FormData): Promise<ActionState> {
  const values = {
    periodMonths: String(formData.get("periodMonths") ?? ""),
    expiresOn: String(formData.get("expiresOn") ?? ""),
    branchId: String(formData.get("branchId") ?? ""),
  };
  try {
    const user = await requireActionUser(ROLES.agreementUpload);
    if (!canUseModule(user, "rent")) throw new AuthError("You are not allowed to do that.");
    const own = user.role === "branch";
    const parsed = agreementSchema.safeParse(values);
    if (!parsed.success) return fromZod(parsed.error, values);

    // A branch uploads its own; Head Office picks the branch.
    let branch = { id: user.id, username: user.username };
    if (!own) {
      const id = z.uuid().safeParse(values.branchId);
      const [found] = id.success
        ? await db
            .select({ id: users.id, username: users.username })
            .from(users)
            .where(and(eq(users.id, id.data), eq(users.role, "branch"), eq(users.status, "approved")))
        : [];
      if (!found) return { ok: false, message: "Select the branch.", fieldErrors: { branchId: "Select the branch." }, values };
      branch = found;
    }

    const monthKey = monthKeyOf(new Date());
    const used = {
      ok: false,
      message: `${own ? "Your branch" : branch.username} already has a rent agreement uploaded in ${formatMonthKey(monthKey)}. Only one upload is allowed per month.`,
      values,
    };
    if (!(await getAgreementLock(branch.id)).canUpload) return used;

    const stored = await storeAgreement(formData, user.id);
    if (!stored) return { ok: false, message: "Attach the rent agreement PDF.", fieldErrors: { attachments: "Attach the rent agreement PDF." }, values };
    try {
      const saved = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${branch.id}:agreement:${monthKey}`}, 0))`);
        const lock = await getAgreementLock(branch.id, tx);
        if (!lock.canUpload) return false;
        if (lock.permissionId) await tx.update(resubmitRequests).set({ usedAt: new Date() }).where(eq(resubmitRequests.id, lock.permissionId));
        const [row] = await tx
          .insert(rentAgreements)
          .values({
            branchUserId: branch.id,
            monthKey,
            periodMonths: parsed.data.periodMonths,
            expiresOn: parsed.data.expiresOn,
            storageKey: stored.storageKey,
            originalName: stored.originalName,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
            uploadedById: user.id,
            resubmitRequestId: lock.permissionId,
            // Head Office is the approver, so its own upload needs no second approval.
            ...(own ? {} : { status: "approved" as const, reviewerId: user.id, reviewedAt: new Date() }),
          })
          .returning({ id: rentAgreements.id });
        await audit({ actor: user, action: "agreement.uploaded", entity: "agreement", entityId: row!.id, details: { branch: branch.username, ...parsed.data, approved: !own } }, tx);
        return true;
      });
      if (!saved) {
        await deleteStored([stored.storageKey]).catch(() => {});
        return used;
      }
    } catch (e) {
      await deleteStored([stored.storageKey]).catch(() => {});
      throw e;
    }
    if (own) {
      refresh();
      return { ok: true, message: "Sent to Head Office for approval." };
    }
    await flash("success", "Rent agreement uploaded", `Saved for ${branch.username}.`);
    return { ok: true, data: { redirect: "/rent-agreements" } };
  } catch (e) {
    return fail(e, values);
  }
}

/** Head Office goes back to the list. redirect() throws, so it stays outside the try/catch above. */
export async function uploadAgreementAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const r = await uploadAgreement(formData);
  if (r.data?.redirect) redirect("/rent-agreements");
  return r;
}

/** A branch asks for one more upload this month, for example when the wrong agreement was approved. */
export async function requestAgreementUploadAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { reason: String(formData.get("reason") ?? "") };
  try {
    const user = await requireActionUser(ROLES.branch);
    if (!canUseModule(user, "rent")) throw new AuthError("You are not allowed to do that.");
    const parsed = z.object({ reason: reasonSchema }).safeParse(values);
    if (!parsed.success) return fromZod(parsed.error, values);
    const { reason } = parsed.data;
    const monthKey = monthKeyOf(new Date());
    const refused = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${user.id}:agreement:${monthKey}`}, 0))`);
      const lock = await getAgreementLock(user.id, tx);
      if (lock.canUpload) return "You can already upload this month. No permission needed.";
      if (lock.waiting) return "Your agreement is still with Head Office. If it is wrong, ask them to reject it and upload the right one.";
      if (lock.permission === "pending") return "A request is already waiting for Head Office.";
      const [row] = await tx
        .insert(resubmitRequests)
        .values({ branchUserId: user.id, module: "rent", forAgreement: true, monthKey, reason })
        .returning({ id: resubmitRequests.id });
      await audit({ actor: user, action: "resubmit.requested", entity: "resubmit_request", entityId: row!.id, details: { module: "rent", agreement: true, monthKey, reason } }, tx);
      return null;
    });
    if (refused) return { ok: false, message: refused, values };
    refresh();
    return { ok: true, message: `Head Office will decide if you can upload another agreement in ${formatMonthKey(monthKey)}.` };
  } catch (e) {
    return fail(e, values);
  }
}

const reviewSchema = z
  .object({ agreementId: z.uuid(), decision: z.enum(["approve", "reject"]), remarks: remarksSchema.optional() })
  .refine((v) => v.decision === "approve" || (v.remarks && v.remarks.length >= 3), {
    message: "Please enter remarks explaining the rejection.",
    path: ["remarks"],
  });

export async function reviewAgreementAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireActionUser(ROLES.reviewersHo);
    if (!canUseModule(user, "rent")) throw new AuthError("You are not allowed to do that.");
    const parsed = reviewSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return fromZod(parsed.error);
    const { agreementId, decision, remarks } = parsed.data;
    const approve = decision === "approve";
    const branch = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(rentAgreements)
        .set({ status: approve ? "approved" : "rejected", reviewerId: user.id, remarks: remarks || null, reviewedAt: new Date() })
        // Only acts if nobody has decided it in the meantime.
        .where(and(eq(rentAgreements.id, agreementId), eq(rentAgreements.status, "pending")))
        .returning({ branchUserId: rentAgreements.branchUserId, requestId: rentAgreements.resubmitRequestId });
      if (!row) return null;
      // A rejected upload gives its permission back, so the branch can send the corrected one.
      if (!approve && row.requestId) await tx.update(resubmitRequests).set({ usedAt: null }).where(eq(resubmitRequests.id, row.requestId));
      const [b] = await tx.select({ username: users.username }).from(users).where(eq(users.id, row.branchUserId));
      await audit({ actor: user, action: `agreement.${decision}`, entity: "agreement", entityId: agreementId, details: { branch: b!.username, remarks: remarks || undefined } }, tx);
      return b!.username;
    });
    if (!branch) return { ok: false, message: "This agreement was already reviewed. Refresh to see the latest." };
    refresh();
    return { ok: true, message: `Rent agreement of ${branch} ${approve ? "approved" : "rejected"}.` };
  } catch (e) {
    return fail(e);
  }
}
