import "server-only";
export { mappedBranchIds, getHistory } from "./branch-scope";
export type SubmissionRow = Record<string, unknown>;
export type SubmissionDetail = Record<string, unknown>;

export type OverviewMonth = {
  monthKey: string;
  label: string;
  byModule: Record<string, { amount: number; count: number }>;
  total: number;
  count: number;
};

export type Overview = {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  amount: number;
  byMonth: OverviewMonth[];
  months: OverviewMonth[];
  byStatus: Array<{ status: string; count: number; n: number; amount: number; total: number }>;
  avgTurnaroundDays: number;
  modules: string[];
  topBranches: Array<{
    branchId: string;
    branchName: string;
    code?: string;
    amount: number;
    total: number;
    count: number;
    n: number;
  }>;
  totals: { amount: number; count: number; approved: number; pending: number; rejected: number };
};

export type RowFile = { id: string; fileName: string; mimeType: string; sizeBytes: number; url?: string };
export type HistorySort = "newest" | "oldest" | "amount_desc" | "amount_asc";
export const HISTORY_PAGE_SIZE = 20;
export const HISTORY_SORTS: HistorySort[] = ["newest", "oldest", "amount_desc", "amount_asc"];

export function currentMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

export async function getDashboardCounts(..._args: unknown[]) {
  return {
    pending: 0,
    approved: 0,
    rejected: 0,
    total: 0,
    pettyCash: 0,
    rent: 0,
    totalAmount: 0,
    rows: [] as Array<{ status: string; n: number; total: number }>,
  };
}

export async function getNotifications(..._args: unknown[]) {
  return [];
}

export async function getOverview(..._args: unknown[]): Promise<Overview> {
  return {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    amount: 0,
    byMonth: [],
    months: [],
    byStatus: [],
    avgTurnaroundDays: 0,
    modules: [],
    topBranches: [],
    totals: { amount: 0, count: 0, approved: 0, pending: 0, rejected: 0 },
  };
}

export async function getPendingReminders(..._args: unknown[]) {
  return [];
}

export async function getPendingBadges(..._args: unknown[]) {
  return { pettyCash: 0, rent: 0, resubmit: 0, agreements: 0, total: 0 };
}

export async function getHistoryPage(..._args: unknown[]) {
  return { rows: [], total: 0 };
}

export async function getQueue(..._args: unknown[]) {
  return [];
}

export async function getSubmissionLock(..._args: unknown[]) {
  return { locked: false, reason: null };
}

export async function claimSubmissionSlot(..._args: unknown[]) {
  return true;
}

export async function getSubmissionDetail(..._args: unknown[]) {
  return null;
}

export async function canViewSubmission(..._args: unknown[]) {
  return false;
}

export async function branchFilterSelects(..._args: unknown[]) {
  return { branches: [], clusters: [], states: [] };
}

export async function filterableBranches(..._args: unknown[]) {
  return [];
}
