"use client";

import { useState } from "react";
import type { Module } from "@/db/schema";
import { formatINR, formatINRCompact, formatMonthKey, shortMonth } from "@/lib/format";
import type { Overview } from "@/server/submissions";
import { cn } from "./ui";

/** Module colours, validated for colour-blind separation (red vs teal, ΔE 17.6 deutan). */
export const MODULE_COLOR: Record<Module, string> = { petty_cash: "#2b86bf", rent: "#d97706" };
const MODULE_NAME: Record<Module, string> = { petty_cash: "Petty Cash", rent: "Rent" };

/** Round an axis maximum up to a clean step (1, 2, 2.5 or 5 × 10ⁿ) with four intervals. */
function niceScale(max: number) {
  if (max <= 0) return { top: 4000, step: 1000 };
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  return { top: step * 4, step };
}

function Legend({ modules }: { modules: Module[] }) {
  if (modules.length < 2) return null;
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
      {modules.map((m) => (
        <li key={m} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: MODULE_COLOR[m] }} aria-hidden />
          {MODULE_NAME[m]}
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Monthly stacked columns                                            */
/* ------------------------------------------------------------------ */

export function MonthlyClaimsChart({
  data,
  title = "Claimed per month",
  note = "Last 6 months · rejected claims left out",
}: {
  data: Pick<Overview, "months" | "modules">;
  title?: string;
  note?: string;
}) {
  const { months, modules } = data;
  const totals = months.map((m) => modules.reduce((a, mod) => a + m.byModule[mod].amount, 0));
  const { top, step } = niceScale(Math.max(...totals));
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);
  const [hover, setHover] = useState<number | null>(null);
  const isEmpty = totals.every((t) => t === 0);
  const yearChanges = months[0]!.key.slice(0, 4) !== months.at(-1)!.key.slice(0, 4);
  const last = months.length - 1;

  return (
    <figure className="relative">
      <figcaption className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-base font-bold text-ink">{title}</p>
          <p className="text-xs text-stone-500">{note}</p>
        </div>
        <Legend modules={modules} />
      </figcaption>

      <div className="relative h-56 sm:h-64" onMouseLeave={() => setHover(null)}>
        {/* Y ticks in the left gutter */}
        <div aria-hidden className="absolute bottom-7 left-0 top-2 w-12">
          {ticks.map((t) => (
            <span key={t} className="absolute left-0 translate-y-1/2 text-[11px] tabular text-stone-400" style={{ bottom: `${(t / top) * 100}%` }}>
              {formatINRCompact(t)}
            </span>
          ))}
        </div>

        {/* Plot area */}
        <div className="absolute bottom-7 left-12 right-0 top-2">
          {ticks.map((t) => (
            <div key={t} aria-hidden className={cn("absolute inset-x-0 h-px", t === 0 ? "bg-stone-300" : "bg-stone-100")} style={{ bottom: `${(t / top) * 100}%` }} />
          ))}
          <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
            {months.map((m, i) => {
              const total = totals[i]!;
              return (
                <button
                  key={m.key}
                  type="button"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  aria-label={`${formatMonthKey(m.key)}: ${modules.map((mod) => `${MODULE_NAME[mod]} ${formatINR(m.byModule[mod].amount)}`).join(", ")}`}
                  className={cn("relative flex h-full cursor-default flex-col items-center justify-end rounded-t-xl outline-none transition-colors focus-visible:bg-brand-50/60", hover === i && "bg-brand-50/60")}
                >
                  {/* Value on the cap: current month only, to stay sparing */}
                  {i === last && total > 0 ? <span className="mb-1 text-[11px] font-semibold tabular text-ink">{formatINRCompact(total)}</span> : null}
                  <div className="chart-grow flex w-full max-w-6 flex-col-reverse gap-[2px]" style={{ height: `${(total / top) * 100}%`, animationDelay: `${i * 70}ms` }}>
                    {modules.map((mod, si) => {
                      const v = m.byModule[mod].amount;
                      if (!v) return null;
                      const isTop = modules.slice(si + 1).every((later) => !m.byModule[later].amount);
                      return <div key={mod} className={cn("w-full", isTop && "rounded-t-[4px]")} style={{ flexGrow: v, flexBasis: 0, background: MODULE_COLOR[mod] }} />;
                    })}
                  </div>
                </button>
              );
            })}
          </div>
          {isEmpty ? (
            <div className="absolute inset-0 grid place-items-center">
              <p className="rounded-full bg-white px-4 py-1.5 text-sm text-stone-500 shadow-sm ring-1 ring-stone-200">No claims in this period yet</p>
            </div>
          ) : null}
        </div>

        {/* Month labels */}
        <div aria-hidden className="absolute bottom-0 left-12 right-0 grid h-7 items-center" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
          {months.map((m, i) => (
            <span key={m.key} className={cn("text-center text-[11px] tabular", i === last ? "font-semibold text-ink" : "text-stone-500")}>
              {shortMonth(m.key, yearChanges && (i === 0 || m.key.endsWith("-01")))}
            </span>
          ))}
        </div>

        {/* Tooltip */}
        {hover !== null ? (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 w-48 -translate-x-1/2 rounded-xl bg-ink px-3 py-2.5 text-xs text-white shadow-[0_16px_32px_-12px_rgb(20_34_43/0.6)]"
            style={{ left: `clamp(6rem, calc(3rem + (100% - 3rem) * ${(hover + 0.5) / months.length}), calc(100% - 6rem))` }}
          >
            <p className="mb-1.5 font-semibold">{formatMonthKey(months[hover]!.key)}</p>
            {modules.map((mod) => (
              <p key={mod} className="flex items-center justify-between gap-3 py-0.5">
                <span className="flex items-center gap-1.5 text-white/80">
                  <span className="size-2 rounded-[2px]" style={{ background: MODULE_COLOR[mod] }} aria-hidden />
                  {MODULE_NAME[mod]}
                </span>
                <span className="tabular">
                  {formatINR(months[hover]!.byModule[mod].amount)}
                  <span className="text-white/50"> · {months[hover]!.byModule[mod].count}</span>
                </span>
              </p>
            ))}
            {modules.length > 1 ? (
              <p className="mt-1 flex justify-between border-t border-white/15 pt-1.5 font-semibold">
                <span>Total</span>
                <span className="tabular">{formatINR(totals[hover])}</span>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Same numbers as a table, for screen readers */}
      <table className="sr-only">
        <caption>Claimed amount per month by module</caption>
        <thead>
          <tr>
            <th>Month</th>
            {modules.map((m) => (
              <th key={m}>{MODULE_NAME[m]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.key}>
              <td>{formatMonthKey(m.key)}</td>
              {modules.map((mod) => (
                <td key={mod}>{formatINR(m.byModule[mod].amount)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* Top branches                                                       */
/* ------------------------------------------------------------------ */

export function TopBranchesChart({ rows }: { rows: Overview["topBranches"] }) {
  const max = Math.max(1, ...rows.map((r) => r.amount));
  return (
    <figure>
      <figcaption className="mb-4">
        <p className="font-display text-base font-bold text-ink">Top branches</p>
        <p className="text-xs text-stone-500">By amount claimed, last 6 months</p>
      </figcaption>
      {rows.length ? (
        <ol className="space-y-3">
          {rows.map((r, i) => (
            <li key={r.name} className="grid grid-cols-[minmax(0,7rem)_1fr_auto] items-center gap-3 sm:grid-cols-[minmax(0,9rem)_1fr_auto]" title={`${r.name}: ${formatINR(r.amount)} across ${r.count} claim${r.count === 1 ? "" : "s"}`}>
              <span className="flex min-w-0 items-center gap-2 text-sm">
                <span className="grid size-5 shrink-0 place-items-center rounded-md bg-stone-100 text-[10px] font-bold text-stone-500">{i + 1}</span>
                <span className="truncate font-medium text-stone-800">{r.name}</span>
              </span>
              <span className="h-3 rounded-full bg-stone-100">
                <span className="chart-grow-x block h-full rounded-full bg-gradient-to-r from-brand-700 to-brand-500" style={{ width: `${Math.max(2, (r.amount / max) * 100)}%`, animationDelay: `${i * 70}ms` }} />
              </span>
              <span className="w-16 text-right text-sm font-semibold tabular text-ink">{formatINRCompact(r.amount)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-xl bg-stone-50 px-4 py-6 text-center text-sm text-stone-500 ring-1 ring-stone-200/70">Branches appear here once they submit claims.</p>
      )}
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* Module split (tall segmented bar)                                  */
/* ------------------------------------------------------------------ */

export function ModuleSplit({ data }: { data: Overview }) {
  const { modules, months } = data;
  const totals = modules.map((m) => ({ m, amount: months.reduce((a, x) => a + x.byModule[m].amount, 0), count: months.reduce((a, x) => a + x.byModule[m].count, 0) }));
  const sum = totals.reduce((a, t) => a + t.amount, 0);
  return (
    <figure>
      <figcaption className="mb-4">
        <p className="font-display text-base font-bold text-ink">Petty Cash vs Rent</p>
        <p className="text-xs text-stone-500">Share of amount claimed, last 6 months</p>
      </figcaption>
      <div className="flex h-7 gap-[2px] overflow-hidden rounded-[4px] bg-stone-100" role="img" aria-label={totals.map((t) => `${MODULE_NAME[t.m]} ${sum ? Math.round((t.amount / sum) * 100) : 0}%`).join(", ")}>
        {sum
          ? totals.map((t) =>
              t.amount ? (
                <div key={t.m} className="chart-grow-x flex h-full items-center rounded-[4px] px-2 text-[11px] font-bold text-white" style={{ flexGrow: t.amount, flexBasis: 0, background: MODULE_COLOR[t.m] }}>
                  {t.amount / sum >= 0.14 ? `${Math.round((t.amount / sum) * 100)}%` : ""}
                </div>
              ) : null,
            )
          : null}
      </div>
      <ul className="mt-4 space-y-2">
        {totals.map((t) => (
          <li key={t.m} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 text-stone-600">
              <span className="size-2.5 rounded-[3px]" style={{ background: MODULE_COLOR[t.m] }} aria-hidden />
              {MODULE_NAME[t.m]}
              <span className="text-xs text-stone-400">
                {t.count} claim{t.count === 1 ? "" : "s"}
              </span>
            </span>
            <span className="font-semibold tabular text-ink">{formatINR(t.amount)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* Approval rate meter                                                */
/* ------------------------------------------------------------------ */

export function ApprovalMeter({ approved, decided }: { approved: number; decided: number }) {
  const rate = decided ? approved / decided : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-stone-500">Approval rate</p>
        <p className="text-xs text-stone-400">
          {approved} of {decided} decided
        </p>
      </div>
      <p className="mt-1 font-display text-3xl font-extrabold text-ink">{decided ? `${Math.round(rate * 100)}%` : "-"}</p>
      <div className="mt-3 h-2 rounded-full bg-emerald-100" aria-hidden>
        <div className="chart-grow-x h-full rounded-full bg-emerald-500" style={{ width: `${rate * 100}%` }} />
      </div>
    </div>
  );
}
