import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { cn } from "./ui";

const SITE = "https://www.worklancio.in/";

/** Worklancio's own logo files (public/brand), from the official brand kit. */
function Logo({ onDark, className }: { onDark?: boolean; className?: string }) {
  return (
    <Image
      src={onDark ? "/brand/worklancio-light.png" : "/brand/worklancio.png"}
      alt="Worklancio"
      width={438}
      height={72}
      className={cn("h-6 w-auto", className)}
    />
  );
}

/** Studio credit shown at the foot of every screen. */
/** `sidebarOnDesktop`: inside the app the sidebar carries the credit on large screens, so the footer shows it only on phones and tablets. */
export function Credit({ className, onDark, sidebarOnDesktop }: { className?: string; onDark?: boolean; sidebarOnDesktop?: boolean }) {
  return (
    <footer className={cn("no-print flex flex-wrap items-center justify-between gap-3 text-sm", onDark ? "text-brand-100/85" : "text-stone-500", className)}>
      <span>© Arman Financial Services Ltd.</span>
      <a
        href={SITE}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Designed and developed by Worklancio"
        className={cn(
          sidebarOnDesktop && "lg:hidden",
          "group inline-flex items-center gap-2.5 rounded-full py-1.5 pl-3.5 pr-3 font-medium transition-[background-color,box-shadow,color]",
          onDark
            ? "bg-black/20 text-white/80 ring-1 ring-white/15 hover:bg-black/30"
            : "bg-white text-stone-500 shadow-[0_1px_2px_rgb(43_23_20/0.06),0_6px_14px_-8px_rgb(43_23_20/0.25)] ring-1 ring-stone-200 hover:ring-stone-300",
        )}
      >
        <span>Designed &amp; developed by</span>
        <Logo onDark={onDark} />
        <ArrowUpRight className="size-3.5 opacity-60 transition-transform group-hover:-translate-y-px group-hover:translate-x-px" aria-hidden />
      </a>
    </footer>
  );
}

/** The same credit at the foot of the dark sidebar; the collapsed rail shows only the mark. */
export function SidebarCredit() {
  return (
    <a
      href={SITE}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Designed and developed by Worklancio"
      title="Designed & developed by Worklancio"
      className="group/credit relative mb-2 flex items-center gap-2 rounded-xl bg-black/20 px-3 py-2.5 ring-1 ring-white/10 transition-colors hover:bg-black/30 collapsed:justify-center collapsed:bg-transparent collapsed:px-0 collapsed:ring-0"
    >
      <span className="min-w-0 flex-1 collapsed:hidden">
        <span className="mb-1.5 block text-[10px] font-semibold uppercase text-white/55">Designed &amp; developed by</span>
        <Logo onDark className="h-6" />
      </span>
      <Image src="/brand/worklancio-mark.png" alt="" width={124} height={72} className="hidden h-7 w-auto collapsed:block" />
      <ArrowUpRight className="size-4 shrink-0 self-end text-white/50 transition-colors group-hover/credit:text-white collapsed:hidden" aria-hidden />
    </a>
  );
}
