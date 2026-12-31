import { cn } from "./ui";

/** Text wordmark. Use on light backgrounds. */
export function Logo({ className }: { className?: string; priority?: boolean }) {
  return <span className={cn("block whitespace-nowrap font-display text-xl font-extrabold tracking-wide text-brand-800", className)}>CRM PORTAL</span>;
}
