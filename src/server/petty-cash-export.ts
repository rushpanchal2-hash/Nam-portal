import "server-only";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { db } from "@/db";
import { pettyCashItems, submissions } from "@/db/schema";
import { PETTY_CASH_GROUPS } from "@/lib/constants";
import { REJECTED_STATUSES } from "@/lib/review";
import type { SessionUser } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { addMonths, periodLabel, type Period } from "@/lib/period";
import { periodWhere } from "@/lib/period-sql";
import { buildXlsx, type Cell, type SheetSpec } from "@/lib/xlsx";
import { filterableBranches } from "@/server/submissions";

export type ExportScope = "approved" | "open";

/** Neutralise spreadsheet formula injection (=, +, -, @ at the start of a cell). */
const safe = (v: string | null | undefined) => {
  const s = v ?? "";
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2025-12" as "Dec-25", the way Head Office labels its own month columns. */
const shortMonth = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]}-${key.slice(2, 4)}`;

/** Spreadsheet column letter for a 0-based index. */
const col = (n: number) => {
  let out = "";
  for (let x = n + 1; x > 0; x = Math.floor((x - 1) / 26)) out = String.fromCharCode(65 + ((x - 1) % 26)) + out;
  return out;
};

/** Excel sheet names: at most 31 characters, none of : \ / ? * [ ], and unique. */
function sheetNames(names: string[]) {
  const used = new Set<string>();
  return names.map((n) => {
    const base = n.replace(/[:\\/?*[\]]/g, " ").trim().slice(0, 31) || "Branch";
    let name = base;
    for (let k = 2; used.has(name.toLowerCase()); k++) name = `${base.slice(0, 27)} (${k})`;
    used.add(name.toLowerCase());
    return name;
  });
}

/**
 * Petty Cash laid out like Head Office's own workbook: one sheet per branch, every expense head and
 * item in the fixed form order (nil rows included), and Quantity and Amount under each month, with a
 * Sub Total per head and a Grand Total. Rows never move, so a month's two columns paste straight
 * into the matching branch sheet.
 */
export async function buildPettyCashWorkbook(user: SessionUser, opts: { period: Period; scope: ExportScope; clusterId?: string; branchId?: string }) {
  // Branches the user may see, narrowed by the page's Cluster and Branch filters.
  let branches = await filterableBranches(user);
  if (opts.clusterId) branches = branches.filter((b) => b.clusterId === opts.clusterId);
  if (opts.branchId) branches = branches.filter((b) => b.id === opts.branchId);
  const branchIds = branches.map((b) => b.id);

  const statuses = opts.scope === "approved" ? ["approved" as const] : null;
  const claims = branchIds.length
    ? await db
        .select({ id: submissions.id, branchUserId: submissions.branchUserId, monthKey: submissions.monthKey })
        .from(submissions)
        .where(
          and(
            eq(submissions.module, "petty_cash"),
            periodWhere(submissions.monthKey, opts.period),
            inArray(submissions.branchUserId, branchIds),
            statuses ? inArray(submissions.status, statuses) : notInArray(submissions.status, REJECTED_STATUSES),
          ),
        )
    : [];

  const items = claims.length
    ? await db
        .select({ submissionId: pettyCashItems.submissionId, head: pettyCashItems.headOfAccount, subHead: pettyCashItems.subHead, quantity: pettyCashItems.quantity, total: pettyCashItems.total })
        .from(pettyCashItems)
        .where(inArray(pettyCashItems.submissionId, claims.map((c) => c.id)))
    : [];

  // Month columns: every month of a chosen range, or (for all time) the months that have claims.
  const dataMonths = [...new Set(claims.map((c) => c.monthKey))].sort();
  const first = opts.period.from ?? dataMonths[0];
  const last = opts.period.to ?? dataMonths.at(-1) ?? first;
  const months: string[] = [];
  if (first && last) for (let m = first; m <= last && months.length < 36; m = addMonths(m, 1)) months.push(m);
  if (!months.length) months.push(...dataMonths);

  // value[branch|month|head|item] for quantity and amount
  const claimOf = new Map(claims.map((c) => [c.id, c]));
  const qty = new Map<string, number>();
  const amt = new Map<string, number>();
  const extras = new Map<string, Set<string>>(); // items not in the standard list, kept under their head
  const known = new Set<string>(PETTY_CASH_GROUPS.flatMap((g) => g.subHeads.map((s) => `${g.head}|${s}`)));
  for (const i of items) {
    const c = claimOf.get(i.submissionId)!;
    const item = `${i.head}|${i.subHead}`;
    if (!known.has(item)) {
      if (!extras.has(i.head)) extras.set(i.head, new Set());
      extras.get(i.head)!.add(i.subHead);
    }
    const k = `${c.branchUserId}|${c.monthKey}|${item}`;
    qty.set(k, (qty.get(k) ?? 0) + Number(i.quantity));
    amt.set(k, (amt.get(k) ?? 0) + Number(i.total));
  }
  const groups = PETTY_CASH_GROUPS.map((g) => ({ ...g, items: [...g.subHeads, ...[...(extras.get(g.head) ?? [])].sort()] }));

  const scopeNote = opts.scope === "approved" ? "Approved claims only" : "Approved and in-review claims (rejected excluded)";
  const generated = `${scopeNote}. Generated ${formatDate(new Date())} by ${user.username}.`;
  const names = sheetNames(branches.map((b) => b.username));

  const sheets: SheetSpec[] = branches.map((b, bi) => {
    const lastCol = col(2 + months.length * 2);
    const rows: Cell[][] = [
      [{ v: "Arman Financial Services Limited", s: "title" }],
      [{ v: `Branch Petty Cash Expenses · Branch Name: ${b.username}`, s: "boldText" }],
      [{ v: generated, s: "note" }],
      [
        ...["Sl. No.", "Head of Account", "Sub Heads"].map((h) => ({ v: h, s: "header" as const })),
        ...months.flatMap((m) => [{ v: shortMonth(m), s: "header" as const }, { v: "", s: "header" as const }]),
      ],
      [
        ...["", "", ""].map((h) => ({ v: h, s: "header" as const })),
        ...months.flatMap(() => [{ v: "Quantity", s: "header" as const }, { v: "Amount", s: "header" as const }]),
      ],
    ];
    const merges = ["A4:A5", "B4:B5", "C4:C5", ...months.map((_, j) => `${col(3 + j * 2)}4:${col(4 + j * 2)}4`), `A1:${lastCol}1`, `A2:${lastCol}2`];

    const grand = months.map(() => 0);
    for (const g of groups) {
      const sub = months.map(() => 0);
      g.items.forEach((item, k) => {
        const row: Cell[] = [k === 0 ? String(g.slNo) : "", k === 0 ? g.head : "", safe(item)];
        months.forEach((m, j) => {
          const key = `${b.id}|${m}|${g.head}|${item}`;
          const a = amt.get(key) ?? 0;
          sub[j]! += a;
          row.push({ v: qty.get(key) ?? 0, s: "default" }, { v: a, s: "money" });
        });
        rows.push(row);
      });
      sub.forEach((v, j) => (grand[j]! += v));
      rows.push([
        { v: "", s: "groupText" },
        { v: "", s: "groupText" },
        { v: "Sub Total", s: "groupText" },
        ...sub.flatMap((v) => [{ v: "", s: "groupText" as const }, { v, s: "groupMoney" as const }]),
      ]);
    }
    rows.push(["", "", { v: "Grand Total (Total Expenses)", s: "boldText" }, ...grand.flatMap((v) => ["", { v, s: "boldMoney" as const }])]);

    return { name: names[bi]!, rows, merges, freezeRows: 5, freezeCols: 3, widths: [8, 28, 40, ...months.flatMap(() => [10, 13])] };
  });

  const title = `Arman Financial Services Limited · Petty Cash · ${periodLabel(opts.period)}`;
  const buffer = buildXlsx(sheets.length ? sheets : [{ name: "Petty Cash", rows: [[{ v: "No branches match these filters.", s: "note" }]] }], {
    creator: "Arman Financial Services Limited",
    title,
  });
  return { buffer, claims: claims.length, branches: branches.length };
}
