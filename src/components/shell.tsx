"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useBusy } from "./busy";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Route } from "next";
import { Bell, CalendarDays, ChevronDown, ChevronRight, KeyRound, LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { logoutAction } from "@/server/auth-actions";
import { Logo, Mark } from "./brand";
import { crumbsFor, NAV } from "./nav";
import { NAV_ICONS } from "./sidebar-nav";
import { cn } from "./ui";
import { CommandPalette, type PaletteNav } from "./command-palette";
import { RefreshButton } from "./refresh-button";

import { SIDEBAR_STORAGE_KEY as STORAGE_KEY } from "./sidebar-boot";

let animTimer = 0;

export function SidebarToggle() {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setCollapsed(document.documentElement.dataset.sidebar === "collapsed"); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    // Hold overflow still while the width animates, so no scrollbar flashes mid-transition.
    const root = document.documentElement;
    root.dataset.sidebarAnim = "";
    window.clearTimeout(animTimer);
    animTimer = window.setTimeout(() => delete root.dataset.sidebarAnim, 380);
    if (next) document.documentElement.dataset.sidebar = "collapsed";
    else delete document.documentElement.dataset.sidebar;
    try {
      localStorage.setItem(STORAGE_KEY, next ? "collapsed" : "open");
    } catch {}
  };
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      aria-expanded={!collapsed}
      className="flex h-10 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white collapsed:justify-center collapsed:px-0"
    >
      <Icon className="size-[1.1rem] shrink-0" aria-hidden />
      <span className="whitespace-nowrap collapsed:sr-only">Collapse</span>
    </button>
  );
}

export function Brandmark() {
  return (
    <Link href="/dashboard" className="group/brand block w-full min-w-0" aria-label="Arman Financial home">
      {/* Open: the official full logo on a white plate, true to its colours. */}
      <span className="block rounded-xl bg-white px-3 py-2.5 shadow-[0_10px_24px_-12px_rgb(0_0_0/0.7)] ring-1 ring-white/20 transition-transform duration-200 group-hover/brand:-translate-y-px collapsed:hidden">
        <Logo priority className="max-w-none" />
      </span>
      {/* Collapsed rail: the emblem only. */}
      <span className="mx-auto hidden size-11 place-items-center rounded-full bg-white shadow-[0_6px_16px_-6px_rgb(0_0_0/0.6)] collapsed:grid">
        <Mark className="size-9" />
      </span>
    </Link>
  );
}

type TopbarUser = { username: string; roleLabel: string };

/** Sticky title bar: breadcrumb, reference search, alerts, date and the account menu. */
/**
 * Opens a popover while a mouse hovers its trigger (or the popover itself), with a short grace
 * period so the pointer can travel between them. Touch and keyboard keep click to open.
 */
function useHoverPopover(triggerId: string, popId: string) {
  useEffect(() => {
    const trigger = document.getElementById(triggerId);
    const pop = document.getElementById(popId);
    if (!trigger || !pop) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const open = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(timer);
      if (!pop.matches(":popover-open")) pop.showPopover();
    };
    const close = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        // Keep it open while focus is inside (someone tabbing through the menu).
        if (pop.matches(":popover-open") && !pop.contains(document.activeElement)) pop.hidePopover();
      }, 220);
    };
    for (const el of [trigger, pop]) {
      el.addEventListener("pointerenter", open);
      el.addEventListener("pointerleave", close);
    }
    return () => {
      clearTimeout(timer);
      for (const el of [trigger, pop]) {
        el.removeEventListener("pointerenter", open);
        el.removeEventListener("pointerleave", close);
      }
    };
  }, [triggerId, popId]);
}

export function Topbar({
  user,
  alerts,
  nav,
  canSearchUsers,
}: {
  user: TopbarUser | null;
  alerts: { href: string; count: number }[];
  nav: PaletteNav[];
  canSearchUsers: boolean;
}) {
  const pathname = usePathname();
  const crumbs = crumbsFor(pathname);
  const PageIcon = NAV_ICONS[crumbs.icon] ?? NAV_ICONS.home!;
  const totalAlerts = alerts.reduce((a, b) => a + b.count, 0);
  useHoverPopover("account-btn", "account-pop");
  const today = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date());


  return (
    <header className="no-print sticky top-0 z-30 border-b border-stone-200/80 bg-white/85 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">

        <div key={pathname} className="flex min-w-0 flex-1 items-center gap-3 animate-fade">
          <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-white shadow-[0_8px_18px_-8px_rgb(191_58_43/0.8)]">
            <span aria-hidden className="absolute inset-0 opacity-30 [background:repeating-linear-gradient(0deg,#fff_0_1px,transparent_1px_6px)]" />
            <PageIcon className="relative size-[1.15rem]" aria-hidden />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-brand-700">
              {crumbs.section}
              <ChevronRight className="size-3 text-brand-300" aria-hidden />
            </p>
            <h2 className="truncate font-display text-[1.05rem] font-extrabold text-ink [font-stretch:108%]">{crumbs.page}</h2>
          </div>
        </div>

        <CommandPalette nav={nav} canSearchUsers={canSearchUsers} />

        <span className="hidden items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-stone-500 xl:flex">
          <CalendarDays className="size-4 text-stone-400" aria-hidden />
          {today}
        </span>

        <RefreshButton className="max-[359px]:hidden" />

        {/* Alerts */}
        <button
          type="button"
          popoverTarget="alerts-pop"
          aria-label={totalAlerts ? `${totalAlerts} items waiting for you` : "No items waiting"}
          className="relative grid size-10 cursor-pointer place-items-center rounded-xl bg-white text-stone-700 shadow-[0_1px_2px_rgb(43_23_20/0.06),0_6px_14px_-8px_rgb(43_23_20/0.28)] ring-1 ring-stone-300/80 transition-[background-color,color,box-shadow,transform] hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-300 active:scale-95"
        >
          <Bell className="size-[1.15rem]" aria-hidden />
          {totalAlerts ? (
            <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white ring-2 ring-white tabular">{totalAlerts}</span>
          ) : null}
        </button>
        <div id="alerts-pop" popover="auto" className="top-pop w-80 rounded-2xl bg-white p-2 text-sm shadow-[0_24px_48px_-16px_rgb(43_23_20/0.35)] ring-1 ring-stone-900/10">
          <p className="px-3 pb-2 pt-2 font-display text-sm font-bold text-ink">Waiting for you</p>
          {alerts.length ? (
            <ul>
              {alerts.map((a) => {
                const label = NAV.find((n) => n.href === a.href)?.label ?? a.href;
                return (
                  <li key={a.href}>
                    <Link href={a.href as Route} className="flex items-center justify-between rounded-xl px-3 py-2.5 transition-colors hover:bg-brand-50">
                      <span className="font-medium text-stone-700">{label}</span>
                      <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white tabular">{a.count}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-3 pb-3 text-stone-500">You&apos;re all caught up.</p>
          )}
        </div>

        {/* Account */}
        {user ? (
          <>
            <button
              type="button"
              id="account-btn"
              popoverTarget="account-pop"
              popoverTargetAction="show"
              className="group/acct flex cursor-pointer items-center gap-2.5 rounded-xl bg-white py-1 pl-1 pr-2.5 shadow-[0_1px_2px_rgb(43_23_20/0.06),0_6px_14px_-8px_rgb(43_23_20/0.28)] ring-1 ring-stone-300/80 transition-[background-color,box-shadow,transform] hover:bg-brand-50 hover:ring-brand-300 active:scale-[0.98]"
              aria-label="Account menu"
            >
              <Avatar name={user.username} />
              <span className="hidden text-left leading-tight sm:block">
                <span className="block text-sm font-semibold text-ink">{user.username}</span>
                <span className="block text-[11px] font-medium text-brand-700">{user.roleLabel}</span>
              </span>
              <ChevronDown className="size-4 text-stone-400 transition-colors group-hover/acct:text-brand-600" aria-hidden />
            </button>
            <div id="account-pop" popover="auto" className="top-pop w-64 rounded-2xl bg-white p-2 text-sm shadow-[0_24px_48px_-16px_rgb(43_23_20/0.35)] ring-1 ring-stone-900/10">
              <div className="flex items-center gap-3 rounded-xl bg-paper px-3 py-3">
                <Avatar name={user.username} />
                <div className="min-w-0 leading-tight">
                  <p className="truncate font-semibold text-ink">{user.username}</p>
                  <p className="text-xs text-brand-700">{user.roleLabel}</p>
                </div>
              </div>
              <Link href="/account/password" className="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-stone-700 transition-colors hover:bg-stone-100">
                <KeyRound className="size-4 text-stone-400" aria-hidden /> Change password
              </Link>
              <form action={logoutAction}>
                <SignOutButton className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-brand-700 transition-colors hover:bg-brand-50" />
              </form>
            </div>
          </>
        ) : null}
      </div>
    </header>
  );
}

/** Sign-out submit button: shows the branded loader while the session closes. */
export function SignOutButton({ className, label = "Sign out" }: { className?: string; label?: string }) {
  const { pending } = useFormStatus();
  useBusy(pending, "Signing you out");
  return (
    <button type="submit" disabled={pending} className={className}>
      <LogOut className="size-4" aria-hidden /> {label}
    </button>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-800 text-xs font-bold uppercase text-white shadow-[0_4px_10px_-4px_rgb(191_58_43/0.7)] ring-2 ring-white",
        className,
      )}
    >
      {name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2) || "?"}
    </span>
  );
}
