"use client";

import { useTransition } from "react";
import Link from "next/link";
import { ArrowRight, BellRing, X } from "lucide-react";
import { MODULE_LABEL } from "@/lib/constants";
import { formatMonthKey } from "@/lib/format";
import { dismissRemindersAction } from "@/server/reminder-actions";
import { buttonClass, cn } from "./ui";

export type ReminderItem = { module: "petty_cash" | "rent"; monthKey: string; by: string | null; at: Date };

/** Branch home: "Head Office reminded you" for each module and month still to submit. Hidden once submitted or dismissed. */
export function ReminderBanner({ items }: { items: ReminderItem[] }) {
  const [pending, start] = useTransition();
  if (!items.length) return null;
  return (
    <section role="status" className="mb-6 overflow-hidden rounded-2xl bg-amber-50 ring-1 ring-amber-200 animate-rise">
      <div className="flex items-start gap-3 px-4 py-4 sm:px-6">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500 text-white shadow-[0_8px_18px_-8px_rgb(217_119_6/0.8)]">
          <BellRing className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-base font-bold text-amber-950">
            {items.length === 1 ? "You have a submission reminder" : `You have ${items.length} submission reminders`}
          </p>
          <ul className="mt-2 space-y-2">
            {items.map((r) => (
              <li key={`${r.module}|${r.monthKey}`} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="min-w-0 flex-1 text-sm text-amber-900">
                  <b className="font-semibold">
                    {MODULE_LABEL[r.module]} for {formatMonthKey(r.monthKey)}
                  </b>{" "}
                  is not submitted yet.{r.by ? ` Reminder from ${r.by}.` : ""}
                </p>
                <Link href={r.module === "rent" ? "/rent" : "/petty-cash"} className={cn(buttonClass("primary", "sm"), "shrink-0")}>
                  Submit now <ArrowRight className="size-4" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          onClick={() => start(async () => void (await dismissRemindersAction()))}
          disabled={pending}
          aria-label="Dismiss reminders"
          title="Dismiss"
          className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-amber-700 transition-colors hover:bg-amber-100 disabled:opacity-50"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </section>
  );
}
