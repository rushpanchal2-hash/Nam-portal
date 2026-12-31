import { AMOUNT_BANDS, type AmountBand } from "./filters";
import { formatMonthKey, monthKeyOf } from "./format";
import { addMonths, financialYear } from "./period";

/**
 * Shortcuts the command palette understands without a database call: months ("nov", "march 2026",
 * "last month"), states ("pending", "rejected", "voucher"), amount ranges ("above 5000", "5k+") and
 * actions ("new rent", "export"). Each one is just a link with the right filters already applied.
 */
export type Intent = { key: string; icon: IntentIcon; title: string; subtitle: string; href: string; group: "Shortcuts" | "Actions" };
export type IntentIcon = "calendar" | "clock" | "check" | "x" | "pencil" | "coins" | "banknote" | "plus" | "sheet" | "store" | "refresh" | "key" | "filter";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const FULL = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const qs = (p: Record<string, string>) => new URLSearchParams(p).toString();
const has = (t: string, ...words: string[]) => words.some((w) => t.includes(w));

/** "nov", "november 2026", "11/2026", "2026-11" give a month key; the newest one not in the future when no year is given. */
function parseMonth(t: string, now: string): string | null {
  const iso = t.match(/^(\d{4})[-/](\d{1,2})$/) ?? null;
  if (iso && Number(iso[2]) >= 1 && Number(iso[2]) <= 12) return `${iso[1]}-${iso[2]!.padStart(2, "0")}`;
  const dmy = t.match(/^(\d{1,2})[-/](\d{4})$/);
  if (dmy && Number(dmy[1]) >= 1 && Number(dmy[1]) <= 12) return `${dmy[2]}-${dmy[1]!.padStart(2, "0")}`;
  const m = t.match(/^([a-z]{3,9})\.?(?:\s*[-' ]?\s*(\d{2}|\d{4}))?$/);
  if (!m) return null;
  const idx = FULL.findIndex((f) => f.startsWith(m[1]!) && m[1]!.length >= 3);
  if (idx < 0 || (m[1]!.length > 3 && !FULL[idx]!.startsWith(m[1]!)) || (m[1]!.length === 3 && MONTHS[idx] !== m[1])) return null;
  const mm = String(idx + 1).padStart(2, "0");
  if (m[2]) return `${m[2].length === 2 ? `20${m[2]}` : m[2]}-${mm}`;
  const thisYear = `${now.slice(0, 4)}-${mm}`;
  return thisYear <= now ? thisYear : `${Number(now.slice(0, 4)) - 1}-${mm}`;
}

/** "above 5000", "> 25k", "5000+", "over 1 lakh", "under 1000" pick the closest amount band. */
function parseAmountBand(t: string): AmountBand | null {
  const m = t.match(/^(above|over|more than|>|>=|under|below|less than|<|<=)?\s*₹?\s*([\d,.]+)\s*(k|l|lakh|lac)?\s*(\+|plus|se upar|se zyada|se kam)?$/);
  if (!m || (!m[1] && !m[4])) return null;
  let n = Number(m[2]!.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  if (m[3] === "k") n *= 1_000;
  else if (m[3]) n *= 100_000;
  const below = /under|below|less|</.test(m[1] ?? "") || m[4] === "se kam";
  if (below) return n <= 1_000 ? "u1k" : null;
  if (n >= 100_000) return "o1l";
  if (n >= 25_000) return "o25k";
  if (n >= 5_000) return "o5k";
  return null;
}

export function paletteIntents(raw: string, opts: { reviewer: boolean; admin: boolean; modules: string[]; now?: Date }): Intent[] {
  const t = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!t) return [];
  const now = monthKeyOf(opts.now ?? new Date());
  const out: Intent[] = [];
  const history = (p: Record<string, string>) => `/history?${qs(p)}`;

  // Months and periods
  const month = parseMonth(t, now);
  if (month) out.push({ key: `m-${month}`, group: "Shortcuts", icon: "calendar", title: `Claims for ${formatMonthKey(month)}`, subtitle: "History, filtered to this month", href: history({ from: month, to: month }) });
  if (has(t, "this month", "is mahine")) out.push({ key: "m-this", group: "Shortcuts", icon: "calendar", title: `Claims for ${formatMonthKey(now)}`, subtitle: "This month", href: history({ from: now, to: now }) });
  if (has(t, "last month", "pichle mahine", "previous month")) {
    const lm = addMonths(now, -1);
    out.push({ key: "m-last", group: "Shortcuts", icon: "calendar", title: `Claims for ${formatMonthKey(lm)}`, subtitle: "Last month", href: history({ from: lm, to: lm }) });
  }
  if (/^(fy|financial year|this year)/.test(t)) {
    const fy = financialYear(now);
    out.push({ key: "fy", group: "Shortcuts", icon: "calendar", title: `This financial year (FY ${fy.from.slice(0, 4)}-${fy.to.slice(2, 4)})`, subtitle: "History, April to March", href: history(fy) });
  }

  // States
  if (has(t, "pend", "waiting", "baaki", "baki")) {
    if (opts.reviewer) {
      for (const m of opts.modules)
        out.push({ key: `q-${m}`, group: "Shortcuts", icon: "clock", title: `${m === "rent" ? "Rent" : "Petty Cash"} waiting for you`, subtitle: "Your approval list", href: m === "rent" ? "/rent" : "/petty-cash" });
      for (const d of ["7", "15"])
        out.push({ key: `age-${d}`, group: "Shortcuts", icon: "clock", title: `Pending for ${d}+ days`, subtitle: "Claims stuck the longest", href: history({ period: "all", age: d }) });
    } else {
      out.push({ key: "pend-am", group: "Shortcuts", icon: "clock", title: "My claims with the Area Manager", subtitle: "Waiting for review", href: history({ period: "all", status: "pending_area_manager" }) });
      out.push({ key: "pend-rm", group: "Shortcuts", icon: "clock", title: "My claims with the Regional Manager", subtitle: "Waiting for review", href: history({ period: "all", status: "pending_regional_manager" }) });
      out.push({ key: "pend-ho", group: "Shortcuts", icon: "clock", title: "My claims with Head Office", subtitle: "Waiting for final approval", href: history({ period: "all", status: "pending_head_office" }) });
    }
  }
  if (has(t, "approv")) out.push({ key: "st-ok", group: "Shortcuts", icon: "check", title: "Approved claims", subtitle: "All time", href: history({ period: "all", status: "approved" }) });
  if (has(t, "approved today", "today")) out.push({ key: "ap-today", group: "Shortcuts", icon: "check", title: "Approved today", subtitle: "By Head Office", href: history({ period: "all", approved: "today" }) });
  if (has(t, "reject", "return", "wapas")) {
    out.push({ key: "rj-am", group: "Shortcuts", icon: "x", title: "Rejected by Area Manager", subtitle: "All time", href: history({ period: "all", status: "rejected_area_manager" }) });
    out.push({ key: "rj-rm", group: "Shortcuts", icon: "x", title: "Rejected by Regional Manager", subtitle: "All time", href: history({ period: "all", status: "rejected_regional_manager" }) });
    out.push({ key: "rj-ho", group: "Shortcuts", icon: "x", title: "Rejected by Head Office", subtitle: "All time", href: history({ period: "all", status: "rejected_head_office" }) });
  }
  if (opts.reviewer && has(t, "modif", "chang", "edit", "correct", "badl")) out.push({ key: "mod", group: "Shortcuts", icon: "pencil", title: "Claims with a changed amount", subtitle: "Modified by AM, RM or Head Office", href: history({ period: "all", mod: "yes" }) });
  if (opts.reviewer && opts.modules.includes("rent")) {
    if (has(t, "vouch")) out.push({ key: "pay-v", group: "Shortcuts", icon: "banknote", title: "Rent paid as Voucher", subtitle: "Approved Rent claims", href: history({ period: "all", module: "rent", paid: "voucher" }) });
    if (has(t, "regular")) out.push({ key: "pay-r", group: "Shortcuts", icon: "banknote", title: "Rent paid as Regular", subtitle: "Approved Rent claims", href: history({ period: "all", module: "rent", paid: "regular" }) });
  }

  // Amount ranges
  const band = parseAmountBand(t);
  if (band) out.push({ key: `amt-${band}`, group: "Shortcuts", icon: "coins", title: `Claims ${AMOUNT_BANDS[band].label.toLowerCase()}`, subtitle: "History, all time", href: history({ period: "all", amt: band }) });
  if (has(t, "big", "high", "largest", "sabse bad")) out.push({ key: "sort-high", group: "Shortcuts", icon: "coins", title: "Biggest claims first", subtitle: "History sorted by amount", href: history({ period: "all", sort: "high" }) });

  // Actions
  if (!opts.reviewer || opts.admin) {
    if (has(t, "new", "add", "submit", "claim", "petty", "bhar")) {
      if (opts.modules.includes("petty_cash")) out.push({ key: "new-pc", group: "Actions", icon: "plus", title: "New Petty Cash claim", subtitle: "Fill this month's form", href: "/petty-cash" });
      if (opts.modules.includes("rent")) out.push({ key: "new-rent", group: "Actions", icon: "plus", title: "New Rent claim", subtitle: "Fill this month's form", href: "/rent" });
    }
  }
  if (opts.reviewer && has(t, "export", "excel", "report", "download", "xlsx")) out.push({ key: "export", group: "Actions", icon: "sheet", title: "Download a report", subtitle: "Excel export by month, branch or status", href: "/reports" });
  if (opts.reviewer && has(t, "branch", "shakha", "not submitted", "missing")) out.push({ key: "branches", group: "Actions", icon: "store", title: "All branches", subtitle: "Who filed this month, and each branch's profile", href: "/branches" });
  if (opts.admin && has(t, "resubmit", "unlock", "reopen")) out.push({ key: "resubmit", group: "Actions", icon: "refresh", title: "Resubmit requests", subtitle: "Allow a branch to file a month again", href: "/resubmit" });

  // Keep the first match of each destination.
  const seen = new Set<string>();
  return out.filter((i) => (seen.has(i.href) ? false : (seen.add(i.href), true))).slice(0, 6);
}
