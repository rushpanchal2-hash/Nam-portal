"use client";

import { useLayoutEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { ArrowDown, LoaderCircle } from "lucide-react";
import { progress } from "@/components/progress";

const KEY = "afsl-audit-scroll";

/** Loads the next page of events and keeps the reader where they were, even if the page remounts. */
export function LoadMore({ href, count }: { href: string; count: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  useLayoutEffect(() => {
    const y = Number(sessionStorage.getItem(KEY));
    if (!y) return;
    sessionStorage.removeItem(KEY);
    window.scrollTo({ top: y, behavior: "instant" });
  }, []);

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        sessionStorage.setItem(KEY, String(window.scrollY));
        progress.start();
        start(() => router.replace(href as Route, { scroll: false }));
      }}
      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-brand-700 shadow-sm ring-1 ring-brand-200 transition hover:-translate-y-0.5 hover:bg-brand-600 hover:text-white hover:shadow-md hover:ring-brand-600 disabled:cursor-wait disabled:opacity-70 disabled:hover:translate-y-0"
    >
      {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ArrowDown className="size-4" aria-hidden />}
      {pending ? "Loading…" : `Load ${count} more`}
    </button>
  );
}
