"use server";

import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { fromZod, type ActionState } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/dal";
import { flash } from "@/lib/flash";
import { burnPasswordCheck, hashPassword, verifyPassword } from "@/lib/password";
import {
  ACCOUNT_LOCK_MS,
  ACCOUNT_LOCK_THRESHOLD,
  ipIsThrottled,
  recordAttempt,
} from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { createSession, destroyAllSessionsFor, destroySession } from "@/lib/session";
import { changePasswordSchema, loginSchema } from "@/lib/validation";

const GENERIC_LOGIN_ERROR = "Invalid username or password.";

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const raw = { username: String(formData.get("username") ?? ""), password: String(formData.get("password") ?? "") };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return fromZod(parsed.error, { username: raw.username });

  const ip = await clientIp();
  if (await ipIsThrottled(ip)) {
    return { ok: false, message: "Too many failed attempts. Please wait 15 minutes and try again.", values: { username: raw.username } };
  }

  const usernameLower = parsed.data.username.toLowerCase();
  const [user] = await db.select().from(users).where(eq(users.usernameLower, usernameLower)).limit(1);

  if (!user) {
    await burnPasswordCheck(parsed.data.password);
    await recordAttempt({ ip, usernameLower, success: false });
    return { ok: false, message: GENERIC_LOGIN_ERROR, values: { username: raw.username } };
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    await burnPasswordCheck(parsed.data.password);
    await recordAttempt({ ip, usernameLower, success: false });
    return { ok: false, message: "This account is temporarily locked after repeated failed sign-ins. Try again in 15 minutes.", values: { username: raw.username } };
  }

  const valid = await verifyPassword(user.passwordHash, parsed.data.password);
  if (!valid) {
    const failures = user.failedLoginCount + 1;
    await db
      .update(users)
      .set({
        failedLoginCount: failures >= ACCOUNT_LOCK_THRESHOLD ? 0 : failures,
        lockedUntil: failures >= ACCOUNT_LOCK_THRESHOLD ? new Date(Date.now() + ACCOUNT_LOCK_MS) : user.lockedUntil,
      })
      .where(eq(users.id, user.id));
    await recordAttempt({ ip, usernameLower, success: false });
    if (failures >= ACCOUNT_LOCK_THRESHOLD) {
      await audit({ actor: null, action: "auth.account_locked", entity: "user", entityId: user.id, details: { username: user.username } });
    }
    return { ok: false, message: GENERIC_LOGIN_ERROR, values: { username: raw.username } };
  }

  // Password is correct: only now reveal account state.
  if (user.status === "rejected") return { ok: false, message: "Your User ID request was rejected. Please contact Head Office." };
  if (user.status === "disabled") return { ok: false, message: "This account has been disabled. Please contact Head Office." };
  if (user.status !== "approved") return { ok: false, message: "Your account is awaiting approval by Head Office / Super Admin." };
  if (user.role === "pending") return { ok: false, message: "Your role has not been assigned yet. Please contact Head Office / Super Admin." };

  await db
    .update(users)
    .set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(users.id, user.id));
  await recordAttempt({ ip, usernameLower, success: true });
  await createSession(user.id);
  await audit({ actor: { id: user.id, username: user.username }, action: "auth.login" });
  await flash("success", `Welcome back, ${user.username}`, user.mustChangePassword ? "Please set a new password to continue." : "You're signed in.");
  redirect(user.mustChangePassword ? "/account/password" : "/dashboard");
}

export async function logoutAction() {
  const user = await getCurrentUser();
  await destroySession();
  if (user) await audit({ actor: user, action: "auth.logout" });
  await flash("success", "Signed out", "Your session has been closed safely.");
  redirect("/login");
}

export async function changePasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const parsed = changePasswordSchema.safeParse({
    current: String(formData.get("current") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!parsed.success) return fromZod(parsed.error);

  const [row] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, user.id));
  if (!row || !(await verifyPassword(row.hash, parsed.data.current))) {
    return { ok: false, message: "Current password is incorrect.", fieldErrors: { current: "Incorrect password." } };
  }
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(parsed.data.password),
      mustChangePassword: false,
      passwordChangedAt: new Date(),
      updatedAt: sql`now()`,
    })
    .where(eq(users.id, user.id));
  // Sign out every other device.
  await destroyAllSessionsFor(user.id, true);
  await audit({ actor: user, action: "auth.password_changed", entity: "user", entityId: user.id });
  await flash("success", "Password updated", "Any other devices were signed out.");
  redirect("/dashboard");
}
