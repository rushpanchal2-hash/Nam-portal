"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Route } from "next";
import { ChevronRight, KeyRound, X } from "lucide-react";
import { logoutAction } from "@/server/auth-actions";
import { Mark } from "./brand";
import type { NavSection } from "./nav";
import { Avatar, SignOutButton } from "./shell";
import { NAV_ICONS } from "./sidebar-nav";
import { cn } from "./ui";

export type DockItem = { href: string; label: string; icon: string; section: NavSection };

/** Tabs kept on the dock itself; everything else lives in the "More" sheet. */
const DOCK_HREFS = ["/dashboard", "/petty-cash", "/rent", "/history"];
const SHORT: Record<string, string> = { "/petty-cash": "Petty Cash", "/dashboard": "Home" };

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** The More icon: four tiles that turn into a cross while the sheet is open. */
function MoreIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5 overflow-visible" aria-hidden>
      <g className="origin-center transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]" style={{ transform: open ? "rotate(45deg)" : "none" }}>
        <rect x="4.2" y="4.2" width="6.3" height="6.3" rx="2" fill={open ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" />
        <rect x="13.5" y="4.2" width="6.3" height="6.3" rx={open ? 2 : 3.15} fill="currentColor" stroke="currentColor" strokeWidth="1.8" />
        <rect x="4.2" y="13.5" width="6.3" height="6.3" rx="2" fill={open ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" />
        <rect x="13.5" y="13.5" width="6.3" height="6.3" rx="2" fill={open ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" />
      </g>
    </svg>
  );
}

/**
 * Phone and tablet navigation (below lg): a floating glass dock with the main tabs and a sliding
 * brand pill, plus a "More" sheet above it with every page, the account and sign out.
 * The sheet closes on back gesture, Escape, a tap outside, or navigation.
 */
export function MobileDock({
  items,
  badges = {},
  user,
}: {
  items: DockItem[];
  badges?: Record<string, number>;
  user: { username: string; roleLabel: string };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  /** Leaving from the open sheet: replace its history entry, so Back returns to the page before. */
  const go = (e: React.MouseEvent, href: string) => {
    if (!openRef.current) return;
    e.preventDefault();
    setOpen(false);
    if (isActive(pathname, href)) {
      if (history.state?.afslSheet) history.back();
      return;
    }
    router.replace(href as Route);
  };

  const tabs = DOCK_HREFS.map((h) => items.find((i) => i.href === h)).filter((i): i is DockItem => !!i);
  const extra = items.filter((i) => !DOCK_HREFS.includes(i.href));
  const activeTab = tabs.findIndex((t) => isActive(pathname, t.href));
  const pill = open || activeTab < 0 ? tabs.length : activeTab;
  const moreBadge = extra.reduce((a, i) => a + (badges[i.href] ?? 0), 0);

  const close = useCallback(() => {
    if (!openRef.current) return;
    setOpen(false);
    if (history.state?.afslSheet) history.back();
  }, []);
  const show = useCallback(() => {
    setOpen(true);
    history.pushState({ ...history.state, afslSheet: true }, "");
  }, []);

  // Back gesture closes the sheet instead of leaving the page.
  useEffect(() => {
    const onPop = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
  }, [close]);

  // Any navigation closes the sheet.
  useEffect(() => {
    setOpen(false); // eslint-disable-line react-hooks/set-state-in-effect
  }, [pathname]);

  // Keep the page still behind the sheet.
  useEffect(() => {
    document.documentElement.classList.toggle("sheet-open", open);
  }, [open]);

  const sections = [...new Set(extra.map((i) => i.section))];

  return (
    <div className="no-print lg:hidden">
      {/* Scrim */}
      <div
        aria-hidden
        onClick={close}
        className={cn(
          "fixed inset-0 z-40 bg-ink/35 backdrop-blur-[2px] transition-opacity duration-300",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      {/* More sheet, opening above the dock */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="All pages"
        aria-hidden={!open}
        inert={!open}
        className={cn(
          "fixed inset-x-3 bottom-[calc(max(12px,env(safe-area-inset-bottom))+76px)] z-40 mx-auto max-w-md origin-bottom overflow-hidden rounded-[28px] bg-white shadow-[0_30px_70px_-20px_rgb(43_23_20/0.5)] ring-1 ring-stone-900/10 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] sm:inset-x-6",
          open ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-6 scale-[0.97] opacity-0",
        )}
      >
        {/* Account header on the brand surface */}
        <div className="relative flex items-center gap-3 border-b border-stone-100 bg-gradient-to-br from-brand-50 to-white px-4 py-4 text-ink">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white shadow-sm ring-1 ring-stone-200">
            <Mark className="size-8" />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate font-display text-base font-bold">{user.username}</p>
            <p className="text-xs text-stone-500">{user.roleLabel} · Arman Financial</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close menu"
            className="grid size-9 cursor-pointer place-items-center rounded-full bg-white text-stone-500 ring-1 ring-stone-200 transition-colors hover:bg-stone-100 hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className="max-h-[min(56dvh,30rem)] space-y-4 overflow-y-auto overscroll-contain px-3 pb-3 pt-4">
          {sections.map((section) => (
            <div key={section}>
              <p className="mb-2 px-1 text-[11px] font-semibold text-stone-500">{section}</p>
              <div className="grid grid-cols-3 gap-2">
                {extra
                  .filter((i) => i.section === section)
                  .map((i) => {
                    const Icon = NAV_ICONS[i.icon] ?? NAV_ICONS.home!;
                    const active = isActive(pathname, i.href);
                    const n = badges[i.href] ?? 0;
                    return (
                      <Link
                        key={i.href}
                        href={i.href as Route}
                        onClick={(e) => go(e, i.href)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "relative flex min-h-[78px] flex-col items-center justify-center gap-1.5 rounded-2xl px-1.5 py-2.5 text-center text-[12px] font-semibold leading-tight transition-[background-color,transform] active:scale-95",
                          active ? "bg-brand-50 text-brand-700 ring-1 ring-brand-200" : "bg-stone-50 text-stone-700 ring-1 ring-stone-200/70 hover:bg-stone-100",
                        )}
                      >
                        <span
                          className={cn(
                            "grid size-9 place-items-center rounded-xl",
                            active ? "bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_6px_14px_-6px_rgb(191_58_43/0.7)]" : "bg-white text-brand-600 ring-1 ring-stone-200",
                          )}
                        >
                          <Icon className="size-[18px]" aria-hidden />
                        </span>
                        {i.label}
                        {n > 0 ? (
                          <span className="absolute right-1.5 top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">
                            {n > 99 ? "99+" : n}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
              </div>
            </div>
          ))}

          <div className="space-y-1.5 border-t border-stone-100 pt-3">
            <Link
              href="/account/password"
              onClick={(e) => go(e, "/account/password")}
              className="flex items-center gap-3 rounded-2xl px-3 py-3 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50"
            >
              <Avatar name={user.username} className="size-8" />
              <span className="flex-1">Change password</span>
              <KeyRound className="size-4 text-stone-400" aria-hidden />
              <ChevronRight className="size-4 text-stone-300" aria-hidden />
            </Link>
            <form action={logoutAction}>
              <SignOutButton className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-bold text-brand-700 ring-1 ring-brand-100 transition-[background-color,transform] hover:bg-brand-100 active:scale-[0.98] disabled:opacity-60" />
            </form>
          </div>
        </div>
      </div>

      {/* The dock */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-[26px] bg-white/90 p-1.5 shadow-[0_16px_40px_-10px_rgb(43_23_20/0.35)] ring-1 ring-stone-900/[0.08] backdrop-blur-xl sm:inset-x-6"
      >
        <div className="relative grid h-14" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
          {/* Sliding brand pill under the active tab */}
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 rounded-[20px] bg-gradient-to-b from-brand-50 to-brand-100/70 ring-1 ring-brand-200/80 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{ width: `${100 / (tabs.length + 1)}%`, transform: `translateX(${pill * 100}%)` }}
          />
          {tabs.map((t) => {
            const Icon = NAV_ICONS[t.icon] ?? NAV_ICONS.home!;
            const active = !open && isActive(pathname, t.href);
            const n = badges[t.href] ?? 0;
            return (
              <Link
                key={t.href}
                href={t.href as Route}
                aria-current={active ? "page" : undefined}
                onClick={(e) => go(e, t.href)}
                className={cn(
                  "relative z-[1] flex flex-col items-center justify-center gap-0.5 rounded-[20px] text-[11px] transition-[color,transform] active:scale-95",
                  active ? "font-bold text-brand-700" : "font-medium text-stone-500 hover:text-ink",
                )}
              >
                <span className="relative">
                  <Icon className="size-5" strokeWidth={active ? 2.3 : 1.8} aria-hidden />
                  {n > 0 ? (
                    <span className="absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[9px] font-bold text-white ring-2 ring-white">
                      {n > 99 ? "99+" : n}
                    </span>
                  ) : null}
                </span>
                <span className="max-w-full truncate px-0.5">{SHORT[t.href] ?? t.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => (open ? close() : show())}
            aria-expanded={open}
            aria-label={open ? "Close menu" : "More pages"}
            className={cn(
              "relative z-[1] flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[20px] text-[11px] transition-[color,transform] active:scale-95",
              open ? "font-bold text-brand-700" : "font-medium text-stone-500 hover:text-ink",
            )}
          >
            <span className="relative">
              <MoreIcon open={open} />
              {moreBadge > 0 && !open ? <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-brand-600 ring-2 ring-white" /> : null}
            </span>
            <span>{open ? "Close" : "More"}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
