"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Route } from "next";
import {
  Building2,
  FileSignature,
  FileSpreadsheet,
  FileText,
  KeyRound,
  History,
  House,
  Network,
  RefreshCcw,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "./ui";
import type { NavItem } from "./nav";

export const NAV_ICONS: Record<string, LucideIcon> = {
  home: House,
  wallet: Wallet,
  building: Building2,
  agreement: FileSignature,
  history: History,
  refresh: RefreshCcw,
  sheet: FileSpreadsheet,
  users: Users,
  map: Network,
  shield: ShieldCheck,
  doc: FileText,
  key: KeyRound,
  store: Store,
  sliders: SlidersHorizontal,
};

/** Dark branded navigation. Collapses to an icon rail with hover labels when the sidebar is collapsed. */
export function SidebarNav({ items, badges, onNavigate }: { items: NavItem[]; badges?: Record<string, number>; onNavigate?: () => void }) {
  const pathname = usePathname();
  const sections = [...new Set(items.map((i) => i.section))];

  return (
    <nav aria-label="Main" className="space-y-5">
      {sections.map((section) => (
        <div key={section}>
          <p className="mb-1.5 whitespace-nowrap px-3 text-[11px] font-semibold text-white/55 collapsed:sr-only">{section}</p>
          <div aria-hidden className="mx-auto mb-2 hidden h-px w-8 bg-white/10 collapsed:block" />
          <ul className="space-y-1">
            {items
              .filter((i) => i.section === section)
              .map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = NAV_ICONS[item.icon] ?? House;
                const badge = badges?.[item.href];
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href as Route}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group/nav relative flex h-11 items-center gap-3 whitespace-nowrap rounded-xl px-3 text-sm font-medium transition-[background-color,color] duration-150 collapsed:justify-center collapsed:px-0",
                        active
                          ? "bg-white font-semibold text-ink shadow-[0_8px_20px_-10px_rgb(0_0_0/0.6)]"
                          : "text-white/90 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <span
                        className={cn(
                          "relative grid size-8 shrink-0 place-items-center rounded-lg transition-colors",
                          active ? "bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_4px_10px_-4px_rgb(43_134_191/0.8)]" : "text-white/75 group-hover/nav:text-white",
                        )}
                      >
                        <Icon className="size-[1.1rem]" aria-hidden />
                        {badge ? <span aria-hidden className="absolute -right-0.5 -top-0.5 hidden size-2.5 rounded-full bg-brand-500 ring-2 ring-[#14354a] collapsed:block" /> : null}
                      </span>
                      <span className="flex-1 truncate collapsed:sr-only">{item.label}</span>
                      {badge ? (
                        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold tabular collapsed:hidden", active ? "bg-brand-600 text-white" : "bg-brand-500 text-white")}>
                          {badge}
                        </span>
                      ) : null}
                      {/* Hover label in the collapsed rail */}
                      <span
                        role="tooltip"
                        className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity duration-150 collapsed:block group-hover/nav:opacity-100 group-focus-visible/nav:opacity-100"
                      >
                        {item.label}
                        {badge ? ` · ${badge}` : ""}
                      </span>
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
