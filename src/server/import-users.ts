"use server";

import { refresh } from "next/cache";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditLog, branchMappings, users, type Module, type Role } from "@/db/schema";
import { ROLE_LABEL } from "@/lib/constants";
import { temporaryPassword } from "@/lib/crypto";
import { AuthError, requireActionUser, ROLES } from "@/lib/dal";
import type { SessionUser } from "@/lib/session";
import { hashPassword } from "@/lib/password";
import { clientIp } from "@/lib/request";
import { passwordSchema, usernameSchema } from "@/lib/validation";

const MAX_IMPORT_ROWS = 300;

export type ImportRow = { line: number; username: string; email: string; role: string; areaManager?: string; modules?: string };

/** new: will be added. exists / duplicate: skipped with a notice. error: must be fixed first. */
export type RowStatus = "new" | "exists" | "duplicate" | "error";
export type CheckedRow = { line: number; username: string; status: RowStatus; notes: string[] };
export type ImportCheck = { ok: true; rows: CheckedRow[] } | { ok: false; message: string };
export type ImportResult =
  | { ok: true; created: { username: string; email: string; role: Role; areaManager: string | null; password: string }[]; skipped: number }
  | { ok: false; message: string; rows?: CheckedRow[] };

const ROLE_ALIASES: Record<string, Role> = {
  branch: "branch",
  "area manager": "area_manager",
  area_manager: "area_manager",
  am: "area_manager",
  "regional manager": "regional_manager",
  regional_manager: "regional_manager",
  rm: "regional_manager",
  "head office": "head_office",
  head_office: "head_office",
  ho: "head_office",
  admin: "admin",
  "super admin": "admin",
};

function parseModules(raw: string | undefined): Module[] | null {
  const v = (raw ?? "").trim().toLowerCase();
  if (!v || v === "both" || v === "all") return ["petty_cash", "rent"];
  const out = new Set<Module>();
  for (const part of v.split(/[;,|/+&]| and /).map((p) => p.trim()).filter(Boolean)) {
    if (["pa", "petty cash", "petty_cash", "pettycash"].includes(part)) out.add("petty_cash");
    else if (["rent", "re"].includes(part)) out.add("rent");
    else return null;
  }
  return out.size ? [...out] : null;
}

const emailSchema = z.email();

type Planned = {
  line: number;
  username: string;
  key: string;
  email: string;
  role: Role | null;
  areaManager: string;
  modules: Module[];
  status: RowStatus;
  notes: string[];
};

/**
 * The rules, applied the same way for the preview and for the real import:
 * - A username that already exists is skipped and left unchanged.
 * - A username repeated in the file is taken from its first line; later lines are skipped.
 * - Any other problem (bad email, unknown role, unknown Area Manager) must be fixed before anything is added.
 */
async function plan(actor: SessionUser, rows: ImportRow[]) {
  const seen = new Map<string, number>();
  const planned: Planned[] = rows.map((r) => {
    const line = Number(r.line) || 0;
    const username = String(r.username ?? "").trim();
    const key = username.toLowerCase();
    const email = String(r.email ?? "").trim().toLowerCase();
    const role = ROLE_ALIASES[String(r.role ?? "").trim().toLowerCase().replace(/\s+/g, " ")] ?? null;
    const areaManager = String(r.areaManager ?? "").trim();
    const modules = parseModules(r.modules);
    const notes: string[] = [];

    if (username && seen.has(key)) {
      return { line, username, key, email, role, areaManager, modules: modules ?? [], status: "duplicate" as const, notes: [`Same username as line ${seen.get(key)}. Skipped.`] };
    }
    if (username) seen.set(key, line);

    const u = usernameSchema.safeParse(username);
    if (!u.success) notes.push(u.error.issues[0]?.message ?? "Invalid username.");
    if (!emailSchema.safeParse(email).success) notes.push(`"${email || "(blank)"}" is not a valid email address.`);
    if (!role) notes.push(`Role "${r.role || "(blank)"}" should be Branch, Area Manager, Regional Manager or Head Office${actor.role === "admin" ? " (or Super Admin)" : ""}.`);
    if (role === "admin" && actor.role !== "admin") notes.push("Only a Super Admin can add a Super Admin.");
    if (!modules) notes.push(`Modules "${r.modules}" should be Petty Cash, Rent or both.`);
    if (areaManager && role && role !== "branch") notes.push("Only Branch users report to an Area Manager. Leave area_manager empty for this row.");
    return { line, username, key, email, role, areaManager, modules: modules ?? ["petty_cash", "rent"], status: notes.length ? ("error" as const) : ("new" as const), notes };
  });

  // Existing accounts: skip them, whatever the file says about them.
  const keys = [...new Set(planned.map((p) => p.key).filter(Boolean))];
  const amKeys = [...new Set(planned.map((p) => p.areaManager.toLowerCase()).filter(Boolean))];
  const lookup = [...new Set([...keys, ...amKeys])];
  const existing = lookup.length ? await db.select({ id: users.id, key: users.usernameLower, username: users.username, role: users.role }).from(users).where(inArray(users.usernameLower, lookup)) : [];
  const byKey = new Map(existing.map((e) => [e.key, e]));

  for (const p of planned) {
    if (p.status === "duplicate") continue;
    const found = byKey.get(p.key);
    if (found) {
      p.status = "exists";
      p.notes = [`Already exists as ${ROLE_LABEL[found.role]}. Skipped; nothing about this user changes.`];
    }
  }

  // Area Managers named on new branch rows must exist already, or be added by this file.
  const newAms = new Set(planned.filter((p) => p.status === "new" && p.role === "area_manager").map((p) => p.key));
  for (const p of planned) {
    if (p.status !== "new" || !p.areaManager) continue;
    const k = p.areaManager.toLowerCase();
    const found = byKey.get(k);
    if (found && found.role !== "area_manager") p.notes.push(`"${p.areaManager}" is a ${ROLE_LABEL[found.role]}, not an Area Manager.`);
    else if (!found && !newAms.has(k)) p.notes.push(`Area Manager "${p.areaManager}" was not found. Add them in this file or on Users & Roles first.`);
    if (p.notes.length) p.status = "error";
  }

  const ids = new Map(existing.filter((e) => e.role === "area_manager").map((e) => [e.key, e.id]));
  return { planned, amIds: ids };
}

const view = (planned: Planned[]): CheckedRow[] => planned.map((p) => ({ line: p.line, username: p.username, status: p.status, notes: p.notes }));

function guard(rows: unknown): string | null {
  if (!Array.isArray(rows) || rows.length === 0) return "The file has no user rows.";
  if (rows.length > MAX_IMPORT_ROWS) return `Import at most ${MAX_IMPORT_ROWS} users at a time. Split the file and upload each part.`;
  return null;
}

/** Preview: checks every row against the rules and the database. Adds nothing. */
export async function checkImportAction(rows: ImportRow[]): Promise<ImportCheck> {
  try {
    const actor = await requireActionUser(ROLES.managers);
    const bad = guard(rows);
    if (bad) return { ok: false, message: bad };
    const { planned } = await plan(actor, rows);
    return { ok: true, rows: view(planned) };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, message: e.message };
    console.error(e);
    return { ok: false, message: "Could not check the file. Please try again." };
  }
}

/** Adds the new rows, skips existing and repeated ones, and maps new branches to their Area Manager. */
export async function importUsersAction(rows: ImportRow[], commonPassword?: string): Promise<ImportResult> {
  try {
    const actor = await requireActionUser(ROLES.managers);
    const bad = guard(rows);
    if (bad) return { ok: false, message: bad };
    // Optional: one starting password for everyone in this file. They still must change it at first sign-in.
    const common = commonPassword ? passwordSchema.safeParse(commonPassword) : null;
    if (common && !common.success) return { ok: false, message: `Common password: ${common.error.issues[0]?.message ?? "not strong enough."}` };

    // Re-check on the server: the database may have changed since the preview.
    const { planned, amIds } = await plan(actor, rows);
    const errors = planned.filter((p) => p.status === "error").length;
    if (errors) return { ok: false, message: `${errors} ${errors === 1 ? "row needs" : "rows need"} fixing. Nothing was added.`, rows: view(planned) };
    const toAdd = planned.filter((p) => p.status === "new");
    if (!toAdd.length) return { ok: false, message: "Every user in this file already exists. Nothing to add.", rows: view(planned) };

    const prepared = toAdd.map((p) => ({ ...p, role: p.role!, password: common?.data ?? temporaryPassword(), hash: "" }));
    // Hashes are salted, so even a common password gets its own hash per user.
    for (let i = 0; i < prepared.length; i += 8) {
      await Promise.all(prepared.slice(i, i + 8).map(async (p) => (p.hash = await hashPassword(p.password))));
    }

    const ip = await clientIp().catch(() => null);
    await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(users)
        .values(
          prepared.map((p) => ({
            username: p.username,
            usernameLower: p.key,
            email: p.email,
            passwordHash: p.hash,
            role: p.role,
            status: "approved" as const,
            modules: p.role === "head_office" && actor.role === "admin" ? p.modules : (["petty_cash", "rent"] as Module[]),
            mustChangePassword: true,
          })),
        )
        .onConflictDoNothing({ target: users.usernameLower })
        .returning({ id: users.id, key: users.usernameLower });
      // Someone added one of these usernames since the check: roll everything back.
      if (inserted.length !== prepared.length) throw new ImportConflict();

      const idOf = new Map([...amIds, ...inserted.map((r) => [r.key, r.id] as const)]);
      const mappings = prepared
        .filter((p) => p.role === "branch" && p.areaManager)
        .map((p) => ({ branchUserId: idOf.get(p.key)!, areaManagerId: idOf.get(p.areaManager.toLowerCase())!, updatedById: actor.id }));
      if (mappings.length) await tx.insert(branchMappings).values(mappings);

      await tx.insert(auditLog).values(
        prepared.map((p) => ({
          actorId: actor.id,
          actorName: actor.username,
          action: "user.created",
          entity: "user",
          entityId: idOf.get(p.key)!,
          details: {
            username: p.username,
            role: p.role,
            via: "csv",
            ...(common?.data ? { commonPassword: true } : {}),
            ...(p.role === "head_office" && actor.role === "admin" ? { modules: p.modules } : {}),
            ...(p.areaManager ? { areaManager: p.areaManager } : {}),
          },
          ip,
        })),
      );
    });

    refresh();
    return {
      ok: true,
      skipped: planned.length - prepared.length,
      created: prepared.map((p) => ({ username: p.username, email: p.email, role: p.role, areaManager: p.areaManager || null, password: p.password })),
    };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, message: e.message };
    if (e instanceof ImportConflict) return { ok: false, message: "Someone added one of these usernames just now. Nothing was added; check the file again." };
    console.error(e);
    return { ok: false, message: "Something went wrong. Nothing was added; please try again." };
  }
}

class ImportConflict extends Error {}
