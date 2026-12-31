"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Route } from "next";
import {
  ArrowRight,
  Banknote,
  Building2,
  CalendarDays,
  CircleCheck,
  CircleX,
  Clock3,
  Coins,
  CornerDownLeft,
  FileSearch,
  FileSpreadsheet,
  History,
  KeyRound,
  Loader2,
  PencilLine,
  Plus,
  RefreshCcw,
  Search,
  SlidersHorizontal,
  Store,
  Tag,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { MODULE_LABEL, ROLE_LABEL, SUBMISSION_STATUS_LABEL, USER_STATUS_LABEL } from "@/lib/constants";
import { formatINR, formatINRCompact, formatMonthKey } from "@/lib/format";
import { paletteIntents, type Intent, type IntentIcon } from "@/lib/palette-intents";
import { paletteSearch, type PaletteResults } from "@/server/search";
import { progress } from "./progress";
import { NAV_ICONS } from "./sidebar-nav";
import { cn } from "./ui";

export type PaletteNav = { href: string; label: string; icon: string; section: string };

type Item = {
  key: string;
  group: string;
  href: string;
  icon: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  onPick?: () => void;
};

/** Pages whose own filter bar reads ?q=, so a search can be applied to the page in view. */
const FILTERABLE = ["/history", "/petty-cash", "/rent", "/rent-agreements", "/resubmit", "/admin/users", "/admin/audit"];
const RECENT_KEY = "afsl-recent-search";

const INTENT_ICON: Record<IntentIcon, LucideIcon> = {
  calendar: CalendarDays,
  clock: Clock3,
  check: CircleCheck,
  x: CircleX,
  pencil: PencilLine,
  coins: Coins,
  banknote: Banknote,
  plus: Plus,
  sheet: FileSpreadsheet,
  store: Store,
  refresh: RefreshCcw,
  key: KeyRound,
  filter: SlidersHorizontal,
};

/** What a few typed words can do, shown under the box when it is empty. */
const TIPS_REVIEWER = ["B0007", "pending", "nov", "above 5000", "changed", "voucher", "Printing"];
const TIPS_BRANCH = ["PA-000", "pending", "rejected", "nov", "new rent", "Printing"];

const STATUS_DOT: Record<string, string> = {
  pending_area_manager: "bg-amber-500",
  pending_regional_manager: "bg-violet-500",
  pending_head_office: "bg-sky-500",
  approved: "bg-emerald-500",
  rejected_area_manager: "bg-brand-600",
  rejected_regional_manager: "bg-brand-600",
  rejected_head_office: "bg-brand-600",
};

function readRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]").slice(0, 5);
  } catch {
    return [];
  }
}

/** Highlights the matched part of a label. */
function Mark({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-brand-100 px-0.5 text-brand-800">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

/**
 * The command palette: one box that searches claims, people and pages.
 * Opens with Ctrl/Cmd+K or "/", moves with the arrow keys, opens a result with Enter.
 */
export function CommandPalette({ nav, canSearchUsers }: { nav: PaletteNav[]; canSearchUsers: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PaletteResults>({ claims: [], users: [], branches: [], heads: [] });
  const reviewer = nav.some((n) => n.href === "/branches");
  const admin = nav.some((n) => n.href === "/resubmit");
  const modules = useMemo(() => ["petty_cash", "rent"].filter((m) => nav.some((n) => n.href === (m === "rent" ? "/rent" : "/petty-cash"))), [nav]);
  const [resultsFor, setResultsFor] = useState("");
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const seq = useRef(0);
  const term = q.trim();

  const open = () => {
    setRecent(readRecent());
    dialog.current?.showModal();
    requestAnimationFrame(() => input.current?.select());
  };
  const close = () => dialog.current?.close();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = /input|textarea|select/i.test(t.tagName) || t.isContentEditable;
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (dialog.current?.open) close();
        else open();
      } else if (e.key === "/" && !typing && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Debounced live search; stale replies are ignored.
  useEffect(() => {
    if (!term) return;
    const id = ++seq.current;
    const t = setTimeout(() => {
      startTransition(async () => {
        const r = await paletteSearch(term);
        if (id === seq.current) {
          setResults(r);
          setResultsFor(term);
        }
      });
    }, 180);
    return () => clearTimeout(t);
  }, [term]);

  const go = (href: string, remember = true) => {
    if (remember && term) {
      const next = [term, ...readRecent().filter((r) => r.toLowerCase() !== term.toLowerCase())].slice(0, 5);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {}
    }
    close();
    if (href !== pathname + location.search) progress.start();
    router.push(href as Route);
  };

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    const matchesNav = nav.filter((n) => !term || `${n.label} ${n.section}`.toLowerCase().includes(term.toLowerCase()));

    const intent = (i: Intent): Item => {
      const Icon = INTENT_ICON[i.icon];
      return { key: `intent-${i.key}`, group: i.group, href: i.href, icon: <Icon className="size-4" aria-hidden />, title: i.title, subtitle: i.subtitle };
    };

    if (!term) {
      if (reviewer)
        for (const k of ["pending", "changed", "branches", "big"])
          for (const i of paletteIntents(k, { reviewer, admin, modules }).slice(0, k === "pending" ? 1 : 1)) out.push({ ...intent(i), group: "Quick links" });
      else for (const k of ["pending", "rejected"]) for (const i of paletteIntents(k, { reviewer, admin, modules }).slice(0, 1)) out.push({ ...intent(i), group: "Quick links" });
      for (const r of recent)
        out.push({
          key: `recent-${r}`,
          group: "Recent searches",
          href: "",
          icon: <History className="size-4" aria-hidden />,
          title: r,
          onPick: () => setQ(r),
        });
    } else {
      const codeLike = /[a-z0-9]-(pa|rent)-?\d*/i.test(term);
      const intents = paletteIntents(term, { reviewer, admin, modules }).map(intent);
      if (!codeLike) out.push(...intents);
      const base = pathname.split("?")[0] ?? "";
      const searchItems: Item[] = [];
      if (FILTERABLE.includes(base) && base !== "/history") {
        const page = nav.find((n) => n.href === base)?.label ?? "this page";
        searchItems.push({
          key: "filter-here",
          group: "Search",
          href: `${base}?q=${encodeURIComponent(term)}`,
          icon: <SlidersHorizontal className="size-4" aria-hidden />,
          title: (
            <>
              Filter <span className="font-semibold">{page}</span> for “{term}”
            </>
          ),
        });
      }
      searchItems.push({
        key: "all-claims",
        group: "Search",
        href: `/history?q=${encodeURIComponent(term)}`,
        icon: <FileSearch className="size-4" aria-hidden />,
        title: (
          <>
            See all claims matching “<span className="font-semibold">{term}</span>”
          </>
        ),
        subtitle: "Opens History with this search applied",
      });

      if (resultsFor === term) {
        for (const c of results.claims) {
          const Icon = c.module === "rent" ? Building2 : Wallet;
          const who = c.beneficiaryName ?? c.ownerName;
          out.push({
            key: `claim-${c.id}`,
            group: "Claims",
            href: `/submissions/${c.id}`,
            icon: <Icon className="size-4" aria-hidden />,
            title: (
              <span className="flex items-center gap-2">
                <span className="font-mono text-[13px] font-bold tracking-tight">
                  <Mark text={c.code} q={term} />
                </span>
                <span className="text-stone-400">·</span>
                <span className="truncate">
                  <Mark text={c.branchName} q={term} />
                </span>
              </span>
            ),
            subtitle: (
              <span className="flex items-center gap-1.5">
                <span aria-hidden className={cn("size-1.5 rounded-full", STATUS_DOT[c.status])} />
                {SUBMISSION_STATUS_LABEL[c.status]} · {MODULE_LABEL[c.module]} · {formatMonthKey(c.monthKey)}
                {who ? (
                  <>
                    {" "}
                    · <Mark text={who} q={term} />
                  </>
                ) : null}
                {c.employeeCode ? (
                  <>
                    {" "}
                    · <Mark text={c.employeeCode} q={term} />
                  </>
                ) : null}
              </span>
            ),
            meta: <span className="font-display text-sm font-bold tabular text-ink">{formatINR(c.amount)}</span>,
          });
        }
        for (const b of results.branches)
          out.push({
            key: `branch-${b.id}`,
            group: "Branches",
            href: `/branches/${b.id}`,
            icon: <Store className="size-4" aria-hidden />,
            title: <Mark text={b.username} q={term} />,
            subtitle: (
              <>
                {b.am ? (
                  <>
                    Area Manager <Mark text={b.am} q={term} />
                  </>
                ) : (
                  "No Area Manager mapped"
                )}{" "}
                · {b.claims ? `${b.claims} claim${b.claims === 1 ? "" : "s"}` : "No claims yet"}
                {b.status !== "approved" ? ` · ${USER_STATUS_LABEL[b.status]}` : ""}
              </>
            ),
            meta: <span className="shrink-0 rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-100">Profile</span>,
          });
        for (const h of results.heads)
          out.push({
            key: `head-${h.head}`,
            group: "Expense heads",
            href: `/history?${new URLSearchParams({ q: h.head, period: "all" })}`,
            icon: <Tag className="size-4" aria-hidden />,
            title: <Mark text={h.head} q={term} />,
            subtitle: `Petty Cash head · in ${h.claims} claim${h.claims === 1 ? "" : "s"}`,
            meta: <span className="font-display text-sm font-bold tabular text-ink">{formatINRCompact(h.total)}</span>,
          });
        for (const u of results.users)
          out.push({
            key: `user-${u.id}`,
            group: "People",
            href: `/admin/users?q=${encodeURIComponent(u.username)}`,
            icon: <span className="text-[11px] font-bold">{u.username.slice(0, 2).toUpperCase()}</span>,
            title: <Mark text={u.username} q={term} />,
            subtitle: (
              <>
                {ROLE_LABEL[u.role]} · {USER_STATUS_LABEL[u.status]} · <Mark text={u.email} q={term} />
              </>
            ),
          });
      }
      if (codeLike) out.push(...intents);
      out.push(...searchItems);
    }

    for (const n of matchesNav.slice(0, term ? 4 : 12)) {
      const Icon = NAV_ICONS[n.icon] ?? NAV_ICONS.home!;
      out.push({ key: `nav-${n.href}`, group: "Go to", href: n.href, icon: <Icon className="size-4" aria-hidden />, title: <Mark text={n.label} q={term} />, subtitle: n.section });
    }
    if (!term || "change password account".includes(term.toLowerCase()))
      out.push({ key: "pw", group: "Go to", href: "/account/password", icon: <KeyRound className="size-4" aria-hidden />, title: "Change password", subtitle: "Account" });
    return out;
  }, [term, results, resultsFor, recent, nav, pathname, reviewer, admin, modules]);

  const [lastLen, setLastLen] = useState(items.length);
  if (items.length !== lastLen) {
    setLastLen(items.length);
    setActive(0);
  }

  useEffect(() => {
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = (it: Item | undefined) => {
    if (!it) return;
    if (it.onPick) return it.onPick();
    go(it.href, !it.key.startsWith("nav-") && it.key !== "pw");
  };

  const loading = term !== "" && (pending || resultsFor !== term);
  const noMatches =
    term && !loading && resultsFor === term && !results.claims.length && !results.users.length && !results.branches.length && !results.heads.length;
  let lastGroup = "";

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-keyshortcuts="Control+K /"
        className="group relative hidden h-10 w-72 cursor-pointer items-center gap-2 rounded-xl bg-white pl-3 pr-2 text-left text-sm text-stone-500 shadow-[0_1px_2px_rgb(20_34_43/0.06),0_6px_14px_-8px_rgb(20_34_43/0.28)] ring-1 ring-inset ring-stone-300/80 transition-[background-color,box-shadow] hover:bg-brand-50/60 hover:ring-brand-300 md:flex"
      >
        <Search className="size-4 text-stone-500 transition-colors group-hover:text-brand-600" aria-hidden />
        <span className="flex-1 truncate">{reviewer ? "Search claims, branches, people…" : "Search claims, months, pages…"}</span>
        <kbd className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-500 bg-stone-50 ring-1 ring-stone-200">Ctrl K</kbd>
      </button>
      <button
        type="button"
        onClick={open}
        aria-label="Search"
        className="grid size-10 cursor-pointer place-items-center rounded-xl bg-white text-stone-700 shadow-[0_1px_2px_rgb(20_34_43/0.06),0_6px_14px_-8px_rgb(20_34_43/0.28)] ring-1 ring-stone-300/80 transition-[background-color,color,box-shadow,transform] hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-300 active:scale-95 md:hidden"
      >
        <Search className="size-[1.15rem]" aria-hidden />
      </button>

      <dialog
        ref={dialog}
        aria-label="Search"
        className="palette m-0 w-[min(40rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl bg-white p-0 shadow-[0_40px_80px_-24px_rgb(20_34_43/0.55)] ring-1 ring-stone-900/10 backdrop:bg-ink/40 backdrop:backdrop-blur-[3px]"
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => setQ("")}
      >
        <div className="h-1 bg-gradient-to-r from-brand-700 via-brand-500 to-amber-400" />
        <div className="relative flex items-center gap-3 border-b border-stone-100 px-4">
          {loading ? <Loader2 className="size-5 shrink-0 animate-spin text-brand-600" aria-hidden /> : <Search className="size-5 shrink-0 text-brand-600" aria-hidden />}
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const n = items.length;
                if (n) setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + n) % n);
              } else if (e.key === "Escape") {
                e.preventDefault();
                close();
              } else if (e.key === "Enter") {
                e.preventDefault();
                pick(items[active]);
              }
            }}
            role="combobox"
            aria-expanded
            aria-controls="palette-list"
            aria-activedescendant={items[active] ? `palette-${active}` : undefined}
            aria-autocomplete="list"
            placeholder={
              reviewer
                ? "Claim code, branch, Area Manager, beneficiary, employee code, amount, month…"
                : "Claim code, beneficiary, employee code, expense head, amount, month…"
            }
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink caret-brand-600 placeholder:text-stone-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            type="search"
            autoComplete="off"
            spellCheck={false}
          />
          {q ? (
            <button type="button" onClick={() => (setQ(""), input.current?.focus())} aria-label="Clear search" className="grid size-7 cursor-pointer place-items-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-ink">
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
          <kbd className="rounded-md bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-500">Esc</kbd>
        </div>

        <div ref={list} id="palette-list" role="listbox" aria-label="Results" className="max-h-[min(60vh,28rem)] overflow-y-auto overscroll-contain p-2">
          {items.map((it, i) => {
            const header = it.group !== lastGroup ? it.group : null;
            lastGroup = it.group;
            return (
              <div key={it.key}>
                {header ? <p className="px-3 pb-1.5 pt-3 text-[11px] font-semibold text-stone-400 first:pt-1">{header}</p> : null}
                <div
                  id={`palette-${i}`}
                  data-i={i}
                  role="option"
                  aria-selected={i === active}
                  onPointerMove={() => i !== active && setActive(i)}
                  onClick={() => pick(it)}
                  className={cn(
                    "relative flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 transition-colors",
                    i === active ? "bg-brand-50" : "hover:bg-stone-50",
                  )}
                >
                  {i === active ? <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-full bg-brand-600" /> : null}
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-lg transition-colors",
                      i === active ? "bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_6px_14px_-6px_rgb(43_134_191/0.8)]" : "bg-stone-100 text-stone-500",
                    )}
                  >
                    {it.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-sm", i === active ? "text-brand-900" : "text-ink")}>{it.title}</span>
                    {it.subtitle ? <span className="mt-0.5 block truncate text-xs text-stone-500">{it.subtitle}</span> : null}
                  </span>
                  {it.meta}
                  {i === active ? <ArrowRight className="size-4 shrink-0 text-brand-600" aria-hidden /> : null}
                </div>
              </div>
            );
          })}

          {loading && !results.claims.length ? (
            <div className="space-y-2 p-2" aria-hidden>
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3 px-1">
                  <span className="size-9 animate-pulse rounded-lg bg-stone-100" />
                  <span className="h-3 flex-1 animate-pulse rounded bg-stone-100" />
                </div>
              ))}
            </div>
          ) : null}
          {noMatches ? (
            <p className="px-3 pb-2 pt-1 text-center text-sm text-stone-500">
              No claims{reviewer ? ", branches" : ""}
              {canSearchUsers ? " or people" : ""} match “{term}”. Try a reference code, a branch name, a month or an exact amount.
            </p>
          ) : null}
          {!term ? (
            <div className="mx-1 mt-2 rounded-xl bg-paper px-3 py-3">
              <p className="mb-2 text-[11px] font-semibold text-stone-500">Try typing</p>
              <div className="flex flex-wrap gap-1.5">
                {(reviewer ? TIPS_REVIEWER : TIPS_BRANCH).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => (setQ(t), input.current?.focus())}
                    className="cursor-pointer rounded-lg bg-white px-2.5 py-1 font-mono text-xs text-stone-700 ring-1 ring-stone-200 transition-colors hover:bg-brand-50 hover:text-brand-800 hover:ring-brand-200"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-4 border-t border-stone-100 bg-paper px-4 py-2.5 text-[11px] text-stone-500">
          <span className="flex items-center gap-1">
            <kbd className="rounded bg-white px-1 font-mono ring-1 ring-stone-200">↑</kbd>
            <kbd className="rounded bg-white px-1 font-mono ring-1 ring-stone-200">↓</kbd> move
          </span>
          <span className="flex items-center gap-1">
            <kbd className="grid h-4 place-items-center rounded bg-white px-1 ring-1 ring-stone-200">
              <CornerDownLeft className="size-2.5" aria-hidden />
            </kbd>{" "}
            open
          </span>
          <span className="flex items-center gap-1">
            <kbd className="rounded bg-white px-1 font-mono ring-1 ring-stone-200">Ctrl K</kbd> toggle
          </span>
          <span className="ml-auto font-semibold text-brand-700">Portal search</span>
        </div>
      </dialog>
    </>
  );
}
