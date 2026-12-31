import Image from "next/image";
import { cn } from "./ui";

/** Official Arman Financial Services Ltd. logo (from armanindia.com). Use on light backgrounds. */
export function Logo({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <Image
      src="/brand/arman-logo.png"
      alt="Arman Financial Services Ltd."
      width={477}
      height={48}
      priority={priority}
      className={cn("h-auto w-full max-w-[15rem]", className)}
    />
  );
}

/** The round "A" emblem on its own (vector). Works on any background. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={cn("size-9 shrink-0", className)}>
      <circle cx="50" cy="50" r="50" fill="#C80000" />
      <path d="M51.5 4 L92 74 L11 74 Z" fill="#FFFFFF" />
      <circle cx="51.5" cy="58.5" r="16.5" fill="#C80000" />
      <rect x="35" y="74" width="33" height="2" fill="#C80000" />
    </svg>
  );
}

/** Emblem with the speed lines, as in the official logo. */
export function Emblem({ className }: { className?: string }) {
  return <Image src="/brand/emblem.png" alt="" width={90} height={48} className={cn("h-auto", className)} aria-hidden />;
}
