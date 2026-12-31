"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "./ui";

/** A day as "YYYY-MM-DD", read in the viewer's local calendar. */
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
};
const add = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
const short = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const full = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const monthTitle = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" });

type Range = { from?: string; to?: string };

export function datePresets(today = new Date()): { key: string; label: string; from: string; to: string }[] {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const monthStart = new Date(t.getFullYear(), t.getMonth(), 1);
  const lastMonthStart = new Date(t.getFullYear(), t.getMonth() - 1, 1);
  const lastMonthEnd = add(monthStart, -1);
  // Indian financial year starts 1 April.
  const fyStartYear = t.getMonth() >= 3 ? t.getFullYear() : t.getFullYear() - 1;
  return [
    { key: "today", label: "Today", from: ymd(t), to: ymd(t) },
    { key: "yesterday", label: "Yesterday", from: ymd(add(t, -1)), to: ymd(add(t, -1)) },
    { key: "7d", label: "Last 7 days", from: ymd(add(t, -6)), to: ymd(t) },
    { key: "30d", label: "Last 30 days", from: ymd(add(t, -29)), to: ymd(t) },
    { key: "month", label: "This month", from: ymd(monthStart), to: ymd(t) },
    { key: "last-month", label: "Last month", from: ymd(lastMonthStart), to: ymd(lastMonthEnd) },
    { key: "fy", label: "This financial year", from: ymd(new Date(fyStartYear, 3, 1)), to: ymd(t) },
    { key: "last-fy", label: "Last financial year", from: ymd(new Date(fyStartYear - 1, 3, 1)), to: ymd(new Date(fyStartYear, 2, 31)) },
  ];
}

export function rangeLabel({ from, to }: Range) {
  if (!from && !to) return null;
  const preset = datePresets().find((p) => p.from === from && p.to === to);
  if (preset) return preset.label;
  if (from && to && from === to) return full.format(parse(from));
  if (from && to) {
    const a = parse(from);
    const b = parse(to);
    return `${a.getFullYear() === b.getFullYear() ? short.format(a) : full.format(a)} to ${full.format(b)}`;
  }
  return from ? `From ${full.format(parse(from))}` : `Until ${full.format(parse(to!))}`;
}

/**
 * Branded date range picker: quick presets on the left, a two-click calendar on the right.
 * Lives in the top layer so cards never clip it. Dates leave as YYYY-MM-DD strings.
 */
export function DateRangePicker({ from, to, onChange, className }: Range & { onChange: (r: Range) => void; className?: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Range>({ from, to });
  const [view, setView] = useState(() => (from ? parse(from) : new Date()));
  const [hover, setHover] = useState<string>();
  const label = rangeLabel({ from, to });
  const customFrom = useRef<HTMLInputElement>(null);
  const [customMode, setCustomMode] = useState(false);
  const isCustom = customMode || (!!draft.from && !datePresets().some((p) => p.from === draft.from && p.to === draft.to));
  const today = ymd(new Date());

  const openPanel = () => {
    setDraft({ from, to });
    setCustomMode(false);
    setView(from ? parse(from) : new Date());
    panel.current?.showPopover();
  };
  const commit = (r: Range) => {
    onChange(r);
    panel.current?.hidePopover();
  };

  useLayoutEffect(() => {
    if (!open || !button.current || !panel.current) return;
    const r = button.current.getBoundingClientRect();
    const el = panel.current;
    const w = el.offsetWidth;
    el.style.left = `${Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 12))}px`;
    const below = window.innerHeight - r.bottom - 8;
    const up = below < el.offsetHeight && r.top > below;
    el.style.top = up ? `${r.top - el.offsetHeight - 6}px` : `${r.bottom + 6}px`;
    el.dataset.side = up ? "top" : "bottom";
    const close = () => panel.current?.hidePopover();
    window.addEventListener("resize", close);
    return () => window.removeEventListener("resize", close);
  }, [open]);

  const pick = (day: string) => {
    if (!draft.from || draft.to) return setDraft({ from: day, to: undefined });
    setDraft(day < draft.from ? { from: day, to: draft.from } : { from: draft.from, to: day });
  };

  // Calendar grid for the visible month, weeks starting Monday.
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, i) => add(first, i - lead));
  const end = draft.to ?? (draft.from && hover && hover > draft.from ? hover : draft.from);

  return (
    <div className={cn("relative", className)}>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? panel.current?.hidePopover() : openPanel())}
        className={cn(
          "group flex h-9 w-full cursor-pointer items-center gap-2 rounded-xl bg-paper px-3 text-left text-sm ring-1 ring-inset transition-[box-shadow,background-color] duration-150",
          "hover:ring-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
          "aria-expanded:bg-white aria-expanded:ring-2 aria-expanded:ring-brand-500 aria-expanded:shadow-[0_0_0_4px_rgb(43_134_191/0.1)]",
          label ? "bg-brand-50/60 ring-brand-300" : "ring-stone-300",
        )}
      >
        <CalendarDays className={cn("size-4 shrink-0", label ? "text-brand-600" : "text-stone-400")} aria-hidden />
        <span className={cn("min-w-0 flex-1 truncate", label ? "font-semibold text-brand-800" : "text-stone-500")}>{label ?? "Any date"}</span>
        <ChevronDown className="size-4 shrink-0 text-stone-400 transition-transform group-aria-expanded:rotate-180" aria-hidden />
      </button>

      <div
        ref={panel}
        popover="auto"
        role="dialog"
        aria-label="Choose a date range"
        onToggle={(e) => setOpen(e.newState === "open")}
        className="dropdown-pop m-0 w-[min(36rem,calc(100vw-1rem))] overflow-hidden rounded-2xl border-0 bg-white p-0 text-sm shadow-[0_24px_60px_-16px_rgb(20_34_43/0.4)] ring-1 ring-stone-900/10"
      >
        <div className="h-1 bg-gradient-to-r from-brand-700 via-brand-500 to-amber-400" />
        <div className="flex flex-col sm:flex-row">
          <ul className="flex gap-1 overflow-x-auto border-b border-stone-100 p-2 sm:w-44 sm:flex-col sm:border-b-0 sm:border-r">
            {datePresets().map((p) => {
              const on = draft.from === p.from && draft.to === p.to;
              return (
                <li key={p.key}>
                  <button
                    type="button"
                    onClick={() => commit({ from: p.from, to: p.to })}
                    className={cn(
                      "w-full cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-left font-medium transition-colors",
                      on ? "bg-brand-600 text-white" : "text-stone-600 hover:bg-brand-50 hover:text-brand-800",
                    )}
                  >
                    {p.label}
                  </button>
                </li>
              );
            })}
            <li>
              <button
                type="button"
                onClick={() => {
                  setDraft({});
                  setCustomMode(true);
                  customFrom.current?.focus();
                }}
                className={cn(
                  "w-full cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-left font-medium transition-colors",
                  isCustom ? "bg-brand-600 text-white" : "text-stone-600 hover:bg-brand-50 hover:text-brand-800",
                )}
              >
                Custom range
              </button>
            </li>
          </ul>

          <div className="flex-1 p-4">
            <div className="mb-3 grid grid-cols-2 gap-2">
              {(["from", "to"] as const).map((side) => (
                <label key={side} className="block">
                  <span className="mb-1 block text-[11px] font-semibold text-stone-500">{side === "from" ? "From" : "To"}</span>
                  <input
                    ref={side === "from" ? customFrom : undefined}
                    type="date"
                    max={today}
                    min={side === "to" ? draft.from : undefined}
                    value={(side === "from" ? draft.from : draft.to) ?? ""}
                    onChange={(e) => {
                      const v = e.target.value || undefined;
                      const next = { ...draft, [side]: v };
                      if (next.from && next.to && next.to < next.from) next.to = undefined;
                      setDraft(next);
                      if (v) setView(parse(v));
                    }}
                    className="h-9 w-full rounded-lg bg-paper px-2.5 text-sm tabular text-ink ring-1 ring-inset ring-stone-300 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </label>
              ))}
            </div>
            <div className="mb-3 flex items-center justify-between">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}
                className="grid size-8 cursor-pointer place-items-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-ink"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <p className="font-display text-sm font-bold text-ink" aria-live="polite">
                {monthTitle.format(view)}
              </p>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}
                className="grid size-8 cursor-pointer place-items-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-ink"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
            <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-stone-400">
              {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
                <span key={d} className="py-1">
                  {d}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5" onPointerLeave={() => setHover(undefined)}>
              {days.map((d) => {
                const key = ymd(d);
                const inMonth = d.getMonth() === view.getMonth();
                const isStart = key === draft.from;
                const isEnd = key === end;
                const inside = draft.from && end && key > draft.from && key < end;
                const future = key > today;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={future}
                    onClick={() => pick(key)}
                    onPointerEnter={() => setHover(key)}
                    aria-pressed={isStart || isEnd || undefined}
                    aria-label={full.format(d)}
                    className={cn(
                      "relative h-9 cursor-pointer text-sm tabular transition-colors disabled:cursor-not-allowed disabled:text-stone-200",
                      inside && "bg-brand-50 text-brand-800",
                      isStart && end && end !== key && "rounded-l-lg bg-brand-50",
                      isEnd && draft.from !== key && "rounded-r-lg bg-brand-50",
                      !inMonth && !inside && "text-stone-300",
                    )}
                  >
                    <span
                      className={cn(
                        "mx-auto grid size-9 place-items-center rounded-lg",
                        isStart || isEnd ? "bg-brand-600 font-bold text-white shadow-[0_6px_14px_-6px_rgb(43_134_191/0.8)]" : !future && "hover:bg-stone-100",
                        key === today && !isStart && !isEnd && "font-bold text-brand-600 ring-1 ring-inset ring-brand-200",
                      )}
                    >
                      {d.getDate()}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
              <p className="min-w-0 truncate text-xs text-stone-500">
                {draft.from ? (rangeLabel({ from: draft.from, to: draft.to ?? draft.from }) ?? "") : "Pick a start day"}
                {draft.from && !draft.to ? <span className="text-stone-400"> · pick an end day</span> : null}
              </p>
              <div className="flex shrink-0 gap-2">
                {from || to ? (
                  <button
                    type="button"
                    onClick={() => commit({})}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-stone-500 hover:bg-stone-100 hover:text-ink"
                  >
                    <X className="size-3.5" aria-hidden /> Clear
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={!draft.from}
                  onClick={() => commit({ from: draft.from, to: draft.to ?? draft.from })}
                  className="h-8 cursor-pointer rounded-lg bg-brand-600 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
