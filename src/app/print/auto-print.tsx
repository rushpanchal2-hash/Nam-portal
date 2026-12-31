"use client";

import { useEffect } from "react";
import Link from "next/link";
import type { Route } from "next";
import { ArrowLeft, Download } from "lucide-react";
import { buttonClass } from "@/components/ui";

/** Screen-only toolbar. Opens the print dialog once fonts and the logo have loaded. */
export function PrintToolbar({ backHref, auto }: { backHref: Route; auto: boolean }) {
  useEffect(() => {
    if (!auto) return;
    let cancelled = false;
    Promise.all([document.fonts.ready, ...Array.from(document.images, (img) => (img.complete ? null : img.decode().catch(() => null)))]).then(() => {
      if (!cancelled) setTimeout(() => window.print(), 150);
    });
    return () => {
      cancelled = true;
    };
  }, [auto]);

  return (
    <div className="no-print sticky top-0 z-10 border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-[210mm] items-center justify-between gap-3 px-4 py-3">
        <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-brand-700">
          <ArrowLeft className="size-4" aria-hidden /> Back to submission
        </Link>
        <button type="button" onClick={() => window.print()} className={buttonClass("primary")}>
          <Download className="size-4" aria-hidden /> Save as PDF / Print
        </button>
      </div>
    </div>
  );
}
