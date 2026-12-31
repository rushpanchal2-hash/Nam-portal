"use client";

import { useMemo, useRef, useState } from "react";
import { CircleCheck, ClipboardList, Mail, Network, Search, TriangleAlert } from "lucide-react";
import { Modal } from "@/components/modal";
import { buttonClass, cn } from "@/components/ui";
import type { Module } from "@/db/schema";
import { formatMonthKey } from "@/lib/format";
import type { MissingThisMonth } from "@/server/dashboard";

const MODULE_NAME: Record<Module, string> = { petty_cash: "Petty Cash", rent: "Rent" };
/** From this many days before month end the card turns urgent. */
const URGENT_DAYS = 7;

/** Home for Area Manager, Head Office and Super Admin: how many branches still have to submit this month, with the list to call them. */
export function MissingBranches({ data, showCluster }: { data: MissingThisMonth; showCluster: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const month = formatMonthKey(data.monthKey);
  if (!data.total) return null;

  const n = data.rows.length;
  if (!n) {
    return (
      <section role="status" className="mb-6 flex items-center gap-3 rounded-2xl bg-emerald-50 px-4 py-3.5 ring-1 ring-emerald-200 animate-rise sm:px-6">
        <CircleCheck className="size-5 shrink-0 text-emerald-600" aria-hidden />
        <p className="text-sm text-emerald-900">
          <b className="font-semibold">{data.total === 1 ? "Your branch has" : `All ${data.total} branches have`}</b> submitted for {month}.
        </p>
      </section>
    );
  }

  const urgent = data.daysLeft <= URGENT_DAYS;
  const days = data.daysLeft === 1 ? "Last day of the month" : `${data.daysLeft} days left in ${month.split(" ")[0]}`;

  return (
    <>
      <section
        role="status"
        className={cn("mb-6 overflow-hidden rounded-2xl ring-1 animate-rise", urgent ? "bg-brand-50 ring-brand-200" : "bg-amber-50 ring-amber-200")}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-6">
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-xl text-white",
              urgent ? "bg-brand-600 shadow-[0_8px_18px_-8px_rgb(43_134_191/0.8)]" : "bg-amber-500 shadow-[0_8px_18px_-8px_rgb(217_119_6/0.8)]",
            )}
          >
            <TriangleAlert className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className={cn("font-display text-base font-bold", urgent ? "text-brand-900" : "text-amber-950")}>
              {n} of {data.total} branch{data.total === 1 ? "" : "es"} not submitted for {month}
            </p>
            <p className={cn("mt-0.5 text-sm", urgent ? "text-brand-800" : "text-amber-900")}>
              {data.modules.length > 1 ? data.modules.map((m) => `${MODULE_NAME[m]}: ${data.byModule[m] ?? 0}`).join(" · ") + " · " : ""}
              {days}
            </p>
          </div>
          <button type="button" onClick={() => ref.current?.showModal()} className={cn(buttonClass("primary", "sm"), "shrink-0")}>
            <ClipboardList className="size-4" aria-hidden /> See the list
          </button>
        </div>
      </section>

      <Modal
        ref={ref}
        size="lg"
        icon={<ClipboardList className="size-5" aria-hidden />}
        title={`Not submitted for ${month}`}
        description={`${n} of ${data.total} branch${data.total === 1 ? "" : "es"}. ${days}.`}
      >
        <MissingList data={data} showCluster={showCluster} />
      </Modal>
    </>
  );
}

function MissingList({ data, showCluster }: { data: MissingThisMonth; showCluster: boolean }) {
  const [q, setQ] = useState("");
  const [mod, setMod] = useState<Module | "all">("all");
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.rows.filter(
      (r) => (mod === "all" || r.modules.includes(mod)) && (!needle || r.name.toLowerCase().includes(needle) || (r.cluster ?? "").toLowerCase().includes(needle)),
    );
  }, [data.rows, q, mod]);

  return (
    <div className="space-y-3 pb-2">
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search branches</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={showCluster ? "Branch or Area Manager" : "Branch"}
            className="h-9 w-full rounded-xl bg-stone-50 pl-9 pr-3 text-sm ring-1 ring-stone-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-400"
          />
        </label>
        {data.modules.length > 1 ? (
          <div role="group" aria-label="Module" className="flex rounded-xl bg-stone-100 p-0.5 text-xs font-semibold">
            {(["all", ...data.modules] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mod === m}
                onClick={() => setMod(m)}
                className={cn("cursor-pointer rounded-[10px] px-3 py-1.5 transition-colors", mod === m ? "bg-white text-ink shadow-sm" : "text-stone-500 hover:text-ink")}
              >
                {m === "all" ? "All" : MODULE_NAME[m]}
                {m === "all" ? "" : ` (${data.byModule[m] ?? 0})`}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <ul className="max-h-[55dvh] divide-y divide-stone-100 overflow-y-auto rounded-xl ring-1 ring-stone-200">
        {list.length ? (
          list.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <a href={`/branches/${r.id}`} className="block truncate font-semibold text-ink hover:text-brand-700 hover:underline">
                  {r.name}
                </a>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-stone-500">
                  {showCluster ? (
                    <span className="inline-flex items-center gap-1">
                      <Network className="size-3" aria-hidden />
                      {r.cluster ?? "No Area Manager"}
                    </span>
                  ) : null}
                  {r.email ? (
                    <a href={`mailto:${r.email}`} className="inline-flex min-w-0 items-center gap-1 hover:text-brand-700 hover:underline">
                      <Mail className="size-3 shrink-0" aria-hidden />
                      <span className="truncate">{r.email}</span>
                    </a>
                  ) : null}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                {r.modules.map((m) => (
                  <span key={m} className="rounded-full bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-600 ring-1 ring-inset ring-stone-200">
                    {MODULE_NAME[m]}
                  </span>
                ))}
              </div>
            </li>
          ))
        ) : (
          <li className="px-4 py-8 text-center text-sm text-stone-500">No branch matches.</li>
        )}
      </ul>
    </div>
  );
}
