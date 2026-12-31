"use server";

import { requireActionUser } from "@/lib/dal";
import { ifscSchema } from "@/lib/validation";

export type IfscResult = { valid: boolean; bank?: string; branch?: string; message: string };

/** Server-side lookup so the browser never talks to third parties (keeps CSP strict). */
export async function lookupIfscAction(code: string): Promise<IfscResult> {
  await requireActionUser(["branch"]);
  const parsed = ifscSchema.safeParse(code);
  if (!parsed.success) return { valid: false, message: "IFSC must be 11 characters, e.g. HDFC0001234." };
  try {
    const res = await fetch(`https://ifsc.razorpay.com/${encodeURIComponent(parsed.data)}`, {
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (res.status === 404) return { valid: false, message: "IFSC not found. Please check the code." };
    if (!res.ok) return { valid: true, message: "Format looks valid. Enter the bank name manually." };
    const info = (await res.json()) as { BANK?: string; BRANCH?: string };
    const bank = String(info.BANK ?? "").slice(0, 120);
    return bank
      ? { valid: true, bank, branch: String(info.BRANCH ?? "").slice(0, 120), message: `Verified: ${bank}` }
      : { valid: true, message: "Format looks valid. Enter the bank name manually." };
  } catch {
    return { valid: true, message: "Could not reach the IFSC service. Enter the bank name manually." };
  }
}
