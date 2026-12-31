import { cn } from "./ui";

/** Small inline spinner: an arc in the current colour. */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("animate-spin", className)} aria-hidden fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Branded loader: the Arman emblem with its speed lines streaking in from the left.
 * Pure SVG + CSS, respects reduced motion (falls back to a still emblem).
 */
export function BrandLoader({ label = "Loading", className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn("flex flex-col items-center gap-4", className)}>
      <div className="relative h-14 w-36">
        <div className="absolute inset-y-0 left-0 right-12 flex flex-col justify-center gap-[5px] overflow-hidden">
          {[0.9, 0.65, 1, 0.55, 0.8].map((w, i) => (
            <span
              key={i}
              className="block h-[3px] rounded-full bg-gradient-to-r from-transparent via-brand-400 to-brand-600 animate-streak"
              style={{ width: `${w * 100}%`, marginLeft: `${(1 - w) * 100}%`, animationDelay: `${i * 110}ms` }}
            />
          ))}
        </div>
        <svg viewBox="0 0 100 100" className="absolute right-0 top-0 size-14 drop-shadow-[0_6px_14px_rgb(191_58_43/0.3)]" aria-hidden>
          <circle cx="50" cy="50" r="50" fill="#C80000" />
          <path d="M51.5 4 L92 74 L11 74 Z" fill="#fff" />
          <circle cx="51.5" cy="58.5" r="16.5" fill="#C80000" />
          <rect x="35" y="74" width="33" height="2" fill="#C80000" />
        </svg>
      </div>
      <p className="text-sm font-medium text-stone-500">
        {label}
        <span className="inline-flex w-4">
          <span className="animate-pulse">…</span>
        </span>
      </p>
    </div>
  );
}

/** Full-content loading state used as Suspense fallback: brand loader over shimmering skeleton. */
export function PageLoader({ label }: { label?: string }) {
  return (
    <div className="relative animate-fade">
      <div className="space-y-6 opacity-70" aria-hidden>
        <div className="space-y-3">
          <div className="shimmer h-8 w-64 rounded-lg" />
          <div className="shimmer h-4 w-96 max-w-full rounded-md" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="shimmer h-28 rounded-2xl" />
          ))}
        </div>
        <div className="shimmer h-72 rounded-2xl" />
      </div>
      <div className="absolute inset-x-0 top-28 flex justify-center">
        <div className="rounded-2xl bg-white/85 px-8 py-6 shadow-xl shadow-ink/5 ring-1 ring-stone-200/70 backdrop-blur">
          <BrandLoader label={label} />
        </div>
      </div>
    </div>
  );
}
