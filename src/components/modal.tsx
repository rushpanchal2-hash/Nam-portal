"use client";

import type { ReactNode, Ref } from "react";
import { X } from "lucide-react";
import { cn } from "./ui";

/**
 * Branded modal on the native <dialog> (focus trap, Esc, top layer for free).
 * Open with ref.current.showModal().
 */
export function Modal({
  ref,
  title,
  description,
  icon,
  tone = "brand",
  children,
  footer,
  dismissible = true,
  size = "md",
  onClose,
}: {
  ref: Ref<HTMLDialogElement>;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  tone?: "brand" | "success" | "danger";
  children?: ReactNode;
  footer?: ReactNode;
  dismissible?: boolean;
  size?: "md" | "lg";
  onClose?: () => void;
}) {
  const strip = { brand: "from-brand-500 via-brand-600 to-brand-800", success: "from-emerald-400 via-emerald-500 to-emerald-700", danger: "from-brand-500 via-brand-600 to-brand-800" }[tone];
  const iconTone = { brand: "bg-brand-600 text-white", success: "bg-emerald-600 text-white", danger: "bg-brand-600 text-white" }[tone];
  const titleId = `modal-${String(title).replace(/\W+/g, "-").toLowerCase().slice(0, 30)}`;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={dismissible ? undefined : (e) => e.preventDefault()}
      onClick={(e) => dismissible && e.target === e.currentTarget && e.currentTarget.close()}
      className={cn("modal m-auto max-h-[calc(100dvh-2rem)] overflow-hidden whitespace-normal rounded-3xl bg-white p-0 text-left shadow-[0_40px_80px_-24px_rgb(20_34_43/0.55)]", size === "lg" ? "w-[min(40rem,calc(100vw-2rem))]" : "w-[min(30rem,calc(100vw-2rem))]")}
    >
      <div aria-hidden className={cn("h-1.5 bg-gradient-to-r", strip)} />
      <div className="relative flex items-start gap-4 px-6 pb-2 pt-5">
        {icon ? <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl shadow-[0_8px_18px_-8px_rgb(43_134_191/0.7)]", iconTone)}>{icon}</span> : null}
        <div className="min-w-0 flex-1 pr-8">
          <h2 id={titleId} className="font-display text-lg font-bold text-ink">
            {title}
          </h2>
          {description ? <div className="mt-0.5 text-sm text-stone-500">{description}</div> : null}
        </div>
        {dismissible ? (
          <form method="dialog" className="absolute right-4 top-4">
            <button aria-label="Close" className="grid size-8 cursor-pointer place-items-center rounded-lg text-stone-400 transition-colors hover:bg-stone-100 hover:text-ink">
              <X className="size-4" aria-hidden />
            </button>
          </form>
        ) : null}
      </div>
      {children ? <div className="px-6 py-4">{children}</div> : null}
      {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-stone-100 bg-paper/60 px-6 py-4">{footer}</div> : null}
    </dialog>
  );
}
