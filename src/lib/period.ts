import { formatMonthKey, monthKeyOf } from "./format";

/**
 * The one Period filter used across the portal: a range of claim months ("YYYY-MM"), both ends
 * inclusive. No ends means all time. It filters by the month a claim is for, not when it was sent.
 */
export type Period = { from?: string; to?: string };

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function addMonths(key: string, n: number) {
  const [y, m] = key.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Indian financial year (April to March) that a month falls in, as its first and last month. */
export function financialYear(key: string) {
  const [y, m] = key.split("-").map(Number) as [number, number];
  const start = m >= 4 ? y : y - 1;
  return { from: `${start}-04`, to: `${start + 1}-03` };
}

export type PeriodPreset = { key: string; label: string; from?: string; to?: string };

export function periodPresets(now = new Date()): PeriodPreset[] {
  const cur = monthKeyOf(now);
  const fy = financialYear(cur);
  return [
    { key: "all", label: "All time" },
    { key: "month", label: "This month", from: cur, to: cur },
    { key: "last-month", label: "Last month", from: addMonths(cur, -1), to: addMonths(cur, -1) },
    { key: "3m", label: "Last 3 months", from: addMonths(cur, -2), to: cur },
    { key: "6m", label: "Last 6 months", from: addMonths(cur, -5), to: cur },
    { key: "fy", label: "This financial year", ...fy },
    { key: "last-fy", label: "Last financial year", from: addMonths(fy.from, -12), to: addMonths(fy.to, -12) },
  ];
}

const shortMonth = (key: string) => {
  const [y, m] = key.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
};

/** "All time", "December 2026", "FY 2026-27" or "Apr 2026 to Jun 2026". */
export function periodLabel(p: Period) {
  if (!p.from && !p.to) return "All time";
  if (p.from && p.to && p.from === p.to) return formatMonthKey(p.from);
  if (p.from && p.to) {
    const fy = financialYear(p.from);
    if (fy.from === p.from && fy.to === p.to) return `FY ${p.from.slice(0, 4)}-${String(Number(p.from.slice(0, 4)) + 1).slice(2)}`;
    return `${shortMonth(p.from)} to ${shortMonth(p.to)}`;
  }
  return p.from ? `From ${shortMonth(p.from)}` : `Until ${shortMonth(p.to!)}`;
}

export const isAllTime = (p: Period) => !p.from && !p.to;

/**
 * Reads the period from the URL. `period=all` means all time explicitly; with nothing set the
 * page's own default applies. An old `month=` link still works as that single month.
 */
export function parsePeriod(sp: Record<string, string | string[] | undefined>, fallback: Period = {}): Period {
  if (one(sp.period) === "all") return {};
  const legacy = one(sp.month);
  let from = one(sp.from);
  let to = one(sp.to);
  if (legacy && MONTH.test(legacy) && !from && !to) from = to = legacy;
  from = from && MONTH.test(from) ? from : undefined;
  to = to && MONTH.test(to) ? to : undefined;
  if (!from && !to) return fallback;
  if (from && to && to < from) [from, to] = [to, from];
  return { from, to };
}

/** URL parameters for a period, so links and exports carry it along. */
export function periodParams(p: Period): Record<string, string> {
  if (isAllTime(p)) return { period: "all" };
  return { ...(p.from ? { from: p.from } : {}), ...(p.to ? { to: p.to } : {}) };
}

/** A short tag for file names: "2026-12", "2026-04_to_2027-03" or "all-time". */
export function periodSlug(p: Period) {
  if (isAllTime(p)) return "all-time";
  if (p.from === p.to) return p.from!;
  return `${p.from ?? "start"}_to_${p.to ?? "now"}`;
}
