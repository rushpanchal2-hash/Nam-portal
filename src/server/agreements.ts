import "server-only";
import { and, asc, desc, eq, ilike, inArray, isNull, ne, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { branchMappings, rentAgreements, resubmitRequests, users } from "@/db/schema";
import { canUseModule } from "@/lib/access";
import { AGREEMENT_STATE_LABEL } from "@/lib/constants";
import type { SearchParams } from "@/lib/filters";
import { formatDateTime, monthKeyOf, todayKey } from "@/lib/format";
import { isFieldRole } from "@/lib/review";
import type { SessionUser } from "@/lib/session";
import { buildXlsx, dateCell } from "@/lib/xlsx";
import { mappedBranchIds } from "./submissions";

export type AgreementState = keyof typeof AGREEMENT_STATE_LABEL;

const branch = alias(users, "branch");
const uploader = alias(users, "uploader");
const reviewer = alias(users, "reviewer");

/** The latest approved agreement of a branch is in force; approving a newer one replaces it. */
function stateSql(): SQL<AgreementState> {
  const today = todayKey();
  return sql<AgreementState>`case
    when ${rentAgreements.status} <> 'approved' then ${rentAgreements.status}
    when exists (select 1 from afsl.rent_agreements n where n.branch_user_id = ${rentAgreements.branchUserId} and n.status = 'approved' and n.created_at > ${rentAgreements.createdAt}) then 'replaced'
    when ${rentAgreements.expiresOn} < ${today}::date then 'expired'
    when to_char(${rentAgreements.expiresOn}, 'YYYY-MM') = ${today.slice(0, 7)} then 'expiring'
    else 'active' end`;
}

function agreementQuery() {
  return db
    .select({
      id: rentAgreements.id,
      branchId: rentAgreements.branchUserId,
      branchName: branch.username,
      state: stateSql(),
      periodMonths: rentAgreements.periodMonths,
      expiresOn: rentAgreements.expiresOn,
      fileName: rentAgreements.originalName,
      uploadedBy: uploader.username,
      createdAt: rentAgreements.createdAt,
      reviewer: reviewer.username,
      reviewedAt: rentAgreements.reviewedAt,
      remarks: rentAgreements.remarks,
    })
    .from(rentAgreements)
    .innerJoin(branch, eq(branch.id, rentAgreements.branchUserId))
    .leftJoin(uploader, eq(uploader.id, rentAgreements.uploadedById))
    .leftJoin(reviewer, eq(reviewer.id, rentAgreements.reviewerId));
}
export type AgreementRow = Awaited<ReturnType<typeof agreementQuery>>[number];

/** Whose agreements a person sees: a branch its own, managers their mapped branches, Head Office all. */
async function scopeWhere(user: SessionUser): Promise<SQL | undefined> {
  if (user.role === "branch") return eq(rentAgreements.branchUserId, user.id);
  if (isFieldRole(user.role)) {
    const ids = await mappedBranchIds(user);
    return ids.length ? inArray(rentAgreements.branchUserId, ids) : sql`false`;
  }
  return (user.role === "head_office" || user.role === "admin") && canUseModule(user, "rent") ? undefined : sql`false`;
}

/* Lists ------------------------------------------------------------------- */

export type AgreementFilters = { q?: string; state?: AgreementState; branchId?: string; clusterId?: string };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** List filters from the URL. Anything invalid is dropped. */
export function parseAgreementFilters(sp: SearchParams): AgreementFilters {
  const f: AgreementFilters = {};
  const q = one(sp.q)?.trim();
  if (q) f.q = q.slice(0, 80);
  const state = one(sp.state);
  if (state && Object.hasOwn(AGREEMENT_STATE_LABEL, state)) f.state = state as AgreementState;
  const b = z.uuid().safeParse(one(sp.branch));
  if (b.success) f.branchId = b.data;
  const c = z.uuid().safeParse(one(sp.cluster));
  if (c.success) f.clusterId = c.data;
  return f;
}

export const AGREEMENT_PAGE_SIZE = 50;

async function listWhere(user: SessionUser, f: AgreementFilters) {
  const conds = [await scopeWhere(user)];
  if (f.q) conds.push(ilike(branch.username, `%${f.q.replace(/[\\%_]/g, (c) => "\\" + c)}%`));
  if (f.state) conds.push(sql`${stateSql()} = ${f.state}`);
  if (f.branchId) conds.push(eq(rentAgreements.branchUserId, f.branchId));
  if (f.clusterId) conds.push(inArray(rentAgreements.branchUserId, db.select({ id: branchMappings.branchUserId }).from(branchMappings).where(eq(branchMappings.areaManagerId, f.clusterId))));
  return and(...conds);
}

/** One page of agreements, newest upload first, with the number of rows behind it. */
export async function getAgreements(user: SessionUser, f: AgreementFilters, wanted = 1) {
  const where = await listWhere(user, f);
  const [total] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(rentAgreements)
    .innerJoin(branch, eq(branch.id, rentAgreements.branchUserId))
    .where(where);
  const count = total?.n ?? 0;
  const pages = Math.max(1, Math.ceil(count / AGREEMENT_PAGE_SIZE));
  const page = Math.min(Math.max(1, wanted), pages);
  const rows = await agreementQuery()
    .where(where)
    .orderBy(desc(rentAgreements.createdAt))
    .limit(AGREEMENT_PAGE_SIZE)
    .offset((page - 1) * AGREEMENT_PAGE_SIZE);
  return { rows, count, page, pages };
}

/** The list as an Excel sheet: every row behind the filters, not only the page on screen. */
export async function buildAgreementsWorkbook(user: SessionUser, f: AgreementFilters) {
  const am = alias(users, "am");
  const [rows, mapped] = await Promise.all([
    agreementQuery()
      .where(await listWhere(user, f))
      .orderBy(asc(branch.usernameLower), desc(rentAgreements.createdAt)),
    db.select({ branchId: branchMappings.branchUserId, name: am.username }).from(branchMappings).innerJoin(am, eq(am.id, branchMappings.areaManagerId)),
  ]);
  const manager = new Map(mapped.map((m) => [m.branchId, m.name]));
  const header = ["Branch", "Area Manager", "Period (months)", "Expiry date", "Status", "Uploaded on", "Uploaded by", "Decided on", "Decided by", "Remarks"];
  const buffer = buildXlsx(
    {
      name: "Rent agreements",
      rows: [
        [{ v: "Rent agreements", s: "title" }],
        [{ v: `${rows.length} ${rows.length === 1 ? "agreement" : "agreements"} · downloaded ${formatDateTime(new Date())}`, s: "note" }],
        [],
        header.map((v) => ({ v, s: "header" as const })),
        ...rows.map((a) => [
          a.branchName,
          manager.get(a.branchId),
          a.periodMonths,
          dateCell(a.expiresOn),
          AGREEMENT_STATE_LABEL[a.state],
          dateCell(todayKey(a.createdAt)),
          a.uploadedBy,
          dateCell(a.reviewedAt && todayKey(a.reviewedAt)),
          a.reviewer,
          a.remarks,
        ]),
      ],
      widths: [28, 22, 16, 14, 20, 14, 28, 14, 24, 48],
      freezeRows: 4,
      columnStyles: { 0: "text", 1: "text", 6: "text", 8: "text", 9: "text" },
    },
    { title: "Rent agreements" },
  );
  return { buffer, count: rows.length };
}

/** Uploads waiting for Head Office, oldest first. */
export async function getAgreementQueue(user: SessionUser) {
  return agreementQuery()
    .where(and(eq(rentAgreements.status, "pending"), await scopeWhere(user)))
    .orderBy(asc(rentAgreements.createdAt));
}

/**
 * Agreements that expire this month or already have, for the branch and Head Office. Left out once
 * a renewed one is waiting for approval, since the branch has done its part.
 */
export async function getExpiringAgreements(user: SessionUser) {
  if (isFieldRole(user.role)) return [];
  return agreementQuery()
    .where(
      and(
        await scopeWhere(user),
        eq(branch.status, "approved"),
        sql`${stateSql()} in ('expiring', 'expired')`,
        sql`not exists (select 1 from afsl.rent_agreements p where p.branch_user_id = ${rentAgreements.branchUserId} and p.status = 'pending')`,
      ),
    )
    .orderBy(asc(rentAgreements.expiresOn));
}

/* Uploads ----------------------------------------------------------------- */

export type AgreementLock = {
  canUpload: boolean;
  /** The approved permission this upload would use, when the month already has one. */
  permissionId: string | null;
  /** Where the branch's last request stands, when it can't upload. */
  permission: "none" | "pending" | "rejected";
  remarks: string | null;
  /** This month's upload is still with Head Office. */
  waiting: boolean;
};

/**
 * One upload per branch per month, whoever uploads it. A rejected one does not count, and Head Office
 * can allow one more.
 */
export async function getAgreementLock(branchUserId: string, q: Tx | typeof db = db): Promise<AgreementLock> {
  const monthKey = monthKeyOf(new Date());
  const open = { canUpload: true, permissionId: null, permission: "none", remarks: null, waiting: false } as const;
  const uploads = await q
    .select({ status: rentAgreements.status })
    .from(rentAgreements)
    .where(and(eq(rentAgreements.branchUserId, branchUserId), eq(rentAgreements.monthKey, monthKey), ne(rentAgreements.status, "rejected")));
  if (!uploads.length) return open;

  const requests = await q
    .select()
    .from(resubmitRequests)
    .where(and(eq(resubmitRequests.branchUserId, branchUserId), eq(resubmitRequests.forAgreement, true), eq(resubmitRequests.monthKey, monthKey)))
    .orderBy(desc(resubmitRequests.createdAt));
  const allowed = requests.find((r) => r.status === "approved" && !r.usedAt);
  if (allowed) return { ...open, permissionId: allowed.id };
  const latest = requests[0];
  return {
    canUpload: false,
    permissionId: null,
    permission: latest && latest.status !== "approved" ? latest.status : "none",
    remarks: latest?.status === "rejected" ? latest.remarks : null,
    waiting: uploads.some((u) => u.status === "pending"),
  };
}

/** Branches Head Office can upload for, and whether each already has this month's upload. */
export async function branchesForUpload() {
  const monthKey = monthKeyOf(new Date());
  const [list, done, allowed] = await Promise.all([
    db
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(and(eq(users.role, "branch"), eq(users.status, "approved")))
      .orderBy(asc(users.usernameLower)),
    db
      .select({ id: rentAgreements.branchUserId })
      .from(rentAgreements)
      .where(and(eq(rentAgreements.monthKey, monthKey), ne(rentAgreements.status, "rejected"))),
    db
      .select({ id: resubmitRequests.branchUserId })
      .from(resubmitRequests)
      .where(and(eq(resubmitRequests.forAgreement, true), eq(resubmitRequests.monthKey, monthKey), eq(resubmitRequests.status, "approved"), isNull(resubmitRequests.usedAt))),
  ]);
  const used = new Set(done.map((d) => d.id));
  for (const a of allowed) used.delete(a.id);
  return list.map((b) => ({ ...b, used: used.has(b.id) }));
}
