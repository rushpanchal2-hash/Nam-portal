"use server";

import { refresh } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { pettyCashLimits } from "@/db/schema";
import { canUseModule } from "@/lib/access";
import type { ActionState } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { PETTY_CASH_GROUPS } from "@/lib/constants";
import { AuthError, requireActionUser, ROLES } from "@/lib/dal";
import { DEFAULT_LIMIT_KEY, itemKey } from "@/lib/review";
import { getLimits, type LimitChange } from "./limits";

const KNOWN = new Set<string>([DEFAULT_LIMIT_KEY, ...PETTY_CASH_GROUPS.flatMap((g) => g.subHeads.map((s) => itemKey(g.head, s)))]);

const limitsSchema = z
  .array(z.object({ key: z.string().refine((k) => KNOWN.has(k)), amount: z.number().min(0).max(10_000_000).nullable() }))
  .min(1)
  .max(KNOWN.size);

/** Head Office sets, changes or clears (null) item limits. They apply to claims submitted from now on. */
export async function saveLimitsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActionUser(ROLES.managers);
    if (!canUseModule(actor, "petty_cash")) return { ok: false, message: "You do not handle Petty Cash." };
    let raw: unknown;
    try {
      raw = JSON.parse(String(formData.get("limits") ?? "[]"));
    } catch {
      raw = null;
    }
    const parsed = limitsSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, message: "Check the limits: each one must be a number from 0 to 1,00,00,000." };

    const changes = await db.transaction(async (tx) => {
      // One save at a time, so the log always shows the true old amount.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('petty_cash_limits', 0))`);
      const current = await getLimits(tx);
      const list: LimitChange[] = [];
      for (const { key, amount } of parsed.data) {
        const from = current.get(key) ?? null;
        const to = amount === null ? null : Math.round(amount * 100) / 100;
        if (from === to) continue;
        if (to === null) await tx.delete(pettyCashLimits).where(eq(pettyCashLimits.itemKey, key));
        else
          await tx
            .insert(pettyCashLimits)
            .values({ itemKey: key, amount: to.toFixed(2), updatedById: actor.id })
            .onConflictDoUpdate({ target: pettyCashLimits.itemKey, set: { amount: to.toFixed(2), updatedById: actor.id, updatedAt: sql`now()` } });
        list.push({ key, from, to });
      }
      if (list.length) await audit({ actor, action: "limit.changed", entity: "petty_cash_limit", details: { role: actor.role, changes: list } }, tx);
      return list;
    });
    if (!changes.length) return { ok: true, message: "Nothing changed." };
    refresh();
    return { ok: true, message: `${changes.length} ${changes.length === 1 ? "limit" : "limits"} updated. New claims use ${changes.length === 1 ? "it" : "them"} from now on.` };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, message: e.message };
    console.error(e);
    return { ok: false, message: "Something went wrong. Please try again." };
  }
}
