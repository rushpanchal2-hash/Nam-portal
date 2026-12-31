import { z } from "zod";

export const INR_DENOMINATIONS = [
  { key: "denom500", label: "₹500", value: 500 },
  { key: "denom200", label: "₹200", value: 200 },
  { key: "denom100", label: "₹100", value: 100 },
  { key: "denom50", label: "₹50", value: 50 },
  { key: "denom20", label: "₹20", value: 20 },
  { key: "denom10", label: "₹10", value: 10 },
  { key: "denom5", label: "₹5", value: 5 },
  { key: "denom2", label: "₹2", value: 2 },
  { key: "denom1", label: "₹1", value: 1 },
] as const;

export const MAX_RECEIPT_BYTES = 200 * 1024; // 200 KB per file
export const ALLOWED_RECEIPT_MIME = new Set([
  "image/jpeg",
  "image/png",
  "application/pdf",
]);

export interface DenominationCounts {
  denom500: number;
  denom200: number;
  denom100: number;
  denom50: number;
  denom20: number;
  denom10: number;
  denom5: number;
  denom2: number;
  denom1: number;
}

export function calculateDenominationTotal(counts: DenominationCounts): number {
  return (
    counts.denom500 * 500 +
    counts.denom200 * 200 +
    counts.denom100 * 100 +
    counts.denom50 * 50 +
    counts.denom20 * 20 +
    counts.denom10 * 10 +
    counts.denom5 * 5 +
    counts.denom2 * 2 +
    counts.denom1 * 1
  );
}

const nonNegInt = z.coerce.number().int().min(0).max(1_000_000);

export const closingEntrySchema = z
  .object({
    branchId: z.string().uuid(),
    closingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
    collectionAmount: z.coerce.number().min(0).max(999_999_999.99),
    denom500: nonNegInt.default(0),
    denom200: nonNegInt.default(0),
    denom100: nonNegInt.default(0),
    denom50: nonNegInt.default(0),
    denom20: nonNegInt.default(0),
    denom10: nonNegInt.default(0),
    denom5: nonNegInt.default(0),
    denom2: nonNegInt.default(0),
    denom1: nonNegInt.default(0),
    remarks: z.string().trim().max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    const total = calculateDenominationTotal(data);
    if (Math.abs(total - data.collectionAmount) > 0.009) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["denom500"],
        message: `Denomination total (₹${total.toLocaleString("en-IN")}) must match daily collection amount (₹${data.collectionAmount.toLocaleString("en-IN")}).`,
      });
    }
  });

export function validateReceiptFiles(
  files: Array<{ name: string; type: string; size: number }>,
): { ok: true } | { ok: false; error: string } {
  if (!files || files.length < 1) {
    return { ok: false, error: "At least 1 receipt file is required." };
  }
  for (const file of files) {
    if (!ALLOWED_RECEIPT_MIME.has(file.type)) {
      return {
        ok: false,
        error: `Unsupported format for "${file.name}". Only JPG, PNG, and PDF are allowed.`,
      };
    }
    if (file.size <= 0 || file.size > MAX_RECEIPT_BYTES) {
      return {
        ok: false,
        error: `"${file.name}" exceeds the 200 KB per-file limit.`,
      };
    }
  }
  return { ok: true };
}

export function canMutateClosing(status: "pending_area_manager" | "approved" | "rejected"): boolean {
  return status !== "approved";
}
