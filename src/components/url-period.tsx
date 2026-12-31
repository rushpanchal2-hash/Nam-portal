"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Route } from "next";
import { periodParams, type Period } from "@/lib/period";
import { PeriodPicker } from "./period-picker";
import { progress } from "./progress";

/** The shared Period filter on pages without a filter bar (Dashboard, Reports): it lives in the URL. */
export function UrlPeriod({ value, className, size }: { value: Period; className?: string; size?: "sm" | "md" }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, start] = useTransition();
  return (
    <PeriodPicker
      size={size}
      value={value}
      className={className}
      onChange={(p) => {
        const next = new URLSearchParams(params.toString());
        for (const k of ["from", "to", "period", "month", "page"]) next.delete(k);
        for (const [k, v] of Object.entries(periodParams(p))) next.set(k, v);
        progress.start();
        start(() => router.replace(`${pathname}?${next}` as Route, { scroll: false }));
      }}
    />
  );
}
