"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { CalendarRange, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { monthKeyOf } from "@/lib/format";
import { isAllTime, periodLabel, periodPresets, type Period } from "@/lib/period";
import { cn } from "./ui";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const key = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

/**
 * The portal's one Period filter: quick choices on the left (All time first), and a month grid
 * for a custom range on the right (click the first month, then the last). Works on claim months.
 */
export function PeriodPicker({ value, onChange, className, size = "sm" }: { value: Period; onChange: (p: Period) => void; className?: string; size?: "sm" | "md" }) {
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Period>(value);
  const [hover, setHover] = useState<string>();
  const current = monthKeyOf(new Date());
  const [year, setYear] = useState(() => Number((value.to ?? current).slice(0, 4)));
  const presets = periodPresets();
  const activePreset = presets.find((p) => p.from === value.from && p.to === value.to);
  const label = periodLabel(value);

  const openPanel = () => {
    setDraft(value);
    setYear(Number((value.to ?? current).slice(0, 4)));
    panel.current?.showPopover();
  };
  const commit = (p: Period) => {
    onChange(p);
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
  }, [open]);

  const pick = (k: string) => {
    if (!draft.from || draft.to) return setDraft({ from: k, to: undefined });
    setDraft(k < draft.from ? { from: k, to: draft.from } : { from: draft.from, to: k });
  };
  const end = draft.to ?? (draft.from && hover && hover > draft.from ? hover : draft.from);
  const customOn = !activePreset && !isAllTime(value);

  return (
    <div className={cn("relative", className)}>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Period: ${label}`}
        onClick={() => (open ? panel.current?.hidePopover() : openPanel())}
        className={cn(
          "group flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-left text-sm ring-1 ring-inset transition-[box-shadow,background-color] duration-150",
          size === "md" ? "h-11" : "h-9",
          "hover:ring-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
          "aria-expanded:bg-white aria-expanded:ring-2 aria-expanded:ring-brand-500 aria-expanded:shadow-[0_0_0_4px_rgb(43_134_191/0.1)]",
          isAllTime(value) ? "bg-paper ring-stone-300" : "bg-brand-50/60 ring-brand-300",
        )}
      >
        <CalendarRange className={cn("size-4 shrink-0", isAllTime(value) ? "text-stone-400" : "text-brand-600")} aria-hidden />
        <span className={cn("min-w-0 flex-1 truncate", isAllTime(value) ? "text-ink" : "font-semibold text-brand-800")}>{label}</span>
        <ChevronDown className="size-4 shrink-0 text-stone-400 transition-transform group-aria-expanded:rotate-180" aria-hidden />
      </button>

      <div
        ref={panel}
        popover="auto"
        role="dialog"
        aria-label="Choose a period"
        onToggle={(e) => setOpen(e.newState === "open")}
        className="dropdown-pop m-0 w-[min(34rem,calc(100vw-1rem))] overflow-hidden rounded-2xl border-0 bg-white p-0 text-sm shadow-[0_24px_60px_-16px_rgb(20_34_43/0.4)] ring-1 ring-stone-900/10"
      >
        <div className="h-1 bg-gradient-to-r from-brand-700 via-brand-500 to-amber-400" />
        <div className="flex flex-col sm:flex-row">
          <ul className="flex gap-1 overflow-x-auto border-b border-stone-100 p-2 sm:w-48 sm:flex-col sm:border-b-0 sm:border-r">
            {presets.map((p) => {
              const on = p.from === value.from && p.to === value.to;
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
              <span
                className={cn(
                  "block whitespace-nowrap rounded-lg px-3 py-2 font-medium",
                  customOn ? "bg-brand-600 text-white" : "text-stone-400",
                )}
              >
                Custom range
              </span>
            </li>
          </ul>

          <div className="flex-1 p-4">
            <p className="mb-3 text-xs text-stone-500">Pick one month, or the first and last month of a range.</p>
            <div className="mb-3 flex items-center justify-between">
              <button
                type="button"
                aria-label="Previous year"
                onClick={() => setYear(year - 1)}
                className="grid size-8 cursor-pointer place-items-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-ink"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <p className="font-display text-sm font-bold tabular text-ink" aria-live="polite">
                {year}
              </p>
              <button
                type="button"
                aria-label="Next year"
                disabled={year >= Number(current.slice(0, 4))}
                onClick={() => setYear(year + 1)}
                className="grid size-8 cursor-pointer place-items-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5" onPointerLeave={() => setHover(undefined)}>
              {MONTHS.map((name, i) => {
                const k = key(year, i + 1);
                const future = k > current;
                const isStart = k === draft.from;
                const isEnd = k === end;
                const inside = !!(draft.from && end && k > draft.from && k < end);
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={future}
                    onClick={() => pick(k)}
                    onPointerEnter={() => setHover(k)}
                    aria-pressed={isStart || isEnd || undefined}
                    className={cn(
                      "h-10 cursor-pointer rounded-lg text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:text-stone-300",
                      isStart || isEnd
                        ? "bg-brand-600 font-bold text-white shadow-[0_6px_14px_-6px_rgb(43_134_191/0.8)]"
                        : inside
                          ? "bg-brand-50 text-brand-800"
                          : !future && "text-stone-700 hover:bg-stone-100",
                      k === current && !isStart && !isEnd && "ring-1 ring-inset ring-brand-200",
                    )}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
              <p className="min-w-0 truncate text-xs text-stone-500">
                {draft.from ? periodLabel({ from: draft.from, to: draft.to ?? draft.from }) : "Pick a month"}
                {draft.from && !draft.to ? <span className="text-stone-400"> · or pick an end month</span> : null}
              </p>
              <button
                type="button"
                disabled={!draft.from}
                onClick={() => commit({ from: draft.from, to: draft.to ?? draft.from })}
                className="h-8 shrink-0 cursor-pointer rounded-lg bg-brand-600 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
