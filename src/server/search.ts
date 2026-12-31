"use server";

import { and, asc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@/db";
import { branchMappings, pettyCashItems, submissions, users, type Module, type Role, type SubmissionStatus, type UserStatus } from "@/db/schema";
import { userModules } from "@/lib/access";
import { getCurrentUser } from "@/lib/dal";
import { isFieldRole } from "@/lib/review";
import { getHistory, mappedBranchIds } from "./branch-scope";

export type PaletteClaim = {
  id: string;
  code: string;
  module: Module;
  status: SubmissionStatus;
  amount: string;
  branchName: string;
  beneficiaryName: string | null;
  ownerName: string | null;
  employeeCode: string | null;
  monthKey: string;
};
export type PaletteUser = { id: string; username: string; email: string; role: Role; status: UserStatus };
export type PaletteBranch = { id: string; username: string; am: string | null; status: UserStatus; claims: number };
export type PaletteHead = { head: string; claims: number; total: number };
export type PaletteResults = { claims: PaletteClaim[]; users: PaletteUser[]; branches: PaletteBranch[]; heads: PaletteHead[] };

const EMPTY: PaletteResults = { claims: [], users: [], branches: [], heads: [] };

/**
 * Live search for the command palette, everything the user may see in one call:
 * - claims (code, branch, beneficiary, owner, employee code, designation, bank, IFSC, account last 4,
 *   expense head, exact amount), only those the user may open;
 * - branches (name or its Area Manager's name): all for Head Office and Super Admin, mapped ones for an AM or RM;
 * - Petty Cash expense heads, with how many visible claims use them;
 * - people (Head Office and Super Admin only).
 */
export async function paletteSearch(raw: string): Promise<PaletteResults> {
  const q = z.string().trim().min(1).max(80).safeParse(raw);
  if (!q.success) return EMPTY;
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || user.role === "pending") return EMPTY;

  const overall = user.role === "head_office" || user.role === "admin";
  const like = `%${q.data.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const am = alias(users, "am");
  const mapped = await mappedBranchIds(user);

  // Which branches' expense heads this user may count: a branch its own, an AM or RM the ones under them, HO all.
  const headScope =
    user.role === "branch"
      ? eq(submissions.branchUserId, user.id)
      : isFieldRole(user.role)
        ? mapped.length
          ? inArray(submissions.branchUserId, mapped)
          : sql`false`
        : inArray(submissions.module, userModules(user));

  const [claims, people, branches, heads] = await Promise.all([
    getHistory(user, { q: q.data }, 7, "visible"),
    overall
      ? db
          .select({ id: users.id, username: users.username, email: users.email, role: users.role, status: users.status })
          .from(users)
          .where(and(ne(users.role, "branch"), or(ilike(users.username, like), ilike(users.email, like))))
          .orderBy(asc(users.usernameLower))
          .limit(5)
      : Promise.resolve([]),
    overall || mapped.length
      ? db
          .select({
            id: users.id,
            username: users.username,
            am: am.username,
            status: users.status,
            // Only claims in the modules this user handles (a Petty Cash-only reviewer never counts Rent).
            claims: sql<number>`(select count(*)::int from ${submissions} s where s.branch_user_id = ${users.id} and s.module = any(${sql.raw(`array[${userModules(user).map((m) => `'${m}'`).join(",")}]::afsl.module[]`)}))`,
          })
          .from(users)
          .leftJoin(branchMappings, eq(branchMappings.branchUserId, users.id))
          .leftJoin(am, eq(am.id, branchMappings.areaManagerId))
          .where(
            and(
              eq(users.role, "branch"),
              overall ? undefined : inArray(users.id, mapped),
              or(ilike(users.username, like), ilike(users.email, like), ilike(am.username, like)),
            ),
          )
          .orderBy(sql`case when ${users.usernameLower} like ${q.data.toLowerCase() + "%"} then 0 else 1 end`, asc(users.usernameLower))
          .limit(6)
      : Promise.resolve([]),
    q.data.length >= 3 && !/^[\dâ‚¹,.\s]+$/.test(q.data)
      ? db
          .select({
            head: pettyCashItems.headOfAccount,
            claims: sql<number>`count(distinct ${submissions.id})::int`,
            total: sql<string>`sum(${pettyCashItems.total})`,
          })
          .from(pettyCashItems)
          .innerJoin(submissions, eq(submissions.id, pettyCashItems.submissionId))
          .where(and(ilike(pettyCashItems.headOfAccount, like), headScope))
          .groupBy(pettyCashItems.headOfAccount)
          .orderBy(sql`count(*) desc`)
          .limit(4)
      : Promise.resolve([]),
  ]);

  return {
    claims: claims.map((c) => ({
      id: c.id,
      code: c.code,
      module: c.module,
      status: c.status,
      amount: String(c.amount),
      branchName: c.branchName,
      beneficiaryName: c.beneficiaryName,
      ownerName: c.ownerName,
      employeeCode: c.employeeCode,
      monthKey: c.monthKey,
    })),
    users: people,
    branches,
    heads: heads.map((h) => ({ head: h.head, claims: h.claims, total: Number(h.total) })),
  };
}

