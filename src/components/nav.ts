import type { Module, Role } from "@/db/schema";
import { userModules } from "@/lib/access";

export type NavSection = "Workspace" | "Head Office" | "Administration";
export type NavItem = { href: string; label: string; icon: string; section: NavSection; roles: readonly Role[]; module?: Module };

const ALL = ["branch", "area_manager", "regional_manager", "head_office", "admin"] as const;
const HO = ["head_office", "admin"] as const;

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: "home", section: "Workspace", roles: ALL },
  { href: "/petty-cash", label: "Petty Cash", icon: "wallet", section: "Workspace", roles: ALL, module: "petty_cash" },
  { href: "/rent", label: "Rent", icon: "building", section: "Workspace", roles: ALL, module: "rent" },
  { href: "/rent-agreements", label: "Rent Agreements", icon: "agreement", section: "Workspace", roles: ALL, module: "rent" },
  { href: "/history", label: "History", icon: "history", section: "Workspace", roles: ALL },
  { href: "/branches", label: "Branches", icon: "store", section: "Workspace", roles: ["area_manager", "regional_manager", "head_office", "admin"] },
  { href: "/resubmit", label: "Resubmit Requests", icon: "refresh", section: "Head Office", roles: HO },
  { href: "/limits", label: "Item Limits", icon: "sliders", section: "Head Office", roles: HO, module: "petty_cash" },
  { href: "/reports", label: "Reports", icon: "sheet", section: "Head Office", roles: HO },
  { href: "/admin/users", label: "Users & Roles", icon: "users", section: "Administration", roles: HO },
  { href: "/admin/mapping", label: "Branch Mapping", icon: "map", section: "Administration", roles: HO },
  { href: "/admin/audit", label: "Audit Log", icon: "shield", section: "Administration", roles: ["admin"] },
];

/** Menu items for a user: by role, and by the modules they handle. */
export function navFor(user: { role: Role; modules?: readonly Module[] | null }) {
  const mods = userModules(user);
  return NAV.filter((n) => n.roles.includes(user.role) && (!n.module || mods.includes(n.module)));
}

/** Section, page name and icon for the title bar. */
export function crumbsFor(pathname: string): { section: string; page: string; icon: string } {
  if (pathname.startsWith("/submissions/")) return { section: "Workspace", page: "Claim details", icon: "doc" };
  if (pathname.startsWith("/account")) return { section: "Account", page: "Change password", icon: "key" };
  const item = NAV.find((n) => pathname === n.href || pathname.startsWith(`${n.href}/`));
  return item ? { section: item.section, page: item.label, icon: item.icon } : { section: "Workspace", page: "Home", icon: "home" };
}
