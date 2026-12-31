export const INR_DENOMINATIONS = [500, 100, 50, 20, 10, 5, 2, 1] as const;
export type Denomination = (typeof INR_DENOMINATIONS)[number];

export const MAX_ATTACHMENT_BYTES = 200 * 1024; // 200 KB (204,800 bytes)
export const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

export type CollectionStatus =
  | "DRAFT"
  | "SUBMITTED_TO_AM"
  | "SUBMITTED_TO_HO"
  | "APPROVED"
  | "NEEDS_REVISION";

export type UserRole = "BRANCH" | "AREA_MANAGER" | "HEAD_OFFICE";

export function calculateTotalAmount(
  counts: Partial<Record<Denomination, number>>
): number {
  return INR_DENOMINATIONS.reduce((sum, denom) => {
    const raw = counts[denom] ?? 0;
    const count = Number.isInteger(raw) && raw >= 0 ? raw : 0;
    return sum + denom * count;
  }, 0);
}

export function validateAttachmentMeta(file: {
  type: string;
  size: number;
  name: string;
}): { ok: true } | { ok: false; reason: string } {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return {
      ok: false,
      reason: `Unsupported file type for ${file.name}. Only PDF, JPG, and PNG are allowed.`,
    };
  }
  if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
    return { ok: false, reason: `${file.name} exceeds the 200 KB limit.` };
  }
  return { ok: true };
}

export function getNextStatus(params: {
  role: UserRole;
  currentStatus: CollectionStatus;
  decision: "SUBMIT" | "APPROVE" | "REJECT";
  remarks?: string;
}): { ok: true; nextStatus: CollectionStatus } | { ok: false; error: string } {
  const { role, currentStatus, decision, remarks } = params;

  if (decision === "SUBMIT") {
    if (role !== "BRANCH") {
      return { ok: false, error: "Only BRANCH users can submit entries." };
    }
    if (currentStatus === "DRAFT" || currentStatus === "NEEDS_REVISION") {
      return { ok: true, nextStatus: "SUBMITTED_TO_AM" };
    }
    return { ok: false, error: `Cannot submit from status ${currentStatus}.` };
  }

  if (decision === "APPROVE") {
    if (role === "AREA_MANAGER" && currentStatus === "SUBMITTED_TO_AM") {
      return { ok: true, nextStatus: "SUBMITTED_TO_HO" };
    }
    if (role === "HEAD_OFFICE" && currentStatus === "SUBMITTED_TO_HO") {
      return { ok: true, nextStatus: "APPROVED" };
    }
    return { ok: false, error: `Role ${role} cannot approve ${currentStatus}.` };
  }

  if (!remarks || remarks.trim().length < 3) {
    return { ok: false, error: "Rejection remarks are required." };
  }
  if (
    (role === "AREA_MANAGER" && currentStatus === "SUBMITTED_TO_AM") ||
    (role === "HEAD_OFFICE" && currentStatus === "SUBMITTED_TO_HO")
  ) {
    return { ok: true, nextStatus: "NEEDS_REVISION" };
  }
  return { ok: false, error: `Role ${role} cannot reject ${currentStatus}.` };
}
