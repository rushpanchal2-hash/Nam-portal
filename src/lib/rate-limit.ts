import "server-only";
import { and, count, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_IP = 20; // failed logins per IP per 15 min
const MAX_REGISTRATIONS_PER_IP = 5; // per hour

export async function ipIsThrottled(ip: string | null, kind: "login" | "register" = "login") {
  if (!ip) return false;
  const windowMs = kind === "register" ? 60 * 60 * 1000 : WINDOW_MS;
  const max = kind === "register" ? MAX_REGISTRATIONS_PER_IP : MAX_PER_IP;
  const since = new Date(Date.now() - windowMs);
  const conds = [eq(loginAttempts.ip, ip), eq(loginAttempts.kind, kind), gte(loginAttempts.createdAt, since)];
  if (kind === "login") conds.push(eq(loginAttempts.success, false));
  const [row] = await db.select({ n: count() }).from(loginAttempts).where(and(...conds));
  return (row?.n ?? 0) >= max;
}

export async function recordAttempt(input: {
  ip: string | null;
  usernameLower?: string | null;
  success: boolean;
  kind?: "login" | "register";
}) {
  await db.insert(loginAttempts).values({
    ip: input.ip,
    usernameLower: input.usernameLower ?? null,
    success: input.success,
    kind: input.kind ?? "login",
  });
}

/** Per-account lockout: 5 bad passwords lock the account for 15 minutes. */
export const ACCOUNT_LOCK_THRESHOLD = 5;
export const ACCOUNT_LOCK_MS = 15 * 60 * 1000;
