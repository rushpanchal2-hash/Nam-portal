import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { branchMappings, submissions, users, type Module } from "@/db/schema";
import { MODULE_LABEL } from "@/lib/constants";
import { decryptField } from "@/lib/crypto";
import { formatDate, formatMonthKey } from "@/lib/format";
import { buildXlsx } from "@/lib/xlsx";
import { periodLabel, periodSlug, type Period } from "@/lib/period";
import { periodWhere } from "@/lib/period-sql";

const branch = alias(users, "branch");
const am = alias(users, "am");

export async function approvedReportRows(module: Module, period: Period) {
  const rows = await db
    .select({
      createdAt: submissions.createdAt,
      code: submissions.code,
      monthKey: submissions.monthKey,
      branchName: branch.username,
      areaManagerName: am.username,
      beneficiaryName: submissions.beneficiaryName,
      ownerName: submissions.ownerName,
      accountName: submissions.accountName,
      accountNumberEnc: submissions.accountNumberEnc,
      ifscCode: submissions.ifscCode,
      bankName: submissions.bankName,
      amount: submissions.amount,
    })
    .from(submissions)
    .innerJoin(branch, eq(branch.id, submissions.branchUserId))
    .leftJoin(branchMappings, eq(branchMappings.branchUserId, submissions.branchUserId))
    .leftJoin(am, eq(am.id, branchMappings.areaManagerId))
    .where(and(eq(submissions.module, module), periodWhere(submissions.monthKey, period), eq(submissions.status, "approved")))
    .orderBy(asc(submissions.createdAt));
  return rows.map(({ accountNumberEnc, ...r }) => {
    let accountNumber = "";
    try {
      accountNumber = decryptField(accountNumberEnc);
    } catch {
      accountNumber = "(unreadable)";
    }
    return { ...r, accountNumber };
  });
}

/** Neutralise spreadsheet formula injection (=, +, -, @ at the start of a cell). */
function safe(v: string | null | undefined) {
  const s = v ?? "";
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export async function buildApprovedReportXlsx(module: Module, period: Period) {
  const rows = await approvedReportRows(module, period);
  const total = rows.reduce((a, r) => a + Number(r.amount), 0);
  const title = `Arman Financial Services Limited · Approved ${MODULE_LABEL[module]} Report (${periodLabel(period)})`;
  const rent = module === "rent";
  // The Owner column exists only for Rent; Petty Cash has no owner, so the column is left out.
  const header = [
    "Sr. No.", "Date", "Unique Code", "Claim Month", "Branch", "Area Manager", "Beneficiary",
    ...(rent ? ["Owner"] : []), "Account Name", "Account Number", "IFSC Code", "Bank Name", "Amount (₹)",
  ];
  const n = header.length;
  const lastCol = String.fromCharCode(64 + n);

  const buffer = buildXlsx(
    {
      name: `${MODULE_LABEL[module]} ${periodSlug(period)}`.slice(0, 31),
      freezeRows: 3,
      merges: [`A1:${lastCol}1`],
      widths: [8, 12, 13, 15, 18, 18, 24, ...(rent ? [20] : []), 24, 20, 14, 24, 14],
      columnStyles: { [n - 4]: "text", [n - 1]: "money" }, // account number keeps leading zeros
      rows: [
        [{ v: title, s: "title" }],
        [],
        header.map((h) => ({ v: h, s: "header" as const })),
        ...rows.map((r, i) => [
          i + 1,
          formatDate(r.createdAt),
          r.code,
          formatMonthKey(r.monthKey),
          safe(r.branchName),
          r.areaManagerName ? safe(r.areaManagerName) : "Not mapped",
          safe(r.beneficiaryName),
          ...(rent ? [safe(r.ownerName)] : []),
          safe(r.accountName),
          r.accountNumber,
          r.ifscCode,
          safe(r.bankName),
          Number(r.amount),
        ]),
        [...Array<null>(n - 2).fill(null), { v: "Total Approved", s: "boldText" }, { v: total, s: "boldMoney" }],
      ],
    },
    { creator: "Arman Financial Services Limited", title },
  );
  return { buffer, count: rows.length };
}

/** Count and total of approved entries per module for a period (report preview). */
export async function approvedSummary(period: Period) {

  const rows = await db
    .select({ module: submissions.module, n: sql<number>`count(*)::int`, total: sql<string>`coalesce(sum(${submissions.amount}),0)` })
    .from(submissions)
    .where(and(periodWhere(submissions.monthKey, period), eq(submissions.status, "approved")))
    .groupBy(submissions.module);
  return Object.fromEntries(rows.map((r) => [r.module, { n: r.n, total: Number(r.total) }])) as Partial<Record<Module, { n: number; total: number }>>;
}
