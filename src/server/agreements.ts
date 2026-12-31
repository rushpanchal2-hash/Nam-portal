import "server-only";
export type AgreementState = "none" | "active" | "expiring" | "expired";
export type AgreementRow = Record<string, unknown>;
export const AGREEMENT_PAGE_SIZE = 20;
export async function getExpiringAgreements(..._args: unknown[]) { return []; }
export async function getAgreementLock(..._args: unknown[]) { return { locked: false, reason: null }; }
export async function getAgreementQueue(..._args: unknown[]) { return []; }
export async function getAgreements(..._args: unknown[]) { return { rows: [], total: 0 }; }
export async function branchesForUpload(..._args: unknown[]) { return []; }
export function parseAgreementFilters(..._args: unknown[]) { return {}; }
export async function buildAgreementsWorkbook(..._args: unknown[]) { return new Uint8Array(); }
