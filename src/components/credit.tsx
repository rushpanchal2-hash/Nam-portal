import { cn } from "./ui";

/** Developer credit shown at the foot of every screen (plain text, not clickable). */
/** `sidebarOnDesktop`: inside the app the sidebar carries the credit on large screens, so the footer shows it only on phones and tablets. */
export function Credit({ className, onDark, sidebarOnDesktop }: { className?: string; onDark?: boolean; sidebarOnDesktop?: boolean }) {
  return (
    <footer className={cn("no-print flex flex-wrap items-center justify-between gap-3 text-sm", onDark ? "text-brand-100/85" : "text-stone-500", className)}>
      <span>© Arman Financial Services Ltd.</span>
      <span className={cn(sidebarOnDesktop && "lg:hidden")}>
        Developed by <strong className="font-semibold">Rushil Panchal</strong>
      </span>
    </footer>
  );
}

/** The same credit at the foot of the dark sidebar; the collapsed rail shows only the initials. */
export function SidebarCredit() {
  return (
    <div
      title="Developed by Rushil Panchal"
      className="mb-2 rounded-xl bg-black/20 px-3 py-2.5 ring-1 ring-white/10 collapsed:bg-transparent collapsed:px-0 collapsed:text-center collapsed:ring-0"
    >
      <span className="block collapsed:hidden">
        <span className="mb-1 block text-[10px] font-semibold uppercase text-white/55">Developed by</span>
        <span className="block text-sm font-semibold text-white">Rushil Panchal</span>
      </span>
      <span className="hidden text-xs font-bold text-white collapsed:block">RP</span>
    </div>
  );
}
