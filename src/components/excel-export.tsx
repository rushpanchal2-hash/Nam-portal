"use client";

import { useId, useRef } from "react";
import { ChevronDown, FileSpreadsheet } from "lucide-react";
import { periodLabel, periodParams, type Period } from "@/lib/period";
import { buttonClass } from "./ui";

/**
 * "Download Excel" for the Petty Cash approval page. Uses the page's period, cluster and branch
 * filters, and asks only whether to include claims still in review.
 */
export function ExcelExport({ period, cluster, branch }: { period: Period; cluster?: string; branch?: string }) {
  const menuId = `xl-${useId()}`;
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const href = (scope: "approved" | "open") => {
    const p = new URLSearchParams({ ...periodParams(period), scope });
    if (cluster) p.set("cluster", cluster);
    if (branch) p.set("branch", branch);
    return `/api/reports/petty-cash?${p}`;
  };

  const open = () => {
    const b = btn.current?.getBoundingClientRect();
    const m = menu.current;
    if (!b || !m) return;
    m.showPopover();
    const w = m.offsetWidth;
    m.style.left = `${Math.max(8, Math.min(b.right - w, document.documentElement.clientWidth - w - 8))}px`;
    m.style.top = `${b.bottom + 6}px`;
  };

  const item = "flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-brand-50";
  return (
    <>
      <button ref={btn} type="button" onClick={open} aria-haspopup="menu" aria-controls={menuId} className={buttonClass("secondary")}>
        <FileSpreadsheet className="size-4 text-emerald-700" aria-hidden /> Download Excel
        <ChevronDown className="size-3.5 text-stone-400" aria-hidden />
      </button>
      <div
        ref={menu}
        id={menuId}
        role="menu"
        popover="auto"
        className="m-0 w-80 rounded-xl border border-stone-200 bg-white p-1.5 text-sm shadow-[0_18px_40px_-18px_rgb(43_23_20/0.45)]"
      >
        <p className="px-3 pb-1 pt-1.5 text-xs font-semibold text-stone-500">Petty Cash workbook for {periodLabel(period)}</p>
        <a role="menuitem" href={href("open")} download onClick={() => menu.current?.hidePopover()} className={item}>
          <span className="font-semibold text-ink">Approved and in review</span>
          <span className="text-xs text-stone-500">Every claim in the period except rejected ones</span>
        </a>
        <a role="menuitem" href={href("approved")} download onClick={() => menu.current?.hidePopover()} className={item}>
          <span className="font-semibold text-ink">Approved only</span>
          <span className="text-xs text-stone-500">Claims Head Office has approved</span>
        </a>
        <p className="border-t border-stone-100 px-3 pb-1 pt-2 text-[11px] leading-snug text-stone-500">
          One sheet per branch: every item in form order with Quantity and Amount under each month, Sub Totals and Grand Total. Follows the Period, Cluster and Branch filters.
        </p>
      </div>
    </>
  );
}
