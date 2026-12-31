import { clsx } from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { EmptyClaimsArt } from "./illustrations";

export const cn = clsx;

/* Buttons ---------------------------------------------------------------- */

const buttonVariants = {
  primary: "bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-[0_1px_0_rgb(255_255_255/0.25)_inset,0_6px_16px_-6px_rgb(43_134_191/0.6)] hover:from-brand-600 hover:to-brand-700",
  secondary: "bg-white text-stone-700 ring-1 ring-inset ring-stone-200 hover:bg-stone-50 hover:ring-stone-300 shadow-sm",
  success: "bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-[0_1px_0_rgb(255_255_255/0.25)_inset,0_6px_16px_-6px_rgb(5_150_105/0.55)] hover:from-emerald-600 hover:to-emerald-700",
  danger: "bg-white text-brand-700 ring-1 ring-inset ring-brand-200 hover:bg-brand-50 hover:ring-brand-300",
  ghost: "text-stone-600 hover:bg-stone-100 hover:text-stone-900",
} as const;

const buttonSizes = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-11 px-5 text-sm gap-2",
} as const;

export type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof buttonVariants;
  size?: keyof typeof buttonSizes;
};

export function buttonClass(variant: keyof typeof buttonVariants = "primary", size: keyof typeof buttonSizes = "md", extra?: string) {
  return cn(
    "inline-flex items-center justify-center rounded-xl font-semibold transition-[background-color,box-shadow,transform,color] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap cursor-pointer select-none",
    buttonVariants[variant],
    buttonSizes[size],
    extra,
  );
}

export function Button({ variant = "primary", size = "md", className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

/* Form fields -------------------------------------------------------------- */

const control = cn(
  "block w-full rounded-xl border-0 bg-paper px-3.5 py-2 text-sm text-ink caret-brand-600",
  "shadow-[inset_0_1px_2px_rgb(20_34_43/0.06)] ring-1 ring-inset ring-stone-300",
  "transition-[box-shadow,background-color] duration-150 placeholder:text-stone-400 selection:bg-brand-100",
  "hover:ring-brand-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:shadow-[0_0_0_4px_rgb(43_134_191/0.1)]",
  "disabled:cursor-not-allowed disabled:opacity-60 read-only:bg-stone-100/70 read-only:text-stone-600 read-only:hover:ring-stone-300",
  "aria-invalid:bg-rose-50/40 aria-invalid:ring-rose-400",
);

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, "h-11", className)} {...props} />;
}

/** Keeps only what a numeric field allows: digits, plus one decimal point and `decimals` places for "decimal". */
export function cleanNumber(value: string, kind: "decimal" | "digits", decimals = 2) {
  if (kind === "digits") return value.replace(/\D/g, "");
  let s = value.replace(/[^\d.]/g, "");
  const dot = s.indexOf(".");
  if (dot >= 0) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, "").slice(0, decimals);
  return s;
}

/**
 * A text field that only takes numbers, typed or pasted. "decimal" is for amounts, quantities and
 * rates; "digits" is for account numbers and similar, kept as text so leading zeros survive.
 */
export function NumberInput({
  kind = "decimal",
  decimals = 2,
  onChange,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type" | "inputMode"> & { kind?: "decimal" | "digits"; decimals?: number }) {
  return (
    <Input
      type="text"
      inputMode={kind === "decimal" ? "decimal" : "numeric"}
      autoComplete="off"
      spellCheck={false}
      className={cn("tabular", className)}
      onChange={(e) => {
        const el = e.currentTarget;
        const clean = cleanNumber(el.value, kind, decimals);
        if (clean !== el.value) {
          const caret = Math.max(0, (el.selectionStart ?? clean.length) - (el.value.length - clean.length));
          el.value = clean;
          el.setSelectionRange(caret, caret);
        }
        onChange?.(e);
      }}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-24 resize-y py-2.5 leading-relaxed", className)} {...props} />;
}

/** Branded checkbox: a real input (keyboard, forms, screen readers) with a custom box and tick. */
export function Checkbox({ label, className, ...props }: Omit<ComponentProps<"input">, "type"> & { label: ReactNode }) {
  return (
    <label className={cn("group inline-flex cursor-pointer select-none items-center gap-2.5 text-sm text-stone-700", className)}>
      <span className="relative grid size-5 shrink-0 place-items-center">
        <input
          type="checkbox"
          className="peer size-5 cursor-pointer appearance-none rounded-md bg-paper shadow-[inset_0_1px_2px_rgb(20_34_43/0.08)] ring-1 ring-inset ring-stone-300 transition-[background-color,box-shadow] duration-150 group-hover:ring-brand-400 checked:bg-gradient-to-b checked:from-brand-500 checked:to-brand-700 checked:ring-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:shadow-[0_0_0_4px_rgb(43_134_191/0.12)] disabled:cursor-not-allowed disabled:opacity-50"
          {...props}
        />
        <svg viewBox="0 0 16 16" aria-hidden className="pointer-events-none absolute size-3.5 scale-50 text-white opacity-0 transition-[opacity,transform] duration-150 peer-checked:scale-100 peer-checked:opacity-100">
          <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span>{label}</span>
    </label>
  );
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor: string;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-stone-700">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <div className="text-xs text-stone-500">{hint}</div>
      ) : null}
    </div>
  );
}

/* Surfaces ------------------------------------------------------------------ */

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-2xl bg-white shadow-[0_1px_2px_rgb(20_34_43/0.04),0_12px_32px_-16px_rgb(20_34_43/0.14)] ring-1 ring-stone-900/[0.05] animate-rise print-plain", className)} {...props} />;
}

export function CardHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 px-4 py-4 sm:px-6 sm:py-5">
      <div>
        <h2 className="text-[1.05rem] font-bold text-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-stone-500">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Branded page hero: warm gradient band, title, description, actions and a page illustration. */
export function PageHeader({ title, description, actions, art }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; art?: ReactNode }) {
  return (
    <section className="relative mb-5 overflow-hidden rounded-3xl sm:mb-8 bg-[radial-gradient(110%_140%_at_100%_0%,#dff3ff_0%,#f1faff_38%,#ffffff_72%)] px-5 py-5 sm:px-6 sm:py-6 shadow-[0_1px_2px_rgb(20_34_43/0.04),0_10px_28px_-22px_rgb(20_34_43/0.22)] ring-1 ring-brand-100/80 animate-rise sm:px-8 sm:py-7 print-plain">
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.5] [background:repeating-linear-gradient(0deg,rgb(43_134_191/0.035)_0_1px,transparent_1px_12px)]" />
      <div aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800" />
      <div className="relative flex items-center justify-between gap-6">
        <div className="min-w-0 max-w-2xl">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink [font-stretch:108%] sm:text-[1.85rem]">{title}</h1>
          {description ? <p className="mt-1.5 text-sm leading-relaxed text-stone-600">{description}</p> : null}
          {actions ? <div className="no-print mt-4 flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
        {art ? <div className="no-print -my-3 hidden h-32 shrink-0 md:block [&>svg]:h-full [&>svg]:w-auto">{art}</div> : null}
      </div>
    </section>
  );
}

const ALERT_TONES = {
  info: { box: "bg-sky-50/80 text-sky-950 ring-sky-200", bar: "bg-sky-500", icon: Info, iconColor: "text-sky-600" },
  success: { box: "bg-emerald-50/80 text-emerald-950 ring-emerald-200", bar: "bg-emerald-500", icon: CircleCheck, iconColor: "text-emerald-600" },
  error: { box: "bg-brand-50/80 text-brand-900 ring-brand-200", bar: "bg-brand-600", icon: CircleAlert, iconColor: "text-brand-600" },
  warning: { box: "bg-amber-50/80 text-amber-950 ring-amber-200", bar: "bg-amber-500", icon: TriangleAlert, iconColor: "text-amber-600" },
} as const;

export function Alert({ tone = "info", title, children, className }: { tone?: keyof typeof ALERT_TONES; title?: ReactNode; children: ReactNode; className?: string }) {
  const t = ALERT_TONES[tone];
  const Icon = t.icon;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("relative flex gap-3 overflow-hidden rounded-xl py-3 pl-5 pr-4 text-sm ring-1 ring-inset animate-pop", t.box, className)}>
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", t.bar)} />
      <Icon className={cn("mt-0.5 size-[1.1rem] shrink-0", t.iconColor)} aria-hidden />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={title ? "mt-0.5 opacity-90" : undefined}>{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({ title, description, art, action }: { title: string; description?: string; art?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center animate-fade">
      <div className="mb-4">{art ?? <EmptyClaimsArt className="h-28 w-auto" />}</div>
      <p className="font-display text-base font-bold text-ink">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-stone-500">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/* Tables -------------------------------------------------------------------- */

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="min-w-full divide-y divide-stone-200 text-sm">{children}</table>
    </div>
  );
}

export function Th({ children, className, ...props }: ComponentProps<"th">) {
  return (
    <th scope="col" className={cn("whitespace-nowrap bg-stone-50/70 px-3 py-3 text-left xl:px-4 text-xs font-semibold text-stone-500", className)} {...props}>
      {children}
    </th>
  );
}

export function Td({ children, className, ...props }: ComponentProps<"td">) {
  return (
    <td className={cn("whitespace-nowrap px-3 py-3 text-stone-700 xl:px-4", className)} {...props}>
      {children}
    </td>
  );
}

/* Loading -------------------------------------------------------------------- */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("shimmer rounded-lg", className)} />;
}

export { PageLoader as PageSkeleton } from "./loaders";
