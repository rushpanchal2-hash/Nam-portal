import { z } from "zod";
import type { SubmissionStatus } from "@/db/schema";
import { SUBMISSION_STATUS_LABEL } from "./constants";
import { parsePeriod } from "./period";

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export type SearchParams = Record<string, string | string[] | undefined>;

/** Claim list filters from the URL. Anything invalid is dropped, never trusted. */
export type ClaimFilters = {
  q?: string;
  module?: "petty_cash" | "rent";
  status?: SubmissionStatus;
  branchId?: string;
  /** Area Manager id: claims from the branches mapped to them. */
  clusterId?: string;
  /** Rent: how Head Office paid it. */
  paid?: "regular" | "voucher";
  /** Amount band, see AMOUNT_BANDS. */
  amt?: AmountBand;
  /** "yes": a reviewer changed the amount; "no": untouched. */
  mod?: "yes" | "no";
  /** Approved by Head Office within this window, see APPROVED_WINDOWS. */
  approved?: ApprovedWindow;
  /** Still pending, waiting at its current desk for at least this many days. */
  age?: 3 | 7 | 15;
  /** Claim months, "YYYY-MM", both inclusive. Neither means all time. */
  from?: string;
  to?: string;
};

/** Amount bands in rupees: [min inclusive, max exclusive]. */
export const AMOUNT_BANDS = {
  u1k: { label: "Up to ₹1,000", min: 0, max: 1000 },
  "1k5k": { label: "₹1,000 to ₹5,000", min: 1000, max: 5000 },
  o5k: { label: "Above ₹5,000", min: 5000, max: null },
  o25k: { label: "Above ₹25,000", min: 25000, max: null },
  o1l: { label: "Above ₹1,00,000", min: 100000, max: null },
} as const;
export type AmountBand = keyof typeof AMOUNT_BANDS;

export const APPROVED_WINDOWS = {
  today: "Approved today",
  "7d": "Approved in last 7 days",
  "30d": "Approved in last 30 days",
  month: "Approved this month",
  lastmonth: "Approved last month",
} as const;
export type ApprovedWindow = keyof typeof APPROVED_WINDOWS;

export function parseClaimFilters(sp: SearchParams): ClaimFilters {
  const f: ClaimFilters = {};
  const q = one(sp.q)?.trim();
  if (q) f.q = q.slice(0, 80);
  const m = z.enum(["petty_cash", "rent"]).safeParse(one(sp.module));
  if (m.success) f.module = m.data;
  const s = z.enum(Object.keys(SUBMISSION_STATUS_LABEL) as [SubmissionStatus, ...SubmissionStatus[]]).safeParse(one(sp.status));
  if (s.success) f.status = s.data;
  const b = z.uuid().safeParse(one(sp.branch));
  if (b.success) f.branchId = b.data;
  const c = z.uuid().safeParse(one(sp.cluster));
  if (c.success) f.clusterId = c.data;
  const pay = z.enum(["regular", "voucher"]).safeParse(one(sp.paid));
  if (pay.success) f.paid = pay.data;
  const amt = one(sp.amt);
  if (amt && amt in AMOUNT_BANDS) f.amt = amt as AmountBand;
  const mod = z.enum(["yes", "no"]).safeParse(one(sp.mod));
  if (mod.success) f.mod = mod.data;
  const ap = one(sp.approved);
  if (ap && ap in APPROVED_WINDOWS) f.approved = ap as ApprovedWindow;
  const age = Number(one(sp.age));
  if (age === 3 || age === 7 || age === 15) f.age = age;
  const p = parsePeriod(sp);
  if (p.from) f.from = p.from;
  if (p.to) f.to = p.to;
  return f;
}

export function parseDateRange(sp: SearchParams) {
  const from = ymd.safeParse(one(sp.from));
  const to = ymd.safeParse(one(sp.to));
  return { from: from.success ? from.data : undefined, to: to.success ? to.data : undefined };
}

/** Start of a day in India time, and start of the day after (exclusive upper bound). */
export function istDayStart(day: string) {
  return new Date(`${day}T00:00:00+05:30`);
}
export function istDayEnd(day: string) {
  const d = istDayStart(day);
  d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

export const hasAnyFilter = (f: object) => Object.values(f).some((v) => v !== undefined && v !== "");

/* Shared option lists for filter bars ------------------------------------- */

export const MODULE_OPTIONS = [
  { value: "petty_cash", label: "Petty Cash" },
  { value: "rent", label: "Rent" },
];

export const CLAIM_STATUS_OPTIONS = [
  { value: "pending_area_manager", label: "With Area Manager" },
  { value: "pending_regional_manager", label: "With Regional Manager" },
  { value: "pending_head_office", label: "With Head Office" },
  { value: "approved", label: "Approved" },
  { value: "rejected_area_manager", label: "Rejected by AM" },
  { value: "rejected_regional_manager", label: "Rejected by RM" },
  { value: "rejected_head_office", label: "Rejected by HO" },
];

export const PAYMENT_MODE_OPTIONS = [
  { value: "regular", label: "Regular" },
  { value: "voucher", label: "Voucher" },
];

export const AMOUNT_OPTIONS = (Object.keys(AMOUNT_BANDS) as AmountBand[]).map((k) => ({ value: k, label: AMOUNT_BANDS[k].label }));
export const MODIFIED_OPTIONS = [
  { value: "yes", label: "Amount changed" },
  { value: "no", label: "Not changed" },
];
export const APPROVED_OPTIONS = (Object.keys(APPROVED_WINDOWS) as ApprovedWindow[]).map((k) => ({ value: k, label: APPROVED_WINDOWS[k] }));
export const AGE_OPTIONS = [
  { value: "3", label: "Waiting 3+ days" },
  { value: "7", label: "Waiting 7+ days" },
  { value: "15", label: "Waiting 15+ days" },
];
