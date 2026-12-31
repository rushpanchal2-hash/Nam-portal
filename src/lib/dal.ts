import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Role } from "@/db/schema";
import { readSession, type SessionUser } from "./session";

/** One session lookup per request, shared by every component and action that asks. */
export const getCurrentUser = cache(readSession);

/**
 * For pages: redirects to /login when signed out, to the password page when a change
 * is required, and to /dashboard when the role isn't allowed here.
 */
export async function requireUser(roles?: readonly Role[], opts?: { allowPasswordChange?: boolean }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !opts?.allowPasswordChange) redirect("/account/password");
  if (roles && !roles.includes(user.role)) redirect("/dashboard");
  return user;
}

export class AuthError extends Error {}

/** For server actions and route handlers: never trust the client, re-check every call. */
export async function requireActionUser(roles?: readonly Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Your session has expired. Please sign in again.");
  if (user.mustChangePassword) throw new AuthError("Please change your password first.");
  if (roles && !roles.includes(user.role)) throw new AuthError("You are not allowed to do that.");
  return user;
}

export const ROLES = {
  reviewersHo: ["head_office", "admin"] as const,
  managers: ["head_office", "admin"] as const,
  areaManager: ["area_manager"] as const,
  reviewers: ["area_manager", "regional_manager", "head_office", "admin"] as const,
  branch: ["branch"] as const,
  /** Rent agreements are uploaded by the branch or Head Office only. */
  agreementUpload: ["branch", "head_office", "admin"] as const,
};
