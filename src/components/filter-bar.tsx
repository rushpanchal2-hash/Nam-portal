"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Route } from "next";
import { Search, X } from "lucide-react";
import { DateRangePicker, rangeLabel } from "./date-range";
import { PeriodPicker } from "./period-picker";
import { isAllTime, parsePeriod, periodLabel } from "@/lib/period";
import { Dropdown, type DropdownOption } from "./dropdown";
import { progress } from "./progress";
import { cn } from "./ui";

/** `parent` links two selects: options carry the parent value in `group` and are narrowed to it. */
export type FilterSelect = { param: string; label: string; all?: string; options: readonly (DropdownOption & { group?: string | null })[]; width?: string; parent?: string };

/**
 * Filters that live in the URL, so a filtered view can be bookmarked, shared and survives refresh.
 * Search is debounced; dropdowns and dates apply at once. Active filters show as removable chips.
 */
export function FilterBar({
  search,
  selects = [],
  dates = false,
  period = false,
  total,
  noun = "results",
  className,
}: {
  search?: string;
  selects?: FilterSelect[];
  /** Submitted-date range (audit log, users). */
  dates?: boolean;
  /** The shared claim-month Period filter. */
  period?: boolean;
  total?: number;
  noun?: string;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Keep the box in step when the URL changes from elsewhere (command palette, back button).
  const urlQ = params.get("q") ?? "";
  const [seenQ, setSeenQ] = useState(urlQ);
  if (urlQ !== seenQ) {
    setSeenQ(urlQ);
    setQ(urlQ);
  }

  const apply = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params.toString());
    next.delete("show"); // a new filter starts again from the first page
    next.delete("page");
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    if (qs === params.toString()) return;
    progress.start();
    startTransition(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}` as Route, { scroll: false }));
  };

  useEffect(() => () => clearTimeout(debounce.current), []);

  const from = params.get("from") ?? undefined;
  const to = params.get("to") ?? undefined;
  const chips: { key: string; label: string; clear: Record<string, undefined> }[] = [];
  if (urlQ) chips.push({ key: "q", label: `"${urlQ}"`, clear: { q: undefined } });
  for (const s of selects) {
    const v = params.get(s.param);
    const o = v ? s.options.find((x) => x.value === v) : undefined;
    if (o && o.value) chips.push({ key: s.param, label: `${s.label}: ${o.label}`, clear: { [s.param]: undefined } });
  }
  const dateText = dates ? rangeLabel({ from, to }) : null;
  if (dates && dateText) chips.push({ key: "date", label: dateText, clear: { from: undefined, to: undefined } });
  const periodValue = parsePeriod(Object.fromEntries(params.entries()));
  if (period && !isAllTime(periodValue)) chips.push({ key: "period", label: periodLabel(periodValue), clear: { from: undefined, to: undefined, period: undefined, month: undefined } });
  const clearAll = Object.fromEntries(["q", "from", "to", "period", "month", ...selects.map((s) => s.param)].map((k) => [k, undefined]));

  return (
    <div className={cn("rounded-2xl bg-white p-3 shadow-[0_1px_2px_rgb(20_34_43/0.05)] ring-1 ring-stone-200/80", className)}>
      <div className="flex flex-wrap items-center gap-2">
        {search !== undefined ? (
          <label className="relative min-w-52 flex-[2_1_14rem]">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
            <input
              type="search"
              value={q}
              placeholder={search}
              onChange={(e) => {
                const v = e.target.value;
                setQ(v);
                clearTimeout(debounce.current);
                debounce.current = setTimeout(() => apply({ q: v.trim() || undefined }), 350);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  clearTimeout(debounce.current);
                  apply({ q: q.trim() || undefined });
                }
              }}
              className="h-9 w-full rounded-xl bg-paper pl-9 pr-3 text-sm text-ink caret-brand-600 ring-1 ring-inset ring-stone-300 placeholder:text-stone-400 hover:ring-brand-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:shadow-[0_0_0_4px_rgb(43_134_191/0.1)] [&::-webkit-search-cancel-button]:hidden"
            />
          </label>
        ) : null}
        {selects.map((s) => {
          const parentValue = s.parent ? params.get(s.parent) : null;
          const options = (parentValue ? s.options.filter((o) => o.group === parentValue) : s.options).map(({ value, label, hint, disabled }) => ({ value, label, hint, disabled }));
          return (
            <Dropdown
              key={s.param}
              size="sm"
              aria-label={s.label}
              value={params.get(s.param) ?? ""}
              options={[{ value: "", label: s.all ?? `All ${s.label.toLowerCase()}s` }, ...options]}
              onChange={(v) => {
                const updates: Record<string, string | undefined> = { [s.param]: v || undefined };
                // A child select (Branch under Cluster) keeps its value only if it still fits.
                for (const child of selects.filter((c) => c.parent === s.param)) {
                  const cur = params.get(child.param);
                  if (cur && v && child.options.find((o) => o.value === cur)?.group !== v) updates[child.param] = undefined;
                }
                apply(updates);
              }}
              className={cn("flex-[1_1_9rem]", s.width ?? "min-w-36")}
            />
          );
        })}
        {period ? (
          <PeriodPicker
            value={periodValue}
            onChange={(p) => apply({ from: p.from, to: p.to, month: undefined, period: undefined })}
            className="min-w-44 flex-[1_1_11rem]"
          />
        ) : null}
        {dates ? <DateRangePicker from={from} to={to} onChange={(r) => apply({ from: r.from, to: r.to })} className="min-w-44 flex-[1_1_11rem]" /> : null}
      </div>

      {chips.length || total !== undefined ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-2.5 text-xs">
          {total !== undefined ? (
            <span className={cn("mr-1 font-semibold text-stone-500 transition-opacity", pending && "opacity-50")} aria-live="polite">
              <span className="tabular text-ink">{total.toLocaleString("en-IN")}</span> {noun}
            </span>
          ) : null}
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => apply(c.clear)}
              className="group inline-flex animate-pop cursor-pointer items-center gap-1 rounded-full bg-brand-50 py-1 pl-2.5 pr-1.5 font-semibold text-brand-800 ring-1 ring-inset ring-brand-200 transition-colors hover:bg-brand-100"
              aria-label={`Remove filter ${c.label}`}
            >
              {c.label}
              <X className="size-3.5 text-brand-400 group-hover:text-brand-700" aria-hidden />
            </button>
          ))}
          {chips.length > 1 ? (
            <button type="button" onClick={() => apply(clearAll)} className="ml-1 cursor-pointer font-semibold text-stone-500 underline-offset-2 hover:text-brand-700 hover:underline">
              Clear all
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
