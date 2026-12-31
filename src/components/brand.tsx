import { cn } from "./ui";

/** Circular brand mark + Collection One wordmark. */
export function Logo({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 whitespace-nowrap", className)}>
      <img
        src="/brand/collection-one-logo.png"
        alt="Collection One"
        loading={priority ? "eager" : "lazy"}
        className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-black/10"
      />
      <span className={cn("font-display text-lg font-extrabold tracking-wide text-brand-800", className)}>
        Collection One
      </span>
    </span>
  );
}
