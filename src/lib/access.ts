import type { Module, Role } from "@/db/schema";

export const ALL_MODULES: readonly Module[] = ["petty_cash", "rent"];

/**
 * Modules a user handles. Head Office users can be limited by the Super Admin
 * (for example one person for Petty Cash, another for Rent); every other role has both.
 */
export function userModules(user: { role: Role; modules?: readonly Module[] | null }): Module[] {
  if (user.role !== "head_office") return [...ALL_MODULES];
  return ALL_MODULES.filter((m) => user.modules?.includes(m));
}

export const canUseModule = (user: { role: Role; modules?: readonly Module[] | null }, module: Module) => userModules(user).includes(module);
