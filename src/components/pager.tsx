import Link from "next/link";
import type { Route } from "next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "./ui";

type SP = Record<string, string | string[] | undefined>;

/** Page numbers to show: first, last, and two either side of the current one, with gaps. */
function windowOf(page: number, pages: number): (number | "gap")[] {
  const want = new Set([1, pages, page - 2, page - 1, page, page + 1, page + 2].filter((n) => n >= 1 && n <= pages));
  const sorted = [...want].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((n, i) => {
    if (i && n - sorted[i - 1]! > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

/** Server-rendered page links that keep every other filter in the URL. */
export function Pager({ path, sp, page, pages, count, size }: { path: string; sp: SP; page: number; pages: number; count: number; size: number }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (k === "page" || v === undefined) continue;
      for (const one of Array.isArray(v) ? v : [v]) next.append(k, one);
    }
    if (p > 1) next.set("page", String(p));
    const qs = next.toString();
    return `${path}${qs ? `?${qs}` : ""}` as Route;
  };
  const first = (page - 1) * size + 1;
  const last = Math.min(page * size, count);
  const btn = "grid h-9 min-w-9 place-items-center rounded-lg px-2 text-sm font-semibold tabular transition-colors";

  return (
    <nav aria-label="Pages" className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 px-4 py-3 sm:px-6">
      <p className="text-sm text-stone-500 tabular">
        {first.toLocaleString("en-IN")} to {last.toLocaleString("en-IN")} of {count.toLocaleString("en-IN")}
      </p>
      <div className="flex items-center gap-1">
        {page > 1 ? (
          <Link href={href(page - 1)} className={cn(btn, "text-stone-600 hover:bg-stone-100")} aria-label="Previous page" scroll={false}>
            <ChevronLeft className="size-4" aria-hidden />
          </Link>
        ) : (
          <span className={cn(btn, "text-stone-300")} aria-hidden>
            <ChevronLeft className="size-4" />
          </span>
        )}
        {windowOf(page, pages).map((n, i) =>
          n === "gap" ? (
            <span key={`g${i}`} className="px-1 text-stone-400" aria-hidden>
              …
            </span>
          ) : n === page ? (
            <span key={n} aria-current="page" className={cn(btn, "bg-brand-600 text-white")}>
              {n}
            </span>
          ) : (
            <Link key={n} href={href(n)} className={cn(btn, "text-stone-600 hover:bg-stone-100")} scroll={false}>
              {n}
            </Link>
          ),
        )}
        {page < pages ? (
          <Link href={href(page + 1)} className={cn(btn, "text-stone-600 hover:bg-stone-100")} aria-label="Next page" scroll={false}>
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : (
          <span className={cn(btn, "text-stone-300")} aria-hidden>
            <ChevronRight className="size-4" />
          </span>
        )}
      </div>
    </nav>
  );
}
