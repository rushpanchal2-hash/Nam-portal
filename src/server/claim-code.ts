import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { submissions, type Module } from "@/db/schema";

/** Module part of a claim code. */
export const CODE_MODULE: Record<Module, string> = { petty_cash: "PA", rent: "RENT" };

/**
 * Code part for the branch. Usernames carry the official branch code before the dash
 * ("B0351-Bayad" -> "B0351"), so every branch gets its own series. Usernames without a dash keep
 * the old first-3-characters prefix ("Bayad" -> "BAY"), so their earlier codes still line up.
 */
export function branchPrefix(username: string): string {
  const dash = username.indexOf("-");
  if (dash > 0) {
    const code = username.slice(0, dash).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code) return code.slice(0, 20);
  }
  const clean = username.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return (clean.slice(0, 3) || "BR").padEnd(3, "X");
}

/**
 * Next claim code for a branch and module, for example B0351-PA-000001 or B0351-RENT-000001.
 * Numbers run per prefix and module. A transaction-scoped lock on the prefix stops two
 * branches that share the same first 3 letters from taking the same number at once.
 */
export async function nextClaimCode(tx: Tx, username: string, module: Module): Promise<string> {
  const prefix = `${branchPrefix(username)}-${CODE_MODULE[module]}-`;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`claim-code:${prefix}`}, 0))`);
  const [row] = await tx
    .select({ n: sql<number>`coalesce(max(substring(${submissions.code} from ${prefix.length + 1}::int)::int), 0)::int` })
    .from(submissions)
    .where(sql`${submissions.code} ~ ${`^${prefix}[0-9]{6}$`}`);
  return `${prefix}${String((row?.n ?? 0) + 1).padStart(6, "0")}`;
}
