import "server-only";
export async function approvedSummary(..._args: unknown[]) { return { total: 0, count: 0, rows: [] }; }
export async function buildApprovedReportXlsx(..._args: unknown[]) { return new Uint8Array(); }
