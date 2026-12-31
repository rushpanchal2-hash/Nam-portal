"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { BellRing, Check, CircleCheck, CircleDashed, Clock3, Search, Store, XCircle } from "lucide-react";
import { Spinner } from "@/components/loaders";
import { toast } from "@/components/toast";
import { initialState, type ActionState } from "@/lib/action-result";
import { sendRemindersAction } from "@/server/reminder-actions";
import type { Module } from "@/db/schema";
import { cn } from "@/components/ui";
import { formatINR } from "@/lib/format";
import type { BranchBoard as Board, BranchBucket, ModuleState } from "@/server/dashboard";

const BUCKETS: { key: BranchBucket | "all"; label: string; icon: typeof Store; tone: string; bar: string }[] = [
  { key: "all", label: "All branches", icon: Store, tone: "text-ink", bar: "bg-stone-300" },
  { key: "pending", label: "Pending", icon: Clock3, tone: "text-amber-700", bar: "bg-amber-400" },
  { key: "approved", label: "Approved", icon: CircleCheck, tone: "text-emerald-700", bar: "bg-emerald-500" },
  { key: "rejected", label: "Rejected", icon: XCircle, tone: "text-rose-700", bar: "bg-rose-500" },
  { key: "not_submitted", label: "Not submitted", icon: CircleDashed, tone: "text-stone-500", bar: "bg-stone-300" },
];

const STATE: Record<ModuleState, { label: string; chip: string }> = {
  none: { label: "Not submitted", chip: "bg-stone-50 text-stone-500 ring-stone-200" },
  with_am: { label: "With Area Manager", chip: "bg-amber-50 text-amber-800 ring-amber-200" },
  with_rm: { label: "With Regional Manager", chip: "bg-violet-50 text-violet-800 ring-violet-200" },
  with_ho: { label: "With Head Office", chip: "bg-sky-50 text-sky-800 ring-sky-200" },
  approved: { label: "Approved", chip: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  rejected: { label: "Rejected", chip: "bg-rose-50 text-rose-700 ring-rose-200" },
};

const MODULE_NAME: Record<Module, string> = { petty_cash: "Petty Cash", rent: "Rent" };
const PAGE = 12;

/** Sends a reminder to the given branches for a month; the result is toasted. */
function RemindButton({ monthKey, branchIds, label, onSent, compact }: { monthKey: string; branchIds: string[]; label: string; onSent: (ids: string[]) => void; compact?: boolean }) {
  const [state, action, pending] = useActionState(async (prev: ActionState, fd: FormData) => sendRemindersAction(prev, fd), initialState);
  useEffect(() => {
    if (state === initialState || !state.message) return;
    if (state.ok) {
      toast.success("Reminder", state.message);
      onSent((state.data?.sent as string[] | undefined) ?? branchIds);
    } else toast.error("Couldn't send the reminder", state.message);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- react to each new result only
  return (
    <form action={action}>
      <input type="hidden" name="monthKey" value={monthKey} />
      <input type="hidden" name="branchIds" value={branchIds.join(",")} />
      <button
        type="submit"
        disabled={pending || !branchIds.length}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1.5 rounded-full font-semibold ring-1 ring-inset transition-colors disabled:cursor-not-allowed disabled:opacity-50",
          compact ? "px-2.5 py-1 text-[11px] text-brand-700 ring-brand-200 hover:bg-brand-50" : "bg-brand-600 px-3.5 py-1.5 text-xs text-white ring-brand-600 hover:bg-brand-700",
        )}
      >
        {pending ? <Spinner className="size-3.5" /> : <BellRing className="size-3.5" aria-hidden />}
        {pending ? "Sending…" : label}
      </button>
    </form>
  );
}

/** Summary tiles that double as filters, then the branch list for the chosen period. */
export function BranchBoard({ board, showCluster, remindMonth }: { board: Board; showCluster: boolean; remindMonth?: string | null }) {
  const [bucket, setBucket] = useState<BranchBucket | "all">("all");
  const [reminded, setReminded] = useState<Set<string>>(() => new Set());
  const markReminded = (ids: string[]) => setReminded((cur) => new Set([...cur, ...ids]));
  const missing = (r: Board["rows"][number]) => board.modules.some((m) => (r.modules[m] ?? "none") === "none");
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return board.rows.filter(
      (r) => (bucket === "all" || r.bucket === bucket) && (!needle || r.name.toLowerCase().includes(needle) || (r.cluster ?? "").toLowerCase().includes(needle)),
    );
  }, [board.rows, bucket, q]);
  const shown = showAll ? list : list.slice(0, PAGE);
  const total = board.counts.total;

  if (!total) {
    return (
      <div className="rounded-2xl bg-white px-6 py-10 text-center text-sm text-stone-500 ring-1 ring-stone-200/80">
        No branches are mapped to you yet. Head Office maps branches on Branch Mapping.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {BUCKETS.map((b) => {
          const n = b.key === "all" ? total : board.counts[b.key];
          const on = bucket === b.key;
          return (
            <button
              key={b.key}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setBucket(b.key);
                setShowAll(false);
              }}
              className={cn(
                "group relative cursor-pointer overflow-hidden rounded-2xl bg-white p-4 text-left ring-1 transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgb(50_93_120/0.35)]",
                on ? "ring-2 ring-brand-300 shadow-[0_14px_30px_-18px_rgb(43_134_191/0.35)]" : "ring-stone-200/80",
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-stone-500 sm:text-sm">{b.label}</span>
                <b.icon className={cn("size-4 shrink-0", b.tone)} aria-hidden />
              </span>
              <span className={cn("mt-1.5 block font-display text-3xl font-extrabold tabular", b.key === "all" ? "text-ink" : b.tone)}>{n}</span>
              {b.key !== "all" ? (
                <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-stone-100">
                  <span className={cn("block h-full rounded-full transition-[width] duration-700", b.bar)} style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
                </span>
              ) : (
                <span className="mt-2 block text-[11px] text-stone-400">{board.modules.map((m) => MODULE_NAME[m]).join(" and ")}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200/80">
        <div className="flex flex-wrap items-center gap-3 border-b border-stone-100 px-4 py-3">
          <p className="text-sm font-semibold text-ink">
            {BUCKETS.find((b) => b.key === bucket)!.label}
            <span className="ml-1.5 font-normal text-stone-400 tabular">{list.length}</span>
          </p>
          {remindMonth && list.some((r) => missing(r) && !reminded.has(r.id)) ? (
            <RemindButton
              monthKey={remindMonth}
              branchIds={list.filter((r) => missing(r) && !reminded.has(r.id)).map((r) => r.id)}
              label={`Remind all not submitted (${list.filter((r) => missing(r) && !reminded.has(r.id)).length})`}
              onSent={markReminded}
            />
          ) : null}
          <label className="relative ml-auto w-full sm:w-64">
            <span className="sr-only">Search branches</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={showCluster ? "Search branch or cluster" : "Search branch"}
              className="h-9 w-full rounded-xl bg-paper pl-9 pr-3 text-sm ring-1 ring-inset ring-stone-200 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-brand-400"
            />
          </label>
        </div>

        {shown.length ? (
          <ul className="divide-y divide-stone-100">
            {shown.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-brand-50/30">
                <div className="min-w-0 flex-1 basis-40">
                  <Link
                    href={`/branches/${r.id}` as Route}
                    title="Open branch profile"
                    className="font-semibold text-ink underline-offset-2 hover:text-brand-700 hover:underline"
                  >
                    {r.name}
                  </Link>
                  {showCluster ? <p className="truncate text-xs text-stone-500">{r.cluster ? `Cluster ${r.cluster}` : "Not mapped to a cluster"}</p> : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {board.modules.map((m) => {
                    const s = STATE[r.modules[m] ?? "none"];
                    return (
                      <span key={m} className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset", s.chip)}>
                        <span className="opacity-70">{MODULE_NAME[m]}</span>
                        <span aria-hidden className="h-3 w-px bg-current opacity-25" />
                        {s.label}
                      </span>
                    );
                  })}
                </div>
                {remindMonth && missing(r) ? (
                  reminded.has(r.id) ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <Check className="size-3.5" aria-hidden /> Reminded
                    </span>
                  ) : (
                    <RemindButton compact monthKey={remindMonth} branchIds={[r.id]} label="Remind" onSent={markReminded} />
                  )
                ) : null}
                <span className="w-24 shrink-0 text-right text-sm font-semibold tabular text-ink">{r.amount ? formatINR(r.amount) : <span className="text-stone-300">-</span>}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-8 text-center text-sm text-stone-500">No branches match.</p>
        )}

        {list.length > PAGE ? (
          <div className="border-t border-stone-100 px-4 py-3 text-center">
            <button type="button" onClick={() => setShowAll((v) => !v)} className="cursor-pointer text-sm font-semibold text-brand-700 hover:underline">
              {showAll ? "Show fewer" : `Show all ${list.length} branches`}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
