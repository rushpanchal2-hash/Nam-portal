"use server";

import { z } from "zod";
import { ALLOWED_ATTACHMENT_TYPES, ATTACHMENT_LIMITS, type UploadKind } from "@/lib/constants";
import { AuthError, requireActionUser, ROLES } from "@/lib/dal";
import { createUploadSlots, UploadError } from "@/lib/storage";

const itemsSchema = z
  .array(z.object({ name: z.string().max(300), size: z.number().int().positive(), type: z.enum(ALLOWED_ATTACHMENT_TYPES) }))
  .min(1)
  .max(ATTACHMENT_LIMITS.petty_cash.count);

export type UploadSlotsResult = { ok: true; mode: "direct"; slots: { key: string; url: string }[] } | { ok: true; mode: "form" } | { ok: false; message: string };

/** One-time upload URLs in the person's own folder, so files go straight to storage instead of through the form. */
export async function prepareUploadsAction(kind: UploadKind, items: { name: string; size: number; type: string }[]): Promise<UploadSlotsResult> {
  try {
    if (!Object.hasOwn(ATTACHMENT_LIMITS, kind)) return { ok: false, message: "Could not prepare the upload. Please try again." };
    const user = await requireActionUser(kind === "agreement" ? ROLES.agreementUpload : ROLES.branch);
    const limit = ATTACHMENT_LIMITS[kind];
    const parsed = itemsSchema.safeParse(items);
    if (!parsed.success) return { ok: false, message: "Only JPG, PNG, WEBP images or PDF files can be attached." };
    if (parsed.data.some((i) => !(limit.types as readonly string[]).includes(i.type))) return { ok: false, message: "Only a PDF file can be attached." };
    if (parsed.data.length > limit.count) return { ok: false, message: `Attach at most ${limit.count} ${limit.count === 1 ? "file" : "files"}.` };
    const big = parsed.data.find((i) => i.size > limit.bytes);
    if (big) return { ok: false, message: `"${big.name}" is larger than ${kind === "agreement" ? "1 MB" : `${Math.round(limit.bytes / 1024)} KB`}.` };
    const slots = await createUploadSlots(user.id, parsed.data.map((i) => i.type));
    return slots ? { ok: true, mode: "direct", slots } : { ok: true, mode: "form" };
  } catch (e) {
    if (e instanceof AuthError || e instanceof UploadError) return { ok: false, message: e.message };
    console.error(e);
    return { ok: false, message: "Could not prepare the upload. Please try again." };
  }
}
