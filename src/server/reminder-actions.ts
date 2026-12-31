"use server";

import { refresh } from "next/cache";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { reminders, submissions, users, type Module } from "@/db/schema";
import { userModules } from "@/lib/access";
import type { ActionState } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { AuthError, requireActionUser, ROLES } from "@/lib/dal";
import { formatMonthKey } from "@/lib/format";
import { isFieldRole } from "@/lib/review";
import { mappedBranchIds } from "./branch-scope";

function fail(e: unknown): ActionState {
  if (e instanceof AuthError) return { ok: false, message: e.message };
  console.error(e);
  return { ok: false, message: "Something went wrong. Please try again." };
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
/** One reminder per branch, module and month every few hours is plenty. */
const QUIET_HOURS = 6;

/**
 * Area or Regional Manager (own branches) or Head Office and Super Admin (modules they handle): remind branches
 * that have not submitted for a month. Branches that already submitted, or were reminded in the
 * last few hours, are skipped.
 */
export async function sendRemindersAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireActionUser(ROLES.reviewers);
    const parsed = z
      .object({ monthKey: z.string().regex(MONTH), branchIds: z.array(z.uuid()).min(1).max(500) })
      .safeParse({ monthKey: formData.get("monthKey"), branchIds: String(formData.get("branchIds") ?? "").split(",").filter(Boolean) });
    if (!parsed.success) return { ok: false, message: "Invalid request." };
    const { monthKey } = parsed.data;
    let branchIds = [...new Set(parsed.data.branchIds)];

    if (isFieldRole(user.role)) {
      const mine = new Set(await mappedBranchIds(user));
      branchIds = branchIds.filter((id) => mine.has(id));
    }
    const branches = branchIds.length
      ? await db
          .select({ id: users.id, username: users.username })
          .from(users)
          .where(and(inArray(users.id, branchIds), eq(users.role, "branch"), eq(users.status, "approved")))
      : [];
    if (!branches.length) return { ok: false, message: "None of those branches can be reminded." };
    const ids = branches.map((b) => b.id);
    const modules = userModules(user);

    const [filed, recent] = await Promise.all([
      db
        .select({ b: submissions.branchUserId, m: submissions.module })
        .from(submissions)
        .where(and(inArray(submissions.branchUserId, ids), eq(submissions.monthKey, monthKey), inArray(submissions.module, modules))),
      db
        .select({ b: reminders.branchUserId, m: reminders.module })
        .from(reminders)
        .where(
          and(
            inArray(reminders.branchUserId, ids),
            eq(reminders.monthKey, monthKey),
            gt(reminders.createdAt, sql`now() - make_interval(hours => ${QUIET_HOURS})`),
          ),
        ),
    ]);
    const skip = new Set([...filed, ...recent].map((r) => `${r.b}|${r.m}`));
    const rows: { branchUserId: string; module: Module; monthKey: string; sentById: string; sentByName: string }[] = [];
    for (const b of branches)
      for (const m of modules) if (!skip.has(`${b.id}|${m}`)) rows.push({ branchUserId: b.id, module: m, monthKey, sentById: user.id, sentByName: user.username });

    const month = formatMonthKey(monthKey);
    if (!rows.length) return { ok: true, message: `Nothing to send. They already submitted ${month}, or were reminded in the last ${QUIET_HOURS} hours.` };

    await db.insert(reminders).values(rows);
    const reached = new Set(rows.map((r) => r.branchUserId));
    const names = branches.filter((b) => reached.has(b.id)).map((b) => b.username);
    await audit({ actor: user, action: "reminder.sent", entity: "reminder", details: { monthKey, branches: names, count: names.length } });
    refresh();
    return { ok: true, message: `Reminder sent to ${names.length} ${names.length === 1 ? "branch" : "branches"} for ${month}.`, data: { sent: [...reached] } };
  } catch (e) {
    return fail(e);
  }
}

/** Branch: hide the reminders currently shown. */
export async function dismissRemindersAction(): Promise<ActionState> {
  try {
    const user = await requireActionUser(["branch"]);
    await db.update(reminders).set({ seenAt: new Date() }).where(and(eq(reminders.branchUserId, user.id), isNull(reminders.seenAt)));
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

