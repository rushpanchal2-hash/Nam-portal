import type { Role, SubmissionStatus } from "@/db/schema";

export const REJECTED_STATUSES: SubmissionStatus[] = ["rejected_area_manager", "rejected_regional_manager", "rejected_head_office"];
export const PENDING_STATUSES: SubmissionStatus[] = ["pending_area_manager", "pending_regional_manager", "pending_head_office"];

export const isRejected = (s: SubmissionStatus) => REJECTED_STATUSES.includes(s);

/**
 * The stages a role may decide. A Regional Manager can also act on claims still waiting for one of
 * their Area Managers; an Area Manager cannot act on a claim that went to the Regional Manager.
 */
export function stagesFor(role: Role): SubmissionStatus[] {
  switch (role) {
    case "area_manager":
      return ["pending_area_manager"];
    case "regional_manager":
      return ["pending_regional_manager", "pending_area_manager"];
    case "head_office":
    case "admin":
      return ["pending_head_office"];
    default:
      return [];
  }
}

/** Area Managers and Regional Managers only see the branches mapped to them. */
export const isFieldRole = (role: Role) => role === "area_manager" || role === "regional_manager";

type FirstReviewInput = {
  status: SubmissionStatus;
  amReviewer: string | null;
  amReviewedAt: Date | null;
  amRemarks: string | null;
  areaManagerName: string | null;
  rmReviewer: string | null;
  rmReviewedAt: Date | null;
  rmRemarks: string | null;
  regionalManagerName: string | null;
};

/** The review before Head Office: who holds it or decided it, the Area Manager or the Regional Manager. */
export function firstReview(s: FirstReviewInput) {
  const byRm = s.status === "pending_regional_manager" || s.status === "rejected_regional_manager" || s.rmReviewedAt !== null;
  const pending = s.status === "pending_area_manager" || s.status === "pending_regional_manager";
  const rejected = s.status === "rejected_area_manager" || s.status === "rejected_regional_manager";
  return {
    role: byRm ? ("regional_manager" as const) : ("area_manager" as const),
    label: byRm ? "Regional Manager" : "Area Manager",
    reviewer: byRm ? s.rmReviewer : s.amReviewer,
    /** Who it is waiting for, from the current mapping. */
    expected: byRm ? s.regionalManagerName : s.areaManagerName,
    at: byRm ? s.rmReviewedAt : s.amReviewedAt,
    remarks: byRm ? s.rmRemarks : s.amRemarks,
    state: rejected ? ("rejected" as const) : pending ? ("pending" as const) : ("done" as const),
  };
}

/* Item limits ------------------------------------------------------------- */

/** Limit for every item that has none of its own. */
export const DEFAULT_LIMIT_KEY = "*";
export const itemKey = (head: string, subHead: string) => `${head}|${subHead}`;

/**
 * Items whose total is above their limit (exactly the limit is fine). Lines for the same item are
 * added up, so splitting one expense over two lines does not get around it.
 */
export function overLimitItems(lines: { key: string; total: number; limit: number | null }[]) {
  const sums = new Map<string, { total: number; limit: number }>();
  for (const l of lines) {
    if (l.limit === null) continue;
    const cur = sums.get(l.key);
    sums.set(l.key, { total: (cur?.total ?? 0) + l.total, limit: l.limit });
  }
  return new Set([...sums].filter(([, v]) => Math.round(v.total * 100) > Math.round(v.limit * 100)).map(([k]) => k));
}

/**
 * Where an undone decision goes: one step back. Null when nobody has decided yet.
 * `needsRm`: the claim had an item over its limit, so it returns to the Regional Manager.
 */
export function reopenTarget(status: SubmissionStatus, needsRm: boolean): SubmissionStatus | null {
  switch (status) {
    case "approved":
    case "rejected_head_office":
      return "pending_head_office";
    case "pending_head_office":
    case "rejected_area_manager":
    case "rejected_regional_manager":
      return needsRm ? "pending_regional_manager" : "pending_area_manager";
    default:
      return null;
  }
}
