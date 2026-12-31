import { LockKeyhole, ScrollText, UsersRound } from "lucide-react";
import { Logo, Mark } from "@/components/brand";
import { Credit } from "@/components/credit";
import { ApprovalFlowArt } from "@/components/illustrations";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[radial-gradient(120%_80%_at_0%_0%,#e22004_0%,#c80000_35%,#860505_75%,#5c0a07_100%)] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        {/* Oversized emblem watermark */}
        <Mark className="pointer-events-none absolute -bottom-40 -right-40 size-[34rem] opacity-[0.07] mix-blend-screen" />
        {/* Fine grain of horizontal speed lines */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{ backgroundImage: "repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 14px)" }}
        />

        <div className="relative flex items-center gap-3 animate-rise">
          <span className="rounded-full bg-white p-1 shadow-lg shadow-black/20">
            <Mark className="size-10" />
          </span>
          <span className="font-display text-lg font-extrabold leading-none tracking-wide [font-stretch:125%]">
            ARMAN FINANCIAL
            <span className="mt-1 block text-[0.7rem] font-semibold tracking-[0.3em] text-brand-100">SERVICES LTD.</span>
          </span>
        </div>

        <div className="relative">
          <ApprovalFlowArt className="mb-8 w-full max-w-md animate-fade" />
          <h1 className="max-w-md font-display text-[2.6rem] font-extrabold leading-[1.05] [font-stretch:112%] animate-rise">
            Every claim, from branch to Head Office.
          </h1>
          <ul className="mt-6 grid max-w-md gap-3 text-sm text-brand-50/90 stagger">
            <li className="flex items-center gap-3">
              <ScrollText className="size-4 shrink-0 text-brand-200" aria-hidden />
              Petty Cash and Rent, one tidy submission a month
            </li>
            <li className="flex items-center gap-3">
              <UsersRound className="size-4 shrink-0 text-brand-200" aria-hidden />
              Area Manager review, then Head Office approval
            </li>
            <li className="flex items-center gap-3">
              <LockKeyhole className="size-4 shrink-0 text-brand-200" aria-hidden />
              Bank details encrypted, every action audited
            </li>
          </ul>
        </div>

        <Credit onDark className="relative" />
      </aside>

      <main className="flex flex-col bg-paper lg:bg-white lg:px-6 lg:py-10">
        {/* Phones and tablets: branded hero above the form */}
        <div className="relative overflow-hidden bg-[radial-gradient(120%_90%_at_0%_0%,#e22004_0%,#c80000_38%,#860505_78%,#5c0a07_100%)] px-6 pb-20 pt-[max(2.5rem,env(safe-area-inset-top))] text-white lg:hidden">
          <Mark className="pointer-events-none absolute -bottom-24 -right-20 size-72 opacity-[0.08] mix-blend-screen" />
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07] [background:repeating-linear-gradient(0deg,#fff_0_1px,transparent_1px_14px)]" />
          <div className="relative mx-auto max-w-sm animate-rise">
            <span className="inline-block rounded-2xl bg-white px-4 py-3 shadow-[0_14px_30px_-14px_rgb(0_0_0/0.6)]">
              <Logo priority className="max-w-[14rem]" />
            </span>
            <h1 className="mt-8 font-display text-[2rem] font-extrabold leading-[1.05] [font-stretch:112%]">Every claim, from branch to Head Office.</h1>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-brand-50/90">
              <span className="inline-flex items-center gap-1.5">
                <ScrollText className="size-3.5 text-brand-200" aria-hidden /> Petty Cash and Rent
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LockKeyhole className="size-3.5 text-brand-200" aria-hidden /> Encrypted and audited
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-1 items-start justify-center px-4 lg:items-center lg:px-0">
          <div className="relative -mt-12 w-full max-w-sm rounded-3xl bg-white p-6 shadow-[0_30px_60px_-30px_rgb(43_23_20/0.45)] ring-1 ring-stone-900/5 animate-rise lg:mt-0 lg:rounded-none lg:p-0 lg:shadow-none lg:ring-0">
            <Logo priority className="mb-12 hidden max-w-[17rem] lg:block" />
            {children}
          </div>
        </div>
        <Credit className="mx-auto w-full max-w-sm px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-8 lg:hidden" />
      </main>
    </div>
  );
}
