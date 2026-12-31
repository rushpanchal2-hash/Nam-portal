export interface NavItem {
  label: string;
  href: string;
  roles?: Array<"branch" | "area_manager" | "regional_manager" | "head_office" | "admin">;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Branch Closing", href: "/closing" },
  { label: "Closing History", href: "/closing/history" },
  { label: "Branches", href: "/branches", roles: ["area_manager", "regional_manager", "head_office", "admin"] },
  { label: "Users & Roles", href: "/admin/users", roles: ["head_office", "admin"] },
  { label: "Branch Mapping", href: "/admin/mapping", roles: ["head_office", "admin"] },
  { label: "Audit Log", href: "/admin/audit", roles: ["admin"] },
];
