export type AppRole = "branch" | "area_manager" | "regional_manager" | "head_office" | "admin";

export interface NavEntry {
  key: string;
  label: string;
  href: string;
  roles?: readonly AppRole[];
}

export const NAV: readonly NavEntry[] = [
  { key: "dashboard", label: "Dashboard", href: "/dashboard" },
  { key: "closing", label: "Branch Closing", href: "/closing" },
  { key: "closing_history", label: "Closing History", href: "/closing/history" },
  { key: "branches", label: "Branches", href: "/branches", roles: ["area_manager", "regional_manager", "head_office", "admin"] },
  { key: "users", label: "Users & Roles", href: "/admin/users", roles: ["head_office", "admin"] },
  { key: "mapping", label: "Branch Mapping", href: "/admin/mapping", roles: ["head_office", "admin"] },
  { key: "audit", label: "Audit Log", href: "/admin/audit", roles: ["admin"] },
];

export const NAV_ITEMS = NAV;

export function crumbsFor(pathname: string): Array<{ label: string; href?: string }> {
  const clean = pathname.split("?")[0] || "/";
  const match = NAV.find((item) => clean === item.href || clean.startsWith(`${item.href}/`));
  if (!match || match.href === "/dashboard") {
    return [{ label: "Dashboard", href: "/dashboard" }];
  }
  return [
    { label: "Dashboard", href: "/dashboard" },
    { label: match.label, href: match.href },
  ];
}

export function navFor(role?: string): NavEntry[] {
  if (!role) return [...NAV];
  return NAV.filter((item) => !item.roles || item.roles.includes(role as AppRole));
}
