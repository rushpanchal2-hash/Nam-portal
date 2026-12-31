import "server-only";
import { cookies } from "next/headers";
import { and, eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { hmacToken, randomToken } from "./crypto";
import { isProduction } from "./env";
import { clientIp, userAgent } from "./request";

/** __Host- prefix forces Secure, Path=/ and no Domain, so subdomains can't plant or read it. */
export const SESSION_COOKIE = isProduction ? "__Host-afsl_session" : "afsl_session";

const ABSOLUTE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours max session
const IDLE_TTL_MS = 2 * 60 * 60 * 1000; // sign out after 2 hours idle
const TOUCH_EVERY_MS = 5 * 60 * 1000;

export async function createSession(userId: string) {
  const token = randomToken(32);
  const now = Date.now();
  const expiresAt = new Date(now + ABSOLUTE_TTL_MS);
  await db.insert(sessions).values({
    id: hmacToken(token),
    userId,
    expiresAt,
    ip: await clientIp(),
    userAgent: await userAgent(),
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    priority: "high",
  });
  // Opportunistic cleanup of expired sessions.
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, hmacToken(token)));
  jar.delete(SESSION_COOKIE);
}

export async function destroyAllSessionsFor(userId: string, exceptCurrent = false) {
  if (!exceptCurrent) {
    await db.delete(sessions).where(eq(sessions.userId, userId));
    return;
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const all = await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, userId));
  const keep = token ? hmacToken(token) : null;
  for (const s of all) {
    if (s.id !== keep) await db.delete(sessions).where(eq(sessions.id, s.id));
  }
}

export type SessionUser = {
  id: string;
  username: string;
  email: string;
  role: (typeof users.$inferSelect)["role"];
  /** Modules this user handles; only narrows access for Head Office. */
  modules: (typeof users.$inferSelect)["modules"];
  mustChangePassword: boolean;
};

/** Validates the session cookie against the database. Returns null if missing, expired or idle. */
export async function readSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const id = hmacToken(token);
  const rows = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      id: users.id,
      username: users.username,
      email: users.email,
      role: users.role,
      modules: users.modules,
      status: users.status,
      mustChangePassword: users.mustChangePassword,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const now = Date.now();
  if (
    row.expiresAt.getTime() <= now ||
    now - row.lastSeenAt.getTime() > IDLE_TTL_MS ||
    row.status !== "approved" ||
    row.role === "pending"
  ) {
    await db.delete(sessions).where(eq(sessions.id, id));
    return null;
  }
  if (now - row.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    await db
      .update(sessions)
      .set({ lastSeenAt: new Date() })
      .where(and(eq(sessions.id, id)));
  }
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    modules: row.modules,
    mustChangePassword: row.mustChangePassword,
  };
}
