"use server";

import { refresh } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { areaManagerMappings, branchMappings, moduleEnum, rentAgreements, roleEnum, submissions, userStatusEnum, users } from "@/db/schema";
import { fromZod, type ActionState } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { usernamesByIds } from "@/server/admin";
import { temporaryPassword } from "@/lib/crypto";
import { AuthError, requireActionUser, ROLES } from "@/lib/dal";
import { hashPassword } from "@/lib/password";
import { destroyAllSessionsFor } from "@/lib/session";
import { createUserSchema, usernameSchema } from "@/lib/validation";

const updateUserSchema = z.object({
  userId: z.uuid(),
  role: z.enum(roleEnum.enumValues),
  status: z.enum(userStatusEnum.enumValues),
});

function fail(e: unknown): ActionState {
  if (e instanceof AuthError) return { ok: false, message: e.message };
  console.error(e);
  return { ok: false, message: "Something went wrong. Please try again." };
}

export async function updateUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActionUser(ROLES.managers);
    const parsed = updateUserSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { ok: false, message: "Invalid request." };
    const { userId, role, status } = parsed.data;

    const [target] = await db.select().from(users).where(eq(users.id, userId));
    if (!target) return { ok: false, message: "User not found." };

    // Guard rails against privilege escalation and lock-out.
    if (target.id === actor.id) return { ok: false, message: "You cannot change your own role or status." };
    if (actor.role !== "admin" && (role === "admin" || target.role === "admin")) {
      return { ok: false, message: "Only a Super Admin can grant, change or remove the Super Admin role." };
    }
    if (status === "approved" && role === "pending") {
      return { ok: false, message: "Assign a role before approving this user." };
    }

    await db.update(users).set({ role, status, updatedAt: sql`now()` }).where(eq(users.id, userId));

    // Role or access changed: force re-login, and drop mappings that no longer make sense.
    if (role !== target.role || status !== target.status) await destroyAllSessionsFor(userId);
    if (target.role === "branch" && role !== "branch") {
      await db.delete(branchMappings).where(eq(branchMappings.branchUserId, userId));
    }
    if (target.role === "area_manager" && role !== "area_manager") {
      await db.delete(branchMappings).where(eq(branchMappings.areaManagerId, userId));
      await db.delete(areaManagerMappings).where(eq(areaManagerMappings.areaManagerId, userId));
    }
    if (target.role === "regional_manager" && role !== "regional_manager") {
      await db.delete(areaManagerMappings).where(eq(areaManagerMappings.regionalManagerId, userId));
    }

    await audit({
      actor,
      action: "user.updated",
      entity: "user",
      entityId: userId,
      details: { username: target.username, from: { role: target.role, status: target.status }, to: { role, status } },
    });
    refresh();
    return { ok: true, message: `${target.username} updated.` };
  } catch (e) {
    return fail(e);
  }
}

const modulesSchema = z.object({
  userId: z.uuid(),
  modules: z.array(z.enum(moduleEnum.enumValues)).min(1, "Keep at least one module.").max(2),
});

/** Super Admin decides which modules a Head Office user handles (Petty Cash, Rent or both). */
export async function updateUserModulesAction(input: { userId: string; modules: string[] }): Promise<ActionState> {
  try {
    const actor = await requireActionUser(["admin"]);
    const parsed = modulesSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid request." };
    const modules = [...new Set(parsed.data.modules)].sort();

    const [target] = await db.select({ username: users.username, role: users.role, modules: users.modules }).from(users).where(eq(users.id, parsed.data.userId));
    if (!target) return { ok: false, message: "User not found." };
    if (target.role !== "head_office") return { ok: false, message: "Module access applies to Head Office users." };

    const before = [...target.modules].sort();
    if (before.join() === modules.join()) return { ok: true, message: "No change." };
    await db.update(users).set({ modules, updatedAt: sql`now()` }).where(eq(users.id, parsed.data.userId));
    await audit({
      actor,
      action: "user.modules_changed",
      entity: "user",
      entityId: parsed.data.userId,
      details: { username: target.username, from: before, to: modules },
    });
    refresh();
    return { ok: true, message: `${target.username} now handles ${modules.map((m) => (m === "rent" ? "Rent" : "Petty Cash")).join(" and ")}.` };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Head Office and Super Admin add people directly (there is no public sign-up). The new user gets a
 * one-time temporary password and must set their own at first sign-in. Only a Super Admin can create
 * a Super Admin or choose a Head Office user's modules.
 */
export async function createUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActionUser(ROLES.managers);
    const echo = { username: String(formData.get("username") ?? ""), email: String(formData.get("email") ?? "") };
    const parsed = createUserSchema.safeParse({
      username: echo.username,
      email: echo.email,
      role: String(formData.get("role") ?? ""),
      modules: formData.getAll("modules").length ? formData.getAll("modules").map(String) : undefined,
    });
    if (!parsed.success) return fromZod(parsed.error, echo);
    const { username, email, role } = parsed.data;
    if (role === "admin" && actor.role !== "admin") return { ok: false, message: "Only a Super Admin can create a Super Admin.", values: echo };
    const modules = role === "head_office" && actor.role === "admin" && parsed.data.modules ? parsed.data.modules : (["petty_cash", "rent"] as const);

    const temp = temporaryPassword();
    const inserted = await db
      .insert(users)
      .values({
        username,
        usernameLower: username.toLowerCase(),
        email: email.toLowerCase(),
        passwordHash: await hashPassword(temp),
        role,
        status: "approved",
        modules: [...modules],
        mustChangePassword: true,
      })
      .onConflictDoNothing({ target: users.usernameLower })
      .returning({ id: users.id });
    if (!inserted[0]) {
      return { ok: false, message: "That username is already taken.", fieldErrors: { username: "Username already taken." }, values: echo };
    }
    await audit({
      actor,
      action: "user.created",
      entity: "user",
      entityId: inserted[0].id,
      details: { username, role, ...(role === "head_office" ? { modules: [...modules] } : {}) },
    });
    refresh();
    return { ok: true, message: `${username} added.`, data: { username, password: temp } };
  } catch (e) {
    return fail(e);
  }
}

export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActionUser(ROLES.managers);
    const userId = z.uuid().safeParse(formData.get("userId"));
    if (!userId.success) return { ok: false, message: "Invalid request." };
    const [target] = await db.select().from(users).where(eq(users.id, userId.data));
    if (!target) return { ok: false, message: "User not found." };
    if (target.id === actor.id) return { ok: false, message: "Use 'Change password' for your own account." };
    if (target.role === "admin" && actor.role !== "admin") return { ok: false, message: "Only a Super Admin can reset a Super Admin's password." };

    const temp = temporaryPassword();
    await db
      .update(users)
      .set({
        passwordHash: await hashPassword(temp),
        mustChangePassword: true,
        failedLoginCount: 0,
        lockedUntil: null,
        updatedAt: sql`now()`,
      })
      .where(eq(users.id, target.id));
    await destroyAllSessionsFor(target.id);
    await audit({ actor, action: "user.password_reset", entity: "user", entityId: target.id, details: { username: target.username } });
    return {
      ok: true,
      message: `Temporary password for ${target.username} (shown once, share it privately): ${temp}`,
      data: { username: target.username, password: temp },
    };
  } catch (e) {
    return fail(e);
  }
}

const mappingSchema = z.object({
  branchUserId: z.uuid({ error: "Select a branch user." }),
  areaManagerId: z.uuid({ error: "Select an area manager." }),
});

export async function saveMappingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActionUser(ROLES.managers);
    const parsed = mappingSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid request." };
    const { branchUserId, areaManagerId } = parsed.data;

    const [branch] = await db.select().from(users).where(and(eq(users.id, branchUserId), eq(users.role, "branch")));
    const [am] = await db.select().from(users).where(and(eq(users.id, areaManagerId), eq(users.role, "area_manager")));
    if (!branch || !am) return { ok: false, message: "Pick a Branch user and an Area Manager user." };

    await db
      .insert(branchMappings)
      .values({ branchUserId, areaManagerId, updatedById: actor.id })
      .onConflictDoUpdate({
        target: branchMappings.branchUserId,
        set: { areaManagerId, updatedById: actor.id, updatedAt: sql`now()` },
      });
    await audit({ actor, action: "mapping.saved", entity: "user", entityId: branchUserId, details: { branch: branch.username, areaManager: am.username } });
    refresh();
    return { ok: true, message: `Branch "${branch.username}" now reports to "${am.username}".` };
  } catch (e) {
    return fail(e);
  }
}

export async function removeMappingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActionUser(ROLES.managers);
    const id = z.uuid().safeParse(formData.get("branchUserId"));
    if (!id.success) return { ok: false, message: "Invalid request." };
    const [removed] = await db
      .delete(branchMappings)
      .where(eq(branchMappings.branchUserId, id.data))
      .returning({ branchUserId: branchMappings.branchUserId, areaManagerId: branchMappings.areaManagerId });
    if (!removed) return { ok: false, message: "That branch is not mapped." };
    const names = await usernamesByIds([removed.branchUserId, removed.areaManagerId]);
    await audit({
      actor,
      action: "mapping.removed",
      entity: "user",
      entityId: id.data,
      details: { branch: names.get(removed.branchUserId), areaManager: names.get(removed.areaManagerId) },
    });
    refresh();
    return { ok: true, message: "Mapping removed." };
  } catch (e) {
    return fail(e);
  }
}

const rmMappingSchema = z.object({
  areaManagerId: z.uuid({ error: "Select an area manager." }),
  regionalManagerId: z.uuid({ error: "Select a regional manager." }),
});

/** Puts an Area Manager, and so all their branches, under a Regional Manager. */
export async function saveRmMappingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActionUser(ROLES.managers);
    const parsed = rmMappingSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid request." };
    const { areaManagerId, regionalManagerId } = parsed.data;

    const [am] = await db.select().from(users).where(and(eq(users.id, areaManagerId), eq(users.role, "area_manager")));
    const [rm] = await db.select().from(users).where(and(eq(users.id, regionalManagerId), eq(users.role, "regional_manager")));
    if (!am || !rm) return { ok: false, message: "Pick an Area Manager user and a Regional Manager user." };

    const [before] = await db.select({ id: areaManagerMappings.regionalManagerId }).from(areaManagerMappings).where(eq(areaManagerMappings.areaManagerId, areaManagerId));
    await db
      .insert(areaManagerMappings)
      .values({ areaManagerId, regionalManagerId, updatedById: actor.id })
      .onConflictDoUpdate({
        target: areaManagerMappings.areaManagerId,
        set: { regionalManagerId, updatedById: actor.id, updatedAt: sql`now()` },
      });
    const from = before && before.id !== regionalManagerId ? (await usernamesByIds([before.id])).get(before.id) : undefined;
    await audit({ actor, action: "mapping.rm_saved", entity: "user", entityId: areaManagerId, details: { areaManager: am.username, regionalManager: rm.username, ...(from ? { from } : {}) } });
    refresh();
    return { ok: true, message: `Area Manager "${am.username}" now reports to "${rm.username}".` };
  } catch (e) {
    return fail(e);
  }
}

export async function removeRmMappingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActionUser(ROLES.managers);
    const id = z.uuid().safeParse(formData.get("areaManagerId"));
    if (!id.success) return { ok: false, message: "Invalid request." };
    const [removed] = await db.delete(areaManagerMappings).where(eq(areaManagerMappings.areaManagerId, id.data)).returning();
    if (!removed) return { ok: false, message: "That Area Manager is not mapped." };
    const names = await usernamesByIds([removed.areaManagerId, removed.regionalManagerId]);
    await audit({
      actor,
      action: "mapping.rm_removed",
      entity: "user",
      entityId: id.data,
      details: { areaManager: names.get(removed.areaManagerId), regionalManager: names.get(removed.regionalManagerId) },
    });
    refresh();
    return { ok: true, message: "Mapping removed." };
  } catch (e) {
    return fail(e);
  }
}

const editUserSchema = z.object({
  userId: z.uuid(),
  username: usernameSchema,
  email: z.email("Enter a valid email address.").max(200),
});

/** Super Admin only: correct a person's username or email. Existing claim codes keep their old prefix. */
export async function editUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActionUser(["admin"]);
    const echo = { username: String(formData.get("username") ?? ""), email: String(formData.get("email") ?? "") };
    const parsed = editUserSchema.safeParse({ userId: formData.get("userId"), ...echo });
    if (!parsed.success) return fromZod(parsed.error, echo);
    const { userId, username, email } = parsed.data;
    const [target] = await db.select().from(users).where(eq(users.id, userId));
    if (!target) return { ok: false, message: "User not found.", values: echo };
    if (username === target.username && email.toLowerCase() === target.email) return { ok: true, message: "Nothing changed." };

    if (username.toLowerCase() !== target.usernameLower) {
      const [clash] = await db.select({ id: users.id }).from(users).where(eq(users.usernameLower, username.toLowerCase()));
      if (clash) return { ok: false, message: "That username is already taken.", fieldErrors: { username: "Username already taken." }, values: echo };
    }
    try {
      await db.update(users).set({ username, usernameLower: username.toLowerCase(), email: email.toLowerCase() }).where(eq(users.id, userId));
    } catch {
      return { ok: false, message: "That username is already taken.", fieldErrors: { username: "Username already taken." }, values: echo };
    }
    const from: Record<string, string> = {};
    const to: Record<string, string> = {};
    if (username !== target.username) {
      from.username = target.username;
      to.username = username;
    }
    if (email.toLowerCase() !== target.email) {
      from.email = target.email;
      to.email = email.toLowerCase();
    }
    await audit({ actor, action: "user.edited", entity: "user", entityId: userId, details: { username, from, to } });
    refresh();
    return { ok: true, message: `${username} updated.` };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Super Admin only: delete a person who has never submitted a claim (for example, added by mistake).
 * Branch users with claims cannot be removed, because the claims must keep their branch; disable them instead.
 */
export async function removeUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActionUser(["admin"]);
    const id = z.uuid().safeParse(formData.get("userId"));
    if (!id.success) return { ok: false, message: "Invalid request." };
    if (id.data === actor.id) return { ok: false, message: "You cannot remove your own account." };
    const [target] = await db.select().from(users).where(eq(users.id, id.data));
    if (!target) return { ok: false, message: "That user was already removed." };

    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(submissions).where(eq(submissions.branchUserId, target.id));
    if (n > 0) {
      return {
        ok: false,
        message: `${target.username} has ${n} ${n === 1 ? "claim" : "claims"} on record, so they can't be removed. Set their status to Disabled instead: they can no longer sign in, and their claims stay in History and Reports.`,
      };
    }
    const [{ a }] = await db.select({ a: sql<number>`count(*)::int` }).from(rentAgreements).where(eq(rentAgreements.branchUserId, target.id));
    if (a > 0) return { ok: false, message: `${target.username} has ${a} rent ${a === 1 ? "agreement" : "agreements"} on record, so they can't be removed. Set their status to Disabled instead.` };
    if (target.role === "area_manager") {
      const [{ m }] = await db.select({ m: sql<number>`count(*)::int` }).from(branchMappings).where(eq(branchMappings.areaManagerId, target.id));
      if (m > 0) return { ok: false, message: `${target.username} still has ${m} ${m === 1 ? "branch" : "branches"} mapped to them. Move those branches to another Area Manager on Branch Mapping first.` };
    }

    if (target.role === "regional_manager") {
      const [{ m }] = await db.select({ m: sql<number>`count(*)::int` }).from(areaManagerMappings).where(eq(areaManagerMappings.regionalManagerId, target.id));
      if (m > 0) return { ok: false, message: `${target.username} still has ${m} ${m === 1 ? "Area Manager" : "Area Managers"} mapped to them. Move them to another Regional Manager on Branch Mapping first.` };
    }

    await destroyAllSessionsFor(target.id);
    await db.delete(users).where(eq(users.id, target.id));
    await audit({ actor, action: "user.removed", entity: "user", entityId: target.id, details: { username: target.username, role: target.role, email: target.email } });
    refresh();
    return { ok: true, message: `${target.username} removed.` };
  } catch (e) {
    return fail(e);
  }
}
